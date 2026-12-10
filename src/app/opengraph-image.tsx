import { ImageResponse } from 'next/og'

import {
  DEFAULT_OG_IMAGE_ALT,
  OG_IMAGE_SIZE,
  SITE_DESCRIPTION,
  SITE_NAME,
} from '@/core/config/siteMetadata'
import { OgCard } from '@/shared/ui/OgCard'

/**
 * Site-wide share image. As a file-convention route at the app root it is
 * attached as og:image and twitter:image to routes without a closer one
 * (only `/crypto/[id]` has one). Routes that set their own `openGraph` get it
 * back through `baseOpenGraph` / `baseTwitter` in `siteMetadata.ts`.
 *
 * It reads nothing at request time, so it is generated once at build.
 */
export const alt = DEFAULT_OG_IMAGE_ALT
export const size = OG_IMAGE_SIZE
export const contentType = 'image/png'

export default function Image() {
  return new ImageResponse(
    <OgCard title={SITE_NAME} subtitle={SITE_DESCRIPTION} />,
    size
  )
}
