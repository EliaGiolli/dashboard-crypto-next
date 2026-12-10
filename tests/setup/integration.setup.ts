import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll } from 'vitest'

// Integration tests run against a throwaway Postgres *schema*, never against
// the dev database's `public` schema. Every test file gets its own
// `test_<random>` schema: this setup file runs once per file, files run one at
// a time (`fileParallelism: false`), and the schema is dropped afterwards.

// Vitest does not load .env into process.env. Node can, without a dependency.
// CI has no .env and sets the variables directly, so a missing file is fine.
try {
  process.loadEnvFile()
} catch {
  // no .env
}

const BASE_URL = process.env.TEST_DATABASE_URL
if (!BASE_URL) {
  // Never fall back to DATABASE_URL: that is the dev database.
  throw new Error(
    'TEST_DATABASE_URL is not set. Point it at a Postgres database the tests may ' +
      'create and drop schemas in, e.g. ' +
      'postgresql://user:pass@localhost:5432/nexcoin-db (see .env.example).'
  )
}

const SCHEMA = `test_${randomUUID().replaceAll('-', '').slice(0, 8)}`

function withSchema(url: string, schema: string): string {
  const parsed = new URL(url)
  // `set`, not `append`: replaces a ?schema= already in TEST_DATABASE_URL.
  parsed.searchParams.set('schema', schema)
  return parsed.toString()
}

const TEST_SCHEMA_URL = withSchema(BASE_URL, SCHEMA)

process.env.DATABASE_URL = TEST_SCHEMA_URL
// Empty counts as unset in prisma.config.ts and the env schema, so the CLI
// falls through to DATABASE_URL above. Being *defined*, it also stops the
// dotenv call in prisma.config.ts from filling in a real direct URL from .env.
process.env.DATABASE_URL_UNPOOLED = ''
process.env.BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET ?? 'test-secret-at-least-32-characters-long!!'
process.env.BETTER_AUTH_URL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'
process.env.COINGECKO_API_URL =
  process.env.COINGECKO_API_URL ?? 'https://api.coingecko.com/api/v3'

// src/core/lib/prisma.ts caches its client on `global` outside production. A
// client left over from a previous file would point at a schema that has
// already been dropped, so make sure this file's import builds a fresh one.
delete (globalThis as { prisma?: unknown }).prisma

beforeAll(() => {
  // `migrate deploy`, not `db push`: in Prisma 6.19 `db push` does not apply
  // the `datasource.url` override from prisma.config.ts. Applying the
  // committed migrations also asserts they actually produce the current
  // schema. Prisma creates the schema named in the URL if it does not exist.
  // execSync with one command string, not execFileSync + shell:true: the
  // latter emits a DEP0190 deprecation warning on every run because an args
  // array is concatenated rather than escaped.
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: TEST_SCHEMA_URL, DATABASE_URL_UNPOOLED: '' },
    stdio: 'inherit',
  })
})

afterAll(async () => {
  // The test file's own afterAll has already disconnected its client; a held
  // connection would make DROP SCHEMA wait. This client sits on the base URL,
  // outside the schema it drops.
  if (!/^test_[a-f0-9]{8}$/.test(SCHEMA)) {
    throw new Error(`Refusing to drop unexpected schema "${SCHEMA}"`)
  }

  const { PrismaClient } = await import('@/core/generated/client')
  const admin = new PrismaClient({ datasourceUrl: BASE_URL })
  try {
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`)
  } finally {
    await admin.$disconnect()
  }
})
