import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

import { addFavorite, expect, isFavorite, test } from './fixtures'

// Locks in Phase 6. axe catches the classes of bug that audit fixed — a
// dangling aria-labelledby, contrast failures, a table header row that does
// not match its cells — so a regression fails here rather than in review.
//
// Tagged @a11y: `npm run test:a11y` runs only these, `npm run test:e2e` all
// the others.

const BLOCKING = new Set(['serious', 'critical'])

/** Animations caught mid-fade report contrast against a half-drawn page. */
test.use({ reducedMotion: 'reduce' })

async function expectNoBlockingViolations(page: Page) {
  // Streaming content and client islands are in place before the scan.
  await page.waitForLoadState('networkidle')

  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()

  const blocking = violations
    .filter((violation) => BLOCKING.has(violation.impact ?? ''))
    .map(({ id, impact, help, nodes }) => ({
      id,
      impact,
      help,
      targets: nodes.map((node) => node.target.join(' ')),
    }))

  expect(blocking).toEqual([])
}

const PUBLIC_ROUTES: [string, string, RegExp][] = [
  ['/', 'home', /NexCoin/],
  ['/crypto', 'market table', /Le nostre criptovalute/],
  ['/crypto/bitcoin', 'coin page', /bitcoin/i],
  ['/auth/login', 'login', /Accedi al tuo account/],
  ['/auth/register', 'registration', /Crea il tuo account/],
]

for (const [path, label, heading] of PUBLIC_ROUTES) {
  test(`${label} (${path}) has no serious or critical axe violations @a11y`, async ({
    page,
  }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()

    await expectNoBlockingViolations(page)
  })
}

test('dashboard, empty, has no serious or critical axe violations @a11y', async ({
  signedInPage: page,
}) => {
  await page.goto('/dashboard')
  await expect(page.getByText('Non hai ancora salvato nessuna criptovaluta.')).toBeVisible()

  await expectNoBlockingViolations(page)
})

test('signed-in market table and dashboard with a favorite have no serious or critical axe violations @a11y', async ({
  signedInPage: page,
}) => {
  await page.goto('/crypto')
  await page.getByRole('button', { name: addFavorite('Bitcoin') }).click()
  await expect(
    page.getByRole('button', { name: isFavorite('Bitcoin') })
  ).toHaveAttribute('aria-busy', 'false')

  await expectNoBlockingViolations(page)

  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: 'bitcoin' })).toBeVisible()

  await expectNoBlockingViolations(page)
})
