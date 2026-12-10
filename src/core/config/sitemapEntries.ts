import type { MetadataRoute } from 'next'

/**
 * Public, indexable routes. `/dashboard` and `/auth/*` are deliberately
 * absent: they are per-user or transactional pages, and get `noindex`.
 */
export const INDEXABLE_STATIC_PATHS = ['/', '/crypto'] as const

/**
 * Resolves an app path against the site URL, keeping any base path in it.
 *
 * `new URL('/crypto', 'https://example.com/app/')` drops `/app`, because a
 * leading slash means "from the root". `metadataBase` treats such paths as
 * relative instead, so this does the same for files it does not reach
 * (sitemap.xml, robots.txt).
 */
export function absoluteUrl(path: string, origin: URL): string {
  const base = origin.href.endsWith('/') ? origin.href : `${origin.href}/`
  return new URL(path.replace(/^\/+/, ''), base).toString()
}

/**
 * Sitemap entries for the static routes plus one page per coin.
 *
 * Pure, so it can be unit-tested; `app/sitemap.ts` does the fetching. URLs
 * must be absolute here: `metadataBase` applies to `<head>` metadata, not to
 * sitemap.xml, so each path is resolved against the site origin explicitly.
 *
 * No `lastModified`: the app has no honest value for it (prices change every
 * minute, the pages themselves rarely), and a timestamp regenerated on every
 * build tells crawlers nothing.
 */
export function buildSitemapEntries(
  origin: URL,
  coinIds: readonly string[]
): MetadataRoute.Sitemap {
  const url = (path: string) => absoluteUrl(path, origin)

  const staticEntries = INDEXABLE_STATIC_PATHS.map((path) => ({
    url: url(path),
    changeFrequency: 'daily' as const,
    priority: path === '/' ? 1 : 0.8,
  }))

  const coinEntries = [...new Set(coinIds)].map((id) => ({
    url: url(`/crypto/${encodeURIComponent(id)}`),
    changeFrequency: 'daily' as const,
    priority: 0.6,
  }))

  return [...staticEntries, ...coinEntries]
}
