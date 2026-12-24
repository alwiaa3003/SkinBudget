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
5. **No automated scraping.** Data is collected once, reviewed, and committed. Refreshing prices
   is a deliberate, dated update.

## Current contents

- **Brand:** The Derma Co (thedermaco.com)
- **Products:** 57 (18 cleansers, 11 moisturisers, 12 sunscreens, 16 treatments), including
  size variants as separate products
- **Checked:** 24 December 2026
- **Ingredient lists:** all `KEY_ONLY`. The source lists highlighted actives, not full INCI lists.

### How this batch was collected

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

### Coverage and known gaps

- **One brand.** Collecting other Indian brands (for example Minimalist, Foxtale, Aqualogica,
  Plum, Dot & Key, mCaffeine, Re'equil, The Deconstruct) was attempted on 24 December 2026
  through each brand's public product listing. Every request was rate-limited ("too many
  requests", HTTP 429) and returned no product data. Following principle 5, there was no
  attempt to get around that, and no data was taken from memory or third-party aggregators.
  Those brands are missing until their data can be collected legitimately.
- **Key ingredients only.** No product has a full INCI list recorded, so the app never
  treats an ingredient as confirmed absent (except fragrance, where the brand states the
  product is fragrance-free).
- **Prices age.** Prices are flagged as possibly outdated 90 days after their check date, and
  the planner scores them lower until a newer observation is added.
- **No images.** Product photos aren't stored. The app shows neutral illustrations rather than
  risk showing an image of a different product.

## Adding products

Add the brand to `brands.json` if it's new, add any new ingredients to `ingredients.json`, then
add products following the existing entries. Use `"verificationStatus": "VERIFIED"` only with a
`sourceUrl` and `verifiedAt`. Run `npm run test:unit` to validate, then `npm run db:seed`.
