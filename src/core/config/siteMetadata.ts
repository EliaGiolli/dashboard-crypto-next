import 'server-only'

import type { Metadata } from 'next'

import { env } from '@/core/config/envParser'

export const SITE_NAME = 'NexCoin'

export const SITE_DESCRIPTION =
  'NexCoin - la dashboard più efficente per gestire le tue crypto'

/**
 * The public origin every relative metadata URL (OG images, canonical,
 * sitemap entries) resolves against.
 *
 * It reuses BETTER_AUTH_URL rather than adding a second variable: Better Auth
 * already requires it to be the app's own public origin, and two variables
 * that must always hold the same value would eventually drift apart.
 */
export const SITE_URL = new URL(env.BETTER_AUTH_URL)

/**
 * Open Graph fields every route should keep.
 *
 * Next merges metadata shallowly: a route that sets its own `openGraph`
 * replaces the root layout's object wholesale, dropping siteName and locale.
 * Spread this into any route-level `openGraph` so those survive.
 */
export const baseOpenGraph = {
  siteName: SITE_NAME,
  locale: 'it_IT',
  type: 'website',
} satisfies NonNullable<Metadata['openGraph']>
