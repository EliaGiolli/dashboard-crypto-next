import type { MetadataRoute } from 'next'
import { cacheLife } from 'next/cache'

import { buildSitemapEntries } from '@/core/config/sitemapEntries'
import { SITE_URL } from '@/core/config/siteMetadata'
import { getMarkets } from '@/features/crypto'

/**
 * Lists `/`, `/crypto` and one page per top coin.
 *
 * The coins come from `getMarkets()` with its defaults: the same cached entry
 * the `/crypto` sidebar reads, so serving the sitemap adds no CoinGecko
 * request of its own.
 *
 * `'use cache'` + `cacheLife('hours')` on the whole function keeps it
 * regenerating. Without it, a build that hit a CoinGecko outage would bake a
 * coin-less sitemap into a static file until the next deploy; with it, that
 * fallback is replaced within the hour.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache'
  cacheLife('hours')

  // The sitemap should never fail outright: if CoinGecko is unreachable,
  // still publish the static routes.
  const markets = await getMarkets().catch(() => [])

  return buildSitemapEntries(
    SITE_URL,
    markets.map((market) => market.id)
  )
}
