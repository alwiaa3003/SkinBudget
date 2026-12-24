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

    // Search narrows results further and is reflected in the URL.
    await page.getByRole("searchbox").fill("aqua");
    await expect(page).toHaveURL(/q=aqua/);
    await expect(count).toHaveText(/^\d+ products? for “aqua”$/);
    await expect(cards.first()).toContainText(/aqua/i);

    // Open the first result.
    const firstName = (await cards.first().getByRole("link").textContent())!.trim();
    await cards.first().getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: firstName })).toBeVisible();
    await expect(page.getByRole("link", { name: /View source/ })).toHaveAttribute("href", /^https:\/\/thedermaco\.com\//);
    await expect(page.getByText(/Price checked on the brand's website on/)).toBeVisible();
  });

  test("lists every brand and labels full and key-only ingredient lists honestly", async ({ page }) => {
    // A newer brand is searchable.
    await page.goto("/explore?q=foxtale");
    await expect(page.locator("#results-heading")).toHaveText(/^\d+ products? for “foxtale”$/);
    await expect(page.getByRole("article").first()).toContainText("Foxtale");

    // A product with a published full list shows it, cites its page, and carries no "unknown" warning.
    await page.goto("/explore/foxtale-niacinamide-12-clarifying-serum-30ml");
    await expect(page.getByRole("heading", { level: 1, name: "12% Niacinamide Clarifying Serum" })).toBeVisible();
    await expect(page.getByRole("link", { name: /View source/ })).toHaveAttribute("href", "https://foxtale.in/products/niacinamide-clarifying-serum");
    await expect(page.getByText("Full ingredient list", { exact: true })).toBeVisible();
    await expect(page.getByText(/full ingredient list wasn.t published/)).toHaveCount(0);

    // A key-only product says the rest of its ingredients are unknown.
    await page.goto("/explore/dermaco-sali-cinamide-face-wash-80ml");
    await expect(page.getByText(/full ingredient list wasn.t published on the source we checked/)).toBeVisible();

    // Comparing them labels each list.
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
