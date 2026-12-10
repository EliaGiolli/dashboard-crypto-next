# NexCoin Refactor Roadmap

**Complete: Phases 0–9 are done.** Kept as the record of the refactor: what was decided and why,
the bugs found along the way, and how each phase was verified. Checkboxes were ticked as each
phase landed, committed alongside that phase's work. What is still open is under *Open items*.

- **Scope:** feature-based architecture · server-first data · Better Auth · testing · SEO/a11y
- **Distinct from:** `CLAUDE.md` (durable repo guidance, rewritten in Phase 9) and `README.md` (user-facing)

---

## Context

NexCoin fetches all CoinGecko data in the browser through TanStack Query, keeps favorites in a
Zustand store persisted to `localStorage`, and leaves the `Watchlist` Prisma table unused. Auth is
hand-rolled: a `session` cookie holding a raw, unsigned `user.id`. Components are grouped by vague
labels (`layout/` vs `shared/`) rather than by feature, business logic sits inline in component
bodies, and there is no linting and no testing of any kind.

Meanwhile **Next 16.3.5 is already installed** (`package.json` declares `^16.3.5`) but the code is
still written for Next 15 and the upgrade's mechanical steps were never finished — React is still
19.1.0 and the scripts still pass the now-ignored `--turbopack` flag.

**Decisions taken:** upgrade *and* restructure · server-cached fetching, no client polling ·
favorites DB-backed, login required · fix all identified bugs · reset `dev.db` and adopt the Better
Auth schema · drop Zustand entirely · merge the PR once tests pass.

---

## Target architecture

```
src/
  app/                        # ROUTES ONLY — page/layout/loading/error, thin composition
    api/auth/[...all]/route.ts
    crypto/ auth/ dashboard/
  core/                       # cross-cutting infrastructure; knows nothing about features
    lib/
      prisma.ts               # Prisma singleton
      auth.ts                 # Better Auth server instance  (server-only)
      auth-client.ts          # Better Auth React client
    config/envParser.ts       # server-only, fails fast on bad env
    schema/parserSchema.ts    # Zod schema for every env var
    hooks/                    # genuinely global hooks only
    types/                    # ambient + global types
    generated/                # Prisma client output (moved from src/generated)
  features/
    auth/
      components/             # AuthForm, AuthNavButton, LogoutButton  (client islands)
      hooks/                  # useAuthForm — RHF + zod wiring, no JSX
      lib/                    # getCurrentUser(), session helpers  (server-only)
      schemas/                # authSchemas.ts
      actions.ts              # 'use server'
      types.ts
      index.ts                # public surface
    crypto/
      components/             # CryptoTable, CoinSidebar, chart wrappers
      lib/                    # coingecko.ts (server-only), formatters, chart adapters
      types.ts
      index.ts
    watchlist/
      components/             # FavoriteButton  (client island)
      lib/                    # watchlist queries (server-only)
      actions.ts
      types.ts
      index.ts
    home/                     # landing-page sections (About, CallToAction, ChartView)
  shared/
    ui/                       # shadcn primitives + atomic presentational components
    layouts/                  # Navbar, Footer, MobileMenu
    providers/                # ReactQueryProvider (removed in Phase 3)
    utils/                    # cn(), currency/number formatters
```

**Dependency rule (one direction only):** `app → features → shared + core`

- `shared/` and `core/` never import from `features/`.
- `core/` never imports UI.
- Features do not reach into each other's internals. The one cross-feature edge this app needs is
  **crypto → watchlist** (the table renders a favorite button), and it goes through
  `features/watchlist/index.ts`, not a deep path.

**`core/lib/` vs `shared/utils/`:** `core/lib/` is infrastructure that talks to the outside world
(Prisma, Better Auth, env). `shared/utils/` is pure, dependency-free functions (`cn()`, currency and
percentage formatting). If it can't be unit-tested without a mock, it belongs in `core/`.

The existing `@/*` → `./src/*` alias already covers `@/core/...`, `@/features/...`, `@/shared/...`,
so `tsconfig.json` needs no change. `components.json` does.

---

## Standing conventions (apply to every phase)

1. **Separation of concerns.** No business logic in a component body. Data fetching, validation,
   formatting and DB access live in `lib/` functions or custom hooks. Components take props and
   return JSX.
2. **Atomic components.** A component does one thing.
3. **Server by default; client only for interaction.** `'use client'` marks the *smallest possible*
   island. When a server component needs interactivity, extract that island into its own file and
   import it into the server component. Never the reverse: a client component cannot import a server
   component, only receive one as `children`/props.
4. **`import 'server-only'`** at the top of every module touching Prisma, secrets, or the Better
   Auth server instance.
5. **Testability follows from 1–3.** Next.js states that **async Server Components are not supported
   by Vitest or React Testing Library** — E2E is the recommended tool for them. Logic extracted into
   plain functions and hooks is the only logic that can be unit-tested.

---

## Modern API usage map

**Server Functions vs Server Actions.** Next's current docs call any `'use server'` async function a
**Server Function**. A **Server Action** is a Server Function used in an *action* context: passed to
`<form action={}>` or `<button formAction={}>`, which wraps it in `startTransition` automatically.
Server Action is the narrower term. `features/*/actions.ts` holds Server Functions, some of which
are used as Actions.

**Server Functions are reachable by direct POST, not only through the UI.** Every one must verify
auth itself and re-validate its input.

| API | Used here? | Where, and why |
|---|---|---|
| `useOptimistic` | **Yes** | `FavoriteButton`. Star flips instantly while the Server Function round-trips, reverts itself on failure. Biggest perceived-latency win in the app. |
| `useTransition` | **Yes** | Alongside `useOptimistic` for the toggle's pending/disabled state. |
| `<Suspense>` | **Yes, extensively** | Not optional under `cacheComponents` — every session read and uncached fetch needs a boundary. Also the UX mechanism: shell paints immediately, charts and session chrome stream in. |
| `useActionState` | **No** | Right hook for the native-form pattern, which the auth forms don't use. |
| `useFormStatus` | **No** — deliberately | Reads the nearest enclosing `<form action={...}>`. Auth forms use RHF's `onSubmit` with **no** `action` prop, so it would return `pending: false` forever. Pending comes from RHF's `formState.isSubmitting`. |
| `refresh()` (`next/cache`, new in 16) | **No** | `updateTag` fits the watchlist better: expires *and* refreshes in one request (read-your-writes). `refresh()` doesn't revalidate tagged data. |
| `updateTag` / `revalidateTag` | **Yes** | Phase 4. |
| React Compiler | **No** | Stable in 16 but relies on Babel and slows builds. Revisit if render cost shows up. |

**The forms trade-off (decided: keep RHF).** RHF + zodResolver + manual action call gives
field-level validation as the user types and easy mapping of server errors onto fields; it costs
`useFormStatus`/`useActionState` and pre-hydration submission. The native
`<form action>` + `useActionState` + `useFormStatus` path is progressively enhanced (works before JS
loads — a real a11y win) but validates only after a round-trip. Keeping RHF as the project's
established convention; flip is contained to `features/auth` if wanted.

---

## Phase 0 — Branch, ROADMAP, finish Next 16, tooling

- [x] Create branch `refactor/feature-architecture`
- [x] Create `ROADMAP.md` (this file) and commit it first
- [x] Restore `CLAUDE.md` (deleted by mistake; `NOTES/` deletion left as intended)
- [x] React upgraded to **19.3.0** (`react`, `react-dom`)
- [x] `@types/node` bumped `^20` → `^24` — it was behind the Node 24.14.1 runtime, and Vitest 5 requires `>=22`
- [x] Drop redundant flags: `"dev": "next dev"`, `"build": "next build"` (Turbopack is default in 16)
- [x] Scripts added: `lint`, `typecheck`, `test`, `test:watch`, `test:unit`, `test:integration`, `test:e2e`, `test:a11y`, `test:all`
- [x] ESLint flat config (`eslint.config.mjs`) with `@next/eslint-plugin-next`, `eslint-plugin-jsx-a11y` and `typescript-eslint`
  - Pinned to **ESLint 9**, not 10: `eslint-plugin-jsx-a11y@6.10.2` peer-caps at 9. Revisit when the plugin ships v10 support
- [x] `npx next typegen` — `PageProps` / `LayoutProps` helpers available; also regenerated the gitignored `next-env.d.ts` (its absence was the one pre-existing typecheck error)
- [x] `AGENTS.md` pointing at the bundled version-matched docs in `node_modules/next/dist/docs/`
  - Written by hand: the `agents-md` codemod is interactive and the agent shell has no stdin
- [x] `.env` generated (gitignored) + `.env.example` committed
- [x] `src/core/schema/parserSchema.ts` — Zod schema for every env var
- [x] `src/core/config/envParser.ts` — `server-only`, fails fast with all problems listed at once
- [ ] ~~Enable `cacheComponents: true` in Phase 0~~ → **deferred to Phase 3.** Verified by trial build: the flag fails the build today, so enabling it here would leave every intermediate phase red. It goes in once server-first fetching lands and the `<Suspense>` boundaries exist

### Testing infrastructure

- [x] Installed: `vitest` 5, `@vitejs/plugin-react`, `jsdom`, `@testing-library/{react,dom,jest-dom,user-event}`, `@playwright/test`, `@axe-core/playwright`
- [x] `npx playwright install chromium`
- [x] `vitest.config.mts` with **two projects** (`unit` / jsdom, `integration` / node)
  - Dropped `vite-tsconfig-paths` in favour of Vite 8's native `resolve.tsconfigPaths` (one less dependency; unit run went 6.2s → 1.9s)
- [x] `tests/setup/unit.setup.ts` and `tests/setup/integration.setup.ts` (integration pins `DATABASE_URL` to a throwaway `test.db`, never `dev.db`)
- [x] `playwright.config.ts` driving a real Next server; a11y specs split by `@a11y` tag
- [x] `.gitignore`: `test.db*`, `/test-results/`, `/playwright-report/`, `!.env.example`
- [x] First tests green — 5 unit tests covering `envSchema`

### Baseline established

- `npm run typecheck` — clean
- `npm run build` — green. **Every route reports `ƒ (Dynamic)`, nothing static**, because the root-layout `Navbar` reads `cookies()`. Empirical confirmation of the Phase 5 finding
- `npm run lint` — 3 remaining problems, all already tracked below (async client component, redundant `role`, missing `lang` on `global-error`). Trivial unused-import errors cleared in place

---

## Phase 1 — Move to the feature-based skeleton

A **pure move**: no logic changes, so the diff stays reviewable and any breakage is an import path.

- [x] `components/ui/*` → `shared/ui/` (plus `SkeletonComponent`, `MotionButton` as atomic UI)
- [x] `Navbar`, `Footer`, `MobileMenu` → `shared/layouts/`
- [x] `lib/utils.ts` → `shared/utils/cn.ts` with an `index.ts` barrel
- [x] `lib/prisma.ts` → `core/lib/`; `types/envTypes/*` → `core/types/`
- [x] Auth, crypto, watchlist and home pieces into their feature folders
- [x] Prisma generator output → `core/generated`, regenerated rather than moved
- [x] `.gitignore` now ignores `/src/core/generated/` (the old `/src/generated/prisma` entry never matched, so build output was being committed). Added `postinstall: prisma generate` so a fresh clone still works
- [x] **Deleted `src/custom hooks/`** — the two hooks moved to `features/crypto/hooks/` and disappear in Phase 3
- [x] **All imports rewritten** — 50 files. Fixed the `../../..//types` double-slash typos and the broken `../../assets/crypto-img.jpg` relative path
- [x] **Split `CryptoApiTypes.ts`** — API shapes stay in `features/crypto/types.ts`; `QueryProviderTypes` moved into the provider that owns it; `SidebarProps` renamed `CryptoListProps` with a note that Phase 3 gives each component its own props
- [x] Feature barrels (`index.ts`) defining each feature's public surface
- [x] `components.json` aliases updated so `npx shadcn add` lands in `@/shared/ui`
- [x] Deleted two confirmed-dead files rather than moving them: `CryptoView.tsx` (imported by nothing) and `lib/auth.ts` (the unused parallel auth implementation Phase 2 would have deleted anyway)
- [x] Confirmed `npm run build`, `tsc --noEmit` and the unit suite all pass

### The dependency rule is now enforced, not just documented

- [x] ESLint `no-restricted-imports` zones: `shared/` and `core/` cannot import from `features/`; features cannot deep-import each other, only via a barrel
- [x] Convention that makes it expressible: **relative imports inside a feature, `@/features/x` barrel across features.** The boundary is visible in the import syntax
- [x] Two real violations this surfaced and fixed:
  - `shared/layouts/Navbar` imported `features/auth/AuthNavButton` *and* read `cookies()`. Navbar is now presentational with an `authSlot` prop; the session read moved to `features/auth/components/AuthNav`, which the route layout composes in. This also pre-stages the Phase 5 `<Suspense>` work
  - `shared/providers/ReactQueryProvider` imported its props type from `features/crypto`; it now owns them

---

## Phase 2 — Better Auth

Replaces the hand-rolled auth **and closes the security hole**: the old `session` cookie was a raw
unsigned user id, so anyone could set `session=<any user id>` by hand and be that user.

- [x] `npm i better-auth` (1.7.5); removed `bcrypt` and `@types/bcrypt`
- [x] Env: `BETTER_AUTH_SECRET` / `BETTER_AUTH_URL` — already generated and schema-validated in
      Phase 0, so nothing to add here
- [x] `core/lib/auth.ts` — `betterAuth({ database: prismaAdapter(prisma, { provider: 'sqlite' }),
      emailAndPassword: { enabled: true }, plugins: [nextCookies()] })`, `server-only`.
      `nextCookies()` is last in the plugin array (it is the after-hook that flushes Set-Cookie into
      next/headers, so everything that sets a cookie must run before it)
- [x] `minPasswordLength: 6` pinned explicitly — Better Auth defaults to **8**, which would have let
      a 6-character password pass `loginSchema`/`registerSchema` in the browser and then be rejected
      by a round-trip
- [x] `core/lib/auth-client.ts` — `createAuthClient()` from `better-auth/react`, no `baseURL` (the
      client defaults to the current origin, so no NEXT_PUBLIC_ var is needed)
- [x] `src/app/api/auth/[...all]/route.ts` — `export const { GET, POST } = toNextJsHandler(auth)`
- [x] Schema: `User`, `Session`, `Account`, `Verification` added, `User.password` dropped
      (credentials now live on an `Account` row with `providerId = "credential"`), `Watchlist`
      relation kept and given `onDelete: Cascade`
  - Written from the library's own `getAuthTables()` output rather than `npx @better-auth/cli
    generate`: the CLI is versioned separately (1.4.21 against better-auth 1.7.5) and has to resolve
    `@/*` aliases plus a `server-only` import to load the config. Dumping the table definitions the
    adapter actually uses is exact and verifiable
- [x] `npx prisma migrate reset` (deleted existing dev.db users, **with explicit consent** — Prisma
      refuses destructive migrate commands invoked by an agent) + `npx prisma migrate dev --name
      better-auth`, applied as `20260919164514_better_auth`
- [x] `npx prisma generate` — **was blocked by a file lock.** A running `npm run dev` holds
      `src/core/generated/query_engine-windows.dll.node` open, so the rename fails with EPERM. Stop
      the dev server and re-run. Resolved: regenerated since by `postinstall` and every CI run
- [x] `features/auth/lib/session.ts` — `getSession()` wrapping `auth.api.getSession({ headers: await
      headers() })` and memoised with `React.cache`, plus `getCurrentUser()` and `requireUser()`.
      **Single place session handling lives.** Runtime API → every caller behind `<Suspense>`
- [x] `src/proxy.ts` — Next 16's replacement for `middleware.ts`, `matcher: ['/dashboard']`. Node
      runtime is the default in 16 and setting `runtime` in a proxy file is an error, so it is not
      set. The cookie check is optimistic only; `/dashboard` calls `requireUser()` for the real one
- [x] **Created `/dashboard`** — both auth actions redirected to a route that did not exist, so
      every successful login and registration landed on a 404
- [x] RHF wiring moved out of `AuthForm` into `features/auth/hooks/useAuthForm.ts`; `AuthForm` is now
      markup only. Pending state is RHF's `formState.isSubmitting`, as decided in the API map
- [x] Each action starts with `safeParse` against the same schema the form used (Server Functions are
      reachable by direct POST); `redirect()` stays outside every `try/catch`
- [x] **Both old implementations were already gone** — `src/actions/actions.ts` became
      `features/auth/actions.ts` in Phase 1 and `src/lib/auth.ts` was deleted there

### Landed alongside, and why

- [x] `AuthNavButton` un-inverted and given a real sign-out (`LogoutButton`, `logoutAction`) — listed
      under Phase 5, but Phase 2 is the first point where a session can exist, and shipping real
      sessions with no way to end them is not a state worth committing. It is also no longer a client
      component: signed out it is a `<Link>`, and only the sign-out control is an island
- [x] `src/app/auth/layout.tsx` had `const isAuthenticated = false` hardcoded, so its CTA always read
      "Crea un account". Now reads the real session
- [x] `CardForm` rewired onto `useAuthForm`, dropping its duplicate RHF wiring and its hand-rolled
      `isSubmitting` state. Phase 5 still folds it into `<AuthForm mode="login" />`
- [x] `prisma.config.ts` no longer hardcodes `file:./dev.db`; it reads `DATABASE_URL` first. That
      hardcoding silently overrode the environment for **every** CLI command, which would have
      pointed the integration suite's `db push` at `dev.db`
- [x] Better Auth requires a `name` on its `User`. The register form asks only for an email, so the
      local part seeds a display name rather than adding a field the design has no room for —
      **revisit if the dashboard ever shows a real profile**

### Tests written this phase

- [x] Unit — `useAuthForm` (malformed email, short password, mismatched confirmation, values handed
      to the Server Function, server error mapped onto the password field)
- [x] Unit — `AuthNavButton` in both states, locking in the un-inverted condition
- [x] Integration — sign-up stores the credential as a hash on `Account` and leaves `User` without a
      password column; duplicate email surfaces as an `APIError`, not a Prisma constraint error;
      wrong password rejected; a real sign-in cookie resolves to the user; **a forged cookie holding
      a raw user id resolves to `null`**, which is the hole this phase closes
- [x] `tests/setup/integration.setup.ts` now actually provisions the throwaway DB: absolute
      `file:` path under `prisma/test.db`, `prisma db push` in `beforeAll`, file (and `-wal`/`-shm`)
      removed after
- [x] `vitest.config.mts` aliases `server-only` to a stub — it throws by design in a client module
      graph, and Vitest is neither graph

## Phase 3 — Server-first CoinGecko data

### 3a. Server-only data layer

- [x] `features/crypto/lib/coingecko.ts` — `server-only`, `getMarkets()` and `getMarketChart()` with
      `'use cache'` + `cacheLife('minutes')`. Arguments key the entry automatically, so one
      `(limit, currency)` entry now serves every component that used to issue its own request
- [x] URL building and `parseCurrency` split into `lib/endpoints.ts` — plain functions, because a
      `'use cache'` module cannot run under Vitest. That is what makes the query strings testable
- [x] Env collapse: `NEXT_PUBLIC_API_URL` + `NEXT_PUBLIC_API_URL_SECOND` → server-side
      `COINGECKO_API_URL`. Both removed from `.env`/`.env.example`; `env.d.ts` now declares the four
      server variables instead of the unused `NEXT_PUBLIC_API_KEY`
- [x] **`cacheComponents: true` enabled** — the Phase 0 deferral. The build is now a real gate

### 3b. Pages become server components

- [x] `/` and `/crypto` call `getMarkets()` and pass plain arrays down
- [x] `crypto/[id]/page.tsx` rewritten as `PageProps<'/crypto/[id]'>` with `await props.params`. It
      was `'use client'` *and* `async` *and* awaited `params`, then read `params.id` unawaited too
- [x] **Currency is a `?currency=` search param**, replacing the dead Zustand field. Verified in the
      browser: `?currency=eur` returns real EUR figures, `?currency=usd` returns dollar figures
- [x] `loading.tsx` for `/crypto`, `/crypto/[id]` and `/dashboard` — under `cacheComponents` these
      are the `<Suspense>` boundaries the runtime reads need, not decoration
- [x] The `searchParams` promise is passed *into* the boundary rather than awaited in the page body,
      so the static parts of each route still prerender
- [x] `auth/layout.tsx` keeps its session read in its own `<Suspense>`: a layout cannot rely on its
      own `loading.tsx`, which wraps the page beneath it

### 3c. Charts: atomic and presentational

- [x] `charts/chart-theme.ts` — axis/grid/tooltip props, colours and the card class, previously
      copy-pasted with small drifts across all five files
- [x] `SeriesAreaChart` / `SeriesBarChart` — one generic pair replacing five bespoke charts
- [x] Timestamp to `{x, y}` mapping moved out of three `useMemo`s into `lib/chart-data.ts`, with
      tests. It uses a **fixed** locale: `toLocaleDateString()` with no argument follows the
      runtime's locale, which is a hydration mismatch waiting to happen once charts render on the
      server
- [x] **SVG gradient id collision fixed** with `useId()`. Verified on `/crypto/bitcoin`: three
      charts, three unique gradient ids, three distinct fills
- [x] Charts lost their `isLoading` / `error` branches, and `CryptoListProps` is gone with them
- [x] Each chart container is `role="img"` with a meaningful `aria-label` *(Phase 6 item, landed
      here because the charts were being rewritten anyway)*

### 3d. Delete the client fetching stack

- [x] `src/features/crypto/hooks/` and `shared/providers/ReactQueryProvider.tsx` deleted
- [x] Dropped `@tanstack/react-query` and `usehooks-ts`
- [x] `SidebarWrapper` renders both variants and lets CSS choose (`hidden lg:flex` / `lg:hidden`).
      `useMediaQuery` resolved only after hydration, so neither appeared on first paint
- [ ] ~~Drop `zustand` in Phase 3~~ → **deferred to Phase 4.** `FavoriteButton` is still the only
      favourites implementation; removing the store now would leave it non-functional for a whole
      phase. The dead `currency` / `setCurrency` fields were removed, which is the part this phase
      actually replaces

### Verified in the browser, not just in the build

- [x] **Zero** `api.coingecko.com` requests from the browser on `/crypto` (was three per load)
- [x] Console clean on `/`, `/crypto`, `/crypto/[id]` and `/auth/login` — 0 errors, 0 warnings
- [x] Build output: **every route is now `Partial Prerender`**, against the Phase 0 baseline where
      every route was `Dynamic` and nothing was static. `/crypto` and `/crypto/[id]` report
      `Revalidate 1m / Expire 1h`, which is `cacheLife('minutes')`

### Four bugs the build did not catch, found by opening the app

The build passes them because each sits inside a `<Suspense>` boundary, so it is deferred to runtime
and never rendered during static generation. **A green build is not evidence these pages work.**

- [x] **Functions passed across the RSC boundary.** The charts took `formatY` / `formatValue`
      callbacks from Server Components — "Functions cannot be passed directly to Client Components".
      They now take `currency` and a `yFormat: 'compact' | 'price'` string and build the formatters
      client-side
- [x] **`buttonVariants` was exported from a `'use client'` module**, so calling it from a Server
      Component failed with "Attempted to call buttonVariants() from the server". Split into
      `shared/ui/button-variants.ts`; `button.tsx` re-exports it for client callers
- [x] **Hydration mismatch in `About`** — the server rendered the CTA anchor and the client dropped
      it, so the link was missing from the DOM after hydration. Fixed by the split above: a
      server-rendered `<Link>` with `buttonVariants()` classes needs no client component at all
- [x] **`motion()` is deprecated** — now `motion.create()`, and hoisted to module scope

### Landed alongside, and why

Enabling `cacheComponents` and rewriting these files forced several Phase 5/6 items early — leaving
them would have meant knowingly shipping a red build or re-breaking code being rewritten.

- [x] `app/layout.tsx` — the session read is now in `<Suspense>`, which is what lets any route
      prerender at all *(Phase 5)*
- [x] `Footer` — `new Date().getFullYear()` hoisted to module scope (an unstable render value blocks
      prerendering), and both `/homepage` links fixed to `/` and `/crypto` *(Phase 5)*
- [x] `TableCryptoData` — money columns formatted in the currency actually requested, instead of a
      hardcoded euro sign on USD data; the `next/image` aspect-ratio warning fixed by dropping the
      overriding `className` *(Phase 5)*
- [x] `About` / `ChartView` — `motion(Button)` in the component body removed entirely, and
      `router.push()` replaced with a real `<Link>` *(Phase 5 + Phase 6)*
- [x] `crypto/[id]` — redundant `role="region"` removed *(Phase 5)*
- [x] `/crypto` — added the `<h1>` the `aria-labelledby` was already pointing at, and hid the
      "Volume totale" `<th>` at the same breakpoint as its cells (6 headers vs 5 body cells on
      mobile) *(Phase 6)*
- [x] `global-error.tsx` `lang='it'` was **already fixed in the working tree** by someone else; it
      rides along in this commit *(Phase 6)*

### Gotchas worth remembering

- **`prisma migrate dev` strips `url = env("DATABASE_URL")` out of the schema** when
  `prisma.config.ts` also declares a datasource — and Prisma validates the schema *before* applying
  that override, so every CLI command then fails with P1012. Both are now present and a comment in
  the schema says not to remove it
- **`prisma db push` ignores the config's `datasource.url`** in 6.19, so the integration suite uses
  `migrate deploy`, which respects it — and which also asserts the migrations produce the current
  schema
- **The build can OOM on this machine** when the dev server, a browser and 11 build workers run at
  once. It is memory pressure, not a code fault: the build is green when run on its own

### Tests written this phase

- [x] Unit — `buildMarketsUrl` / `buildMarketChartUrl` / `parseCurrency`, including the regression
      where `currency` was in the query key but `vs_currency=usd` was hardcoded in the URL
- [x] Unit — chart adapters, including the fixed-locale label
- [x] Unit — `formatCurrency` / `formatCompactCurrency` / `formatPercent`, including the
      hardcoded-euro-on-USD regression
- [x] Integration setup fixed: `migrate deploy` instead of `db push`, `execSync` instead of
      `execFileSync` + `shell: true` (which emitted a DEP0190 warning on every run), Prisma
      disconnected before teardown, and teardown tolerant of Windows keeping the file open

## Phase 4 — Watchlist feature

- [x] `features/watchlist/lib/queries.ts` (`server-only`) — `getWatchlist()` returns the signed-in
      user's coin ids, or `null` when signed out (the UI renders a sign-in link for `null`, unstarred
      buttons for `[]`)
  - **Plan changed: `use cache` keyed by user id, not `React.cache`.** The plan contradicted
    itself: `updateTag` only expires `'use cache'` entries carrying that tag, so a `React.cache`
    read would have given it nothing to invalidate. Next 16's bundled guide *Authentication with
    Cache Components* (Step 4) gives this exact pattern: read the session **outside** the cache,
    pass only the user id into an unexported `'use cache'` function tagged `watchlist:<userId>`.
    The id is part of the cache key, so entries never cross users, and with no id parameter
    exported a caller cannot ask for somebody else's list
- [x] `features/watchlist/actions.ts` — `toggleFavorite(coinId)`: Zod-validates the id (reachable by
      direct POST), checks the session, `deleteMany` then `upsert` against
      `@@unique([userId, coinId])`, then `updateTag(watchlistTag(userId))` for read-your-writes.
      Returns `{ ok, isFavorite } | { ok: false, error }` instead of redirecting, so the optimistic
      button can show why it reverted
  - `deleteMany` + count rather than find-then-delete (one round trip, no read/write window);
    `upsert` rather than `create` so two racing clicks cannot surface the unique constraint.
    Covered by an integration test that fires both at once
- [x] Note: `revalidateTag` now **requires** a second `cacheLife` argument in 16 — not used here;
      `updateTag` is the Server-Action-only, read-your-writes variant
- [x] `FavoriteButton` client island — props `{ coinId, coinName, isFavorite }`, `useOptimistic` +
      `useTransition`, error in a `role="alert"`. `coinName` is only for a screen-reader suffix:
      every row's visible text was identical. Logged out → `TableCryptoData` renders
      `FavoriteSignInLink`, a server `<Link>` to `/auth/login`
- [x] `/crypto` fetches markets and watchlist in parallel inside the existing `<Suspense>`
- [x] `/dashboard` lists the watchlist (it said "coming in the next phase"), with links to each coin
      and an unstar control; empty state links to `/crypto`
- [x] Deleted `features/watchlist/store.ts` (the old `favouriteStore.ts`) and dropped `zustand` —
      the Phase 3 deferral. `watchlist/types.ts` rewritten for the new props and result
- [x] No migration needed: `Watchlist` and its unique constraint already exist

### Verified in the browser (production build, throwaway DB)

- [x] Signed out, `/crypto` shows "Accedi per salvare" links; register → lands on `/dashboard`
- [x] Star Bitcoin → reload → still starred; `/dashboard` lists it; unstarring there drops the row
      in the same response (`updateTag` re-render). Console clean, zero browser requests to CoinGecko

### Found by opening the app

- [x] **`/crypto` crashed** with `Cannot read properties of null (reading 'toFixed')`. CoinGecko
      returns `price_change_percentage_24h: null` for a coin with no 24h history (one was in the
      top 10 on the day). `CryptoMarket` now types it `number | null`, `formatPercent(null)` renders
      `—`, and the table's change cell is a small `PriceChange` component. Regression test added.
      Again: the build was green

### Tests written this phase

- [x] Unit — `FavoriteButton`: accessible name includes the coin, flips before the Server Function
      answers, reverts with an alert on failure, follows the prop once the server catches up
- [x] Unit — `coinIdSchema` accepts/rejects, `watchlistTag` is per user
- [x] Integration — `toggleFavorite` creates then deletes, calls `updateTag` with only that user's
      tag, survives two concurrent toggles, refuses when signed out, rejects malformed ids before
      touching the session or the DB

---

## Phase 5 — Bug sweep and dead code

- [x] `AuthNavButton` — inverted: an authenticated user is shown "Accedi" → `/auth/login`. Becomes a logout control *(done in Phase 2: real sessions needed a way to end them)*
- [x] `getMarkets` — `currency` was in the query key but the URL hardcoded `vs_currency=usd`, so "eur" returned USD cached under a eur key *(done in Phase 3)*
- [x] `TableCryptoData` — prints `€` on all four money columns while the API returns USD *(done in Phase 3)*
- [x] `MobileMenu` — "Le nostre Crypto" links to `/projects`, which does not exist. Should be `/crypto`
- [x] `Footer.tsx:20,23` — **both** nav links point to `/homepage`, which does not exist either. Should be `/` and `/crypto` (found by running the app) *(done in Phase 3)*
- [x] `TableCryptoData` — `next/image` gets `width`/`height` 24 but `className="w-6 h-6"` overrides them, so every page load logs 10 aspect-ratio warnings. Dropped the className *(done in Phase 3)*
- [x] `About.tsx` / `ChartView.tsx` — `const MotionButton = motion(Button)` inside the component body creates a new component type every render, remounting the button. Removed entirely; `MotionButton.tsx` hoisted to module scope and moved to `motion.create()` *(done in Phase 3)*
- [x] `src/app/layout.tsx` — `Navbar` reads the session in the root layout, so under `cacheComponents` no route can prerender. Static links stay outside; the auth-dependent slice goes in `<Suspense>` *(done in Phase 3)*
- [x] Dead code — `CryptoView.tsx` is imported by nothing *(deleted in Phase 1)*; `CardForm.tsx` is a second login-only copy of `AuthForm.tsx` reachable via `CallToAction`, fold into `<AuthForm mode="login" />`. Folded and deleted; that also left `shared/ui/MotionButton.tsx` with no importer, so it went too (`motion` stays, `FadeInSection` uses it)
- [x] Duplicate email — Better Auth handles this now; surfaced in the form via `toFormError` *(done in Phase 2)*
- [x] `Footer.tsx:40` — `new Date().getFullYear()` during render is an unstable value that **blocks prerendering** under `cacheComponents` (found by the Phase 0 trial build). Hoist to module scope *(done in Phase 3)*
- [x] `global-error.tsx:13` — its `<html>` element has no `lang` prop at all (found by the new jsx-a11y rule) *(already fixed in the working tree; rides along with Phase 3)*
- [x] `crypto/[id]/page.tsx:21` — redundant `role="region"` on a `<section>` that already has that implicit role *(done in Phase 3)*
- [x] Drop `pg` — a dependency, but the datasource is SQLite and nothing imports it. ~~Re-add it with the Postgres adapter when the production datasource switches~~ — not needed: Prisma 6's classic engine connects to Postgres itself; `pg` is only for the driver-adapter setup (Phase 7)

---

## Phase 6 — SEO, metadata and accessibility

> **Done — merged as [PR #4](https://github.com/EliaGiolli/dashboard-crypto-next/pull/4)**
> (`7295ce7`), together with the CI workflow, the unknown-coin soft 404 and the Vercel build fixes
> under *Open items*.

The app currently has **one** metadata export in the entire codebase (the root layout) — no
per-route titles, no `generateMetadata`, no sitemap, robots or OG image.

### Metadata

- [x] Root layout: `metadataBase`, `openGraph`, `twitter`, `title.template` (`'%s | NexCoin'`)
  - Constants live in `core/config/siteMetadata.ts`. `metadataBase` reuses `BETTER_AUTH_URL`, which
    Better Auth already requires to be the app's public origin, instead of adding a second variable
    that would have to stay identical to it
  - `baseOpenGraph` (`siteName`, `locale: it_IT`, `type`) is exported for routes to spread: metadata
    merges **shallowly**, so a route-level `openGraph` replaces the root's object wholesale
  - **No `og:url` at the root**, deliberately. Every child route without its own `openGraph`
    inherits that object, and the first build showed `/crypto` advertising `og:url` = the homepage
  - `twitter.card` is `summary_large_image` ahead of `opengraph-image.tsx`, which Next attaches to
    both `og:image` and `twitter:image` automatically
  - Verified on a production build: `/` and `/crypto` render the title, description, OG and Twitter
    tags. Every route still reads plain `NexCoin` until the next item adds per-route titles
- [x] Static `metadata` on `/crypto`, `/auth/*`, `/dashboard`
  - Built by `pageMetadata({ title, description, path })` in `core/config/siteMetadata.ts`.
    `title.template` only reaches `<title>`: `og:title` and `twitter:title` would otherwise be
    inherited verbatim from the root (plain "NexCoin" on every share card), so the helper applies
    the template to them too, and re-spreads `baseOpenGraph` / `baseTwitter` against shallow merging
  - Set on the **pages**, not on `crypto/layout.tsx`: a page is a terminal segment, so
    `/crypto/[id]` does not inherit `/crypto`'s og:url
- [x] **Per-route `og:url`** (requested in review) on `/`, `/crypto`, `/auth/login`,
      `/auth/register`, `/dashboard`, resolved against `metadataBase`. `/crypto/[id]` gets its own
      in the `generateMetadata` item below; until then it carries no og:url rather than a wrong one
  - Verified on a production build: each route renders its own `<title>`, `og:title`,
    `twitter:title` and an absolute `og:url`. Signed out, `/dashboard` 307s to `/auth/login` as
    expected, so its tags were checked by type and unit test, not in the browser
- [x] `generateMetadata` on `/crypto/[id]` — reuse the same cached data call the page uses, so it is fetched once and shared
  - **Reuses `getMarkets()`, not the page's `getMarketChart()`**: the chart series carry no coin
    name, so they cannot title the page. `getMarkets()` with its defaults is the exact
    `'use cache'` entry the `/crypto` layout's sidebar already reads, so it is still fetched once
  - Wording in a pure `features/crypto/lib/coinMetadata.ts` (`describeCoin`): "Bitcoin (BTC)" for
    a listed coin, a humanized id ("binance-coin" → "Binance Coin") otherwise. Unit-tested
  - `getMarkets()` failing falls back to the humanized id: metadata must never be what takes the
    page down when CoinGecko rate-limits
  - Reading `params` defers metadata to request time under `cacheComponents`; no marker needed,
    because the page already defers its charts behind `<Suspense>`
  - og:url is `/crypto/<id>`, completing the per-route og:url item above
  - Verified on a production build, as a browser and as Twitterbot: `Bitcoin (BTC) | NexCoin`,
    matching description, og/twitter titles and `og:url`
- [x] **Found while verifying:** an unknown id (`/crypto/some-unknown-coin`) answers **200** with
      an indexable title — a soft 404. The page should `notFound()` when CoinGecko has no such coin
  - It was worse than a title: CoinGecko answers `404 {"error":"coin not found"}`, `fetchJson`
    threw on it, and the page showed `crypto/error.tsx` with the raw API message and a "Riprova"
    that could never succeed
  - `getMarketChart` now returns `null` **only for a 404** (`classifyStatus` in `endpoints.ts`,
    unit-tested). A 429 or 5xx still throws to `error.tsx`, so a rate limit cannot turn Bitcoin into
    a cached "not found". `null` is a normal cached value, so a repeated bad id is not re-fetched
  - The page calls `notFound()` on `null`, and before any request for ids that fail
    `coinIdSchema` (now exported from the watchlist barrel; the app layer may import any feature)
  - New `crypto/[id]/not-found.tsx`, inside the `/crypto` layout so the sidebar stays
  - `generateMetadata` checks existence with the page's own `getMarketChart` arguments (same cache
    entry, still one request): unknown coins get "Criptovaluta non trovata" and `noindex`
  - **Still a 200, by design.** Under `cacheComponents` the shell streams before the lookup
    finishes, and the status cannot change after that; Next injects `noindex` instead, which its
    docs give as the correct soft 404. A real 404 would need a CoinGecko call in `proxy.ts` before
    every coin page — latency on every valid page against a rate-limited API — so it was not done
  - Verified on a production build, as a browser and as Twitterbot: `/crypto/bitcoin` renders its
    three charts with its own title and no `noindex`; `/crypto/some-unknown-coin` and
    `/crypto/NOT_A_SLUG!` render the not-found page, title and `noindex`
- [x] `app/sitemap.ts` and `app/robots.ts` — sitemap enumerates top coins from cached `getMarkets()`
  - Sitemap lists `/`, `/crypto` and one `/crypto/<id>` per top coin. `getMarkets()` with its
    defaults is the sidebar's cache entry, so no extra request. Entries built by a pure
    `core/config/sitemapEntries.ts`, unit-tested
  - The whole function is `'use cache'` + `cacheLife('hours')` (build: `Revalidate 1h`). Otherwise
    a build during a CoinGecko outage would bake a coin-less sitemap in until the next deploy; the
    outage path still publishes the static routes rather than failing
  - URLs are absolute (`metadataBase` does not reach sitemap.xml or robots.txt), via
    `absoluteUrl()`, which keeps a base path the way `metadataBase` does
  - No `lastModified`: there is no honest value, and a per-build timestamp says nothing
  - **robots.txt disallows only `/api/`.** `/dashboard` and `/auth/*` are left crawlable on purpose:
    the `noindex` item below only works if crawlers can fetch the page and read the tag. A
    `Disallow` would hide the tag, and a linked disallowed URL can still be indexed without content
  - Both files are prerendered, so `BETTER_AUTH_URL` must be the production origin **at build
    time**, not only at runtime
  - Verified on a production build: `/robots.txt` and `/sitemap.xml` respond 200 with the right
    content types; the sitemap has 12 URLs (2 static + 10 coins)
- [x] `app/opengraph-image.tsx` via `ImageResponse` from `next/og`; per-coin OG images under `crypto/[id]/` if worthwhile
  - Site-wide card (name + description), static at build. Per-coin card judged worthwhile — coin
    pages are what gets shared — with logo, name and symbol from the sidebar's cached
    `getMarkets()` entry (no extra request). **No price on the card**: platforms cache share
    images for days, so it would be stale almost as soon as it was posted
  - Logo inlined as a data: URL with a try/catch, so a slow or failing image host produces a card
    without a logo instead of a broken image
  - Shared layout in `shared/ui/OgCard.tsx` (Satori: inline styles, flexbox only)
  - **Two inheritance traps, both found on the build, not in the docs:**
    - A route that sets its own `openGraph`/`twitter` (every `pageMetadata()` route) loses the
      file-based image, so `/crypto` and `/auth/*` shared with **no image**. `baseOpenGraph` /
      `baseTwitter` now carry the default image
    - Once `images` is set in metadata, a closer `opengraph-image` file is **ignored**, despite the
      docs saying file-based metadata has priority: `/crypto/bitcoin` showed the site-wide card.
      `pageMetadata({ image })` now takes the route's own image, and `crypto/[id]` passes it with a
      per-coin alt text ("Bitcoin (BTC) su NexCoin")
  - Explicit image URLs lose the build hash Next appends to file-based ones (`?3e35…`), so a
    redesigned card may take longer to refresh in platform caches. Acceptable for now
  - Verified on a production build: `/`, `/crypto`, `/auth/*` reference `/opengraph-image`;
    `/crypto/bitcoin` references its own card; all image routes return 200 `image/png`, and both
    cards were opened and checked visually
- [x] **Next 16 breaking change:** in `opengraph-image`, `twitter-image`, `icon` and `apple-icon`, `params` and `id` are now **Promises** and must be awaited (same for `id` in `sitemap` with `generateSitemaps`). A copied Next 15 snippet silently renders `[object Promise]`
  - Honoured in `crypto/[id]/opengraph-image.tsx`, which awaits `params`; no `generateSitemaps` or
    `generateImageMetadata` in use, so nothing else is affected
- [x] `dashboard` and `auth` routes get `robots: { index: false }`
  - `NOINDEX_ROBOTS` (`index: false, follow: true`) in `siteMetadata.ts`. `/auth` gets it on its
    **layout**, so any future auth page is covered; the pages set no `robots`, so it survives the
    shallow merge. `/dashboard` sets it on the page next to its `pageMetadata()`
  - Pairs with `robots.ts`, which leaves both routes crawlable so the tag can be read
  - Verified on a production build against a throwaway DB (a real sign-up, so `/dashboard` rendered
    instead of redirecting): `/auth/login`, `/auth/register` and `/dashboard` emit
    `noindex, follow`; `/` and `/crypto` emit no robots tag
- [x] Italian copy typos: "efficente" → "efficiente" (site description, so also every share card),
      "cryptovaluta" → "criptovaluta" (`About` image alt)
- [x] **Not typos, but inconsistent:** `auth/layout.tsx`'s headline and paragraph and the footer's
      "CryptoDashboard. All rights reserved." are still in **English**, and the footer names the
      app "CryptoDashboard" rather than NexCoin. Needs Italian copy, so left for a copy decision
  - `/auth` headline: "Cerchi la dashboard crypto perfetta? L'hai trovata!" (a question rather
    than "Stanco di…", which would have been gendered); paragraph rewritten in Italian, same claim
  - Footer heading and copyright now say **NexCoin**; "Tutti i diritti riservati."

### Accessibility fixes (all verified in the current code)

- [x] `src/app/layout.tsx:30` — `<html lang="en">` while **every string in the UI is Italian**. Screen readers pick pronunciation from this. Should be `lang="it"`
  - Done. `global-error.tsx` (which renders its own `<html>`) was already `lang='it'`; `og:locale` is `it_IT`
- [x] `src/app/crypto/page.tsx:7` — `aria-labelledby="main-title"` points at an id **nothing in that subtree renders**; the region has no accessible name *(done in Phase 3)*
- [x] `TableCryptoData` — the `columns` array renders **6** `<th>` cells but the "Volume totale" `<td>` is `hidden md:table-cell`, so on mobile every body row has **5** cells against 6 headers. Hide the matching `<th>` at the same breakpoint *(done in Phase 3)*
- [x] `TableCryptoData` — the only heading is an `<h3>` outside the table, so `/crypto` has **no `<h1>`** and heading order starts at 3. `<h1>` added and the `<h3>` promoted to `<h2>` in Phase 3; **`<caption>` still to do**
  - `<caption>` added, visually hidden (`sr-only`): the `<h2>` already says it on screen. It names the
    table and adds what the heading does not — what the columns hold and **which currency** the
    figures are in, which was otherwise only implied by the currency symbol. Unit-tested via
    `getByRole('table', { name })`
- [x] `About.tsx` / `ChartView.tsx` — navigation as `<Button onClick={() => router.push('/crypto')}>`. A button is not a link: no middle-click, no open-in-new-tab, announced as "button". Both are now `<Link>` styled with `buttonVariants()` and are server components *(done in Phase 3)*
- [x] `error.tsx` / `crypto/error.tsx` — `text-slate-200` and `text-red-400` on `bg-red-200` both fail WCAG AA contrast; error text should be in an `aria-live`/`role="alert"` region
  - The two files were identical; both now render `shared/ui/ErrorFallback.tsx`. `crypto/error.tsx`
    stays as its own boundary so an error keeps the `/crypto` layout (sidebar) usable
  - Contrast, measured: heading 2.60 → **7.60**, message 1.91 → **13.37**, base text 1.17 → gone
    (red-800 / slate-800 / slate-600 on red-50; button white on red-600 already 4.83)
  - Heading and message in a `role="alert"` region; "Riprova" kept outside it so it is not read as
    part of the announcement. Icon and emoji `aria-hidden`
  - **Fixed Italian message instead of `error.message`**: in production Next swaps Server Component
    errors for a generic English sentence, in dev the raw text ("CoinGecko request failed…") means
    nothing to a user, and either would be read with Italian pronunciation under `lang="it"`. The
    full error still goes to the console; the digest is shown to match a report to the server log
  - Verified in a browser against a production build with CoinGecko unreachable: the alert region,
    message and digest render inside the `/crypto` layout; computed colours match. Unit-tested
- [x] **Found while verifying:** the footer's GitHub and Twitter icon links have **no accessible
      name** (the snapshot lists them as bare `link`). Needs an `aria-label` each
  - `aria-label="NexCoin su GitHub (si apre in una nuova scheda)"` (and Twitter), icons
    `aria-hidden`. The hrefs are still the placeholder `https://github.com` / `https://twitter.com`:
    **replace them with the real profiles**, or remove the links
  - Also found: the copyright line was gray-500 on slate-800, **3.03:1**, under AA for small text.
    Now slate-400, 5.71:1
  - Verified in a browser on a production build: `/auth/login` shows the Italian copy, the footer
    links read with their labels, copyright in slate-400
- [x] Charts — Recharts output is inert to assistive tech. Each container is now `role="img"` with a meaningful `aria-label` *(done in Phase 3)*; **pairing the `/crypto` charts with the table as a text alternative is still to do**
  - **Done.** Every `ChartCard` now *requires* a `data` prop, rendered by `ChartDataTable` as a
    native `<details>` ("Mostra i dati del grafico") holding a real `<table>` with an `sr-only`
    caption. No client JS, no space used until opened, useful to sighted users wanting exact figures
  - Landing-page markets charts: one row per coin, full (not compact) values — the same figures the
    `/crypto` table shows
  - Per-coin history charts: **a summary, not a row per point** — 7 days is ~168 hourly points,
    which no one listens to row by row. Start, end, low, high (each with its day) and the change
    over the period, from a pure `summarizeSeries()` in `lib/chart-data.ts`
  - Unit-tested (`summarizeSeries`, the disclosure and its table). Verified in a browser on a
    production build: `/` shows two 10-row tables, `/crypto/bitcoin` three 5-row summaries

---

## Phase 7 — Postgres (Neon on Vercel, local Postgres for dev)

**Why:** the app stores users, sessions and the watchlist in SQLite (`file:./dev.db`). Vercel
functions run on a read-only, per-instance filesystem, so on Vercel the build passes but sign-up,
sign-in and the watchlist fail at runtime. It comes **before** the test phase so the E2E and
integration suites are written against the final database.

**Decisions taken:**

- **Production and previews: Neon**, attached through Vercel → Storage (Vercel-managed
  integration). It sets `DATABASE_URL` (pooled, for the app) and `DATABASE_URL_UNPOOLED` (direct,
  for migrations) for Production and Development, and injects per-deployment values for previews,
  each on its own `preview/<git-branch>` database branch.
- **Local dev and tests: the local Postgres 18** (Windows service `postgresql-x64-18`, managed with
  pgAdmin 4). pgAdmin is only a client: a database created there is unreachable from Vercel.
- Databases are created **empty**; every table comes from `prisma migrate`, never by hand.
- A **separate PR** from Phase 6.

### Done by hand (outside the code)

- [x] pgAdmin 4 → local server → create an empty database
  - **One database, `nexcoin-db`** (owner role `nexcoin`, with `CREATEDB` for `migrate dev`'s
    shadow database) instead of `nexcoin_dev` + `nexcoin_test`: the integration suite gets its
    isolation from a throwaway schema per test file, not from a second database
- [x] Vercel → Storage → create/connect a **Neon** database for Production and Preview (with
      "create database branch for deployment" on for Preview only)
  - **Not Development:** `vercel env pull` would overwrite the local `.env` with a Neon URL
  - Env var prefix left empty, so the names are exactly `DATABASE_URL` / `DATABASE_URL_UNPOOLED`.
    The integration also sets `AWS_*`, `NEON_*`, `PG*` and `POSTGRES_*`; nothing reads them
- [x] Vercel → Settings → Environment Variables → `BETTER_AUTH_SECRET` (new random value, ≥32
      chars) for Production and Preview
  - **Production verified from outside:** without the secret every route answers 500; after
    PR #5's merge `https://dashboard-crypto-next.vercel.app` answers 200 on `/`,
    `/auth/register` and `/api/auth/get-session` (which returns `null`, signed out)
  - Preview could not be checked the same way: preview URLs sit behind Vercel's Deployment
    Protection (SSO redirect)

### Code

- [x] `prisma/schema.prisma`: `provider = "postgresql"`, keep `url = env("DATABASE_URL")` (pooled,
      runtime). Models need no change: every type and constraint maps directly
- [x] `prisma.config.ts`: CLI on `DATABASE_URL_UNPOOLED ?? DATABASE_URL` (Neon's pooler cannot
      run migrations; locally there is no pooler). Replaces Prisma 6's `directUrl`, since this
      config already overrides the CLI URL
- [x] Migrations: replace the two SQLite migrations and the `sqlite` lock with one Postgres `init`
      (`prisma migrate diff --from-empty --to-schema-datamodel --script`, so no shadow DB). No data
      to keep: `dev.db` was reset in Phase 2
- [x] `core/lib/auth.ts`: `prismaAdapter(prisma, { provider: 'postgresql' })`
- [x] `core/schema/parserSchema.ts`: `DATABASE_URL` must be `postgres://` / `postgresql://` (a
      leftover `file:` URL fails fast); optional `DATABASE_URL_UNPOOLED`;
      `BUILD_PLACEHOLDERS.DATABASE_URL` becomes a `postgresql://` placeholder
- [x] `vercel-build` script = `prisma migrate deploy && next build`, so each production and
      preview deployment migrates its own Neon branch before building
  - **Pinned in `vercel.json` (`buildCommand: npm run vercel-build`).** Vercel's docs say the
    Next.js preset runs the `build` script; `vercel-build` taking precedence is long-standing
    builder behaviour but no longer documented, so it is not relied on
  - `npm run build` stays migration-free: CI and local builds never touch a database
  - **Consequence:** a Vercel deployment with no `DATABASE_URL` now fails at build time instead of
    building and answering 500. Connect Neon before the first preview of this branch
  - Verified locally against the local database: "No pending migrations to apply", then a green
    build with the same route table as before
- [x] Integration tests: a throwaway **schema** (`?schema=test_<random>`) in `TEST_DATABASE_URL`
      (`nexcoin-db`), `migrate deploy` in `beforeAll`, `DROP SCHEMA … CASCADE` in `afterAll`
  - **One schema per test file**, not per run: the setup file runs once per file (files run one
    at a time). The cached Prisma singleton is cleared first so no client outlives its schema
  - `TEST_DATABASE_URL` is required and never falls back to `DATABASE_URL` (the dev database);
    `.env` is read with Node's built-in `process.loadEnvFile()`, no dependency
  - `DATABASE_URL_UNPOOLED=''` for the tests: empty counts as unset, and being defined it keeps
    dotenv in `prisma.config.ts` from pulling a real direct URL in from `.env`
  - Six consecutive green runs (14 tests), no `test_*` schema left behind, `public` untouched
- [x] CI: a `postgres:18` service container for `TEST_DATABASE_URL` and the build's
      `DATABASE_URL`
  - One CI database, `nexcoin_ci`, for both, the same layout as local: the integration suite works
    in its own `test_*` schemas, and the existing "Apply migrations" step migrates `public` the way
    `vercel-build` does on Vercel. A health check holds the job until Postgres accepts connections
  - Docker was not running locally, so the database steps were replayed against a temporary
    `nexcoin_ci` on the local Postgres 18 with CI's env values: 14 integration tests green, no
    leftover schema, `init` applied to `public`. The workflow itself is proven on the first push
- [x] `.env.example` and local `.env`: `postgresql://USER:PASSWORD@localhost:5432/nexcoin-db`
      and `TEST_DATABASE_URL`. The local password never goes in a committed file
  - `DATABASE_URL_UNPOOLED` documented but commented out: Neon sets it on Vercel, and locally
    there is no pooler
  - Verified: a fresh copy of `.env.example` passes `envSchema`; `git grep` finds the local
    password in no tracked file
- [x] Docs: README database sections, and drop the old "re-add `pg`" note (unneeded with Prisma's
      classic engine)
  - README rewritten for the post-merge state: badge, status and stack rows, Quick Start (an empty
    local Postgres + `migrate deploy`), the three database variables, a Database section per
    environment, the Vercel setup (Neon, `vercel-build`, no `localhost` URL), CI, test counts
  - The `pg` note in Phase 5 is struck through with the reason rather than deleted

### Verification

- [x] `prisma migrate deploy` against `nexcoin-db`; the five tables present (checked with psql)
- [x] typecheck, lint, `npm test` against `nexcoin-db`, leaving no `test_*` schema behind
  - **This machine:** Vitest workers can die with a Node fatal "allocation failure" at ~25 MB of
    heap when free RAM is low; it reproduces on the previous commit too. `--maxWorkers=2` is green
- [x] Production build locally: sign up, sign in, star a coin, reload, row visible in pgAdmin
  - Checked by hand on localhost against `nexcoin-db`: register, login, add and remove coins from
    the watchlist; the rows confirmed in pgAdmin
- [x] PR: CI green on the Postgres service; the Vercel preview migrates its Neon branch
  - PR #5: the CI job passed on the `postgres:18` service, and the Vercel preview deployment
    succeeded. Its build is `prisma migrate deploy && next build`, so a green preview means the
    migration applied to its Neon branch
- [ ] Sign-up on a **deployed** URL. Not done: previews are behind SSO, and testing on production
      would leave a test user in the production database. Do it by hand once (register, star a
      coin, reload), then delete the user

---

## Phase 8 — Write the tests

> **Done — together with Phase 9 in one PR from `test/phase-8-tests`.**

Written per-phase, consolidated here.

- [x] **Unit (`jsdom`)** — `shared/utils` formatters (`cn`, currency, percentage); chart data adapters from 3c; `features/crypto/lib` URL building and the currency param; `useAuthForm` validation via `renderHook`; client components (`FavoriteButton` optimistic flip, `AuthForm` error rendering, `AuthNavButton` both states) with `user-event`
  - Most landed with their phases; this phase added `cn` (Tailwind conflict resolution) and
    `AuthForm` (both variants, every error announced and tied to its input via
    `aria-describedby`, server error under the password, pending button). 16 files, 123 tests
  - **Found by the `AuthForm` test:** the form's title was shadcn's `CardTitle`, a `<div>`, so it
    was not a heading at all. Now an `<h2>` inside it (the layout owns the `<h1>`)
- [x] **Integration (`node`)** — server actions against a throwaway Postgres schema (Phase 7): register → login → session; duplicate email rejected; `toggleFavorite` creates then deletes a row and respects the unique constraint; `toggleFavorite` errors when unauthenticated
  - New `tests/integration/auth-actions.test.ts` calls `registerAction` / `loginAction`
    themselves (the existing file covers Better Auth's API): redirect to `/dashboard`, the cookie
    they set resolves to the user, server-side re-validation of a direct POST, error copy, an
    unknown email gets the same message as a wrong password. 3 files, 24 tests
  - **Found by it: a duplicate email showed Better Auth's English message.** Sign-up throws
    `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`; `toFormError` only matched `USER_ALREADY_EXISTS`
  - `vitest.config.mts`: `better-auth` inlined for the integration project. Externalized, its
    `nextCookies()` plugin loaded the real `next/headers`, `vi.mock` never applied, and every
    cookie a sign-in set was silently dropped. Hook timeout raised to 60s (`migrate deploy` via
    npx per file overran 10s on a cold start)
- [x] **E2E (Playwright)** — `/` and `/crypto` render server-side with **zero** browser requests to `api.coingecko.com`; `/crypto/[id]` shows three charts with distinct gradient fills; register → lands on `/dashboard`, not a 404; star a coin → reload → still starred; logged out, `/dashboard` redirects via `proxy.ts`; logged out on `/crypto` shows a sign-in link
- [x] **Accessibility (axe)** — automated scan per route asserting no serious/critical violations. Locks in Phase 6: axe catches the dangling `aria-labelledby`, the contrast failures and the table header mismatch directly
  - 7 scans: `/`, `/crypto`, `/crypto/bitcoin`, both auth pages, `/dashboard` empty, and the
    signed-in table plus dashboard with a starred coin. WCAG 2.0–2.2 A/AA tags, `reducedMotion:
    'reduce'`
  - **Every scan failed at first: Phase 6's contrast work had missed these.** Fixed:
    - Default button, slate-200 on violet-500 (3.57:1) → white on violet-700. Favorites button
      likewise → white on blue-700 (and its `border--900` typo → `border-blue-900`)
    - `/crypto` table headers, violet-500 on slate-700 (2.35:1) → violet-300
    - `/crypto` and `/crypto/[id]` titles on slate-400 (2.77 and 2.24:1) → violet-900
    - Auth card description, muted-foreground on white/90 (4.39:1) → slate-600
    - **Hovered table row:** `hover:bg-slate-700/50` replaced the opaque row colour with a
      translucent one, the light page showed through and the text fell to 4.03:1 (2.79:1 for the
      green change) → opaque `hover:bg-slate-700`
    - **Signed-out "Accedi per salvare" link:** the outline variant sets a white background but no
      text colour, so it inherited the table's light text → `text-slate-900`
    - `FadeInSection` now honours `prefers-reduced-motion` (`useReducedMotion`, `initial={false}`):
      Motion's own handling skips transforms but still runs an opacity fade, so the home page was
      a 2s fade for everyone, and axe scanned it half-transparent
- [x] **Running it:** `playwright.config.ts` starts two servers
  - `e2e/coingecko-mock.mjs` (port 3101, no dependencies): fixed markets and chart series, a 404
    for unknown coins, and a coin with a `null` 24h change (the Phase 4 crash). **Why:** every run
    starts a fresh server with an empty `'use cache'`, the burst got 429s from CoinGecko's free
    tier and the pages showed their error boundary. The app still fetches server-side; only
    `COINGECKO_API_URL` points elsewhere
  - Next on **port 3100**, not 3000, so `reuseExistingServer` never picks up a dev server on the
    dev database. `DATABASE_URL` = `TEST_DATABASE_URL` with `?schema=e2e`, migrated by `prisma
    migrate deploy` in the same command, so the schema exists before the first request. Kept
    between runs: every test signs up with a fresh email
  - CI builds again inside Playwright rather than serving the Build step's output, which could
    prerender real CoinGecko data into the shell
  - Not a bug, but worth knowing: Chrome names the star button "Aggiungi ai preferiti : Bitcoin"
    (space before the colon, the `sr-only` span is its own box) where jsdom has no space; the
    specs match both (`addFavorite()` / `isFavorite()` in `e2e/fixtures.ts`)
  - 21 tests (14 E2E + 7 axe), green locally, one worker, ~35s with a warm dev server
  - **First CI run: 3 failures, "Too many requests".** Better Auth rate-limits sign-up to 3 per
    10s per client IP, only under `NODE_ENV=production`, so CI's `next start` hit it and the local
    dev server never does. With no `x-forwarded-for`, every request shared one bucket. The
    fixture now gives each test user its own single-value `x-forwarded-for` (RFC 5737 range); the
    limiter stays on. Locally, `CI=1 npx playwright test` reproduces CI's production server
  - **This machine:** with commit memory near its limit (16.7 of 18.6 GB) the dev server dies at
    start-up with a V8 "heap out of memory" at ~45 MB, the same failure as the Vitest workers
    in Phase 7. Free memory first
- [x] CI: Playwright install, `test:e2e`, `test:a11y` after the build; traces uploaded on failure

---

## Phase 9 — Documentation

- [x] Rewrite `CLAUDE.md` — it currently describes Next 15, the React Query provider, the Zustand store, the `components/layout` vs `shared` split and the hand-rolled cookie auth, all of which this work removes
- [x] New `CLAUDE.md` content: the `core`/`features`/`shared` layout and its dependency rule, separation-of-concerns and client/server-boundary conventions, Better Auth as the single auth path, the server-only data layer, the test commands, the Vitest/async-Server-Component limitation
  - Rewritten from scratch: commands (including single-file/single-test runs), environment,
    architecture and the lint-enforced dependency rule, which barrels are server-only, both data
    paths, Better Auth, conventions, the three test tiers and their setups, deployment
  - Also records the non-obvious traps this refactor hit, so they are not rediscovered: the build
    as the real gate under `cacheComponents`, `nextCookies()` last, the proxy as an optimistic
    check only, the Better Auth error code, `better-auth` inlined in Vitest, the CoinGecko mock,
    Chrome's accessible name for the star button, translucent backgrounds failing contrast, and
    this machine's out-of-memory failures
- [x] Record the Server Function vs Server Action terminology and the deliberate `useFormStatus`/RHF decision, so a future session doesn't "fix" it by mixing paradigms
  - Conventions 4–6 of `CLAUDE.md`. They replace `NOTES/react-hook-form-serverAction.md`, now
    deleted with `NOTES/prisma-db-setup.md` (SQLite-era setup notes, superseded by the README's
    Database section)
- [x] Update `README.md`'s now-wrong "Project Structure" and "Server-Side Architecture" sections
  - Rewritten after Phase 6 for what is true on `main`; revisit after Phases 7 and 8
  - Revisited: Phase 7's database sections landed with it; after Phase 8 the status note, the
    status table, the test counts and suites, the CI line, the accessibility list and Known Issues
  - `AGENTS.md` no longer points at a refactor "in flight"
- [x] Decide whether `ROADMAP.md` stays as a record or is removed once everything is checked
  - **Stays, as the record.** It is the only place that says *why* (Better Auth over the
    hand-rolled cookie, `'use cache'` keyed by user id rather than `React.cache`, RHF kept, the
    soft 404) and lists the bugs each phase found. `CLAUDE.md` and the README point at it

---

## Verification

Run per phase, not only at the end.

- [x] `npx tsc --noEmit`
- [x] `npm run lint`
- [x] `npm run build` — with `cacheComponents: true` this is the real gate: it **fails** on uncached data or runtime APIs outside `<Suspense>`. Expect to iterate
- [x] `npm run test` (unit + integration), `npm run test:e2e`, `npm run test:a11y`
  - Final run, on `test/phase-8-tests`: typecheck and lint clean; build green with the same route
    table as before; 123 unit, 24 integration, 17 E2E and 7 axe tests green
- [x] Manual spot-check in `npm run dev`: DevTools → Network shows no `api.coingecko.com` requests from the browser (previously three per load) and no CoinGecko URL in the JS bundle; `npx prisma studio` confirms `Watchlist` rows appear
  - **Automated instead** (`e2e/server-data.spec.ts`): no request to `api.coingecko.com` and no
    script containing it, on `/` and `/crypto`. `Watchlist` rows: the integration suite reads them
    back from Postgres, and the E2E suite sees them survive a reload
- [x] SEO spot-check: view-source on `/crypto/[id]` shows a per-coin `<title>` and OG tags (not the root layout's); `/sitemap.xml` and `/robots.txt` respond; `/dashboard` carries `noindex`
  - **Automated instead** (`e2e/seo.spec.ts`): "Bitcoin (BTC) | NexCoin" as the title, `og:title`,
    `og:url` and the per-coin `og:image`; robots disallows `/api/` and names the sitemap; the
    sitemap lists coin pages and no private route; `noindex` on `/dashboard` and both auth pages

---

## Git workflow

One branch and one PR per phase (or per coherent group of phases), each merged into `main`:

| Phase | Pull request |
|---|---|
| 3 | #2 `refactor/phase-3-server-data` |
| 4–5 | #3 `feat/phase-4-5-watchlist-bug-sweep` |
| 6 (+ CI, Vercel build fixes) | #4 `refactor/feature-architecture` |
| 7 | #5 `feat/phase-7-postgres` |
| 8–9 | #6 `test/phase-8-tests` |

For each phase:

1. `git checkout main && git pull`, then `git checkout -b <type>/phase-N-<topic>`
2. Commit per task, ticking this file's boxes with that task's work
3. `git push -u origin <branch>` and `gh pr create --base main`
4. Merge once CI (lint, typecheck, unit, integration, build) is green and the Vercel preview builds
5. `git checkout main && git pull && git branch -d <branch>`, leaving only `main`

> A local `main` once held a single snapshot commit with no history in common with GitHub's,
> which blocked opening a PR until the work was replayed onto `origin/main`. Always branch from a
> freshly pulled `main`.

Remote is `EliaGiolli/dashboard-crypto-next`; `gh` authenticated as **EliaGiolli**.

---

## Open items

- [x] **Vercel builds failed on `main` too:** the project had no environment variables, and every
      one of the four was required at build time. This PR made it fail earlier (the root layout now
      reads the site URL), not newly
  - `COINGECKO_API_URL` now defaults to the public API: not a secret, identical everywhere
  - `BETTER_AUTH_URL` is derived on Vercel from its system variables when unset
    (`withPlatformDefaults`): production → `VERCEL_PROJECT_PRODUCTION_URL`, preview → branch URL,
    else deployment URL. An explicit value (custom domain) always wins; off Vercel it is still
    required. Better Auth's server does not read `VERCEL_URL` itself
  - Verified by simulating a Vercel preview build: with nothing set, only `BETTER_AUTH_SECRET` and
    `DATABASE_URL` are reported; with those two, the build passes and robots.txt carries the
    deployment URL
- [x] **`next build` no longer needs any variable.** During the build only (`NEXT_PHASE ===
      'phase-production-build'`), missing `DATABASE_URL` / `BETTER_AUTH_SECRET` get
      `BUILD_PLACEHOLDERS`: prerendering touches neither the database nor session signing. At
      runtime `NEXT_PHASE` is unset, so a deployment without the real values still fails fast with
      the full list, rather than signing sessions with a public placeholder. Real values are never
      overridden. Verified: a simulated Vercel production build with **no** variables passes; a
      server started without the secrets answers 500 and logs exactly the two missing ones
- [x] **Set `BETTER_AUTH_SECRET` in the Vercel project** (Production and Preview, Sensitive).
      Until it is set, **every page returns 500 at runtime**. `DATABASE_URL` is done: Neon's
      integration sets it (Phase 7)
  - Production answers 200 since PR #5 (see Phase 7); Preview is behind SSO and was not probed
- [x] **SQLite cannot work on Vercel at runtime.** Functions run on a read-only, per-instance
      filesystem, so with a `file:` URL the build passes but sign-up, sign-in and the watchlist
      fail. → **Fixed by Phase 7** (Neon)

- [x] ~~`.env` does not exist~~ — generated in Phase 0 with a locally created 32-byte secret,
      alongside a committed `.env.example`
- [ ] **`npm audit`: 25 (1 low, 9 moderate, 11 high, 4 critical)** as of Phase 7 — up from 6 high /
      1 critical. Critical: `next`, `better-auth`, `cross-spawn`, `tar`
  - Everything except the Prisma chain has a **non-breaking** fix (`npm audit fix`)
  - `prisma`, `@prisma/config`, `effect`, `deepmerge-ts` need **Prisma 7** (major: new client
    generator and driver adapters), so that part is its own piece of work
- [x] **`NOTES/` deletion still uncommitted.** Left as intended (only `CLAUDE.md` was restored).
      The RHF note's "always validate on server" rule gets folded into `CLAUDE.md` in Phase 9;
      Phase 2 implements it regardless
  - Done in Phase 9: the rule is convention 5 in `CLAUDE.md`, and `NOTES/` is deleted
