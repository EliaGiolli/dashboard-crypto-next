import { PASSWORD, expect, signUpViaApi, test, uniqueEmail } from './fixtures'

/** The site header (`banner`), where the auth slot sits beside the <nav>. */
const navbar = (page: import('@playwright/test').Page) => page.getByRole('banner')

test('registering through the form lands on /dashboard, not a 404', async ({
  page,
}) => {
  const email = uniqueEmail()

  await page.goto('/auth/register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Conferma password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Registrati' }).click()

  await expect(page).toHaveURL('/dashboard')
  await expect(
    page.getByRole('heading', { level: 1, name: 'La tua dashboard' })
  ).toBeVisible()
  // The display name is seeded from the email's local part.
  await expect(page.getByText(email.split('@')[0])).toBeVisible()
  // The navbar caught up with the new session (it used to be inverted).
  await expect(navbar(page).getByRole('button', { name: 'Esci' })).toBeVisible()
})

test('registering an email that already exists shows why, in Italian', async ({
  page,
}) => {
  const email = await signUpViaApi(page)
  await page.context().clearCookies()

  await page.goto('/auth/register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Conferma password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Registrati' }).click()

  // Scoped to the form: Next's route announcer is also role="alert".
  await expect(page.locator('form').getByRole('alert')).toHaveText(
    'Esiste già un account con questa email.'
  )
  await expect(page).toHaveURL('/auth/register')
})

test('signing in with a wrong password stays on the form with an error', async ({
  page,
}) => {
  const email = await signUpViaApi(page)
  await page.context().clearCookies()

  await page.goto('/auth/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('not-the-password')
  await page.getByRole('button', { name: 'Accedi', exact: true }).click()

  await expect(page.locator('form').getByRole('alert')).toHaveText(
    'Email o password non corretti.'
  )
  await expect(page).toHaveURL('/auth/login')
})

test('signing in, then out, round-trips through the navbar', async ({ page }) => {
  const email = await signUpViaApi(page)
  await page.context().clearCookies()

  await page.goto('/auth/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Accedi', exact: true }).click()
  await expect(page).toHaveURL('/dashboard')

  await navbar(page).getByRole('button', { name: 'Esci' }).click()
  await expect(page).toHaveURL('/')
  await expect(navbar(page).getByRole('link', { name: 'Accedi' })).toBeVisible()

  // The session is gone server-side too, not just the navbar.
  await page.goto('/dashboard')
  await expect(page).toHaveURL('/auth/login')
})

test('signed out, /dashboard redirects to the login page', async ({ page }) => {
  await page.goto('/dashboard')
  await expect(page).toHaveURL('/auth/login')
})

// proxy.ts only checks that a session cookie exists; requireUser() is the
// real check. A forged cookie must get past the first and not the second.
test('a forged session cookie does not open /dashboard', async ({ page, baseURL }) => {
  await page.context().addCookies([
    { name: 'better-auth.session_token', value: 'forged', url: baseURL! },
  ])

  await page.goto('/dashboard')
  await expect(page).toHaveURL('/auth/login')
})
