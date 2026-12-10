import { formatCurrency, formatPercent, type Currency } from '@/shared/utils'

import {
  summarizeSeries,
  toMarketCapSeries,
  toPriceSeries,
  toVolumeSeries,
  type SeriesPoint,
} from '../../lib/chart-data'
import type { MarketChartData } from '../../types'
import { ChartCard } from './ChartCard'
import { SeriesAreaChart, SeriesBarChart } from './SeriesChart'

interface CoinChartProps {
  /** Already fetched by the page, so all three charts share one response. */
  data: MarketChartData
  coinId: string
  currency: Currency
  days: number
}

/**
 * The text alternative for a history chart: what the line shows, as five
 * rows. See `summarizeSeries` for why this is not a row per data point.
 */
function summaryData(
  points: SeriesPoint[],
  currency: Currency,
  caption: string
) {
  const summary = summarizeSeries(points)
  const money = (value: number) => formatCurrency(value, currency)

  return {
    caption,
    headers: ['Dato', 'Valore'] as [string, string],
    rows: summary
      ? [
          { label: `Inizio periodo (${summary.first.x})`, value: money(summary.first.y) },
          { label: `Fine periodo (${summary.last.x})`, value: money(summary.last.y) },
          { label: `Minimo (${summary.min.x})`, value: money(summary.min.y) },
          { label: `Massimo (${summary.max.x})`, value: money(summary.max.y) },
          { label: 'Variazione nel periodo', value: formatPercent(summary.changePercent) },
        ]
      : [],
  }
}

/**
 * The three per-coin history charts.
 *
 * Each used to call `useFetchSingleCrypto(id, days)` on its own — three
 * identical requests for one page — and each repeated the same
 * timestamp-to-label mapping in a `useMemo`. That mapping now lives in
 * `lib/chart-data.ts` where it can be tested.
 */

export function MarketCapSingleCrypto({
  data,
  coinId,
  currency,
  days,
}: CoinChartProps) {
  const series = toMarketCapSeries(data)

  return (
    <ChartCard
      title="Market Cap"
      subtitle={`Capitalizzazione di ${coinId} negli ultimi ${days} giorni`}
      data={summaryData(
        series,
        currency,
        `Riepilogo della capitalizzazione di ${coinId} negli ultimi ${days} giorni`
      )}
    >
      <SeriesAreaChart
        data={series}
        color="violet"
        currency={currency}
        yFormat="compact"
        ariaLabel={`Grafico della capitalizzazione di mercato di ${coinId} negli ultimi ${days} giorni`}
      />
    </ChartCard>
  )
}

export function PriceHistoryChart({
  data,
  coinId,
  currency,
  days,
}: CoinChartProps) {
  const series = toPriceSeries(data)

  return (
    <ChartCard
      title="Prezzo Storico"
      subtitle={`Prezzo giornaliero di ${coinId} negli ultimi ${days} giorni`}
      data={summaryData(
        series,
        currency,
        `Riepilogo del prezzo di ${coinId} negli ultimi ${days} giorni`
      )}
    >
      <SeriesAreaChart
        data={series}
        color="emerald"
        currency={currency}
        yFormat="price"
        ariaLabel={`Grafico del prezzo di ${coinId} negli ultimi ${days} giorni`}
      />
    </ChartCard>
  )
}

export function VolumeHistoryChart({
  data,
  coinId,
  currency,
  days,
}: CoinChartProps) {
  const series = toVolumeSeries(data)

  return (
    <ChartCard
      title="Volume Storico"
      subtitle={`Volume giornaliero di ${coinId} negli ultimi ${days} giorni`}
      data={summaryData(
        series,
        currency,
        `Riepilogo del volume di ${coinId} negli ultimi ${days} giorni`
      )}
    >
      <SeriesBarChart
        data={series}
        color="violet"
        currency={currency}
        yFormat="compact"
        ariaLabel={`Grafico del volume di ${coinId} negli ultimi ${days} giorni`}
      />
    </ChartCard>
  )
}
