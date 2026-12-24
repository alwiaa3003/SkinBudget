# Catalogue data

The curated product catalogue SkinBudget is seeded from (`npm run db:seed`).

| File | Contents |
| --- | --- |
| `brands.json` | Brands: slug, name, website |
| `ingredients.json` | Ingredients with a short neutral description and the "families" used for exclusions and preferences (for example `salicylic-acid` → `bha`) |
| `products.json` | Products with key ingredients, brand-stated attributes and price observations |

The format is enforced by `src/lib/catalogue/schema.ts`. `tests/unit/catalogue-data.test.ts`
checks these files on every test run, and the seed refuses to load invalid data.

## Principles

1. **Real products only.** Nothing is invented. A field the source doesn't state is left empty
   (`null` or `[]`) and the app shows "Not stated by the brand".
2. **Claims are attributed.** Skin types, concerns, claims ("fragrance-free", "no white cast"),
   SPF and PA ratings are recorded only when the brand states them, and the UI labels them as
   the brand's claims.
3. **Every price has a source and a date.** A price observation records the selling price, the
   MRP (if a higher one is listed), the source URL and the date it was checked. Prices are
   never edited in place. A newer observation is added instead, so history is kept.
4. **Ingredient lists are honest about gaps.** `ingredientListStatus` is `FULL` only when the
   complete INCI list was recorded. `KEY_ONLY` means only the ingredients the brand
   highlights are known. Where a list isn't complete, the absence of an ingredient is never
   treated as confirmed.
5. **No bulk or repeated scraping.** Each source page is read once, one request at a time with
   pauses, and only where the site's `robots.txt` and published agent guidance allow it. The
   first refusal from a site ends collection there, with no retry and no workaround. Data is
   reviewed and committed; refreshing prices is a deliberate, dated update.

## Current contents

All 74 products were checked on **24 December 2026**. Every product and every price cites the
official product page it came from.

| Brand | Website | Products | Cleansers | Moisturisers | Sunscreens | Treatments | Ingredient lists | Prices |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| The Derma Co | thedermaco.com | 57 | 18 | 11 | 12 | 16 | Key ingredients only | ₹229–₹1,599 |
| Foxtale | foxtale.in | 15 | 3 | 4 | 4 | 4 | Full (as published) | ₹249–₹645 |
| Minimalist | beminimalist.co | 2 | 2 | 0 | 0 | 0 | Full (as published) | ₹284 each |
| **Total** | | **74** | **23** | **15** | **16** | **20** | | |

The Derma Co entries include size variants as separate products. The Foxtale and Minimalist
entries record one size each: the size the product page shows by default.

## Sources

Only the brands' own websites were used. No retailer, marketplace, aggregator or memory was used
for any value.

### Batch 1: The Derma Co

1. The brand's public product listing on its own website was read once, on 24 December 2026
   (250 listings). It provides each product's title, sizes, current selling price, listed MRP
   and product page URL.
2. Face products in the four categories were shortlisted (63). Body care, hair care, make-up,
   lip care and combo packs were left out, and a few shortlisted items were dropped during
   review. This batch is not the brand's complete range.
3. For each product, the key ingredients (with stated concentrations), skin types, concerns,
   claims, texture, finish, SPF and PA rating were taken from the brand's own product
   description. Descriptions in `products.json` are short neutral summaries that attribute
   claims to the brand ("the brand says…").
4. Each product's `sourceUrl` points to its page on the brand's site. Every price observation
   cites the same page and the check date.

### Batch 2: Foxtale and Minimalist

1. **Permission checked first.** Each brand's `robots.txt` and its published guidance for AI
   agents (`/llms.txt`) were read before any product page:
   - Foxtale's `robots.txt` names Anthropic's and other AI agents (`ClaudeBot`,
     `Claude-User`, `anthropic-ai` and others) and gives each of them `Allow: /`. It also points
     agents to its catalogue index (`/llms.txt`).
   - Minimalist's agent guidance says AI systems "may retrieve, summarize, quote, and cite
     public product … pages", asks for attribution with a link to the source page (each
     product's `sourceUrl` does this), and names its product sitemap as the preferred list of
     product URLs.
2. **Product URLs came from the brands' own sitemaps**, never guessed. Kits, gift sets, body,
   hair, lip, eye, toner and peel products were left out, along with duplicate listings of the
   same product.
3. **Each product page was read once**, one request at a time (about 8 seconds apart for
   Minimalist and 15 seconds for Foxtale). The requests used a user agent that described the
   purpose and didn't pretend to be a browser.
4. **Values were taken from the page itself and checked by script against the saved page**
   before being added:
   - **Size and price:** the page's default size and its price, from the page's structured
     product data (schema.org offers and the store's product data). They were cross-checked
     against the price shown at the top of the page.
   - **MRP:** Minimalist lists a higher MRP (₹299 against a selling price of ₹284), and both are
     recorded. Foxtale's top price is its MRP and list price. The second, lower figure it shows
     is the price after a coupon applied automatically ("flat 15% off"). That depends on a
     promotion, so it isn't recorded, and no separate MRP is recorded because it equals the
     price.
   - **Ingredient lists:** copied verbatim from the page's "All Ingredients" (Minimalist) or
     "Full Ingredient List" (Foxtale) section, and recorded as `FULL`. Foxtale pages repeat
     the list, and every copy was checked to be identical.
   - **Skin types, concerns, claims, texture, finish, SPF and PA:** recorded only where the
     page states them, and each has a supporting phrase on the page. The brands' "helps with"
     labels were mapped to SkinBudget's concerns with fixed rules:

     | Brand's label | Concern recorded |
     | --- | --- |
     | Hydration | Dryness |
     | Glow or radiance | Dullness |
     | Tan, pigmentation or even tone | Pigmentation |
     | Dark spots or blemishes | Dark spots |
     | Oil control | Oiliness |
     | Acne control | Acne |
     | Rough or uneven texture | Uneven texture |
     | Redness (only when the brand mentions redness) | Redness |

     "All skin types" is recorded as all five types.

## Brands and pages that couldn't be used

- **Minimalist (beminimalist.co): stopped after 2 products.** The first two product pages
  loaded normally (Salicylic Acid + LHA 2% Cleanser, B12 + Oat Extract 6.5% Gentle Cleanser).
  The next request, for `/products/aquaporin-booster-05-cleanser`, was refused with HTTP 429
  ("local_rate_limited"). Collection from the site stopped there, with no retry. These 14
  shortlisted pages were not read:
  - **Cleanser:** `alpha-lipoic-glycolic-07-cleanser`.
  - **Moisturisers:** `ceramides-0-3-madecassoside`, `vitamin-b5-10-moisturizer`,
    `marula-05-moisturizer`, `vitamin-b12-repair-complex-5-5-face-moisturizer`.
  - **Sunscreens:** `multi-vitamin-spf-50`, `spf-60-silymarin`,
    `light-fluid-spf-50-sunscreen`.
  - **Treatments:** `niacinamide-10-with-matmarine`, `salicylic-acid-2`, `alpha-arbutin-2`,
    `vitamin-c-ethyl-ascorbic-acid-10-acetyl-glucosamine-1`, `retinol-0-3-q10`,
    `2-hyaluronic-acid`.
- **Plum (plumgoodness.com): no product pages read.** Plum's guidance for AI agents allows
  reading public product pages only if the requests follow its agent-identification rules. For
  server-to-server requests that means signing them with Shopify's Web Bot Auth, which this
  collection method can't do. Only its `robots.txt` and agent guidance were read. Plum's data
  could be added by hand from a browser, or by a fetcher that supports Web Bot Auth.
- **Earlier attempts on 24 December 2026.** Requests for the bulk product listings
  (`/products.json`) of Minimalist, Foxtale, Aqualogica, Plum, Dot & Key, mCaffeine, Re'equil
  and The Deconstruct were all refused with HTTP 429 ("too many requests") and returned no
  product data. Aqualogica, Dot & Key, mCaffeine, Re'equil and The Deconstruct weren't tried
  again.

## Known data limitations

- **Uneven brand coverage.** The Derma Co has 57 products, Foxtale 15 and Minimalist only 2
  cleansers, with no Minimalist moisturiser, sunscreen or treatment. Neither new brand is
  complete.
- **The Derma Co lists are key ingredients only.** For those products the app never treats an
  ingredient as confirmed absent (except fragrance, where the brand states the product is
  fragrance-free) and tells users to check the pack. Foxtale and Minimalist products have full
  lists, so for them absence can be confirmed.
- **Most Foxtale products contain fragrance.** Their lists include "Allergen free Fragrance", so
  the planner treats them as containing fragrance and excludes them for anyone avoiding it. The
  12% Niacinamide Clarifying Serum is the only Foxtale product here without fragrance.
- **Contradictions on brand pages, and how they were handled:**
  - **Oil Balancing Moisturizer (Foxtale):** the description calls it "fragrance-free", but
    the brand's own ingredient list includes fragrance. The claim isn't recorded, and the
    product description says so.
  - **15% Pure Vitamin C Serum (Foxtale):** the description mentions EGCG, which isn't on
    the published ingredient list. EGCG isn't recorded.
  - **Tri-Butter Nourishing Ceramide Moisturizer (Foxtale):** it's positioned for dry skin,
    but its "For" field says all skin types. All skin types are recorded, and the description
    mentions both.
- **Ingredients read cautiously:**
  - **Counted as present:** lactic acid in the Minimalist cleansers counts as an AHA (it may
    only adjust pH). The UV filter diethylamino hydroxybenzoyl hexyl benzoate in some Foxtale
    moisturisers and serums counts as a chemical UV filter. "Propylene glycol dicaprylate"
    counts as propylene glycol.
  - **Not counted:** "BHA" in Foxtale's retinol serum is butylated hydroxyanisole, an
    antioxidant, not salicylic acid, so it isn't counted as a BHA.
  - **Vitamin C:** sodium ascorbate counts as vitamin C. This batch led to the engine's
    vitamin C pattern being extended to recognise ascorbate salts.
- **The tinted sunscreen** is one entry for all its shades, which have the same price. Its
  cosmetic "evens skin tone" and "pore blurring" labels aren't recorded as concerns.
- **Prices age and promotions change.** Prices are flagged as possibly outdated 90 days after
  their check date, and the planner scores them lower until a newer observation is added.
  Foxtale's coupon prices often differ from the list price recorded here.
- **No images.** Product photos aren't stored. The app shows neutral illustrations rather than
  risk showing an image of a different product.

## Adding and verifying products

1. **Check permission first.** Read the brand's `robots.txt` and any agent guidance (`/llms.txt`,
   terms). Continue only if they allow reading product pages the way you plan to. Otherwise
   collect by hand from a browser, or leave the brand out and record why here.
2. **Find product URLs** from the brand's sitemap or catalogue pages. Never guess URLs.
3. **Read each page once**, with pauses of at least several seconds and an honest user agent. At
   the first refusal (403, 429 or a challenge page), stop using that site and record it here.
4. **Record the price shown on the page** for the size you record. Record an MRP only when the
   page lists a higher one. Never record a coupon, cart or app-only price.
5. **Use `FULL` only for a complete published list**, copied verbatim. Otherwise use `KEY_ONLY`
   with the ingredients the brand highlights. Add any new ingredient to `ingredients.json` with a
   short, neutral description, and tag families only where the ingredient clearly belongs to them.
6. **Record skin types, concerns, claims, texture, finish, SPF and PA** only in the brand's own
   words, using the mapping table above. Leave out claims the brand's own page contradicts, and
   note them under "Known data limitations".
7. **Never edit or remove an existing price.** To refresh a price, add a new price observation
   with its own date.
8. **Validate and seed.** Run `npm run test:unit`, which validates the files: references,
   duplicate products and sizes, dates, contradicted fragrance-free claims and more. Then run
   `npm run db:seed`, which only adds or updates catalogue rows and never removes price history.
   Update the tables in this file.
