# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

NexCoin: a crypto dashboard. Next.js **16.3** (App Router, Cache Components, Turbopack), React
19.3, TypeScript strict, Tailwind 4, shadcn/ui, Better Auth, Prisma 6 on PostgreSQL. Next 16
differs from older versions in ways that matter (`proxy.ts`, `'use cache'`, `updateTag`, async
`params`); read the bundled guides in `node_modules/next/dist/docs/` before relying on memory
(see `AGENTS.md`). UI copy is Italian; keep user-facing strings in Italian.

## Commands

```bash
npm run dev               # dev server, http://localhost:3000
npm run build             # production build; touches no database. The real gate (see below)
npm run lint              # ESLint: Next rules, jsx-a11y, and the architecture boundaries
npm run typecheck         # tsc --noEmit (on a fresh clone run `npx next typegen` first)

npm test                  # Vitest: unit + integration
npm run test:unit         # jsdom project only
npm run test:integration  # node project only, needs TEST_DATABASE_URL
npm run test:e2e          # Playwright, everything except @a11y
npm run test:a11y         # Playwright axe scans (@a11y)
npm run test:all          # all of the above, in order

npx vitest run path/to/file.test.ts      # one file
npx vitest run -t "name of the test"     # one test
npx playwright test e2e/auth.spec.ts     # one spec

npx prisma migrate deploy                # apply committed migrations
npx prisma migrate dev --name <name>     # after a schema edit (role needs CREATEDB)
npx prisma generate                      # client into src/core/generated (also postinstall)
```

`npm run build` with `cacheComponents: true` **fails** on uncached data or runtime APIs
(`cookies()`, `headers()`, `searchParams`) read outside a `<Suspense>` boundary. A green
typecheck does not mean a green build; run it after touching pages or data access.

On this Windows machine, Node can die with a V8 "heap out of memory" at a few dozen MB when the
system's commit memory is nearly exhausted (Vitest workers, the Playwright dev server). Use
`--maxWorkers=2` / `--workers=1`, and free memory rather than debugging the tests.

## Environment

`.env` (gitignored; template in `.env.example`) is validated by `core/schema/parserSchema.ts` and
read only through `core/config/envParser.ts` (`server-only`), which fails fast listing every
problem. Add a variable to both, plus `core/types/env.d.ts`.

- `DATABASE_URL`: Postgres (`postgres://` / `postgresql://`; a `file:` URL is rejected). Required
  at runtime; `next build` gets a placeholder.
- `DATABASE_URL_UNPOOLED`: Neon's direct URL on Vercel; unset locally. `prisma.config.ts` runs
  the CLI on it when set (`||`, so an empty value counts as unset), else on `DATABASE_URL`.
- `TEST_DATABASE_URL`: integration and E2E only. Never falls back to `DATABASE_URL`.
- `BETTER_AUTH_SECRET` (≥32 chars), `BETTER_AUTH_URL` (derived from Vercel's system variables
  when unset there), `COINGECKO_API_URL` (defaults to the public API, no trailing slash).

## Architecture

```
src/app/        routes only: page/layout/loading/error/not-found, thin composition
src/core/       infrastructure: env, Prisma singleton, Better Auth instance, site metadata
src/features/   auth · crypto · watchlist · home, each with a public index.ts
src/shared/     ui/ (shadcn + atomic components), layouts/, utils/ (pure functions)
src/proxy.ts    Next 16's middleware: optimistic cookie check on /dashboard
```

**Dependency rule, enforced by ESLint (`no-restricted-imports` zones in `eslint.config.mjs`):**
`app → features → shared + core`. `shared/` and `core/` never import `features/`. Across features,
import the barrel (`@/features/watchlist`); inside a feature, import relatively. The only
cross-feature edge is crypto → watchlist (the table renders `FavoriteButton`).

The `auth`, `crypto` and `watchlist` barrels re-export `server-only` modules, so they may be
imported from Server Components and Server Functions only. A client component imports its
neighbours relatively.

`core/lib/` talks to the outside world (Prisma, Better Auth, env); `shared/utils/` is pure. If it
cannot be unit-tested without a mock, it belongs in `core/`.

**Prisma:** client generated into `src/core/generated` (gitignored); import it via the singleton
`@/core/lib/prisma`, never from `@prisma/client`. Models: Better Auth's `User`, `Session`,
`Account`, `Verification`, plus `Watchlist` (`@@unique([userId, coinId])`, cascades from `User`).
Every table comes from a migration; never create one by hand.

### Data paths

- **Market data** never reaches the browser. `features/crypto/lib/coingecko.ts` is `server-only`;
  `getMarkets()` / `getMarketChart()` use `'use cache'` + `cacheLife('minutes')`, keyed by their
  arguments. URL building lives in `lib/endpoints.ts` as plain functions because `'use cache'`
  modules cannot run under Vitest. `getMarketChart` returns `null` only on a CoinGecko **404**; a
  429 or 5xx throws to `error.tsx` so an outage is never cached as "not found".
- **User data** (Prisma) is reached only from Server Components and Server Functions.
- **Watchlist:** `getWatchlist()` reads the session *outside* the cache, then calls an unexported
  `'use cache'` function keyed by user id and tagged `watchlist:<userId>`. `toggleFavorite`
  writes, then `updateTag(watchlistTag(userId))` for read-your-writes. Use `updateTag`, not
  `revalidateTag` (which now requires a `cacheLife` argument) or `refresh()`.

### Auth (Better Auth is the only auth path)

- Server instance `core/lib/auth.ts` (Prisma adapter, `postgresql`, `minPasswordLength: 6` to match
  the zod schemas, `nextCookies()` **last** in the plugin array). React client
  `core/lib/auth-client.ts`. HTTP endpoints at `app/api/auth/[...all]`.
- Read the session only through `features/auth/lib/session.ts`: `getSession()` (`React.cache`),
  `getCurrentUser()`, `requireUser()`. Each is a runtime API, so its caller sits behind
  `<Suspense>`.
- `proxy.ts` only checks that a session cookie *exists*. The real check is `requireUser()` in the
  page. Never treat the proxy as a security boundary.
- `toFormError` in `features/auth/actions.ts` maps Better Auth error codes to Italian copy. Sign-up
  throws `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`, not `USER_ALREADY_EXISTS`; check the code in
  `@better-auth/core/dist/error/codes.mjs` when adding a case.

## Conventions

1. **Separation of concerns.** No business logic in a component body. Fetching, validation,
   formatting and DB access live in `lib/` functions or hooks; components take props, return JSX.
2. **Server by default.** `'use client'` marks the smallest possible island, in its own file. A
   server component may render a client component; a client component may receive a server one
   only as `children`/props. Functions cannot be passed to client components as props (pass a
   string option instead, as `SeriesChart`'s `yFormat` does).
3. **`import 'server-only'`** at the top of every module touching Prisma, secrets, or the Better
   Auth server instance.
4. **Terminology.** Any `'use server'` function is a **Server Function**. It is a **Server Action**
   only when used in an action context (`<form action>`, `formAction`). `features/*/actions.ts`
   hold Server Functions.
5. **Server Functions are public endpoints**, reachable by direct POST. Each one re-validates its
   input with zod (`safeParse`) and checks the session itself. Client validation is a convenience.
   `redirect()` throws, so it always stays **outside** `try/catch`.
6. **Forms: React Hook Form, deliberately.** `useAuthForm` holds the logic (`zodResolver`, then a
   *manual* call to the Server Function from `onSubmit`, then `setError` on the returned
   `{ error }`); `AuthForm` is markup. Pending state is RHF's `formState.isSubmitting`. Do **not**
   add `<form action>`, `useActionState` or `useFormStatus` to these forms: `useFormStatus` reads
   the nearest `<form action={...}>`, which this form does not have, so it would report
   `pending: false` forever. One paradigm per form; the native one is fine for a *new*, simple form.
7. **Optimistic UI** with `useOptimistic` + `useTransition` (`FavoriteButton`): the optimistic value
   falls back to the prop when the transition settles, so a failure reverts on its own.
8. **Types** for a component's props live next to the feature (`features/*/types.ts`), not in a
   global folder. API response shapes live in `features/crypto/types.ts`.
9. **Accessibility is tested.** Keep text at WCAG AA contrast (axe runs in CI on every route), give
   every chart a text alternative (`ChartCard` requires one), label icon-only controls, and make
   form errors `role="alert"` linked by `aria-describedby`. Beware translucent backgrounds
   (`bg-x/50`): the page behind shows through and contrast fails.
10. `components.json` points the shadcn CLI at `@/shared/ui`. Remote images are restricted to
    `coin-images.coingecko.com` in `next.config.ts`.

## Testing

| Tier | Where | Runner | For |
|---|---|---|---|
| Unit | `src/**/*.test.ts(x)`, `tests/unit/` | Vitest, jsdom | pure functions, hooks, client and **sync** server components |
| Integration | `tests/integration/` | Vitest, node | Server Functions and Better Auth against real Postgres |
| E2E + a11y | `e2e/` | Playwright + axe | async Server Components, streaming, redirects, full flows |

- **Async Server Components cannot be rendered by Vitest/React Testing Library** (Next's own
  docs). Test them in Playwright, and extract their logic into plain functions to unit-test it.
- **Integration:** `tests/setup/integration.setup.ts` gives each test file its own
  `test_<random>` schema in `TEST_DATABASE_URL`, runs `prisma migrate deploy` into it and drops it
  afterwards; files run one at a time. Next's request scope is mocked (`next/headers`,
  `next/navigation`, `next/cache`). `better-auth` is **inlined** in `vitest.config.mts`, or its
  `nextCookies()` plugin would load the real `next/headers` past the mock and drop every cookie.
- **E2E:** `playwright.config.ts` starts `e2e/coingecko-mock.mjs` (port 3101, fixed data) and the
  app on port **3100** against `TEST_DATABASE_URL?schema=e2e`, migrated in the same command. The
  mock exists because a fresh server has an empty cache and CoinGecko's free tier rate-limits the
  burst. Tests sign up with a fresh email (`e2e/fixtures.ts`: `signedInPage`, `signUpViaApi`), so
  the schema is never reset. axe specs carry `@a11y` in their title.
- Chrome computes the star button's name as "Aggiungi ai preferiti : Bitcoin" (space before the
  colon) where jsdom has none; use the `addFavorite()` / `isFavorite()` helpers in specs.
- Next's route announcer is also `role="alert"`; scope alert locators to the form.

CI (`.github/workflows/ci.yml`, Postgres 18 service): lint, `next typegen`, typecheck, unit,
integration, `migrate deploy`, build, E2E, axe.

## Deployment

Vercel with **Neon** (Vercel → Storage) for Production and Preview; each preview gets its own Neon
branch. `vercel.json` pins `npm run vercel-build` = `prisma migrate deploy && next build`, so every
deployment migrates its own database first. `BETTER_AUTH_SECRET` must be set in the Vercel project
(Production and Preview). Never put a `localhost` `DATABASE_URL` in Vercel.

## History

`ROADMAP.md` is the record of the refactor (Phases 0–9): why each decision was taken, the bugs
found along the way, and what was verified. Check it before re-litigating a decision.
