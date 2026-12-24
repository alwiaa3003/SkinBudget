# The SkinBudget recommendation engine

SkinBudget turns a person's answers, their budget and the products they already own into a
complete skincare routine and a prioritised shopping list. This document describes how,
precisely enough to check the code against it.

The engine is plain TypeScript in [`src/lib/engine/`](../src/lib/engine). It is:

- **Deterministic.** The same inputs (including the clock) always give the same plan. Ties
  are broken by fixed rules, never by chance.
- **Explainable.** Every number and sentence in a plan comes from a recorded reason (a
  score note, an exclusion or a budget calculation). Nothing is generated freely.
- **Not machine learning.** No model, no LLM and no training data. The weights are fixed,
  documented and configurable.
- **Not clinical.** Scores measure how closely a product's *published* description matches
  a person's *answers*. They don't measure whether a product works or is safe for anyone.

## Modules

| Module | Responsibility |
| --- | --- |
| [`types.ts`](../src/lib/engine/types.ts) | Inputs (`EngineInput`) and the serialisable `PlanResult` |
| [`config.ts`](../src/lib/engine/config.ts) | Weights and thresholds, `resolveConfig()` with validation |
| [`families.ts`](../src/lib/engine/families.ts) | Ingredient families (e.g. salicylic acid → `bha`), present / absent / unknown |
| [`preferences.ts`](../src/lib/engine/preferences.ts) | Product preferences (fragrance-free, oil-free, no white cast…): met / missed / unknown |
| [`inventory.ts`](../src/lib/engine/inventory.ts) | Usable / running low / used up for each owned product |
| [`costs.ts`](../src/lib/engine/costs.ts) | Pack life, monthly cost and unit price, in integer paise |
| [`filter.ts`](../src/lib/engine/filter.ts) | Hard exclusions and the preference filter |
| [`score.ts`](../src/lib/engine/score.ts) | The five weighted score components |
| [`optimise.ts`](../src/lib/engine/optimise.ts) | Exact multiple-choice knapsack solver (dynamic programming) |
| [`prioritise.ts`](../src/lib/engine/prioritise.ts) | Orders purchases into Buy first / Can wait / Optional |
| [`explain.ts`](../src/lib/engine/explain.ts) | Turns notes and exclusions into sentences |
| [`schedule.ts`](../src/lib/engine/schedule.ts) | Morning and evening order |
| [`plan.ts`](../src/lib/engine/plan.ts) | `generatePlan()`: the pipeline below |
| [`fit.ts`](../src/lib/engine/fit.ts) | Scores one product outside a plan (product and compare pages), identically |
| [`milestones.ts`](../src/lib/engine/milestones.ts) | Smallest budgets that cover the essentials / everything |

The engine has no database or framework code. The server layer
([`src/server/engine-data.ts`](../src/server/engine-data.ts), [`src/server/plan.ts`](../src/server/plan.ts))
loads the catalogue and the person's data, calls `generatePlan()` and saves the result.

## Inputs

```ts
generatePlan({
  profile,   // skin type, concerns, sensitivities, excluded / preferred ingredient families, product preferences
  budget,    // monthly budget in paise, STRICT or FLEXIBLE with a flex percentage
  inventory, // owned products with optional % left, purchase date, user's own pack-life estimate
  catalogue, // public products with their latest price observation
  request,   // the person's own choices: pinned products per step, skipped steps
  now,       // the clock, passed in so plans are reproducible
});
```

Routine steps are **cleanser, moisturiser and sunscreen (essential)** and **treatment
(optional)**. All money is integer paise.

## The pipeline

### 1. What the person already owns

Each owned product is assessed ([`inventory.ts`](../src/lib/engine/inventory.ts)):

| Information | Rule |
| --- | --- |
| % left given | 0% → **used up**. ≤ 25%, or ≤ 14 days left at typical use → **running low**. Otherwise **usable**. |
| Only a purchase date | Days left = pack life − days since purchase; ≤ 14 → **running low**. A date alone never marks a product used up (people use things at different rates). |
| Nothing | **Usable.** An empty inventory field never implies a purchase is needed. |

Pack life is `size ÷ daily use` (cleanser 1.5, moisturiser 1, sunscreen 1.25, treatment
0.3 ml or g a day, configurable). A person's own estimate always replaces it.

For each step, the best usable owned product that doesn't contain an ingredient they avoid
fills it. Others are reported as spare, used up or conflicting, never silently dropped.
If every owned product in a step is running low, the step needs a **replacement**.

Strong leave-on actives in owned products (AHA, BHA, retinoids, benzoyl peroxide,
vitamin C, azelaic acid) count against the routine's limit: **2, or 1 for sensitive skin**.
Cleansers are rinse-off and don't count.

### 2. What the routine needs

| Step state | Result |
| --- | --- |
| Owned and usable | Nothing to buy |
| Owned, all running low | `replacement` group |
| Skipped by the person ("Not now") | Nothing to buy; listed under "Steps not in this plan" |
| Treatment with no concerns chosen | Not needed (never forced) |
| Otherwise | `essential` group (cleanser, moisturiser, sunscreen) or `optional` group (treatment) |

### 3. Hard exclusions ([`filter.ts`](../src/lib/engine/filter.ts))

A product can't be suggested for purchase if any of these hold, whatever its price:

- it **contains an ingredient family the person reacts to or wants to avoid**, confirmed
  from its recorded ingredients;
- the brand describes it **only for other skin types** (not applied for "sensitive" or
  "not sure", where silence isn't a mismatch);
- it has **no verified price** (a plan is never built on an unknown price);
- it is a **sunscreen below SPF 30** or with no stated SPF;
- it is a **treatment that targets none of the person's concerns**;
- it was **added by a user** (private products are never recommended to others).

**Incomplete ingredient lists.** Every catalogue product records whether its list is
`FULL` or `KEY_ONLY`. An avoided family counts as *present* if any recorded ingredient
belongs to it, and as *absent* only with a full list, or a brand claim for fragrance.
Otherwise it is *unknown*. Unknown never excludes a product, because that would exclude
almost everything. It lowers the ingredient score (below) and adds a caution telling the
person to check the pack. The plan never says a key-only product is free of an
ingredient.

**Prices older than 90 days** are kept but flagged in the plan, and their affordability
score is multiplied by 0.75. Setting `outdatedPricePolicy: "exclude"` makes them a hard
exclusion instead.

### 4. Scoring ([`score.ts`](../src/lib/engine/score.ts))

Each eligible product gets five components between 0 and 1, then a weighted sum:

| Component | Weight | Value |
| --- | --- | --- |
| Skin type | 30% | Brand lists the person's type, or all types: 1. Related type (combination ↔ oily/normal): 0.6. Not stated: 0.5. Other types only: 0.1 (0.4 sensitive, 0.5 not sure). |
| Concerns | 25% | Share of the person's concerns the brand says it targets. 0.5 if they chose none. |
| Ingredients | 20% | Preferred families present ÷ min(preferred, 2). With avoided families: 0.7 × that + 0.3 × (avoided families confirmed absent ÷ avoided). |
| Affordability | 15% | 0.5 × (1 − price ÷ budget) + 0.5 × clamp(1.5 − unit price ÷ category median unit price). × 0.75 if the price is outdated. |
| Preferences | 10% | Average over applicable preferences of met 1, unknown 0.5, missed 0. 0.5 if none apply. |

Weights live in `DEFAULT_ENGINE_CONFIG.weights`. `resolveConfig()` rejects negative weights
and weights that don't sum to 1. The UI shows `round(total × 100)` as "Fit", always with
"not a clinical rating".

The **category median unit price** uses priced public products only, so one person's private
product never changes anyone else's scores.

### 5. The preference filter

Within each step, only products that miss the **fewest** declared preferences go forward.
This runs before the budget is considered, so a cheaper product can never beat a pricier
one by ignoring a preference the pricier one meets. If no product in a step meets a
preference, nothing is removed for it and the plan says so.

### 6. Optimisation ([`optimise.ts`](../src/lib/engine/optimise.ts))

Choosing products for the whole routine is a **multiple-choice 0/1 knapsack** with an extra
constraint:

- **Groups:** one per step that needs a purchase. Pick at most one option per group, which
  makes duplicates impossible.
- **Cost:** price in paise. **Capacity:** the monthly budget.
- **Second resource:** strong leave-on actives, capacity = the limit minus those already
  owned. A replacement for an owned product with an active adds none.
- **Value:** a vector compared **lexicographically**:

  1. essential steps covered;
  2. replacements covered;
  3. suitability: Σ round(score × 10 000), optional items × 0.8.

Lexicographic values encode priorities that must never be traded. Covering one more
essential step beats any score improvement, and suitability decides only between plans with
equal coverage. Component-wise addition preserves lexicographic order, so the standard
recurrence stays exact:

```
dp[c][a] = best value with exactly cost c and a actives
for each group g:
  next = dp                                   (choose nothing from g)
  for each option o in g, each (c, a) reachable:
    next[c + cost(o)][a + actives(o)] = max(next[…], dp[c][a] + value(o))
```

Backpointers reconstruct the choice. Among equal values the cheaper plan wins, then the
earlier option (options are pre-sorted by score, price, then slug), so results are stable.

**Cost units.** Costs are measured in the GCD of all option prices (normally ₹1, since
catalogue prices are whole rupees), and capacity is rounded down to that unit, which is
exact. If the table would exceed 250 000 units, a coarser unit of at least ₹1 is used,
with prices rounded **up** and capacity **down**. The budget is still never exceeded, but a
combination that fits only by a small margin may be missed, and the result reports
`exact: false`.

**Complexity.** Time O(G · K · C · A) and memory O(G · C · A), where G ≤ 4 groups, K =
options per group, C = capacity in units and A = active limit + 1 ≤ 3. At ₹10,000 with the
current catalogue that is about 120 000 states. One plan takes about 1.4 ms (4 ms at
₹10,000) on a laptop.

**Why not sort by score or price?** Greedy choices fail on whole routines. The best
cleanser can leave too little for any sunscreen, while slightly cheaper choices would
cover every step. The knapsack considers all combinations at once. Tests compare it against
brute-force enumeration on 300 random instances.

**Flexible budgets.** In flexible mode a second run uses only essential and replacement
groups, with capacity raised by the chosen percentage. Its result is used only if it covers
strictly more essential steps or replacements. The allowance is never spent on a better
score or on optional extras. Any overspend is reported item by item (`usesFlex`) and in a
warning.

### 7. Purchases, deferrals and their reasons

For each group:

- **Chosen:** the plan explains why it fits (skin, concerns, ingredients, value), and if
  a better-scoring product exists, the exact trade-off: "would take your plan to ₹X, over
  your ₹Y budget", or "would put more than N strong actives in your routine".
- **Not chosen:** the best option is still shown as *deferred*, with the precise reason:
  the cheapest suitable product costs more than the whole budget; or "after the items above,
  ₹X is left this month"; or the actives limit. Optional items are always measured against
  the strict budget, since they never use the flexible allowance.

### 8. Prioritisation ([`prioritise.ts`](../src/lib/engine/prioritise.ts))

| Order | Band | Label |
| --- | --- | --- |
| 1 | Essential, fits | **Buy first** |
| 2 | Replacement, fits | Can wait |
| 3 | Replacement, doesn't fit | Can wait |
| 4 | Essential, doesn't fit | Can wait |
| 5 | Optional, fits | Optional |
| 6 | Optional, doesn't fit | Optional |

Ties go to fewer days left, then (for deferred items) lower price, then the fixed step
order.

### 9. Alternatives, schedule and budget summary

- **Alternatives** per step: other eligible products ranked by score, at most 5, each with
  its own reasons, its price difference ("₹X less than the current suggestion") and whether
  swapping keeps the plan within budget, within the flexible limit or over. Alternatives are
  never described as equivalent, and the compare page says so.
- **Pins and skips.** "Use this instead" pins a product to its step. "Not now" skips a
  step. Both persist into later plans. A pin that is no longer eligible (for example, the
  person now avoids one of its ingredients) is ignored with a warning, never forced.
- **Schedule:** cleanser → treatment → moisturiser → sunscreen (morning). Vitamin C
  without a retinoid goes in the morning, other treatments in the evening. The notes are
  general (follow the pack's directions, introduce products one at a time), never medical
  instructions.
- **Budget summary:** upfront spend, optional spend, remaining, overspend, the monthly
  running cost of the whole routine including owned products, and the minimum needed to
  cover every essential step. When the budget can't cover the essentials, the plan says
  which steps wait and how much more would cover them.

### 10. Costs ([`costs.ts`](../src/lib/engine/costs.ts))

- **Upfront:** the price paid at checkout.
- **Monthly:** `price × 30 ÷ pack days`. A ₹400 tube lasting 60 days costs ₹200 a month.
  Shown rounded to whole rupees, marked "≈" as an estimate.
- **Unit price:** paise per ml or g, for comparing sizes.

### 11. Budget milestones ([`milestones.ts`](../src/lib/engine/milestones.ts))

The budget planner shows the smallest budget on the slider's scale that covers every
essential step, and the smallest that covers everything. Each probe re-runs the full engine,
so the answer respects preferences, exclusions and the actives limit rather than adding up
prices.

- *Every essential step* is **monotone** in the budget (coverage is the first objective, and
  a larger budget only adds feasible choices), so binary search is exact: O(log n) runs.
- *Everything* is **not** monotone. With more money, the optimiser may prefer better-fitting
  essentials over an optional extra, so it's found by scanning upward from the essentials
  milestone. Tests check both against an exhaustive scan.

The search takes about 28 ms per page view on the current catalogue.

## Persistence

[`src/server/plan.ts`](../src/server/plan.ts) saves every plan as a `Routine` with:

- the full `PlanResult` as JSON, so a plan reads back exactly as shown;
- one `RoutineItem` per owned, bought, deferred and optional step;
- ranked `Recommendation` rows with score breakdowns.

A SHA-256 fingerprint of the result (excluding its timestamp) prevents duplicate rows when
nothing changed. Old plans are never rewritten. When a guest signs up, their plans move with
them. If the account kept its own newer answers, a fresh plan is generated from those.

## Testing

| Suite | What it proves |
| --- | --- |
| `tests/unit/engine/optimise.test.ts` | DP equals brute force on 300 random instances; capacity and actives limits; units; ties |
| `tests/unit/engine/scoring-filtering.test.ts` | Config validation, families, exclusions, every score component |
| `tests/unit/engine/inventory-costs.test.ts` | Inventory states, pack life, monthly cost, unit price |
| `tests/unit/engine/plan.test.ts` | The 14 product scenarios (owned cleanser, strict ₹500, no sunscreen fits, excluded ingredient, only optional missing, outdated price, budget change, no valid combination, inventory change, monthly vs upfront, flexible budget, duplicates, incomplete preferences, incomplete ingredient info), pins, skips, actives, determinism |
| `tests/unit/engine/real-catalogue.test.ts` | 400 random profiles on the real catalogue: within budget, one product per step, no avoided family, explanations present |
| `tests/unit/engine/milestones-fit.test.ts` | Milestones match an exhaustive scan; essential coverage is monotone; fit equals plan scores |
| `tests/integration/*` | Plans saved and de-duplicated; swaps carried forward; guest plan preserved on sign-up (scenario 15); inventory ownership checks |

## Limitations

- **Catalogue coverage.** Every plan is limited to the catalogue: currently 107 products from
  seven brands, 57 of them from The Derma Co. Only the 76 products with a verified price can be
  recommended: those from The Derma Co, Foxtale, Minimalist and Simple. The 31 Cetaphil,
  Neutrogena and CeraVe products have no price, because those brands don't publish one, so
  they're hard-excluded ("no verified price") and never planned. A better product that isn't
  listed, or has no price, can't be suggested.
- **Key-only ingredient lists.** 72 products record the brand's highlighted ingredients only
  (The Derma Co, Simple and some Cetaphil, Neutrogena and CeraVe products). For them an avoided
  ingredient can be flagged as unknown but never ruled out. The 35 products with complete
  published lists are read by conservative INCI patterns. For example, sodium ascorbate and
  3-O-ethyl ascorbic acid count as vitamin C, and homosalate and octocrylene count as
  chemical UV filters.
- **Brand claims are taken as stated.** Skin types, concerns, SPF and "fragrance-free" come
  from the brand and aren't independently tested.
- **Pack life is an estimate** from typical daily amounts. People's own estimates replace it.
- **Treatments are one step.** The engine suggests at most one optional treatment and
  doesn't build multi-active regimens, which is deliberate for a non-medical tool.
- **Weights are judgement, not evidence.** They are documented and configurable, and don't
  come from clinical data.
