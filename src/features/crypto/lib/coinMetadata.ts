import type { CryptoMarket } from '../types'

export interface CoinMetadataText {
  title: string
  description: string
}

/**
 * "binance-coin" → "Binance Coin". Only for coins outside the cached top
 * list, whose real name we do not have without an extra request.
 */
function humanizeId(id: string): string {
  return id
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

/**
 * Title and description for a coin page, from the cached market list.
 *
 * Pure on purpose: `generateMetadata` does the fetching, this does the
 * wording, so the wording can be unit-tested without a `'use cache'` module.
 */
export function describeCoin(
  id: string,
  markets: readonly CryptoMarket[],
  days: number
): CoinMetadataText {
  const coin = markets.find((market) => market.id === id)
  const label = coin
    ? `${coin.name} (${coin.symbol.toUpperCase()})`
    : humanizeId(id)

  return {
    title: label,
    description: `Andamento di prezzo, capitalizzazione di mercato e volume di ${label} negli ultimi ${days} giorni.`,
  }
}
