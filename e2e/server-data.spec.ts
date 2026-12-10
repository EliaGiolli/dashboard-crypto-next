import { expect, test } from './fixtures'

// Phase 3 moved every CoinGecko request to the server. Before it, the landing
// page alone fired three from the browser, and the API URL shipped in the
// bundle as a NEXT_PUBLIC_ variable.

const COINGECKO_API = 'api.coingecko.com'

for (const path of ['/', '/crypto']) {
  test(`${path} makes no browser request to CoinGecko and ships no API URL`, async ({
    page,
  }) => {
    const apiRequests: string[] = []
    const scripts: Promise<string>[] = []

    page.on('request', (request) => {
      if (request.url().includes(COINGECKO_API)) apiRequests.push(request.url())
    })
    page.on('response', (response) => {
      if (response.request().resourceType() === 'script') {
        scripts.push(response.text().catch(() => ''))
      }
    })

    await page.goto(path)
    await page.waitForLoadState('networkidle')

    expect(apiRequests).toEqual([])

    const bundle = await Promise.all(scripts)
    expect(bundle.length).toBeGreaterThan(0)
    expect(bundle.filter((source) => source.includes(COINGECKO_API))).toEqual([])
  })
}

// Fetched without a browser: if the coins are in the HTML, the server rendered
// them. Suspense streams them into the same response after the shell.
test('/crypto ships the market table in the server-rendered HTML', async ({
  request,
}) => {
  const response = await request.get('/crypto')
  expect(response.ok()).toBe(true)

  const html = await response.text()
  expect(html).toContain('Le nostre criptovalute')
  expect(html).toContain('Bitcoin')
})

test('/crypto/[id] renders three charts, each with its own gradient fill', async ({
  page,
}) => {
  await page.goto('/crypto/bitcoin')

  await expect(
    page.getByRole('heading', { level: 1, name: /bitcoin/i })
  ).toBeVisible()

  const charts = page.getByRole('img', { name: /^Grafico .* bitcoin/ })
  await expect(charts).toHaveCount(3)

  // Before useId(), two charts on one page declared the same gradient id and
  // the second silently painted with the first one's. Each chart must declare
  // one gradient, and fill its series from that gradient and no other.
  for (const chart of await charts.all()) {
    await expect(chart.locator('linearGradient')).toHaveCount(1)
    // Recharts draws the series only once its entry animation has run.
    await expect(chart.locator('[fill^="url(#"]').first()).toBeAttached()
  }

  const gradients = await charts.evaluateAll((nodes) =>
    nodes.map((chart) => {
      const id = chart.querySelector('linearGradient')!.id
      const fills = [...chart.querySelectorAll('[fill^="url(#"]')].map((node) =>
        node.getAttribute('fill')
      )
      return { id, fills }
    })
  )

  expect(new Set(gradients.map(({ id }) => id)).size).toBe(3)
  for (const { id, fills } of gradients) {
    expect(fills.length).toBeGreaterThan(0)
    expect(new Set(fills)).toEqual(new Set([`url(#${id})`]))
  }
})

// A soft 404 by design (see crypto/[id]/not-found.tsx): the shell has already
// streamed with a 200 by the time CoinGecko says the coin does not exist, so
// what matters is the page and the `noindex`, not the status code.
test('an unknown coin shows the not-found page and is kept out of indexes', async ({
  page,
}) => {
  await page.goto('/crypto/not-a-real-coin-e2e')

  await expect(
    page.getByRole('heading', { level: 1, name: 'Criptovaluta non trovata' })
  ).toBeVisible()
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
    'content',
    /noindex/
  )
})
