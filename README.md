# SkinBudget

A budget-first skincare routine planner for India. Set a monthly budget, describe your skin and
preferences, and SkinBudget helps you build a practical routine from real products sold in India,
with prices in rupees and every price traceable to its source.

SkinBudget is not medical advice. It doesn't diagnose or treat skin conditions.

## Status

**Milestone 1 (foundation): complete.** Users can browse the catalogue, set up a skin profile
and budget (as a guest or with an account), and manage or delete their data.

| Milestone | Scope | Status |
| --- | --- | --- |
| 1. Foundation | Project setup, database, catalogue, landing, onboarding, auth, guest support | Done |
| 2. Recommendation engine | Rules-based scoring, budget optimisation, explanations | Not started |
| 3. Inventory & planning | Owned products, routine page, budget planner, comparison | Not started |
| 4. Polish & deploy | Hardening, rate limiting, deployment | Not started |

## Stack

- **Next.js 16** (App Router, Cache Components, Turbopack), **React 19**, **TypeScript**
- **Tailwind CSS 4** + **shadcn/ui** (Radix primitives), custom design tokens in `src/app/globals.css`
- **PostgreSQL** via **Prisma 7** (driver adapter `@prisma/adapter-pg`)
- **Better Auth**: email + password, optional Google, anonymous guest sessions
- **Zod** for validation, **Vitest** and **Playwright** for tests
- Designed for **Vercel** + **Neon** free tiers. No extra services (no Redis, queues or Python).

## Getting started

Requirements: Node.js 20.9+ (developed on 22), npm.

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then fill in BETTER_AUTH_SECRET (see the file for a command)
npm run db:start            # local Postgres (Prisma dev server) in the background
npx prisma dev ls           # check the URL matches DATABASE_URL in .env
npm run db:deploy           # apply migrations
npm run db:seed             # load the curated catalogue
npm run dev                 # http://localhost:3000
```

The seed is idempotent: re-running it updates product facts and only adds price observations
it hasn't stored before, so price history is never overwritten.

## Environment variables

All variables are documented in [`.env.example`](.env.example).

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Postgres connection string (local dev server or Neon) |
| `BETTER_AUTH_SECRET` | Yes | Secret for signing sessions |
| `BETTER_AUTH_URL` | Yes | Public URL of the app |
| `NEXT_PUBLIC_APP_URL` | Yes | Public URL of the app, available to the browser |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | No | Enable "Continue with Google". The button is hidden when unset. |
| `SHADOW_DATABASE_URL` | Local only | Used by `prisma migrate dev` when creating migrations |
| `TEST_DATABASE_URL` | Tests only | Separate database for integration and e2e tests (wiped on each run) |

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server (needs a seeded database at build time) |
| `npm run typecheck` | Regenerates route types and runs `tsc` |
| `npm run lint` | ESLint |
| `npm run test` | Unit + integration tests (Vitest) |
| `npm run test:unit` | Unit tests only (no database needed) |
| `npm run test:integration` | Integration tests against `TEST_DATABASE_URL` |
| `npm run test:e2e` | Playwright: builds the app against the test database and drives it in Chromium |
| `npm run check` | Typecheck, lint and unit + integration tests |
| `npm run db:start` / `db:test:start` / `db:stop` | Start or stop the local dev and test database servers |
| `npm run db:migrate` | Create and apply a new migration (development) |
| `npm run db:deploy` | Apply pending migrations (CI / production) |
| `npm run db:seed` | Load or update the curated catalogue |
| `npm run db:cleanup-guests` | Delete guest data inactive for 30+ days |

## Testing

```bash
npm run db:test:start        # once: a second, separate local database server
npx prisma dev ls            # copy its URL into TEST_DATABASE_URL in .env
npx playwright install chromium   # once, for e2e
npm run check
npm run test:e2e
```

The integration and e2e setups wipe users in the test database. Before doing so they prove the
test database is isolated from `DATABASE_URL` by creating a marker table through one URL and
checking it can't be seen through the other. This matters because the local `prisma dev` server
serves a single database whatever name the URL uses, so two URLs that differ only by database
name reach the same data.

- **Unit** (`tests/unit`): formatting, price freshness, budget scale, URL filter parsing,
  onboarding validation, and validation of the catalogue data itself.
- **Integration** (`tests/integration`): catalogue queries and seeding, saving profiles, the real
  Better Auth flows (guest session → sign-up/sign-in keeps the guest's data, account and guest
  deletion), data export without secrets, cascading deletes, guest clean-up.
- **End-to-end** (`tests/e2e`): guest onboarding with validation → profile → sign-up keeps the
  profile → edit → export → delete; catalogue filters and search; 404s; mobile menu and filter
  sheet; no horizontal scrolling on phones.

## How it's built

```
data/catalogue/          Curated catalogue (JSON) + how it was sourced
prisma/                  Schema, migrations, seed script
src/app/                 Routes (App Router)
  (main)/                Pages with the site header and footer
  onboarding/            Focused onboarding flow (own layout)
  api/auth/[...all]/     Better Auth handler
  api/account/export/    "Download my data"
src/components/          UI, grouped by feature (catalogue, onboarding, account, layout, shared, ui)
src/lib/                 Client-safe code: vocabulary, validation, formatting, pricing, auth client
src/server/              Server-only code: queries, profile, guest merge, export, maintenance
tests/                   unit / integration / e2e + shared support code
```

Key decisions:

- **Money is stored as integer paise** and formatted only for display, so there are no
  floating-point rounding errors.
- **Price history is append-only.** Each `ProductPrice` row is an observation with a source and a
  verification time. The current price is the most recently verified observation. Prices
  without a verification time are labelled "not verified", and those older than 90 days are
  labelled "may be outdated".
- **Guests are real (anonymous) users**, created only when they first save. Browsing creates
  nothing. On sign-up or sign-in, Better Auth creates or loads the real account and
  `mergeGuestData` moves the guest's profile, budget, products and plans across in one
  transaction. The guest record is then deleted.
- **Ingredient "families"** (for example `retinoid`, `fragrance` or `bha`) connect user exclusions
  and preferences to individual ingredients. Where only key ingredients are known, the UI says
  so, and absence of an ingredient is never treated as confirmed.
- **Catalogue reads are cached** with `"use cache"` and the `catalogue` cache tag. Pages that
  depend on the signed-in person stream in behind `<Suspense>`.
- **Accessibility:** the brief's palette is kept, but secondary text (#77746D) and the sage and
  terracotta accents fall short of WCAG AA contrast for text. Each has a deeper shade of the
  same hue for text and buttons. The measurements are noted in `globals.css`.

## Data and privacy

- What's stored, guest retention (30 days), export and deletion are described on the in-app
  `/privacy` page.
- "Download my data" returns everything stored about the person as JSON, without passwords,
  tokens, IP addresses or user agents.
- Deleting an account removes the profile, budget, inventory, plans, submitted products,
  sessions and sign-in accounts (enforced by database cascades and covered by tests).
- Server logs record error types only, never request bodies or personal data.

## Catalogue

See [`data/catalogue/README.md`](data/catalogue/README.md) for how products and prices were
sourced and validated. The catalogue currently has **57 real products from one brand**, checked
on 24 December 2026.

## Deploying (Vercel + Neon)

1. Create a Neon project and copy its pooled connection string.
2. With `DATABASE_URL` set to Neon, run `npm run db:deploy` and `npm run db:seed` from your
   machine.
3. In Vercel, set `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` and
   `NEXT_PUBLIC_APP_URL` (and the Google variables if used), then deploy. The build reads the
   catalogue from the database, so it must be migrated and seeded first.
4. Run `npm run db:cleanup-guests` periodically. Scheduling it is planned for Milestone 4.

## Known limitations (Milestone 1)

- The catalogue covers one brand. More brands are needed before recommendations are useful.
- Product photos aren't included. Neutral illustrations are shown instead of guessed images.
- Unknown product URLs show a "not found" page with a `noindex` tag but an HTTP 200 status. This
  is a consequence of streaming with Next.js Cache Components. Unmatched URLs return a real 404.
- Rate limiting for guest creation and auth endpoints is planned for Milestone 4.
