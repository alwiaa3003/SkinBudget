import { expect, test } from "@playwright/test";

test.describe("on a phone", () => {
  test("the menu opens and navigates", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("dialog");
    await expect(menu.getByRole("navigation", { name: "Mobile" })).toBeVisible();
    await menu.getByRole("link", { name: "Explore products" }).click();
    await expect(page).toHaveURL(/\/explore$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("filters open in a sheet and apply", async ({ page }) => {
    await page.goto("/explore");
    await page.getByRole("button", { name: /^Filters/ }).click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await sheet.getByRole("button", { name: "Cleansers" }).click();
    await expect(page).toHaveURL(/category=cleanser/);
    await sheet.getByRole("button", { name: /^Show \d+ products?$/ }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    for (const text of await page.getByRole("article").allInnerTexts()) expect(text).toMatch(/Cleanser/);
  });

  test("planning pages work and don't scroll sideways", async ({ page }) => {
    await page.goto("/onboarding");
    await page.getByRole("button", { name: "₹1,000" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: /^Combination/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Uneven tone" }).click();
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Save my profile" }).click();
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByRole("heading", { level: 1, name: "Your routine and shopping list" })).toBeVisible();

    const compare = await page.locator('a[href^="/compare?ids="]').first().getAttribute("href");
    expect(compare).toBeTruthy();
    for (const path of ["/plan", "/inventory", "/inventory?add=SUNSCREEN", "/budget", compare!, "/profile", "/account"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }

    // The mobile menu reaches the planning pages.
    await page.goto("/plan");
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Budget", exact: true }).click();
    await expect(page).toHaveURL(/\/budget$/);
    await expect(page.getByRole("heading", { level: 1, name: "What your budget covers" })).toBeVisible();
  });

  test("pages don't scroll sideways", async ({ page }) => {
    for (const path of ["/", "/explore", "/onboarding", "/privacy", "/sign-up", "/explore/dermaco-sali-cinamide-face-wash-80ml", "/explore/foxtale-vitamin-c-brightening-moisturizer-50ml", "/explore/minimalist-salicylic-lha-cleanser-100ml", "/plan", "/budget", "/compare"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});
