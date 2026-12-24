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

  test("the brand filter works in the sheet, and every card's picture box has the same shape", async ({ page }) => {
    await page.goto("/explore");
    await page.getByRole("button", { name: /^Filters/ }).click();
    const sheet = page.getByRole("dialog", { name: "Filters" });
    await sheet.getByRole("group", { name: "Brand", exact: true }).getByRole("button", { name: "Neutrogena" }).click();
    await expect(page).toHaveURL(/brand=neutrogena/);
    await sheet.getByRole("button", { name: /^Show \d+ products?$/ }).click();
    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(11);
    // On a phone the picture is a fixed-width strip as tall as its card, photo or not, so a
    // photo loading later can never move the text.
    const boxes = await cards.evaluateAll((els) =>
      els.map((el) => {
        const picture = el.firstElementChild!.getBoundingClientRect();
        return { width: Math.round(picture.width), fillsCard: Math.abs(picture.height - el.getBoundingClientRect().height) <= 2 };
      }),
    );
    expect(new Set(boxes.map((b) => b.width)).size, JSON.stringify(boxes)).toBe(1);
    expect(boxes.every((b) => b.fillsCard), JSON.stringify(boxes)).toBe(true);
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
    for (const path of ["/", "/explore", "/onboarding", "/privacy", "/sign-up", "/explore/dermaco-sali-cinamide-face-wash-80ml", "/explore/foxtale-vitamin-c-brightening-moisturizer-50ml", "/explore/minimalist-salicylic-lha-cleanser-100ml", "/explore/neutrogena-ultra-sheer-dry-touch-sunscreen-spf50-30g", "/explore/cerave-sa-smoothing-cleanser-236ml", "/explore/cetaphil-bright-healthy-radiance-perfecting-serum-30ml", "/explore/simple-refreshing-facial-wash-150ml", "/explore?brand=neutrogena", "/plan", "/budget", "/compare"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});
