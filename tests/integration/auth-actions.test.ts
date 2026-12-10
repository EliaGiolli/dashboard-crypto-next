import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The Server Functions the auth form calls, end to end against a real
// throwaway Postgres schema. tests/integration/auth.test.ts covers Better
// Auth's API directly; this file covers what the app adds on top: input
// re-validation, error copy, the redirect, and the cookie that comes out.
//
// Only Next's request scope is stubbed. `cookies().set` records what Better
// Auth's nextCookies() plugin writes, so the test can send it back as a
// browser would; `redirect` throws like the real one, so code after it in the
// action would never run.
const { jar, redirect, revalidatePath } = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url })
  }),
  revalidatePath: vi.fn(),
}))

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { name, value: jar.get(name) } : undefined,
    set: (name: string, value: string) => {
      jar.set(name, value)
    },
    delete: (name: string) => {
      jar.delete(name)
    },
  }),
}))
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('next/cache', () => ({ revalidatePath }))

const { loginAction, registerAction } = await import('@/features/auth/actions')
const { auth } = await import('@/core/lib/auth')
const { prisma } = await import('@/core/lib/prisma')

const EMAIL = 'actions@example.com'
const PASSWORD = 'correct-horse-battery'
const REGISTER = { email: EMAIL, password: PASSWORD, confirmPassword: PASSWORD }

/** The cookie header a browser would send back after this response. */
function cookieHeader() {
  return [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
}

/** Resolves the session the recorded cookies carry, as the next request would. */
async function sessionFromJar() {
  return auth.api.getSession({ headers: new Headers({ cookie: cookieHeader() }) })
}

beforeAll(async () => {
  await prisma.$connect()
})

beforeEach(() => {
  jar.clear()
  redirect.mockClear()
  revalidatePath.mockClear()
})

afterEach(async () => {
  await prisma.user.deleteMany()
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe('registerAction', () => {
  it('creates the user, signs them in and redirects to /dashboard', async () => {
    await expect(registerAction(REGISTER)).rejects.toThrow('NEXT_REDIRECT')

    expect(redirect).toHaveBeenCalledExactlyOnceWith('/dashboard')
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')

    const user = await prisma.user.findUnique({ where: { email: EMAIL } })
    // The register form has no name field; the email's local part seeds it.
    expect(user?.name).toBe('actions')

    const session = await sessionFromJar()
    expect(session?.user.id).toBe(user?.id)
  })

  it('maps a duplicate email to copy the form can show', async () => {
    await expect(registerAction(REGISTER)).rejects.toThrow('NEXT_REDIRECT')
    jar.clear()

    await expect(registerAction(REGISTER)).resolves.toEqual({
      error: 'Esiste già un account con questa email.',
    })
    expect(await prisma.user.count()).toBe(1)
    expect(jar.size).toBe(0)
  })

  // A direct POST skips the browser's zod check entirely.
  it.each([
    ['a malformed email', { ...REGISTER, email: 'nope' }, 'Invalid email'],
    [
      'a short password',
      { ...REGISTER, password: 'short', confirmPassword: 'short' },
      'Password must be at least 6 characters',
    ],
    [
      'mismatched passwords',
      { ...REGISTER, confirmPassword: 'something-else' },
      'Passwords do not match',
    ],
    ['a non-object body', 'email=actions@example.com', expect.any(String)],
  ])('rejects %s before creating anything', async (_label, body, error) => {
    await expect(registerAction(body)).resolves.toEqual({ error })

    expect(await prisma.user.count()).toBe(0)
    expect(redirect).not.toHaveBeenCalled()
  })
})

describe('loginAction', () => {
  beforeEach(async () => {
    await expect(registerAction(REGISTER)).rejects.toThrow('NEXT_REDIRECT')
    jar.clear()
    redirect.mockClear()
  })

  it('opens a session for the registered user and redirects to /dashboard', async () => {
    await expect(
      loginAction({ email: EMAIL, password: PASSWORD })
    ).rejects.toThrow('NEXT_REDIRECT')

    expect(redirect).toHaveBeenCalledExactlyOnceWith('/dashboard')

    const session = await sessionFromJar()
    expect(session?.user.email).toBe(EMAIL)
  })

  it('refuses a wrong password with the generic message', async () => {
    await expect(
      loginAction({ email: EMAIL, password: 'not-the-password' })
    ).resolves.toEqual({ error: 'Email o password non corretti.' })

    expect(jar.size).toBe(0)
    expect(redirect).not.toHaveBeenCalled()
  })

  // Same copy as a wrong password: the form must not reveal which emails
  // have an account.
  it('gives an unknown email the same message as a wrong password', async () => {
    await expect(
      loginAction({ email: 'nobody@example.com', password: PASSWORD })
    ).resolves.toEqual({ error: 'Email o password non corretti.' })
  })

  it('rejects malformed input without asking Better Auth', async () => {
    const signIn = vi.spyOn(auth.api, 'signInEmail')

    await expect(loginAction({ email: EMAIL })).resolves.toEqual({
      error: 'Email o password non corretti.',
    })
    expect(signIn).not.toHaveBeenCalled()

    signIn.mockRestore()
  })
})
