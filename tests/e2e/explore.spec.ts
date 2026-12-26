import { expect, test } from "@playwright/test";

test.describe("catalogue", () => {
  test("filters, searches and opens a product", async ({ page }) => {
    await page.goto("/explore");
    await expect(page.getByRole("heading", { level: 1, name: "Explore products" })).toBeVisible();

    const count = page.locator("#results-heading");
    await expect(count).toHaveText(/^\d+ products$/);
    const total = Number((await count.textContent())!.split(" ")[0]);

    const filters = page.getByRole("complementary", { name: "Filters" });
    await filters.getByRole("button", { name: "Sunscreens" }).click();
    await expect(page).toHaveURL(/category=sunscreen/);
    await expect(count).toHaveText(/^\d+ products?$/);
    const sunscreens = Number((await count.textContent())!.split(" ")[0]);
    expect(sunscreens).toBeGreaterThan(0);
    expect(sunscreens).toBeLessThan(total);
    await expect(filters.getByRole("button", { name: "Sunscreens" })).toHaveAttribute("aria-pressed", "true");

    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(sunscreens);
    for (const text of await cards.allInnerTexts()) expect(text).toMatch(/SPF/);

    await page.getByRole("searchbox").fill("aqua");
    await expect(page).toHaveURL(/q=aqua/);
    await expect(count).toHaveText(/^\d+ products? for “aqua”$/);
    await expect(cards.first()).toContainText(/aqua/i);

    const firstName = (await cards.first().getByRole("link").textContent())!.trim();
    await cards.first().getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: firstName })).toBeVisible();
    await expect(page.getByRole("link", { name: /View source/ })).toHaveAttribute("href", /^https:\/\/thedermaco\.com\//);
    await expect(page.getByText(/Price checked on the brand's website on/)).toBeVisible();
  });

  test("lists every brand and labels full and key-only ingredient lists honestly", async ({ page }) => {
    await page.goto("/explore?q=foxtale");
    await expect(page.locator("#results-heading")).toHaveText(/^\d+ products? for “foxtale”$/);
    await expect(page.getByRole("article").first()).toContainText("Foxtale");

    await page.goto("/explore/foxtale-niacinamide-12-clarifying-serum-30ml");
    await expect(page.getByRole("heading", { level: 1, name: "12% Niacinamide Clarifying Serum" })).toBeVisible();
    await expect(page.getByRole("link", { name: /View source/ })).toHaveAttribute("href", "https://foxtale.in/products/niacinamide-clarifying-serum");
    await expect(page.getByText("Full ingredient list", { exact: true })).toBeVisible();
    await expect(page.getByText(/full ingredient list wasn.t published/)).toHaveCount(0);

    await page.goto("/explore/dermaco-sali-cinamide-face-wash-80ml");
    await expect(page.getByText(/full ingredient list wasn.t published on the source we checked/)).toBeVisible();

    await page.goto("/compare");
    const picker = page.getByLabel("Add a product to compare");
    await picker.fill("Niacinamide Clarifying");
    await page.getByRole("list", { name: "Matching products" }).getByRole("button").first().click();
    await expect(page.getByRole("table", { name: "Product comparison" })).toBeVisible();
    await picker.fill("Sali-Cinamide Anti-Acne Face Wash");
    await page.getByRole("list", { name: "Matching products" }).getByRole("button").first().click();
    const row = page.getByRole("table", { name: "Product comparison" }).getByRole("row").filter({ has: page.getByRole("rowheader", { name: "Ingredient list" }) });
    await expect(row).toContainText("Full list recorded");
    await expect(row).toContainText("Key ingredients only");
  });

  test("filters by brand, alone and with a category", async ({ page }) => {
    await page.goto("/explore");
    const filters = page.getByRole("complementary", { name: "Filters" });
    const brands = filters.getByRole("group", { name: "Brand", exact: true });
    await brands.getByRole("button", { name: "CeraVe", exact: true }).click();
    await expect(page).toHaveURL(/brand=cerave/);
    await expect(brands.getByRole("button", { name: "CeraVe", exact: true })).toHaveAttribute("aria-pressed", "true");
    const cards = page.getByRole("article");
    await expect(page.locator("#results-heading")).toHaveText("12 products");
    await expect(cards).toHaveCount(12);
    for (const text of await cards.allInnerTexts()) expect(text).toMatch(/cerave/i);

    await filters.getByRole("button", { name: "Cleansers" }).click();
    await expect(page).toHaveURL(/category=cleanser/);
    await expect(page).toHaveURL(/brand=cerave/);
    await expect(cards).toHaveCount(5);

    await brands.getByRole("button", { name: "All" }).click();
    await expect(page).not.toHaveURL(/brand=/);
    await expect(page).toHaveURL(/category=cleanser/);
    for (const text of await cards.allInnerTexts()) expect(text).toMatch(/Cleanser/);
  });

  test("shows a credited photo or the neutral illustration, never a broken image, and says when a price is missing", async ({ page }) => {
    await page.goto("/explore?brand=cerave&category=cleanser");
    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(5);
    await expect(cards.getByRole("img", { name: "Product photo not available" })).toHaveCount(2);
    const cardPhotos = page.locator("article img");
    await expect(cardPhotos).toHaveCount(3);
    for (const img of await cardPhotos.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    }

    await page.goto("/explore/neutrogena-hydro-boost-water-gel-50g");
    await expect(page.getByRole("heading", { level: 1, name: "Hydro Boost Hyaluronic Acid Water Gel" })).toBeVisible();
    const photo = page.getByRole("img", { name: "Neutrogena Hydro Boost Hyaluronic Acid Water Gel, 50 g box" });
    await expect(photo).toBeVisible();
    await expect.poll(() => photo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await expect(page.getByText(/^Photo:/)).toContainText("Open Beauty Facts contributors, CC BY-SA 3.0");
    await expect(page.getByRole("link", { name: "Open Beauty Facts contributors" })).toHaveAttribute("href", "https://world.openbeautyfacts.org/product/9300607563238");
    await expect(page.getByRole("img", { name: "Product photo not available" })).toHaveCount(0);
    await expect(page.getByText("Price unavailable").first()).toBeVisible();
    await expect(page.getByText(/doesn.t have a verified price for this product yet, so it isn.t included in plans/)).toBeVisible();
    await expect(page.getByText("Full ingredient list", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /View source/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /View on Neutrogena's website/ })).toHaveAttribute("href", "https://www.neutrogena.in/face/moisturizers/hydro-boost-hyaluronic-acid-water-gel");

    await page.goto("/explore/simple-refreshing-facial-wash-150ml");
    await expect(page.getByRole("img", { name: "Product photo not available" })).toBeVisible();
    await expect(page.getByText(/^Photo:/)).toHaveCount(0);
    await expect(page.getByRole("link", { name: /View source/ })).toHaveAttribute("href", /^https:\/\/www\.simpleskincare\.in\//);
    await expect(page.getByText(/Price checked on the brand.s website on/)).toBeVisible();
    await expect(page.getByRole("link", { name: /View on Simple's website/ })).toHaveAttribute("href", /^https:\/\/www\.simpleskincare\.in\//);
  });

  test("shows an empty state when nothing matches, and can clear filters", async ({ page }) => {
    await page.goto("/explore?q=zzzz-nothing-matches");
    await expect(page.getByRole("heading", { name: "No products match" })).toBeVisible();
    await page.getByRole("link", { name: "Clear search and filters" }).click();
    await expect(page).toHaveURL(/\/explore$/);
    await expect(page.getByRole("article").first()).toBeVisible();
  });

  test("shows a helpful page for an unknown product", async ({ page }) => {
    await page.goto("/explore/no-such-product");
    await expect(page.getByRole("heading", { name: "We can't find that product" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Explore products/ }).last()).toBeVisible();
  });

  test("shows a 404 page for an unknown URL", async ({ page }) => {
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "We can't find that page" })).toBeVisible();
  });
});
