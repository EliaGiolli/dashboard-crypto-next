import { ImageResponse } from 'next/og'

import { OG_IMAGE_SIZE } from '@/core/config/siteMetadata'

import { DEFAULT_DAYS, describeCoin, getMarkets } from '@/features/crypto'
import { coinIdSchema } from '@/features/watchlist'
import { OgCard } from '@/shared/ui/OgCard'

/**
 * Per-coin share image: logo, name and symbol.
 *
 * Deliberately **no price**. Platforms cache share images for days, so a
 * price on the card would be stale almost as soon as it was posted, while
 * the page itself updates every minute.
 *
 * Data comes from `getMarkets()` with its defaults, the cache entry the
 * `/crypto` sidebar already reads, so no extra CoinGecko request. Coins
 * outside that list get their humanized id and no logo.
 */
export const alt = 'Scheda della criptovaluta su NexCoin'
export const size = OG_IMAGE_SIZE
export const contentType = 'image/png'

const SUPPORTED_LOGO_TYPES = ['image/png', 'image/jpeg']

/**
 * Inlines the logo as a data: URL. Handing Satori the remote URL would let a
 * slow or failing image host fail the whole card; here a failed logo just
 * means a card without one.
 */
async function loadLogo(url: string): Promise<string | undefined> {
  try {
    const response = await fetch(url)
    const type = response.headers.get('content-type')?.split(';')[0]
    if (!response.ok || !type || !SUPPORTED_LOGO_TYPES.includes(type)) {
      return undefined
    }
    const bytes = Buffer.from(await response.arrayBuffer())
    return `data:${type};base64,${bytes.toString('base64')}`
  } catch {
    return undefined
  }
}

/**
 * Next 16: `params` is a Promise here too (as in pages), and must be
 * awaited. A Next 15 snippet reading `params.id` directly would render
 * "undefined" on the card.
 */
export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const subtitle = `Prezzo, capitalizzazione di mercato e volume negli ultimi ${DEFAULT_DAYS} giorni`

  if (!coinIdSchema.safeParse(id).success) {
    return new ImageResponse(
      <OgCard title="Criptovaluta non trovata" subtitle={subtitle} />,
      size
    )
  }

  const markets = await getMarkets().catch(() => [])
  const coin = markets.find((market) => market.id === id)
  const { title } = describeCoin(id, markets, DEFAULT_DAYS)
  const logo = coin ? await loadLogo(coin.image) : undefined

  return new ImageResponse(
    <OgCard title={title} subtitle={subtitle} logo={logo} />,
    size
  )
}
