# SkinBudget

A budget-first skincare planner for India. Tell SkinBudget your monthly budget, your skin and
what's already on your shelf. It builds a complete routine and a prioritised shopping list from
real products sold in India, with prices in rupees and every price traceable to its source.

SkinBudget is not medical advice. It doesn't diagnose or treat skin conditions, and its fit
scores are not clinical ratings.

## What it does

- **Onboarding** (no account needed): monthly budget (strict, or flexible by a chosen %), skin
  type, up to three concerns, ingredients to avoid or prefer, product preferences.
- **My plan**, the main page:
  - morning and evening routine, using products you own first;
  - a shopping list in three bands: **Buy first**, **Can wait** and **Optional**;
  - for every item: upfront price, monthly cost, fit score with its breakdown, and the reasons
    it was chosen or deferred;
  - alternatives for each step: swap any suggestion and the whole plan recalculates;
  - "Not now" to skip a step, "I already have one" to record what you own;
  - budget split, money left and honest notes when the budget can't cover everything.
- **My products** (inventory): add products from the catalogue or your own. Record roughly how
  much is left, when you bought it and how long a pack lasts you. Running-low products become
  replacements in the plan. Owned products always come before suggested purchases.
- **Budget planner**: change the budget and recalculate. See what your budget covers, the
  smallest budgets that cover every essential step and everything, and upfront price vs
  monthly cost for each product.
- **Compare**: up to four products side by side. Price, size, price per ml/g, monthly cost,
  key ingredients, brand claims, and fit with your profile. No equivalence claims.
- **Explore**: the catalogue with search and filters (category, brand, skin type, concern,
  price, claims); product pages with sourced prices and a personal "how it fits you" panel.
- **Guests and accounts**: everything works as a guest. Creating an account (email and
  password, or Google when configured) moves the guest's profile, products and plans across.
  Export everything as JSON, or delete it, at any time.

## Stack

- **Next.js 16** (App Router, Cache Components, Turbopack, React Compiler), **React 19**, **TypeScript 5.9**
- **Tailwind CSS 4** + **shadcn/ui** (Radix primitives); design tokens in `src/app/globals.css`
- **PostgreSQL** via **Prisma 7** (driver adapter `@prisma/adapter-pg`)
- **Better Auth**: email and password, optional Google, anonymous guests, database-backed rate limits
- **Zod** validation; **Vitest** and **Playwright** tests
- Built for the **Vercel** and **Neon** free tiers. No other services: no Redis, queues, Python
  or LLM APIs.

## How recommendations work

The engine ([`src/lib/engine/`](src/lib/engine)) is deterministic, explainable TypeScript with
no machine learning. The full method, with formulas, complexity and limitations, is in
**[docs/recommendation-engine.md](docs/recommendation-engine.md)**. In short:

1. **Inventory.** Owned products are assessed as usable, running low or used up. Usable ones
   fill their step, and running-low ones create a replacement need. An empty inventory never
   means "buy everything": only steps the routine needs are planned, and a treatment only
   when you've chosen concerns.
2. **Hard filters.** These remove products containing an ingredient family you avoid
   (confirmed from recorded ingredients), products the brand describes only for other skin
   types, products without a verified price, sunscreens below SPF 30, treatments for none of
   your concerns, and private user-added products. Where only key ingredients are known, an
   avoided ingredient can't be ruled out: the plan adds a caution instead of a guarantee.
3. **Scoring** (configurable weights): skin type 30%, concerns 25%, ingredients 20%,
   affordability 15%, preferences 10%. A per-step preference filter runs first, so a cheaper
   product never wins by ignoring a stated preference.
4. **Optimisation.** The whole routine is chosen at once with an exact
   **multiple-choice 0/1 knapsack** (dynamic programming). Constraints: the budget, at most
   one product per step, and at most 2 strong leave-on actives (1 for sensitive skin). The
   objective is lexicographic: cover essential steps, then replacements, then maximise
   suitability. O(G·K·C·A) time, about 1–4 ms per plan. A **strict** budget is never
   exceeded. A **flexible** one stretches only to cover more essentials, never for extras,
   and the overspend is always shown.
5. **Prioritisation and explanations.** Every pick and every deferral carries its real
   reason: the trade-off against a closer match, the amount left after earlier items, or the
   actives limit.

## Getting started

Requirements: Node.js 20.9+ (developed on 22) and npm.

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then fill in BETTER_AUTH_SECRET (the file has a command for it)
npm run db:start            # local Postgres (Prisma dev server) in the background
npx prisma dev ls           # check the URL matches DATABASE_URL in .env
npm run db:deploy           # apply migrations
npm run db:seed             # load the curated catalogue
npm run dev                 # http://localhost:3000
```

The seed is idempotent. Re-running it updates product facts and adds only price observations
it hasn't stored before, so price history is never overwritten.

## Environment variables

All variables are documented in [`.env.example`](.env.example). Never commit `.env`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Postgres connection string (local dev server, or Neon's pooled string) |
| `BETTER_AUTH_SECRET` | Yes | Secret for signing sessions (32+ random bytes) |
| `BETTER_AUTH_URL` | Yes | Public URL of the app |
| `NEXT_PUBLIC_APP_URL` | Yes | Public URL of the app, available to the browser |
| `CRON_SECRET` | Production | Protects the daily clean-up route. Unset, the route is switched off. |
| `RATE_LIMIT_ENABLED` | No | `true`/`false` overrides the default (on in production, off elsewhere) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | No | Enable "Continue with Google". The button is hidden when unset. |
| `SHADOW_DATABASE_URL` | Local only | Used by `prisma migrate dev` when creating migrations |
| `TEST_DATABASE_URL` | Tests only | A separate database for integration and e2e tests (wiped on each run) |

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server (needs a migrated, seeded database at build time) |
| `npm run typecheck` | Regenerates route types and runs `tsc` |
| `npm run lint` | ESLint |
| `npm run test` | Unit and integration tests (Vitest) |
| `npm run test:unit` | Unit tests only (no database needed) |
| `npm run test:integration` | Integration tests against `TEST_DATABASE_URL` |
| `npm run test:e2e` | Playwright: builds the app against the test database and drives it on desktop and a phone |
| `npm run check` | Typecheck, lint, unit and integration tests |
| `npm run db:start` / `db:test:start` / `db:stop` | Start or stop the local dev and test database servers |
| `npm run db:migrate` | Create and apply a new migration (development) |
| `npm run db:deploy` | Apply pending migrations (CI / production). Never resets data. |
| `npm run db:seed` | Load or update the curated catalogue |
| `npm run db:cleanup-guests` | Run the clean-up by hand: inactive guests (30+ days) and expired rate-limit counters |

## Testing

```bash
npm run db:test:start             # once: a second, separate local database server
npx prisma dev ls                 # copy its URL into TEST_DATABASE_URL in .env
npx playwright install chromium   # once, for e2e
npm run check
npm run test:e2e
```

The integration and e2e setups wipe users in the test database. Before doing so, they prove
it is isolated from `DATABASE_URL`: they create a marker table through one URL and check it
can't be seen through the other. This matters because the local `prisma dev` server serves a
single database whatever name the URL uses.

- **Unit** (`tests/unit`):
  - the optimiser against brute force on 300 random instances;
  - every scoring component and filter;
  - the 14 engine scenarios from the brief (owned cleanser, strict ₹500, no sunscreen fits,
    excluded ingredient, outdated price, flexible budget, duplicates, incomplete data and
    more);
  - 400 random profiles on the real catalogue;
  - budget milestones against an exhaustive scan;
  - costs, inventory states, validation, formatting and the catalogue data itself.
- **Integration** (`tests/integration`):
  - real Better Auth flows: guest → sign-up keeps the guest's profile, products and plan
    (scenario 15); sign-in merges; deletion;
  - plan saving and de-duplication; swaps carried forward;
  - inventory ownership checks; private products;
  - data export without secrets;
  - atomic rate limits, including concurrent requests;
  - the clean-up route's authorisation.
- **End-to-end** (`tests/e2e`, desktop and Pixel 7):
  - onboarding → plan → sign-up keeps the plan → edit → export → delete;
  - adding an owned product, swapping, skipping, changing the budget, comparing, product
    pages;
  - catalogue, brand and price filters; product pages with and without a price; the
    illustration shown where there's no photo; mobile menu; no horizontal scrolling on the
    main pages at phone width.

## Project structure

```
data/catalogue/            Curated catalogue (JSON) and how it was sourced
docs/                      Recommendation engine: method, complexity, limitations
prisma/                    Schema, migrations, seed script
src/app/                   Routes (App Router)
  (main)/                  Pages with the site header and footer: plan, inventory, budget, compare, explore…
  onboarding/              Focused onboarding flow (own layout)
  api/auth/[...all]/       Better Auth handler
  api/account/export/      "Download my data"
  api/cron/cleanup/        Daily clean-up (Vercel Cron)
src/components/            UI by feature (plan, inventory, compare, catalogue, onboarding, account, layout, shared, ui)
src/lib/engine/            The recommendation engine (pure TypeScript, no I/O)
src/lib/                   Client-safe code: vocabulary, validation, formatting, pricing, auth client
src/server/                Server-only code: queries, plans, inventory, profile, guest merge, export, rate limits
tests/                     unit / integration / e2e and shared support code
```

## Database

PostgreSQL through Prisma. Migrations live in `prisma/migrations` and are applied with
`prisma migrate deploy`, which never drops data.

- **Money is integer paise**, formatted only for display.
- **Price history is append-only.** Each `ProductPrice` row is an observation with a source
  and a verification time. The current price is the most recently verified one. Prices older
  than 90 days are labelled "may be outdated" and count against affordability.
- **Plans are history.** Each `Routine` stores the full plan result, its items and ranked
  recommendations. A new row is written only when the result changes (fingerprinted), and old
  plans are never edited.
- **User-added products** are `USER_SUBMITTED` products owned by their creator. They are never
  shown to others or recommended, and are deleted when removed from the inventory.
- **Rate-limit counters** (`rate_limit`) are shared by Better Auth and the app, and cleaned
  daily.

## Security and privacy

- **Server-side validation** (Zod) on every action. Every inventory and plan query is scoped
  to the signed-in user (or guest), and tests check cross-user access fails.
- **Rate limits** (database-backed, so they hold across serverless instances), on in
  production:
  - sign-in 5/min and sign-up 10/hour per IP;
  - guest creation 30/hour per IP;
  - plan changes 40, profile saves 30 and inventory edits 80 per 10 minutes;
  - custom products 20/hour; data export 10/hour.
- **API responses** don't include other people's data, password hashes, tokens, IP addresses
  or user agents. Server logs record error types only.
- **What's stored, retention and controls** are described on the in-app `/privacy` page.
  Guests inactive for 30 days are deleted by the daily clean-up. Rate-limit counters are
  deleted after 24 hours.
- **Export:** "Download my data" returns the profile, budget, products (including private
  ones) and plans as JSON.
- **Deletion:** deleting an account removes all of it, through database cascades covered by
  tests.

## Catalogue: sourcing and limits

See [`data/catalogue/README.md`](data/catalogue/README.md). The catalogue has
**107 real products from seven brands**, recorded from each brand's own website on
24 December 2026:

| Brand | Products | Cleansers | Moisturisers | Sunscreens | Treatments | Full lists | Priced |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| The Derma Co | 57 | 18 | 11 | 12 | 16 | 0 | 57 |
| Foxtale | 15 | 3 | 4 | 4 | 4 | 15 | 15 |
| Minimalist | 2 | 2 | 0 | 0 | 0 | 2 | 2 |
| Simple | 2 | 2 | 0 | 0 | 0 | 0 | 2 |
| Cetaphil | 8 | 4 | 2 | 0 | 2 | 6 | 0 |
| Neutrogena | 11 | 4 | 4 | 1 | 2 | 10 | 0 |
| CeraVe | 12 | 5 | 3 | 2 | 2 | 2 | 0 |
| **Total** | **107** | **38** | **24** | **19** | **26** | **35** | **76** |

Cetaphil, Neutrogena and CeraVe don't show prices on their Indian websites. Their 31 products
can be browsed, filtered and compared, but the planner only recommends products with a
verified price, so plans draw on the 76 priced products.

Every product has:

- its source URL and check date;
- prices as listed, where the brand lists one (MRP recorded where a higher one is listed,
  never coupon prices);
- brand claims attributed to the brand;
- an honest ingredient-list status: `FULL` only where the brand publishes the complete list
  (copied verbatim), otherwise `KEY_ONLY`.

Nothing is invented. Fields the source doesn't state are left empty, and the UI says
"Not stated by the brand".

Each brand's `robots.txt` and agent guidance were checked first, and each page was read
once, slowly. Minimalist and Simple refused further requests after two product pages each,
so each contributes only two cleansers. Plum, Dot & Key, The Deconstruct and Re'equil ask AI
agents to sign requests with a method this project doesn't have, so none of their pages were
read. No official Indian Bioderma site could be reached. Coverage is still uneven, and the
catalogue README lists the gaps.

**Product photos.** The app can show a product photo with its credit and licence. It uses
`next/image` with local files only and a fixed-size box, so there's no layout shift, and it
falls back to a neutral illustration. No photos are in use yet. The brands' terms don't permit
reuse. Openly licensed photos from Open Beauty Facts were tried, then withdrawn before commit,
because that site's `robots.txt` asks AI agents not to access it. The catalogue README
describes this and how to add photos properly.

## Deploying (Vercel + Neon, free tiers)

1. **Database.** Create a Neon project. Note both connection strings: the **pooled** one (for
   the app) and the **direct** one (for migrations).
2. **Migrate and seed** from your machine, against Neon's direct string:
   ```bash
   DATABASE_URL="<neon direct url>" npm run db:deploy
   DATABASE_URL="<neon direct url>" npm run db:seed
   ```
   The build reads the catalogue from the database, so this must happen before the first deploy.
3. **Vercel project.** Import the repository. The defaults are correct (`npm install` runs
   `prisma generate`, then `next build`). Set these environment variables:
   - `DATABASE_URL`: Neon's pooled string;
   - `BETTER_AUTH_SECRET`: a new random value, not your local one;
   - `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL`: the production URL;
   - `CRON_SECRET`: a long random value;
   - optionally the Google variables, with redirect URI `<BETTER_AUTH_URL>/api/auth/callback/google`.
4. **Deploy.** `vercel.json` schedules `/api/cron/cleanup` daily at 03:00 India time (Vercel
   Cron, included on the Hobby plan). Leave `RATE_LIMIT_ENABLED` unset: limits are on in
   production.
5. **Later schema changes:** run `npm run db:deploy` against the direct URL before deploying
   code that needs them.

## Known limitations

- **Uneven catalogue** (see above). Over half the products are from one brand, Minimalist and
  Simple have only two cleansers each, and 72 products record key ingredients only. Only 76
  products have a price, so plans draw on four brands. Plans can only be as good as the
  catalogue.
- **Prices go stale.** They were checked on 24 December 2026. After 90 days they're flagged as
  possibly outdated and score lower until re-checked. Refreshing prices is a manual, dated
  update.
- **No product photos yet.** Neutral illustrations are shown instead of guessed or
  unlicensed images (see the catalogue section).
- **No password reset or email verification.** Both need an email-sending service, which this
  free-tier build doesn't include.
- **Google sign-in** works when configured but hasn't been tested against a live Google
  project.
- **Unknown product URLs** render a "not found" page with `noindex` but an HTTP 200 status, a
  consequence of streaming with Cache Components. Unmatched routes return a real 404.
- **Rate limits are per IP** and fixed-window. People sharing an IP share limits, and there's
  no CAPTCHA.
