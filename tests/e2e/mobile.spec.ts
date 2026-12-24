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

  test("pages don't scroll sideways", async ({ page }) => {
    for (const path of ["/", "/explore", "/onboarding", "/privacy", "/sign-up", "/explore/dermaco-sali-cinamide-face-wash-80ml"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});
