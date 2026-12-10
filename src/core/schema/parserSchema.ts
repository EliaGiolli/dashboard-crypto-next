import { z } from 'zod'

/**
 * Shape of every environment variable the app requires.
 *
 * Nothing here is NEXT_PUBLIC_: all of it is server-side only, which is why
 * `envParser.ts` is marked `server-only`. If a value ever genuinely needs to
 * reach the browser, give it a NEXT_PUBLIC_ prefix and a separate schema —
 * do not loosen this one.
 */
export const DEFAULT_COINGECKO_API_URL = 'https://api.coingecko.com/api/v3'

/**
 * A PostgreSQL connection string. Prisma accepts both schemes. Checked by
 * prefix because a leftover SQLite `file:./dev.db` from before Phase 7 would
 * otherwise pass a plain non-empty check and only fail on the first query,
 * with a Prisma error that does not name the variable.
 */
const postgresUrl = (name: string) =>
  z
    .string()
    .min(1, `${name} is required`)
    .regex(
      /^postgres(ql)?:\/\//,
      `${name} must be a postgres:// or postgresql:// URL (SQLite is no longer supported)`
    )

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),

  /**
   * Prisma's runtime connection. On Vercel, Neon's integration sets it to the
   * pooled URL; locally, e.g. postgresql://user:pass@localhost:5432/nexcoin-db
   */
  DATABASE_URL: postgresUrl('DATABASE_URL'),

  /**
   * Neon's direct (non-pooled) URL. Only the Prisma CLI uses it, to run
   * migrations (see prisma.config.ts); validated here so a malformed value is
   * caught too. Unset locally, where there is no pooler. An empty value
   * counts as unset, as it does in prisma.config.ts.
   */
  DATABASE_URL_UNPOOLED: z.preprocess(
    (value) => (value === '' ? undefined : value),
    postgresUrl('DATABASE_URL_UNPOOLED').optional()
  ),

  /**
   * CoinGecko REST base URL, without a trailing slash. Defaults to the public
   * API: it is not a secret, and requiring it only made a deploy fail for a
   * value every environment sets identically.
   */
  COINGECKO_API_URL: z
    .url('COINGECKO_API_URL must be a valid URL')
    .default(DEFAULT_COINGECKO_API_URL)
    .refine((v) => !v.endsWith('/'), {
      message: 'COINGECKO_API_URL must not end with a trailing slash',
    }),

  /** Better Auth signing secret. The library requires >= 32 characters. */
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),

  /** Base URL Better Auth issues callbacks against. */
  BETTER_AUTH_URL: z.url('BETTER_AUTH_URL must be a valid URL'),
})

export type Env = z.infer<typeof envSchema>

type RawEnv = Record<string, string | undefined>

/**
 * The deployment's own URL, from the variables Vercel sets on every build
 * and function (system environment variables, no configuration needed).
 *
 * Production uses the stable project domain; a preview uses its branch URL
 * (stable across pushes to that branch), else its per-deployment URL. This
 * is the same order Next uses for its own `metadataBase` fallback. Returns
 * `undefined` off Vercel, so local and CI runs still have to be explicit.
 */
export function vercelDeploymentUrl(raw: RawEnv): string | undefined {
  const host =
    raw.VERCEL_ENV === 'production'
      ? raw.VERCEL_PROJECT_PRODUCTION_URL
      : raw.VERCEL_BRANCH_URL || raw.VERCEL_URL

  return host ? `https://${host}` : undefined
}

/** Set by `next build` before it collects page data (`PHASE_PRODUCTION_BUILD`). */
const NEXT_BUILD_PHASE = 'phase-production-build'

/**
 * Stand-ins used only while `next build` runs, when nothing reads them:
 * prerendering touches neither the database (every per-user read is behind
 * `<Suspense>` at request time) nor session signing.
 *
 * They are never used at runtime. `NEXT_PHASE` is unset when the server or a
 * Vercel function starts, so a deployment missing the real values still
 * fails fast with the full list of problems, instead of signing sessions
 * with a secret anyone can read here.
 */
export const BUILD_PLACEHOLDERS = {
  // Must still pass `postgresUrl`. Nothing connects to it: Prisma Client
  // only opens a connection on the first query.
  DATABASE_URL: 'postgresql://build:placeholder@localhost:5432/build-placeholder',
  BETTER_AUTH_SECRET: 'build-placeholder-never-used-at-runtime-0000',
} as const

export function isNextBuild(raw: RawEnv): boolean {
  return raw.NEXT_PHASE === NEXT_BUILD_PHASE
}

/**
 * What `envSchema` is parsed against: the raw environment, plus
 *
 * - `BETTER_AUTH_URL` from the Vercel deployment URL when not set explicitly.
 *   An explicit value always wins (a custom domain, say). Without this every
 *   Vercel environment needed it hand-set, and previews, whose URL changes,
 *   could not have a correct one at all.
 * - during `next build` only, placeholders for the two secrets, so a build
 *   does not depend on runtime credentials. See `BUILD_PLACEHOLDERS`.
 *
 * Explicit values are never overridden.
 */
export function withPlatformDefaults(raw: RawEnv): RawEnv {
  const resolved: RawEnv = { ...raw }

  if (!resolved.BETTER_AUTH_URL) {
    const deploymentUrl = vercelDeploymentUrl(raw)
    if (deploymentUrl) resolved.BETTER_AUTH_URL = deploymentUrl
  }

  if (isNextBuild(raw)) {
    for (const [key, placeholder] of Object.entries(BUILD_PLACEHOLDERS)) {
      if (!resolved[key]) resolved[key] = placeholder
    }
  }

  return resolved
}
