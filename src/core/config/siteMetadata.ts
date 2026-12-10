import 'server-only'

import type { Metadata } from 'next'

import { env } from '@/core/config/envParser'

export const SITE_NAME = 'NexCoin'

export const SITE_DESCRIPTION =
  'NexCoin - la dashboard più efficente per gestire le tue crypto'

/** The root layout's `title.template`. `%s` is the route's own title. */
export const TITLE_TEMPLATE = `%s | ${SITE_NAME}`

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

/** Same reason as `baseOpenGraph`: a route's `twitter` replaces the root's. */
export const baseTwitter = {
  card: 'summary_large_image',
} satisfies NonNullable<Metadata['twitter']>

interface PageMetadataInput {
  /** The route's own name. Omit on `/` to keep the bare site name. */
  title?: string
  description: string
  /** Path of the route, relative to `metadataBase`. Becomes og:url. */
  path: `/${string}`
}

/**
 * Metadata for a route segment, with a per-route og:url.
 *
 * `title.template` only applies to `<title>`. The Open Graph and Twitter
 * titles are separate fields that a route would otherwise inherit verbatim
 * from the root (plain "NexCoin" on every share card), so the template is
 * applied to them here.
 */
export function pageMetadata({
  title,
  description,
  path,
}: PageMetadataInput): Metadata {
  const fullTitle = title ? TITLE_TEMPLATE.replace('%s', title) : SITE_NAME

  return {
    ...(title && { title }),
    description,
    openGraph: {
      ...baseOpenGraph,
      title: fullTitle,
      description,
      url: path,
    },
    twitter: {
      ...baseTwitter,
      title: fullTitle,
      description,
    },
  }
}
