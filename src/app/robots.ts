import type { MetadataRoute } from 'next'

import { absoluteUrl } from '@/core/config/sitemapEntries'
import { SITE_URL } from '@/core/config/siteMetadata'

/**
 * Only `/api/` is disallowed.
 *
 * `/dashboard` and `/auth/*` are kept out of search results with a `noindex`
 * meta tag instead, and that only works if crawlers may fetch the page: a
 * `Disallow` here would stop them ever reading the tag, and a disallowed URL
 * that is linked from elsewhere can still be indexed, without content.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: '/api/',
    },
    sitemap: absoluteUrl('/sitemap.xml', SITE_URL),
  }
}
