// A stand-in for the two CoinGecko endpoints the app calls, for the E2E
// server only (see playwright.config.ts).
//
// Why not the real API: every E2E run starts a fresh Next server with an empty
// `'use cache'`, so a run fires a burst of requests at CoinGecko's free tier,
// which answers 429 and the page under test shows its error boundary instead.
// The app code is unchanged — it still fetches on the server, from whatever
// COINGECKO_API_URL says — only the data is fixed.
//
// Plain Node, no dependencies: `node e2e/coingecko-mock.mjs [port]`.

import { createServer } from 'node:http'

const PORT = Number(process.argv[2] ?? 3101)
const PREFIX = '/api/v3'

// Real image URLs: next.config.ts only allows coin-images.coingecko.com.
// The images are not under test; if one fails to load, nothing asserts on it.
const IMAGE = 'https://coin-images.coingecko.com/coins/images/1/large/bitcoin.png'

/** [id, name, symbol, price, 24h change] — top 10 by market cap, descending. */
const COINS = [
  ['bitcoin', 'Bitcoin', 'btc', 97_000, 1.25],
  ['ethereum', 'Ethereum', 'eth', 3_600, -0.8],
  ['tether', 'Tether', 'usdt', 1, 0.01],
  ['ripple', 'XRP', 'xrp', 2.3, 3.4],
  ['binancecoin', 'BNB', 'bnb', 690, -1.1],
  ['solana', 'Solana', 'sol', 210, 4.2],
  ['usd-coin', 'USDC', 'usdc', 1, 0],
  ['dogecoin', 'Dogecoin', 'doge', 0.38, -2.6],
  ['cardano', 'Cardano', 'ada', 1.05, 0.9],
  // CoinGecko returns null for a coin with no 24h history. It once crashed
  // the whole /crypto table (Phase 4), so the fixture keeps one.
  ['new-listing', 'New Listing', 'new', 0.002, null],
]

/** Euro prices are the dollar ones scaled; only the symbol matters to tests. */
const RATE = { usd: 1, eur: 0.92 }

function markets(currency, limit) {
  const rate = RATE[currency] ?? 1
  return COINS.slice(0, limit).map(([id, name, symbol, price, change], i) => {
    const current = price * rate
    return {
      id,
      symbol,
      name,
      image: IMAGE,
      current_price: current,
      market_cap: Math.round(current * 1e9 * (10 - i)),
      total_volume: Math.round(current * 1e7 * (10 - i)),
      price_change_percentage_24h: change,
    }
  })
}

const DAY = 24 * 60 * 60 * 1000
// A fixed end date keeps chart labels identical from run to run.
const END = Date.UTC(2026, 11, 1)

function marketChart(price, currency, days) {
  const rate = RATE[currency] ?? 1
  const points = Array.from({ length: days + 1 }, (_, i) => {
    const t = END - (days - i) * DAY
    // A gentle, deterministic wave so min, max and change are all distinct.
    const value = price * rate * (1 + 0.03 * Math.sin(i))
    return [t, value]
  })
  return {
    prices: points,
    market_caps: points.map(([t, v]) => [t, v * 1e9]),
    total_volumes: points.map(([t, v]) => [t, v * 1e7]),
  }
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`)
  const currency = url.searchParams.get('vs_currency') ?? 'usd'

  // Playwright's readiness probe.
  if (url.pathname === '/') return send(res, 200, { ok: true })

  if (url.pathname === `${PREFIX}/coins/markets`) {
    const limit = Number(url.searchParams.get('per_page') ?? 100)
    return send(res, 200, markets(currency, limit))
  }

  const chart = url.pathname.match(/^\/api\/v3\/coins\/([^/]+)\/market_chart$/)
  if (chart) {
    const coin = COINS.find(([id]) => id === decodeURIComponent(chart[1]))
    if (!coin) return send(res, 404, { error: 'coin not found' })
    const days = Number(url.searchParams.get('days') ?? 7)
    return send(res, 200, marketChart(coin[3], currency, days))
  }

  send(res, 404, { error: `not mocked: ${url.pathname}` })
})

server.listen(PORT, () => {
  console.log(`CoinGecko mock listening on http://localhost:${PORT}${PREFIX}`)
})
