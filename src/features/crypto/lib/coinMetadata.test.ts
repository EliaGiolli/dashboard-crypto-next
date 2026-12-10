import { describe, expect, it } from 'vitest'

import type { CryptoMarket } from '../types'
import { describeCoin } from './coinMetadata'

const bitcoin: CryptoMarket = {
  id: 'bitcoin',
  symbol: 'btc',
  name: 'Bitcoin',
  current_price: 1,
  market_cap: 1,
  total_volume: 1,
  price_change_percentage_24h: null,
  image: 'https://coin-images.coingecko.com/btc.png',
}

describe('describeCoin', () => {
  it('uses the real name and upper-cased symbol for a coin in the list', () => {
    expect(describeCoin('bitcoin', [bitcoin], 7)).toEqual({
      title: 'Bitcoin (BTC)',
      description:
        'Andamento di prezzo, capitalizzazione di mercato e volume di Bitcoin (BTC) negli ultimi 7 giorni.',
    })
  })

  it('humanizes the id for a coin outside the cached top list', () => {
    expect(describeCoin('binance-coin', [bitcoin], 7).title).toBe('Binance Coin')
  })

  it('still produces a title when the market list is empty (CoinGecko down)', () => {
    expect(describeCoin('solana', [], 7).title).toBe('Solana')
  })

  it('states the period the charts actually cover', () => {
    expect(describeCoin('bitcoin', [bitcoin], 30).description).toContain(
      'ultimi 30 giorni'
    )
  })
})
