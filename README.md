<div align="center">

# 🚀 NexCoin

**A cryptocurrency dashboard built on the Next.js 16 App Router.**

Live CoinGecko market data as interactive charts and tables, fetched and cached on the server, on a
feature-based architecture whose boundaries are enforced by the linter rather than by convention.

<br />

[![Next.js](https://img.shields.io/badge/Next.js-16.3-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18_·_Neon-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](#️-database)
[![Better Auth](https://img.shields.io/badge/Better_Auth-1.7-6366F1?style=for-the-badge)](https://better-auth.com)
[![Zod](https://img.shields.io/badge/Zod-4-3E67B1?style=for-the-badge&logo=zod&logoColor=white)](https://zod.dev)

[![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev)
[![Playwright](https://img.shields.io/badge/Playwright-1.63-2EAD33?style=for-the-badge&logo=playwright&logoColor=white)](https://playwright.dev)
[![CI](https://img.shields.io/github/actions/workflow/status/EliaGiolli/dashboard-crypto-next/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/EliaGiolli/dashboard-crypto-next/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](#-license)

</div>

> [!NOTE]
> **The refactor is complete: Phases 0–9 are done.** This README describes what is true on
> `main`. [ROADMAP.md](./ROADMAP.md) is kept as the record of every decision behind it, and the
> bugs found along the way.

---

## 📖 Table of Contents

- [📌 Status](#-status)
- [🧰 Tech Stack](#-tech-stack)
- [🏗️ Architecture](#️-architecture)
- [🔐 Authentication](#-authentication)
- [🔎 SEO & Accessibility](#-seo--accessibility)
- [⚡ Quick Start](#-quick-start)
- [🔑 Environment](#-environment)
- [🗄️ Database](#️-database)
- [▲ Deploying to Vercel](#-deploying-to-vercel)
- [📜 Scripts](#-scripts)
- [🧪 Testing](#-testing)
- [🗺️ Routes](#️-routes)
- [🐛 Known Issues](#-known-issues)
- [📄 License](#-license)

---

## 📌 Status

| | Area | Today | Planned |
|---|---|---|---|
| ✅ | Framework | Next.js 16.3.5, React 19.3, Turbopack, **Cache Components** | — |
| ✅ | Structure | `core/` · `features/` · `shared/`, boundaries lint-enforced | — |
| ✅ | Auth | **Better Auth** — signed sessions, `Session`/`Account` tables, `proxy.ts` guard | — |
| ✅ | Market data | Server-only CoinGecko layer, `'use cache'` + `cacheLife('minutes')`, zero browser requests | — |
| ✅ | Favorites | `Watchlist` table, per-user `use cache` + `updateTag`, optimistic toggle | — |
| ✅ | SEO | Per-route metadata, `og:url`, OG images, sitemap, robots, `noindex` where private | — |
| ✅ | Accessibility | `lang="it"`, captioned tables, chart data tables, AA-contrast error pages | — |
| ✅ | CI | GitHub Actions: lint, typecheck, unit, integration, build, on a Postgres 18 service | — |
| ✅ | Database | **PostgreSQL** — Neon on Vercel (its own database branch per preview), local Postgres for dev | — |
| ✅ | Tests | 147 unit + integration, 17 E2E, 7 axe scans — all in CI | — |

---

## 🧰 Tech Stack

| | Layer | Choice |
|---|---|---|
| ⚛️ | **Framework** | Next.js 16 (App Router, Server & Client Components, Cache Components, Turbopack) · React 19.3 |
| 🔷 | **Language** | TypeScript 5, `strict` |
| 🎨 | **Styling** | TailwindCSS 4 · shadcn/ui (new-york, slate) · Radix · lucide-react |
| 🔐 | **Auth** | Better Auth 1.7 with the Prisma adapter |
| 🗄️ | **Data** | Prisma 6 + PostgreSQL — Neon on Vercel, Postgres 18 locally and in CI |
| ✅ | **Validation** | Zod 4 — forms *and* environment |
| 📊 | **Charts** | Recharts · Motion |
| 🖼️ | **Social images** | `next/og` `ImageResponse` |
| 🧪 | **Testing** | Vitest 5 + Testing Library · Playwright + axe-core |

---

## 🏗️ Architecture

Feature-based, with three top-level folders beside Next's `app/`:

```
src/
├── app/                        # routes only — page/layout/error, thin composition
│   ├── api/auth/[...all]/      #   Better Auth's own endpoints
│   ├── crypto/[id]/            #   per-coin page, its opengraph-image and not-found
│   ├── dashboard/              #   protected route
│   ├── opengraph-image.tsx     #   site-wide share card
│   ├── sitemap.ts · robots.ts  #   generated, cached
│   └── error.tsx               #   both error boundaries render shared/ui/ErrorFallback
├── core/                       # cross-cutting infrastructure; knows nothing about features
│   ├── config/envParser.ts     #   server-only env access, fails fast
│   ├── config/siteMetadata.ts  #   site name/URL, pageMetadata(), shared OG/Twitter fields
│   ├── config/sitemapEntries.ts#   pure sitemap builder, absoluteUrl()
│   ├── schema/parserSchema.ts  #   Zod schema for every env var, platform defaults
│   ├── lib/prisma.ts           #   Prisma singleton
│   ├── lib/auth.ts             #   Better Auth server instance (server-only)
│   ├── lib/auth-client.ts      #   Better Auth React client
│   ├── generated/              #   Prisma client output (gitignored)
│   └── types/                  #   ambient types
├── features/                   # one folder per domain, each with a public index.ts
│   ├── auth/                   #   components, hooks, lib/session.ts, actions, schemas
│   ├── crypto/                 #   lib/coingecko.ts (server-only, cached), charts, table
│   ├── watchlist/              #   FavoriteButton, toggleFavorite, per-user cached query
│   └── home/                   #   landing page sections
├── shared/
│   ├── ui/                     #   shadcn primitives, OgCard, ErrorFallback, atomic components
│   ├── layouts/                #   Navbar, Footer, MobileMenu
│   └── utils/                  #   cn(), currency and percentage formatters
└── proxy.ts                    # Next 16's middleware — optimistic guard on /dashboard
```

### 🚦 The dependency rule

```
app  →  features  →  shared + core
```

`shared/` and `core/` must never import from `features/`, and features reach each other only through
a public `index.ts` barrel. **This is enforced by ESLint**, not just documented — see the
`no-restricted-imports` zones in [eslint.config.mjs](./eslint.config.mjs).

The convention that makes it expressible: **relative imports inside a feature, `@/features/x` barrel
imports across features**, so the boundary is visible in the import statement itself.

`core/lib/` is infrastructure that talks to the outside world (Prisma, Better Auth, env).
`shared/utils/` is pure, dependency-free functions. If it can't be unit-tested without a mock, it
belongs in `core/`.

### 📐 Conventions

1. **Separation of concerns.** No business logic in a component body — fetching, validation and
   formatting live in `lib/` functions or hooks. Components take props and return JSX.
2. **Server by default.** `'use client'` marks the smallest possible island. A server component that
   needs interactivity imports a client island; never the reverse.
3. **`import 'server-only'`** on any module touching Prisma, secrets or the Better Auth server
   instance, so a boundary mistake is a build error rather than a leaked secret.
4. **Server Functions are reachable by direct POST**, not only through the UI, so every one of them
   re-validates its input server-side. Client-side validation is a convenience, not the enforcement.
5. Async Server Components are **not** unit-testable with Vitest or React Testing Library — Next
   recommends E2E for them. Extracting logic into plain functions is what makes it testable at all.

### 🔁 Data flow

**Market data** never touches the browser. [`features/crypto/lib/coingecko.ts`](./src/features/crypto/lib/coingecko.ts)
is `server-only`, and `getMarkets()` / `getMarketChart()` carry `'use cache'` +
`cacheLife('minutes')`: the arguments key each entry, so one cached response serves every component
that needs it (revalidated after a minute). Pages are server components that pass plain arrays to
presentational charts and tables; `<Suspense>` boundaries let the static shell paint first while the
data streams in. An unknown coin id resolves to `null` on a CoinGecko **404 only** — a rate limit or
outage still reaches `error.tsx`, so it is never cached as "not found".

**Favorites** live in the `Watchlist` table and require an account. `getWatchlist()` reads the session,
then a per-user `use cache` entry tagged `watchlist:<userId>`; the `toggleFavorite` Server Function
writes the row and calls `updateTag` on that tag, so the change is visible on the next render.
`FavoriteButton` flips optimistically with `useOptimistic` and reverts on failure. Signed-out visitors
see a sign-in link in place of the star.

---

## 🔐 Authentication

Email and password through [Better Auth](https://better-auth.com), with the Prisma adapter.

| | | |
|---|---|---|
| 🎫 | **Session** | A signed, opaque token backed by a `Session` row — not a user id in a cookie |
| 🔒 | **Credentials** | Hashed onto an `Account` row (`providerId: "credential"`); `User` has no password column |
| 📍 | **One read path** | [`features/auth/lib/session.ts`](./src/features/auth/lib/session.ts) — `getSession()` (memoised with `React.cache`), `getCurrentUser()`, `requireUser()` |
| 📝 | **Forms** | React Hook Form + `zodResolver`, wiring extracted into `useAuthForm`; the Server Function re-validates with the same schema |
| 🛡️ | **Route guard** | [`src/proxy.ts`](./src/proxy.ts) checks for a session cookie on `/dashboard` — an **optimistic** check only. The page itself calls `requireUser()`, which is the real boundary |

---

## 🔎 SEO & Accessibility

### Metadata

- **Every route** gets its own title (`'%s | NexCoin'`), description, `og:title`, `twitter:title` and
  absolute **`og:url`**, built by `pageMetadata()` in [`siteMetadata.ts`](./src/core/config/siteMetadata.ts).
  Next merges metadata shallowly, so the helper also re-applies the shared Open Graph fields
  (`siteName`, `it_IT` locale, share image) that a route-level object would otherwise drop.
- **Coin pages** use `generateMetadata` — e.g. *Bitcoin (BTC) | NexCoin* — from the same cached
  market list the sidebar reads, so no extra CoinGecko request.
- **Share images**: a site-wide card and one per coin (logo, name, symbol — deliberately no price,
  which platform caches would keep stale for days).
- **`/sitemap.xml`** lists the public routes and the top coins (regenerated hourly);
  **`/robots.txt`** disallows only `/api/`.
- **`noindex, follow`** on `/dashboard` and every `/auth/*` page. They stay crawlable so the tag
  can actually be read.
- **Unknown coins** render a "Criptovaluta non trovata" page with `noindex`. Under Cache Components
  the shell streams before the lookup ends, so this is a soft 404 (HTTP 200 + `noindex`), as Next
  documents.

### Accessibility

- `<html lang="it">`, so screen readers use Italian pronunciation.
- The markets table has a `<caption>` naming its columns and currency.
- **Every chart has a text alternative**: a native `<details>` ("Mostra i dati del grafico") with a
  captioned table — one row per coin on the landing page, a start / end / low / high / change
  summary on coin pages.
- **WCAG AA contrast everywhere**, checked by an axe scan of every route in CI (signed in and out).
  Error pages announce themselves in a `role="alert"` region, with an Italian message instead of
  the raw error.
- Form errors are `role="alert"` and tied to their input with `aria-describedby`.
- The landing page's fade-in honours `prefers-reduced-motion`.
- Icon-only links (footer socials) have accessible names.

---

## ⚡ Quick Start

**Requirements:** Node.js **22+** (Vitest 5 needs it; developed on 24.x), npm, and a local
**PostgreSQL** (developed on 18) with an **empty** database for the app, e.g. created in pgAdmin.

```bash
git clone https://github.com/EliaGiolli/dashboard-crypto-next.git
cd dashboard-crypto-next

npm install                       # postinstall runs `prisma generate`
cp .env.example .env              # then fill in the values (DATABASE_URL → your database)
npx prisma migrate deploy         # create the tables from the committed migrations

npm run dev
```

Open <http://localhost:3000>.

> [!TIP]
> Generate the auth secret with `openssl rand -base64 32`. The app refuses to start if it is
> shorter than 32 characters.

---

## 🔑 Environment

Every variable is validated by [parserSchema.ts](./src/core/schema/parserSchema.ts) and read through
[envParser.ts](./src/core/config/envParser.ts), which fails at startup listing **all** problems at
once rather than surfacing an `undefined` later.

| | Variable | Required | Purpose |
|---|---|---|---|
| 🗄️ | `DATABASE_URL` | At runtime | Postgres connection string (`postgres://` or `postgresql://`; a leftover `file:` URL is rejected). **Set by Neon on Vercel** (pooled) |
| 🔀 | `DATABASE_URL_UNPOOLED` | No | Neon's direct URL, used by the Prisma CLI for migrations. Set by Neon on Vercel; unset locally |
| 🧪 | `TEST_DATABASE_URL` | For integration tests | A Postgres database the suite may create and drop schemas in. Never falls back to `DATABASE_URL` |
| 🔑 | `BETTER_AUTH_SECRET` | At runtime | Session signing secret, ≥32 chars — `openssl rand -base64 32` |
| 🌐 | `BETTER_AUTH_URL` | Locally / in CI | The app's public origin (auth, `metadataBase`, sitemap, robots). **Derived on Vercel** when unset; set it only for a custom domain |
| 📈 | `COINGECKO_API_URL` | No | CoinGecko REST base, no trailing slash. Defaults to the public API. Server-side only |

`next build` needs **none** of them: during the build only, missing secrets get clearly named
placeholders, since prerendering touches neither the database nor session signing. At runtime they
are strictly required — a server started without them refuses to serve rather than signing sessions
with a public placeholder.

---

## 🗄️ Database

```bash
npx prisma generate                 # regenerate the client into src/core/generated
npx prisma migrate deploy           # apply the committed migrations
npx prisma migrate dev --name x     # create + apply a new migration after a schema edit
npx prisma studio                   # browse the data
```

The Prisma client is **generated build output** and is gitignored; `postinstall` regenerates it, so
a fresh clone works without extra steps.

| | Where | Database |
|---|---|---|
| 💻 | **Local** | Your own Postgres. Create the database empty; every table comes from the migrations |
| 🧪 | **Tests & CI** | `TEST_DATABASE_URL` — each integration test file migrates and then drops its own `test_<random>` schema, so the dev database is safe to use. CI runs a `postgres:18` service |
| ▲ | **Vercel** | **Neon**, attached through Vercel → Storage. Production uses the main database; each preview gets its own database branch |

`prisma.config.ts` runs the CLI on `DATABASE_URL_UNPOOLED` when it is set, else `DATABASE_URL`:
Neon's pooled URL cannot run migrations, and locally there is no pooler. The running app always
uses `DATABASE_URL`.

**Models:** `User`, `Session`, `Account`, `Verification` (Better Auth core) and `Watchlist`
(`@@unique([userId, coinId])`, cascading from `User`).

> [!TIP]
> `migrate dev` needs a temporary "shadow" database, so the local Postgres role needs the
> `CREATEDB` attribute. `migrate deploy` does not.

---

## ▲ Deploying to Vercel

| | What | Needs |
|---|---|---|
| 🗄️ | **Database** | Neon, attached through Vercel → Storage for Production and Preview, with "Create database branch for deployment" on for Preview. It sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`; leave the env var prefix empty so those are the names |
| 🏗️ | **Build** | `npm run vercel-build` (pinned in [`vercel.json`](./vercel.json)): `prisma migrate deploy`, then `next build`. Each deployment migrates its own database first, so a deployment with no database **fails at build** |
| 🚀 | **Runtime** | `BETTER_AUTH_SECRET` in Project → Settings → Environment Variables (Production and Preview, Sensitive). A new value, not your local one |
| 🌐 | **URL** | Automatic: production uses the project domain, previews their branch URL |

> [!WARNING]
> Do not add a `localhost` `DATABASE_URL` in Vercel: there, `localhost` is the function itself,
> not your machine. A hand-made `DATABASE_URL` also makes Neon's integration fail with "Failed to
> set environment variables": delete it before connecting Neon.

---

## 📜 Scripts

| | Script | Does |
|---|---|---|
| 🔥 | `npm run dev` | Dev server (Turbopack is the default in Next 16 — no flag needed) |
| 📦 | `npm run build` / `start` | Production build / serve. Touches no database |
| ▲ | `npm run vercel-build` | `prisma migrate deploy && next build` — what Vercel runs |
| 🧹 | `npm run lint` | ESLint — Next rules, jsx-a11y, and the architecture boundaries |
| 🔎 | `npm run typecheck` | `tsc --noEmit` (run `npx next typegen` first on a fresh clone) |
| 🧪 | `npm test` | Vitest, unit + integration |
| 🎯 | `npm run test:unit` / `test:integration` | One project only |
| 🎭 | `npm run test:e2e` / `test:a11y` | Playwright, and the axe scans |
| 🚦 | `npm run test:all` | Everything, in order |

**CI** ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)) runs lint, `next typegen`,
typecheck, unit tests, integration tests, `prisma migrate deploy`, a production build, the
Playwright E2E suite and the axe scans on every push to `main` and every pull request, against a
throwaway `postgres:18` service container.

---

## 🧪 Testing

Three tiers, because they cover genuinely different things:

| | Tier | Runner | Covers |
|---|---|---|---|
| 🧩 | **Unit** | Vitest + jsdom | Pure functions, hooks, client components, sync server components |
| 🔌 | **Integration** | Vitest + node | Server Functions against real Postgres, in a throwaway schema per test file |
| 🎭 | **E2E / a11y** | Playwright + axe | Async Server Components, streaming, route protection, full user flows |

**171 tests**: 123 unit (16 files), 24 integration (3 files), 17 E2E and 7 axe scans.

- **Environment**: the schema (including that a leftover SQLite URL is rejected), the CoinGecko
  default, the Vercel-derived URL and the build-only placeholders, including that they never apply
  at runtime.
- **Market data**: CoinGecko URLs and the currency param, the 404-vs-outage classifier, chart
  adapters and series summaries, coin metadata wording.
- **SEO**: `pageMetadata()`, sitemap entries; in the browser, per-coin titles and OG tags,
  `robots.txt`, `sitemap.xml`, `noindex` on private pages.
- **UI**: formatters, `cn()`, the auth form (errors announced and linked to their inputs), the
  markets table caption, chart data tables, the error fallback, the favorite button's optimistic
  flip, the auth nav in both states.
- **Auth & watchlist integration**: the Server Functions themselves (redirect, session cookie,
  server-side re-validation, Italian error copy); credentials hashed on `Account`; **a forged
  cookie holding a raw user id resolves to `null`**; `toggleFavorite` creates and deletes rows,
  survives concurrent toggles and refuses when signed out.
- **E2E**: zero browser requests to CoinGecko and no API URL in the bundle; three charts with
  distinct gradients; register → `/dashboard`; duplicate email and wrong password errors; sign
  in/out; `/dashboard` redirects when signed out or with a forged cookie; a starred coin survives a
  reload, shows on the dashboard and stays per user.

```bash
npm test               # unit + integration (needs TEST_DATABASE_URL)
npm run test:e2e       # Playwright
npm run test:a11y      # axe scans
```

Playwright starts two servers itself: a small **CoinGecko mock** ([`e2e/coingecko-mock.mjs`](./e2e/coingecko-mock.mjs),
port 3101, fixed data, so a run never hits the real API's rate limit) and the app on **port
3100**, against an `e2e` schema in `TEST_DATABASE_URL`. Port 3000 is left alone, so a running
`npm run dev` on the dev database is never reused by mistake.

---

## 🗺️ Routes

| | Route | Description |
|---|---|---|
| 🏠 | `/` | Landing page — About, market charts, call to action |
| 📊 | `/crypto` | Market table with sidebar; `?currency=usd\|eur` |
| 🪙 | `/crypto/[id]` | Per-coin price, volume and market-cap charts; not-found page for unknown ids |
| 🔓 | `/auth/login` · `/auth/register` | Auth forms (`noindex`) |
| 🔒 | `/dashboard` | Protected watchlist — `proxy.ts` guard plus a server-side `requireUser()` (`noindex`) |
| ⚙️ | `/api/auth/[...all]` | Better Auth's own endpoints |
| 🗺️ | `/sitemap.xml` · `/robots.txt` | Generated and cached |
| 🖼️ | `/opengraph-image` · `/crypto/[id]/opengraph-image` | Share cards |

---

## 🐛 Known Issues

Tracked in [ROADMAP.md](./ROADMAP.md).

- **Placeholder social links** — the footer's GitHub and Twitter icons point to the bare
  `github.com` / `twitter.com`.
- **`npm audit`** reports 25 vulnerabilities (4 critical, including `next` and `better-auth`). All
  but the Prisma chain have non-breaking fixes; `prisma` itself, `@prisma/config`, `effect` and
  `deepmerge-ts` need the major upgrade to Prisma 7.

---

## 📄 License

Released under the **MIT License**.

<div align="center">
<br />
<sub>Built by <a href="https://github.com/EliaGiolli">Elia Giolli</a></sub>
</div>
