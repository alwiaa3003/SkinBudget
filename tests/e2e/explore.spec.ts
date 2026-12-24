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
