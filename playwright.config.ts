import { defineConfig, devices } from '@playwright/test'

// Not 3000: with `reuseExistingServer`, a `npm run dev` already open on 3000
// would be picked up silently, and it talks to the dev database. The E2E
// server only ever runs here, against its own schema.
const PORT = 3100
const baseURL = `http://localhost:${PORT}`
// e2e/coingecko-mock.mjs: fixed market data instead of the rate-limited API.
const MOCK_PORT = 3101

// Playwright does not load .env; Node can, without a dependency. CI has no
// .env and sets the variables directly.
try {
  process.loadEnvFile()
} catch {
  // no .env
}

/**
 * The server under test writes users, sessions and watchlist rows, so it gets
 * an `e2e` schema in TEST_DATABASE_URL (the database the integration suite
 * already creates schemas in), never DATABASE_URL's `public`. Tests sign up
 * with a fresh email every time, so leftover rows from earlier runs are
 * harmless and the schema is kept between runs.
 */
function e2eDatabaseUrl(): string {
  const base = process.env.TEST_DATABASE_URL
  if (!base) {
    throw new Error(
      'TEST_DATABASE_URL is not set. The E2E server runs against its `e2e` ' +
        'schema in that database (see .env.example).'
    )
  }
  const url = new URL(base)
  url.searchParams.set('schema', 'e2e')
  return url.toString()
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['list']] : 'html',
  // The dev server compiles each route on its first request.
  timeout: 60_000,
  expect: { timeout: 15_000 },

  use: {
    baseURL,
    trace: 'on-first-retry',
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  // E2E covers what Vitest cannot: async Server Components, streaming,
  // proxy.ts redirects, and the full auth flow.
  webServer: [
    // Listed first so it is up before the app builds or serves anything.
    {
      command: `node e2e/coingecko-mock.mjs ${MOCK_PORT}`,
      url: `http://localhost:${MOCK_PORT}/`,
      reuseExistingServer: !process.env.CI,
      name: 'CoinGecko mock',
    },
    {
      // Migrating first, in the same command, guarantees the schema exists
      // before the server answers its first request. `migrate deploy` is a
      // no-op once the schema is current.
      //
      // CI builds again rather than serving the earlier Build step's output:
      // that build could prerender real CoinGecko data into the static shell,
      // and this one must see only the mock.
      command: `npx prisma migrate deploy && ${
        process.env.CI ? 'npm run build && npm run start' : 'npm run dev'
      } -- --port ${PORT}`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
      name: 'Next',
      env: {
        DATABASE_URL: e2eDatabaseUrl(),
        // Empty counts as unset in prisma.config.ts, so the CLI migrates the
        // schema above, not a direct URL from .env.
        DATABASE_URL_UNPOOLED: '',
        // Better Auth checks the Origin of every POST against this.
        BETTER_AUTH_URL: baseURL,
        COINGECKO_API_URL: `http://localhost:${MOCK_PORT}/api/v3`,
      },
    },
  ],
})
