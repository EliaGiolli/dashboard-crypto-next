import { randomUUID } from 'node:crypto'

import { test as base, expect, type Page } from '@playwright/test'

export const PASSWORD = 'correct-horse-battery'

/** A fresh address per call: tests run in parallel against one schema. */
export function uniqueEmail(): string {
  return `e2e-${randomUUID().slice(0, 8)}@example.com`
}

/**
 * Signs a new account up through Better Auth's own HTTP endpoint. `page.request`
 * shares the browser context's cookie jar, so the page is signed in afterwards.
 * Faster than the form, which has its own test in auth.spec.ts.
 */
export async function signUpViaApi(page: Page, email = uniqueEmail()) {
  const baseURL = test.info().project.use.baseURL!
  const response = await page.request.post('/api/auth/sign-up/email', {
    data: { email, password: PASSWORD, name: email.split('@')[0] },
    // Better Auth rejects a POST whose Origin is not a trusted origin.
    headers: { origin: baseURL },
  })
  expect(response.ok(), await response.text()).toBe(true)
  return email
}

export const test = base.extend<{ signedInPage: Page }>({
  signedInPage: async ({ page }, use) => {
    await signUpViaApi(page)
    await use(page)
  },
})

export { expect }

/**
 * The star button's accessible name. Chrome puts a space before the
 * screen-reader-only ": <coin>" suffix (the span is its own box inside the
 * flex button) where jsdom does not, so match either.
 */
export const addFavorite = (coin: string) =>
  new RegExp(`^Aggiungi ai preferiti\\s*: ${coin}$`)
export const isFavorite = (coin: string) =>
  new RegExp(`^Nei preferiti.*\\s*: ${coin}$`)
