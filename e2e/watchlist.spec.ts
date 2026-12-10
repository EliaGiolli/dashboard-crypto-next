import { addFavorite, expect, isFavorite, signUpViaApi, test } from './fixtures'

test('signed out, /crypto offers a sign-in link instead of a star', async ({
  page,
}) => {
  await page.goto('/crypto')

  const signIn = page.getByRole('link', { name: 'Accedi per salvare Bitcoin nei preferiti' })
  await expect(signIn).toBeVisible()
  await expect(page.getByRole('button', { name: /preferiti/ })).toHaveCount(0)

  await signIn.click()
  await expect(page).toHaveURL('/auth/login')
})

test('a starred coin stays starred after a reload and shows on the dashboard', async ({
  signedInPage: page,
}) => {
  await page.goto('/crypto')

  await page.getByRole('button', { name: addFavorite('Bitcoin') }).click()
  const starred = page.getByRole('button', { name: isFavorite('Bitcoin') })
  await expect(starred).toBeVisible()
  // Settled, not just optimistic: the Server Function has answered.
  await expect(starred).toHaveAttribute('aria-busy', 'false')

  await page.reload()
  await expect(starred).toBeVisible()

  await page.goto('/dashboard')
  const list = page.getByRole('region', { name: 'Le tue crypto preferite' })
  await expect(list.getByRole('link', { name: 'bitcoin' })).toHaveAttribute(
    'href',
    '/crypto/bitcoin'
  )

  // Unstarring from the dashboard drops the row in the same response.
  await list.getByRole('button', { name: /: bitcoin$/ }).click()
  await expect(list.getByText('Non hai ancora salvato nessuna criptovaluta.')).toBeVisible()

  await page.goto('/crypto')
  await expect(
    page.getByRole('button', { name: addFavorite('Bitcoin') })
  ).toBeVisible()
})

test("one user's favorites are not another's", async ({ signedInPage: page, browser }) => {
  await page.goto('/crypto')
  await page.getByRole('button', { name: addFavorite('Bitcoin') }).click()
  await expect(
    page.getByRole('button', { name: isFavorite('Bitcoin') })
  ).toHaveAttribute('aria-busy', 'false')

  // A second, unrelated account in its own cookie jar.
  const other = await browser.newContext()
  const otherPage = await other.newPage()
  await signUpViaApi(otherPage)

  await otherPage.goto('/crypto')
  await expect(
    otherPage.getByRole('button', { name: addFavorite('Bitcoin') })
  ).toBeVisible()

  await other.close()
})
