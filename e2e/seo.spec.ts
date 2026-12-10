import { expect, test } from './fixtures'

// The SEO spot-check from the roadmap's Verification list, automated.

test('a coin page has its own title and Open Graph tags', async ({ page }) => {
  await page.goto('/crypto/bitcoin')

  // Not the root layout's: per coin, from the cached market list.
  await expect(page).toHaveTitle('Bitcoin (BTC) | NexCoin')
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    /Bitcoin \(BTC\)/
  )
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    'content',
    /\/crypto\/bitcoin$/
  )
  await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute(
    'content',
    /\/crypto\/bitcoin\/opengraph-image/
  )
})

test('robots.txt and sitemap.xml respond', async ({ request }) => {
  const robots = await request.get('/robots.txt')
  expect(robots.ok()).toBe(true)
  const rules = await robots.text()
  expect(rules).toContain('Disallow: /api/')
  expect(rules).toMatch(/Sitemap: .*\/sitemap\.xml/)

  const sitemap = await request.get('/sitemap.xml')
  expect(sitemap.ok()).toBe(true)
  const xml = await sitemap.text()
  expect(xml).toContain('/crypto/bitcoin</loc>')
  // Private routes never belong in it.
  expect(xml).not.toContain('/dashboard')
  expect(xml).not.toContain('/auth/')
})

test('/dashboard and the auth pages are noindex', async ({ signedInPage: page }) => {
  for (const path of ['/dashboard', '/auth/login', '/auth/register']) {
    await page.goto(path)
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
      'content',
      /noindex/
    )
  }
})
