import { describe, expect, it } from 'vitest'
import {
  BUILD_PLACEHOLDERS,
  DEFAULT_COINGECKO_API_URL,
  envSchema,
  vercelDeploymentUrl,
  withPlatformDefaults,
} from '@/core/schema/parserSchema'

const valid = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://nexcoin:secret@localhost:5432/nexcoin-db',
  COINGECKO_API_URL: 'https://api.coingecko.com/api/v3',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
}

describe('envSchema', () => {
  it('accepts a complete, well-formed environment', () => {
    const result = envSchema.safeParse(valid)
    expect(result.success).toBe(true)
  })

  it('defaults NODE_ENV to development when absent', () => {
    const { NODE_ENV: _omitted, ...withoutNodeEnv } = valid
    const result = envSchema.parse(withoutNodeEnv)
    expect(result.NODE_ENV).toBe('development')
  })

  it('rejects a CoinGecko URL with a trailing slash', () => {
    const result = envSchema.safeParse({
      ...valid,
      COINGECKO_API_URL: 'https://api.coingecko.com/api/v3/',
    })
    expect(result.success).toBe(false)
  })

  it('rejects a Better Auth secret shorter than 32 characters', () => {
    const result = envSchema.safeParse({
      ...valid,
      BETTER_AUTH_SECRET: 'too-short',
    })
    expect(result.success).toBe(false)
  })

  it('reports every problem at once rather than stopping at the first', () => {
    const result = envSchema.safeParse({
      DATABASE_URL: '',
      COINGECKO_API_URL: 'not-a-url',
      BETTER_AUTH_SECRET: 'short',
      BETTER_AUTH_URL: 'also-not-a-url',
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues.length).toBeGreaterThanOrEqual(4)
    }
  })
})

describe('database URLs', () => {
  const issuesFor = (env: Record<string, string>) => {
    const result = envSchema.safeParse(env)
    return result.success ? [] : result.error.issues
  }

  it.each(['postgres://u:p@host:5432/db', 'postgresql://u:p@host:5432/db'])(
    'accepts %s',
    (url) => {
      expect(envSchema.safeParse({ ...valid, DATABASE_URL: url }).success).toBe(true)
    }
  )

  it('rejects a leftover SQLite URL and names the variable', () => {
    const issues = issuesFor({ ...valid, DATABASE_URL: 'file:./dev.db' })
    expect(issues).toHaveLength(1)
    expect(issues[0].path).toEqual(['DATABASE_URL'])
    expect(issues[0].message).toMatch(/SQLite is no longer supported/)
  })

  it('treats DATABASE_URL_UNPOOLED as optional', () => {
    expect(envSchema.parse(valid).DATABASE_URL_UNPOOLED).toBeUndefined()
  })

  it('treats an empty DATABASE_URL_UNPOOLED as unset', () => {
    const result = envSchema.safeParse({ ...valid, DATABASE_URL_UNPOOLED: '' })
    expect(result.success).toBe(true)
    expect(result.data?.DATABASE_URL_UNPOOLED).toBeUndefined()
  })

  it('validates DATABASE_URL_UNPOOLED like DATABASE_URL when set', () => {
    const issues = issuesFor({ ...valid, DATABASE_URL_UNPOOLED: 'file:./dev.db' })
    expect(issues.map((issue) => issue.path)).toEqual([['DATABASE_URL_UNPOOLED']])

    const direct = 'postgresql://u:p@ep-direct.neon.tech/db?sslmode=require'
    expect(envSchema.parse({ ...valid, DATABASE_URL_UNPOOLED: direct }).DATABASE_URL_UNPOOLED).toBe(
      direct
    )
  })

  it('has a build placeholder that is itself a valid Postgres URL', () => {
    const result = envSchema.safeParse({
      ...valid,
      DATABASE_URL: BUILD_PLACEHOLDERS.DATABASE_URL,
    })
    expect(result.success).toBe(true)
  })
})

describe('COINGECKO_API_URL default', () => {
  it('falls back to the public API when unset', () => {
    const { COINGECKO_API_URL: _omitted, ...withoutCoinGecko } = valid
    expect(envSchema.parse(withoutCoinGecko).COINGECKO_API_URL).toBe(
      DEFAULT_COINGECKO_API_URL
    )
  })
})

describe('vercelDeploymentUrl', () => {
  const vercel = {
    VERCEL_PROJECT_PRODUCTION_URL: 'nexcoin.vercel.app',
    VERCEL_BRANCH_URL: 'nexcoin-git-feature-team.vercel.app',
    VERCEL_URL: 'nexcoin-abc123-team.vercel.app',
  }

  it('uses the stable project domain in production', () => {
    expect(vercelDeploymentUrl({ ...vercel, VERCEL_ENV: 'production' })).toBe(
      'https://nexcoin.vercel.app'
    )
  })

  it("uses a preview's branch URL, which survives new pushes", () => {
    expect(vercelDeploymentUrl({ ...vercel, VERCEL_ENV: 'preview' })).toBe(
      'https://nexcoin-git-feature-team.vercel.app'
    )
  })

  it('falls back to the per-deployment URL without a branch URL', () => {
    expect(
      vercelDeploymentUrl({ VERCEL_ENV: 'preview', VERCEL_URL: vercel.VERCEL_URL })
    ).toBe('https://nexcoin-abc123-team.vercel.app')
  })

  it('is undefined off Vercel', () => {
    expect(vercelDeploymentUrl({})).toBeUndefined()
  })
})

describe('withPlatformDefaults', () => {
  it('fills BETTER_AUTH_URL from the Vercel deployment when unset', () => {
    const raw = { VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'nexcoin.vercel.app' }
    expect(withPlatformDefaults(raw).BETTER_AUTH_URL).toBe('https://nexcoin.vercel.app')
  })

  it('never overrides an explicit BETTER_AUTH_URL (e.g. a custom domain)', () => {
    const raw = {
      BETTER_AUTH_URL: 'https://nexcoin.it',
      VERCEL_ENV: 'production',
      VERCEL_PROJECT_PRODUCTION_URL: 'nexcoin.vercel.app',
    }
    expect(withPlatformDefaults(raw).BETTER_AUTH_URL).toBe('https://nexcoin.it')
  })

  it('leaves the environment alone off Vercel, so a missing URL still fails', () => {
    const { BETTER_AUTH_URL: _omitted, ...rest } = valid
    expect(envSchema.safeParse(withPlatformDefaults(rest)).success).toBe(false)
  })

  it('lets `next build` on Vercel pass with no variables set at all', () => {
    const result = envSchema.safeParse(
      withPlatformDefaults({
        NEXT_PHASE: 'phase-production-build',
        VERCEL_ENV: 'production',
        VERCEL_PROJECT_PRODUCTION_URL: 'nexcoin.vercel.app',
      })
    )
    expect(result.success).toBe(true)
  })

  it('uses build placeholders only during the build, never at runtime', () => {
    const runtime = withPlatformDefaults({ VERCEL_ENV: 'production' })
    expect(runtime.BETTER_AUTH_SECRET).toBeUndefined()
    expect(runtime.DATABASE_URL).toBeUndefined()
    expect(envSchema.safeParse(runtime).success).toBe(false)
  })

  it('never replaces a real secret with a placeholder, even during the build', () => {
    const resolved = withPlatformDefaults({
      NEXT_PHASE: 'phase-production-build',
      BETTER_AUTH_SECRET: 'a'.repeat(40),
      DATABASE_URL: 'postgres://real@db.example:5432/app',
    })
    expect(resolved.BETTER_AUTH_SECRET).toBe('a'.repeat(40))
    expect(resolved.DATABASE_URL).toBe('postgres://real@db.example:5432/app')
    expect(resolved.BETTER_AUTH_SECRET).not.toBe(BUILD_PLACEHOLDERS.BETTER_AUTH_SECRET)
  })

  it('makes a Vercel build valid with only the two real secrets set', () => {
    const result = envSchema.safeParse(
      withPlatformDefaults({
        DATABASE_URL: 'postgresql://nexcoin:secret@localhost:5432/nexcoin-db',
        BETTER_AUTH_SECRET: 'a'.repeat(32),
        VERCEL_ENV: 'preview',
        VERCEL_URL: 'nexcoin-abc123-team.vercel.app',
      })
    )
    expect(result.success).toBe(true)
  })
})
