import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

// The real barrel pulls in the watchlist query and Server Function (Prisma,
// Better Auth, env validation). Only the table markup is under test here.
vi.mock('@/features/watchlist', () => ({
  FavoriteButton: () => null,
  FavoriteSignInLink: () => null,
}))

import type { CryptoMarket } from '../types'
import TableCryptoData from './TableCryptoData'

const bitcoin: CryptoMarket = {
  id: 'bitcoin',
  symbol: 'btc',
  name: 'Bitcoin',
  current_price: 1,
  market_cap: 1,
  total_volume: 1,
  price_change_percentage_24h: 1,
  image: 'https://coin-images.coingecko.com/btc.png',
}

describe('TableCryptoData', () => {
  it('gives the table an accessible name from its caption', () => {
    render(<TableCryptoData markets={[bitcoin]} currency="usd" watchlist={null} />)

    expect(
      screen.getByRole('table', { name: /prime 1 criptovalute per capitalizzazione/i })
    ).toBeInTheDocument()
  })

  it('states the currency the figures are in', () => {
    render(<TableCryptoData markets={[bitcoin]} currency="eur" watchlist={null} />)

    expect(screen.getByRole('table', { name: /in euro \(EUR\)/ })).toBeInTheDocument()
  })
})
