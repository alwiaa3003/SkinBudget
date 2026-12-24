# Catalogue data

The curated product catalogue SkinBudget is seeded from (`npm run db:seed`).

| File | Contents |
| --- | --- |
| `brands.json` | Brands: slug, name, website |
| `ingredients.json` | Ingredients with a short neutral description and the "families" used for exclusions and preferences (for example `salicylic-acid` → `bha`) |
| `products.json` | Products with key ingredients, brand-stated attributes, price observations and (optionally) a photo record |

The format is enforced by `src/lib/catalogue/schema.ts`. `tests/unit/catalogue-data.test.ts`
checks these files on every test run, and the seed refuses to load invalid data.

## Principles

1. **Real products only.** Nothing is invented. A field the source doesn't state is left empty
   (`null` or `[]`) and the app shows "Not stated by the brand".
2. **Claims are attributed.** Skin types, concerns, claims ("fragrance-free", "no white cast"),
   SPF and PA ratings are recorded only when the brand states them, and the UI labels them as
   the brand's claims. SkinBudget hasn't tested any of them.
3. **Every price has a source and a date.** A price observation records the selling price, the
   MRP (if a higher one is listed), the source URL and the date it was checked. Prices are
   never edited in place. A newer observation is added instead, so history is kept. A product
   whose brand publishes no price is recorded without one (`brandListsNoPrice: true`). It can be
   browsed and compared, but the planner never recommends a product without a verified price.
4. **Ingredient lists are honest about gaps.** `ingredientListStatus` is `FULL` only when the
   complete INCI list was recorded. `KEY_ONLY` means only the ingredients the brand
   highlights are known. Where a list isn't complete, the absence of an ingredient is never
   treated as confirmed.
5. **No bulk or repeated scraping.** Each source page is read once, one request at a time with
   pauses, and only where the site's `robots.txt` and published agent guidance allow it. The
   first refusal from a site ends collection there, with no retry and no workaround. Data is
   reviewed and committed; refreshing prices is a deliberate, dated update.
6. **Photos only with clear permission.** A product photo is stored only when its reuse is
   permitted and it was obtained in a way the source allows. It must show exactly that product
   and pack size. Otherwise the app shows a neutral illustration. See "Product photos" below.

## Current contents

All 107 products were checked on **24 December 2026**. Every product cites the official product
page it came from, and every recorded price cites the same page.

| Brand | Website | Products | Cleansers | Moisturisers | Sunscreens | Treatments | Full lists | Key-only lists | With a price | Prices |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| The Derma Co | thedermaco.com | 57 | 18 | 11 | 12 | 16 | 0 | 57 | 57 | ₹229–₹1,599 |
| Foxtale | foxtale.in | 15 | 3 | 4 | 4 | 4 | 15 | 0 | 15 | ₹249–₹645 |
| Minimalist | beminimalist.co | 2 | 2 | 0 | 0 | 0 | 2 | 0 | 2 | ₹284 each |
| Simple | simpleskincare.in | 2 | 2 | 0 | 0 | 0 | 0 | 2 | 2 | ₹490 each |
| Cetaphil | cetaphil.in | 8 | 4 | 2 | 0 | 2 | 6 | 2 | 0 | Not listed by the brand |
| Neutrogena | neutrogena.in | 11 | 4 | 4 | 1 | 2 | 10 | 1 | 0 | Not listed by the brand |
| CeraVe | ceraveindia.com | 12 | 5 | 3 | 2 | 2 | 2 | 10 | 0 | Not listed by the brand |
| **Total** | | **107** | **38** | **24** | **19** | **26** | **35** | **72** | **76** | |

- **76 products have a verified price** and can appear in plans. The other **31** (all Cetaphil,
  Neutrogena and CeraVe products) have no price, because those brands' Indian websites don't
  show one. They're in the catalogue for browsing, filtering and comparing.
- **No product has a photo** at the moment. Every product shows the neutral category
  illustration (see "Product photos").
- The Derma Co entries include size variants as separate products. The other brands record one
  size each.

## Sources

Only the brands' own websites were used for product facts and prices. No retailer, marketplace,
aggregator or memory was used for any value.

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
     page states them, and each has a supporting phrase on the page. The brands' labels were
     mapped to SkinBudget's vocabulary with fixed rules:

     | Brand's label | Recorded as |
     | --- | --- |
     | Hydration, hydrating | Concern: dryness |
     | Glow or radiance | Concern: dullness |
     | Tan, pigmentation or even tone | Concern: pigmentation |
     | Dark spots or blemishes | Concern: dark spots |
     | Oil control | Concern: oiliness |
     | Acne control | Concern: acne |
     | Rough or uneven texture | Concern: uneven texture |
     | Redness (only when the brand mentions redness) | Concern: redness |
     | "Won't clog pores" (batch 3) | Claim: non-comedogenic |

     "All skin types" is recorded as all five types.

### Batch 3: Simple, Cetaphil, Neutrogena and CeraVe

Collected on 24 December 2026 with the same method as batch 2: one request at a time, at least
8 seconds apart, with a user agent that described the purpose. The fetch tool recorded the first
refusal from any host (401, 403, 429 or 503) and refused to contact that host again.

1. **Permission checked first** (`robots.txt`, then `/llms.txt` where one exists):
   - **Simple** (`simpleskincare.in`): `robots.txt` names `ClaudeBot`, `Claude-Web`,
     `Anthropic-AI` and `Claude-SearchBot`, and gives each `Allow: /`. Its `llms.txt` describes the
     store and lists the private paths not to crawl (cart, account and similar). Product pages
     aren't among them. Product URLs came from the brand's product sitemap.
   - **Cetaphil** (`cetaphil.in`): one rule set for all agents, which blocks only URLs with query
     strings and one internal path. No `llms.txt`. Product URLs came from the brand's sitemap.
   - **Neutrogena** (`neutrogena.in`): one rule set for all agents, which blocks only search, QR
     and review-widget URLs. No `llms.txt`. Product URLs came from the brand's sitemap.
   - **CeraVe** (`ceraveindia.com`): `robots.txt` names `ClaudeBot`, `Claude-User` and
     `Claude-SearchBot` with `Allow: /`. No `llms.txt`. The sitemap named in `robots.txt`
     returned an error (HTTP 406), so it wasn't retried. Product URLs came from the home page
     and the cleanser, moisturiser and serum category pages.
2. **Pages read:** Simple 3 (the third was refused), Cetaphil 15, Neutrogena 15, CeraVe 15
   product pages (one returned 404) plus 4 listing pages.
3. **What was recorded and how it was checked.** A script checked every value against the saved
   page before it was added:
   - The product name and the size, which must appear among the sizes the page lists.
   - A supporting phrase from the product's own text for every skin type, concern and claim.
     The text starts at the page heading and ends before "related products" sections, so menus
     and other products' tiles can't count.
   - The full ingredient list, which must appear verbatim on the page.
   - SPF and PA ratings.
   - Each `sourceTitle` is the page's own heading.
4. **Prices.** Simple's two face washes cost ₹490 each, read from the page's structured data. It
   has exactly one INR offer, which matches the price shown. No higher MRP is shown, so none is
   recorded. The Moisturising Facial Wash was marked out of stock that day, and its listed price
   is recorded. **Cetaphil, Neutrogena and CeraVe show no prices** on their Indian product pages
   ("Where to buy" or "Buy now" buttons instead). Their products are recorded with
   `brandListsNoPrice: true` and no price observation. No retailer prices were collected.
5. **Sizes.** Where a page lists several sizes, one listed size is recorded, and some
   descriptions mention the others. Pages that state no pack size at all were left out (see
   below).
6. **Ingredient lists.** A list is recorded as `FULL` only when it's the complete list shown on
   that product's page and no other page of the same brand shows the same list (see the CeraVe
   problems below). Neutrogena's lists end with "Note: Please refer product back of pack for the
   most accurate list of ingredients." That note isn't an ingredient, so it was removed from the
   five lists that carry it, and those products' descriptions repeat the advice. The ingredients
   themselves are verbatim, including the brands' own spelling and punctuation.

## Brands and pages that couldn't be used

- **Simple: stopped after 2 products.** The Refreshing and Moisturising Facial Wash pages loaded
  normally. The next request, for `purifying-gel-face-wash-with-thyme-witch-hazel-150ml`, was
  refused with HTTP 429, and collection from the site stopped there, with no retry.
- **Minimalist (beminimalist.co): stopped after 2 products (batch 2).** The first two product
  pages loaded normally (Salicylic Acid + LHA 2% Cleanser, B12 + Oat Extract 6.5% Gentle
  Cleanser). The next request, for `/products/aquaporin-booster-05-cleanser`, was refused with
  HTTP 429 ("local_rate_limited"). It wasn't tried again in batch 3. These 14 shortlisted pages
  were never read:
  - **Cleanser:** `alpha-lipoic-glycolic-07-cleanser`.
  - **Moisturisers:** `ceramides-0-3-madecassoside`, `vitamin-b5-10-moisturizer`,
    `marula-05-moisturizer`, `vitamin-b12-repair-complex-5-5-face-moisturizer`.
  - **Sunscreens:** `multi-vitamin-spf-50`, `spf-60-silymarin`,
    `light-fluid-spf-50-sunscreen`.
  - **Treatments:** `niacinamide-10-with-matmarine`, `salicylic-acid-2`, `alpha-arbutin-2`,
    `vitamin-c-ethyl-ascorbic-acid-10-acetyl-glucosamine-1`, `retinol-0-3-q10`,
    `2-hyaluronic-acid`.
- **Plum, Dot & Key, The Deconstruct and Re'equil: no product pages read.** Each runs on Shopify,
  and its published guidance for AI agents (`/llms.txt`) allows reading public product pages
  only for agents that identify themselves with Shopify's Web Bot Auth (signed requests). This
  collection method can't sign requests, so only their `robots.txt` and agent guidance were
  read. (Dot & Key's `robots.txt` also disallows `anthropic-ai`.) Their products could be added
  by hand from a browser, or by a fetcher that supports Web Bot Auth.
- **Bioderma: no official Indian website reachable.** `bioderma.in` and `www.bioderma.in`
  failed to establish a secure connection, and no other official Indian Bioderma site was
  found.
- **Earlier refusals (batch 2).** Requests for the bulk product listings (`/products.json`) of
  Minimalist, Foxtale, Aqualogica, Plum, Dot & Key, mCaffeine, Re'equil and The Deconstruct
  were all refused with HTTP 429 and returned no product data.
- **Pages read but left out:**
  - **No pack size on the page.**
    - Cetaphil: Gentle Foaming Cleanser, Daily Exfoliating Cleanser, Optimal Hydration Serum,
      Bright Healthy Radiance Brightening Night Comfort Cream, and the SPF 30+ and SPF 50+
      Sunscreens.
    - Neutrogena: Hydro Boost Face Sunscreen SPF 50+, Ultra Gentle Foaming Face Cleanser,
      Ultra Gentle Daily Face Moisturizer, and Ultra Gentle Daily Face Moisturizer With SPF 15.
  - **Cetaphil Optimal Hydration Restoring Water Gel:** its key ingredients weren't clear from
    the page.
  - **CeraVe Hydrating Hyaluronic Acid Water Gel Moisturiser and Brightening Vitamin C Lotion:**
    both pages carry the shared, mismatched ingredient list described below, and the Vitamin C
    Lotion is a face-and-body lotion. They weren't added in this batch.
  - **CeraVe Moisturising Lotion:** the page returned 404.

## Product photos

**No photos are in use.** The image system is in place: the schema and seed fields, the card,
product, plan and compare components, and a credit line. The database change is the additive
migration `20261224180000_product_images`, which adds seven nullable columns to `product`
(`imageWidth`, `imageHeight`, `imageAlt`, `imageCredit`, `imageSourceUrl`, `imageLicense`,
`imageLicenseUrl`). The existing `imageUrl` column is reused, and existing rows are unchanged. Every product
currently shows the neutral illustration for its category, in the same fixed-size box a photo
would use.

### Why there are none

- **Brand websites don't permit reuse.**
  - Cetaphil's terms say site content may not "be modified or incorporated in any other work,
    publication or website".
  - Neutrogena's terms allow personal, non-commercial use only.
  - CeraVe's (L'Oréal) terms allow personal and private use only.
  - The Shopify brands' terms either weren't read (their agent guidance ruled out access) or
    grant no reuse rights.

  So no brand image was downloaded.
- **Open Beauty Facts photos were tried and withdrawn.**
  - Open Beauty Facts publishes product photos under CC BY-SA 3.0. During batch 3 its product
    pages were read for 34 barcodes taken from the brands' own pages, and 12 front photos were
    downloaded.
  - Six passed a visual check: right product, pack size and Indian pack. They were cropped,
    resized and added with credit and licence records. The other six were rejected:
    - CeraVe PM Facial Moisturising Lotion: two products in one photo, and a 52 ml pack where
      India sells 50 g.
    - CeraVe AM SPF 30: a 52 ml pack against India's 50 ml.
    - CeraVe Blemish Control Gel, AM SPF 50 and Oil Control Gel Cream: French-language packs
      only.
    - A Minimalist cleanser: the photo shows the side of the box.
  - Writing this README turned up the problem. Open Beauty Facts' `robots.txt` (on both its
    main and image domains) disallows the entire site (`Disallow: /`) for `anthropic-ai`,
    `ClaudeBot` and `Claude-Web`, among other AI agents. It allows other agents everywhere
    except `/api`. Only the general rules had been checked before those requests were made.
    The requests used their own descriptive user agent, but they were made by an AI agent,
    which the site asks not to do.
  - So the six photos and their records were **removed from the catalogue before any commit**.
    Open Beauty Facts was not contacted again.
  - Two further caveats would apply even with permitted access. Its licence "only covers the
    photo itself and the rights of the contributors who took the picture", not the brands'
    packaging or trademarks, and it asks re-users to "take all the appropriate precautions".
    Cropped versions are derivatives and must be shared under the same licence.

### Adding photos later

A photo record in `products.json` looks like this (`productImageSchema` enforces it):

```json
"image": {
  "file": "/images/products/<product-slug>.webp",
  "width": 600, "height": 800,
  "alt": "<Brand> <product name>, <size> <unit> <pack type>",
  "sourceUrl": "<page the photo came from, linked in the credit>",
  "originalUrl": "<the original file>",
  "barcode": "<optional: the barcode that ties the photo to this exact product>",
  "provider": "<who publishes it>",
  "credit": "<credit the licence requires>",
  "license": "<licence name>",
  "licenseUrl": "<licence URL>",
  "changes": "Cropped to the product and resized",
  "retrievedAt": "YYYY-MM-DD"
}
```

1. **Find a photo whose reuse is clearly permitted**: the brand's written permission, or an
   open licence such as CC BY or CC BY-SA. Read the source's terms *and* its `robots.txt`,
   including any rules for named AI agents, before requesting anything. If an AI agent may not
   fetch it, a person can download it from a browser instead. If the rights are unclear, don't
   use the photo.
2. **Match it exactly**: the same product, variant, pack size and market (the Indian pack
   where it differs). Match by barcode from the brand's own product page where possible. Never
   use a photo of a similar product, another size or another language's pack, and avoid
   watermarked or low-quality images.
3. **Prepare it**: crop to the product and resize so the longer side is at most 960 px. Save as
   WebP at `public/images/products/<product-slug>.webp`. Record its exact pixel size (the unit
   tests check the file header against `width` and `height`).
4. **Write alt text** that names the brand, product, size and pack ("CeraVe Foaming Cleanser,
   236 ml pump bottle"). The tests require it to start with the brand name and include the size.
5. **Credit it.** The product page shows "Photo: <credit>, <licence>. Cropped and resized.",
   linked to `sourceUrl` and `licenseUrl`. Share-alike licences apply to the cropped file too.
6. Run `npm run test:unit`, then `npm run db:seed`.

The app serves only local files under `/images/products/` with a known size, through
`next/image` (`images.localPatterns` in `next.config.ts`). Anything else falls back to the
illustration. No external image host is used.

## Known data limitations

- **Uneven brand coverage.**
  - The Derma Co has 57 products. Minimalist and Simple have only 2 cleansers each.
  - Only four brands have prices: The Derma Co, Foxtale, Minimalist and Simple. Plans draw only
    from those 76 products.
  - The newer brands' products can be browsed and compared but never planned, because their
    brands list no prices. None of the brands is complete.
- **Key-only lists.** 72 products record only the brand's highlighted ingredients: all 57 Derma
  Co, both Simple, 2 Cetaphil, 1 Neutrogena and 10 CeraVe. For them, the app never treats an
  ingredient as confirmed absent and tells users to check the pack. The one exception is
  fragrance, where the brand states the product is fragrance-free.

  The 35 products with full lists are: Foxtale 15, Minimalist 2, Cetaphil 6, Neutrogena 10 and
  CeraVe 2. For them, absence can be confirmed.
- **CeraVe India's product pages have ingredient-list errors.**
  - The same 36-ingredient list, which includes sunscreen filters, appears on seven different
    product pages: Blemish Control Gel, PM Facial Moisturising Lotion, Hydrating Hyaluronic Acid
    Water Gel, Moisturising Cream, Oil Control Moisturising Gel Cream, Resurfacing Retinol Serum
    and Brightening Vitamin C Lotion.
  - The Brightening Vitamin C Cleanser shows the Hydrating Cleanser's list, and the two AM SPF
    lotions share one list.
  - None of these shared lists was recorded. Those products are key-only, and their
    descriptions say the page's list belongs to another product or can't be relied on.
  - Two barcodes are also each shown on two different product pages.
- **Neutrogena's lists may differ from the pack.** The brand's own site says so, and the affected
  products' descriptions repeat it.
- **Many Foxtale and Neutrogena products contain fragrance.**
  - Most Foxtale lists include "Allergen free Fragrance". The 12% Niacinamide Clarifying Serum is
    the only Foxtale product here without fragrance.
  - Most Neutrogena lists include "Fragrance". The Hydro Boost Hyaluronic Acid Serum doesn't.
  - Cetaphil's Oily Skin Cleanser lists "Parfum".
  - The planner treats all of these as containing fragrance, and their descriptions say so.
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
  - **Counted as present:**
    - Lactic acid in the Minimalist cleansers counts as an AHA (it may only adjust pH).
    - Diethylamino hydroxybenzoyl hexyl benzoate in some Foxtale products counts as a chemical
      UV filter. So do homosalate, octocrylene and the other filters in Neutrogena's Ultra Sheer
      sunscreen.
    - "Propylene glycol dicaprylate" counts as propylene glycol.
    - "3-O-ethyl ascorbic acid" (Cetaphil's radiance serum) and sodium ascorbate count as
      vitamin C.
  - **Not counted:** "BHA" in Foxtale's retinol serum is butylated hydroxyanisole, an
    antioxidant, not salicylic acid, so it isn't counted as a BHA.
- **The tinted sunscreen** (The Derma Co) is one entry for all its shades, which have the same
  price. Its cosmetic "evens skin tone" and "pore blurring" labels aren't recorded as concerns.
- **Prices age and promotions change.** Prices are flagged as possibly outdated 90 days after
  their check date, and the planner scores them lower until a newer observation is added.
  Foxtale's coupon prices often differ from the list price recorded here.
- **No photos** (see "Product photos").

## Adding and verifying products

1. **Check permission first.** Read the brand's `robots.txt`, including any rules for named AI
   agents, and any agent guidance (`/llms.txt`, terms). Continue only if they allow reading
   product pages the way you plan to. Otherwise collect by hand from a browser, or leave the
   brand out and record why here.
2. **Find product URLs** from the brand's sitemap or catalogue pages. Never guess URLs.
3. **Read each page once**, with pauses of at least several seconds and an honest user agent. At
   the first refusal (403, 429 or a challenge page), stop using that site and record it here.
4. **Record the price shown on the page** for the size you record. Record an MRP only when the
   page lists a higher one. Never record a coupon, cart or app-only price. If the brand's page
   shows no price, set `"brandListsNoPrice": true` and leave `prices` empty. Never borrow a price
   from elsewhere without recording that source.
5. **Use `FULL` only for a complete published list**, copied verbatim, that belongs to that
   product. Otherwise use `KEY_ONLY` with the ingredients the brand highlights. Add any new
   ingredient to `ingredients.json` with a short, neutral description, and tag families only
   where the ingredient clearly belongs to them.
6. **Record skin types, concerns, claims, texture, finish, SPF and PA** only in the brand's own
   words, using the mapping table above. Leave out claims the brand's own page contradicts, and
   note them under "Known data limitations".
7. **Never edit or remove an existing price.** To refresh a price, add a new price observation
   with its own date.
8. **Photos** follow "Adding photos later" above.
9. **Validate and seed.** Run `npm run test:unit`, which validates the files: references,
   duplicate products and sizes, dates, contradicted fragrance-free claims, prices,
   `brandListsNoPrice` and photo records. Then run `npm run db:seed`, which only adds or
   updates catalogue rows and never removes price history. Update the tables in this file.
