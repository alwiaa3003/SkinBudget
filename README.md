# SkinBudget

A budget-first skincare planner for India. Tell SkinBudget your monthly budget, your skin and
what's already on your shelf. It builds a complete routine and a prioritised shopping list from
real products sold in India, with prices in rupees and every price traceable to its source.

**Live site:** https://skin-budget-thov.vercel.app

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
no machine learning. In short:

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
