import Image from 'next/image'

import { FavoriteButton, FavoriteSignInLink } from '@/features/watchlist'
import { formatCurrency, formatPercent, type Currency } from '@/shared/utils'

import type { CryptoMarket } from '../types'

interface TableCryptoDataProps {
  markets: CryptoMarket[]
  currency: Currency
  /**
   * The signed-in user's favorite coin ids, or `null` when signed out — which
   * renders a sign-in link in place of each star.
   */
  watchlist: string[] | null
}

const CURRENCY_NAMES: Record<Currency, string> = {
  usd: 'dollari statunitensi (USD)',
  eur: 'euro (EUR)',
}

/** The 24h change, coloured and arrowed; a plain dash when CoinGecko has none. */
function PriceChange({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="text-slate-400">{formatPercent(value)}</span>
  }

  const isUp = value >= 0

  return (
    <span className={isUp ? 'text-green-400' : 'text-red-400'}>
      <span aria-hidden="true">{isUp ? '▲ ' : '▼ '}</span>
      {formatPercent(value)}
    </span>
  )
}

/**
 * A server component. It used to be a client component that took
 * `{ data, error, isLoading }` and branched on the last two; the page now
 * hands it a plain array, and `loading.tsx` plus `error.tsx` cover the
 * states it used to render itself.
 *
 * `FavoriteButton` stays a client island inside it — a server component
 * rendering a client component is the direction that works.
 */
export default function TableCryptoData({
  markets,
  currency,
  watchlist,
}: TableCryptoDataProps) {
  const favorites = new Set(watchlist)

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-700 shadow-md">
      <h2 className="text-xl md:text-2xl text-violet-400 p-5 bg-slate-700 text-center py-4">
        Top {markets.length} Criptovalute per Market Cap
      </h2>
      <table className="min-w-full border-collapse text-sm md:text-base">
        {/*
          The table's own accessible name, announced when a screen reader
          enters it or lists the page's tables. Visually hidden because the
          <h2> above already says it on screen; it adds what the heading does
          not: what the columns hold, and in which currency.
        */}
        <caption className="sr-only">
          Le prime {markets.length} criptovalute per capitalizzazione di
          mercato: prezzo, capitalizzazione, volume totale e variazione di
          prezzo nelle ultime 24 ore, in {CURRENCY_NAMES[currency]}.
        </caption>
        <thead className="bg-slate-700 text-slate-100">
          <tr>
            <th scope="col" className="px-4 py-3 text-left text-violet-300 font-semibold uppercase tracking-wider">
              Criptovaluta
            </th>
            <th scope="col" className="px-4 py-3 text-right text-violet-300 font-semibold uppercase tracking-wider">
              Prezzo corrente
            </th>
            <th scope="col" className="px-4 py-3 text-right text-violet-300 font-semibold uppercase tracking-wider">
              Valore di mercato
            </th>
            {/* Hidden at the same breakpoint as its cells. The header row used
                to render 6 columns against 5 body cells on mobile. */}
            <th scope="col" className="px-4 py-3 hidden md:table-cell text-right text-violet-300 font-semibold uppercase tracking-wider">
              Volume totale
            </th>
            <th scope="col" className="px-4 py-3 text-right text-violet-300 font-semibold uppercase tracking-wider">
              Cambio di prezzo
            </th>
            <th scope="col" className="px-4 py-3 text-center text-violet-300 font-semibold uppercase tracking-wider">
              Preferiti
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-700 text-slate-200">
          {markets.map((item, i) => (
            // Opaque hover: the old `hover:bg-slate-700/50` let the light page
            // background through, and a hovered row's text fell to 4.03:1
            // (2.79:1 for the green change). Found by the axe suite.
            <tr
              key={item.id}
              className={`transition-colors ${i % 2 === 0 ? 'bg-slate-800' : 'bg-slate-900'} hover:bg-slate-700`}
            >
              <th scope="row" className="px-4 py-2 font-semibold text-slate-100 text-left">
                <span className="flex items-center gap-3">
                  <Image
                    src={item.image}
                    alt=""
                    width={24}
                    height={24}
                    className="rounded-full object-contain"
                  />
                  {item.name}
                </span>
              </th>
              {/* Formatted in the currency the data was actually requested
                  in. Every money column used to print a hardcoded "€" while
                  the API returned USD. */}
              <td className="px-4 py-2 text-right">
                {formatCurrency(item.current_price, currency)}
              </td>
              <td className="px-4 py-2 text-right">
                {formatCurrency(item.market_cap, currency)}
              </td>
              <td className="px-4 py-2 hidden md:table-cell text-right">
                {formatCurrency(item.total_volume, currency)}
              </td>
              <td className="px-4 py-2 text-right">
                <PriceChange value={item.price_change_percentage_24h} />
              </td>
              <td className="px-4 py-2 text-center">
                {watchlist === null ? (
                  <FavoriteSignInLink coinName={item.name} />
                ) : (
                  <FavoriteButton
                    coinId={item.id}
                    coinName={item.name}
                    isFavorite={favorites.has(item.id)}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
