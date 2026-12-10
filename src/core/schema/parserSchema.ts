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

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),

  /** Prisma connection string, e.g. file:./dev.db */
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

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

/**
 * What `envSchema` is parsed against: the raw environment, with
 * `BETTER_AUTH_URL` filled in from the Vercel deployment URL when it is not
 * set explicitly. An explicit value always wins (a custom domain, say).
 *
 * Without this, every Vercel deployment needed BETTER_AUTH_URL hand-set per
 * environment, and preview deployments, whose URL changes, could not have a
 * correct one at all.
 */
export function withPlatformDefaults(raw: RawEnv): RawEnv {
  if (raw.BETTER_AUTH_URL) return raw

  const deploymentUrl = vercelDeploymentUrl(raw)
  return deploymentUrl ? { ...raw, BETTER_AUTH_URL: deploymentUrl } : raw
}
