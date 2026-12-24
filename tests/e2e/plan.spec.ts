import { expect, test, type Page } from "@playwright/test";

const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
/** Next keeps recently visited routes mounted but hidden, so match only what's on screen. */
const visible = <T extends ReturnType<Page["locator"]>>(locator: T) => locator.filter({ visible: true });
const toast = (page: Page, text: string | RegExp) => page.locator("[data-sonner-toast]").filter({ hasText: text });

async function onboardOilyGuest(page: Page) {
  await page.goto("/onboarding");
  // ₹800: below the cheapest full set of essentials for this profile, but enough once a cleanser is owned.
  await page.getByLabel("Or type an amount").fill("800");
  await page.getByRole("radio", { name: /^Strict/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: /^Oily/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Breakouts" }).click();
  await page.getByRole("button", { name: "Excess oil" }).click();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Save my profile" }).click();
  await expect(page).toHaveURL(/\/plan$/);
  await expect(heading(page, "Your routine and shopping list")).toBeVisible();
}

/** The accessible name carries the category as screen-reader text, e.g. "I already have one : cleanser". */
const ownLink = (page: Page, category: string) => page.getByRole("link", { name: new RegExp(`^I already have one\\s*:\\s*${category}$`) });
const card = (page: Page, category: string) => visible(page.locator("article")).filter({ has: ownLink(page, category) });

test("a guest builds a plan, adds what they own, swaps, skips, changes the budget and compares", async ({ page }) => {
  test.setTimeout(180_000);
  await onboardOilyGuest(page);
  await expect(toast(page, "Here's your plan")).toBeVisible();

  // ₹800 doesn't cover all three essentials from this catalogue, and the plan says so.
  const covered = visible(page.getByText(/^\d of 3$/));
  await expect(covered).toHaveText("2 of 3");
  await expect(visible(page.getByText(/Covering all of them would need at least/))).toBeVisible();
  await expect(visible(page.getByText("Not medical advice", { exact: false })).first()).toBeVisible();

  // ── "I already have one" → add an owned cleanser from the catalogue ──────
  await visible(ownLink(page, "cleanser")).click();
  await expect(page).toHaveURL(/\/inventory\?add=CLEANSER$/);
  const dialog = page.getByRole("dialog", { name: "Add a product you own" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cleansers" })).toHaveAttribute("aria-pressed", "true");
  const choice = dialog.getByRole("list", { name: "Matching products" }).getByRole("button").first();
  const ownedName = (await choice.locator("span.font-medium").first().innerText()).trim();
  await choice.click();
  await dialog.getByRole("button", { name: "About half" }).click();
  await dialog.getByRole("button", { name: "Add to my products" }).click();
  await expect(toast(page, /Your plan has been updated/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(visible(page.getByRole("heading", { name: "Cleansers" }))).toBeVisible();
  await expect(visible(page.getByText(ownedName, { exact: true }))).toBeVisible();

  // The plan now uses it instead of buying a cleanser.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My plan" }).click();
  await expect(heading(page, "Your routine and shopping list")).toBeVisible();
  await expect(covered).toHaveText("3 of 3");
  await expect(card(page, "cleanser")).toHaveCount(0);
  await expect(visible(page.getByText(ownedName, { exact: true })).first()).toBeVisible();

  // ── Swap a suggestion for an alternative, then go back ───────────────────
  const moisturiser = card(page, "moisturiser");
  const original = (await moisturiser.locator("h3").innerText()).trim();
  await moisturiser.locator("summary").filter({ hasText: /alternative/ }).click();
  await moisturiser.getByRole("button", { name: /^Use this instead/ }).first().click();
  await expect(toast(page, /Swapped in/)).toBeVisible();
  await expect(moisturiser.getByText("Your choice")).toBeVisible();
  await expect(moisturiser.locator("h3")).not.toHaveText(original);
  await moisturiser.getByRole("button", { name: "Go back to our pick" }).click();
  await expect(moisturiser.locator("h3")).toHaveText(original);
  await expect(moisturiser.getByText("Your choice")).toHaveCount(0);

  // ── Skip the optional treatment, then bring it back ──────────────────────
  await card(page, "treatment").getByRole("button", { name: /^Not now\s*:\s*skip the treatment$/ }).click();
  await expect(toast(page, "We won't suggest buying a treatment for now.")).toBeVisible();
  await expect(card(page, "treatment")).toHaveCount(0);
  const leftOut = visible(page.getByRole("region", { name: "Steps not in this plan" }));
  await expect(leftOut.getByText("You chose not to buy one for now.")).toBeVisible();
  await leftOut.getByRole("button", { name: "Suggest a treatment again" }).click();
  await expect(card(page, "treatment")).toHaveCount(1);

  // ── Change the budget in the planner ─────────────────────────────────────
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Budget" }).click();
  await expect(heading(page, "What your budget covers")).toBeVisible();
  await expect(visible(page.getByRole("table")).first()).toBeVisible();
  await visible(page.getByRole("button", { name: "₹2,000" })).click();
  await visible(page.getByRole("button", { name: "Update my plan" })).click();
  await expect(toast(page, "Budget saved. Your plan has been recalculated.")).toBeVisible();
  await expect(visible(page.getByText(/of ₹2,000 planned/))).toBeVisible();

  // ── Compare alternatives side by side ────────────────────────────────────
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My plan" }).click();
  await expect(visible(page.getByText(/within ₹2,000 a month/))).toBeVisible();
  const sunscreen = card(page, "sunscreen");
  await sunscreen.locator("summary").filter({ hasText: /alternative/ }).click();
  await sunscreen.getByRole("link", { name: "Compare side by side" }).click();
  await expect(heading(page, "Compare products side by side")).toBeVisible();
  const table = visible(page.getByRole("table", { name: "Product comparison" }));
  await expect(table.getByRole("columnheader")).not.toHaveCount(0);
  expect(await table.getByRole("columnheader").count()).toBeGreaterThanOrEqual(2);
  await expect(table.getByRole("rowheader", { name: "Price per ml / g" })).toBeVisible();
  await expect(table.getByRole("rowheader", { name: "Fit with your profile" })).toBeVisible();
  await expect(table.getByText("In your plan")).toBeVisible();

  // Remove a column.
  const before = await table.getByRole("columnheader").count();
  await table.getByRole("link", { name: /^Remove/ }).last().click();
  await expect(table.getByRole("columnheader")).toHaveCount(before - 1);

  // ── A product page shows the personal panel ──────────────────────────────
  await table.getByRole("columnheader").first().getByRole("link").first().click();
  await expect(visible(page.getByRole("heading", { name: "How it fits your profile" }))).toBeVisible();
  await expect(visible(page.getByRole("link", { name: "Compare", exact: true }))).toBeVisible();
});

test("comparing ignores malformed ids and offers a search", async ({ page }) => {
  await page.goto("/compare?ids=<script>,../../etc");
  await expect(heading(page, "Compare products side by side")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nothing to compare yet" })).toBeVisible();
  await page.getByLabel("Add a product to compare").fill("sunscreen");
  await page.getByRole("list", { name: "Matching products" }).getByRole("button").first().click();
  await expect(page).toHaveURL(/\/compare\?ids=[a-z0-9]+$/);
  await expect(page.getByRole("table", { name: "Product comparison" })).toBeVisible();
});

test("a signed-out visitor sees how to start from the plan and budget pages", async ({ page }) => {
  await page.goto("/plan");
  await expect(heading(page, "Your plan starts with a few questions")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Build my plan" })).toBeVisible();
  await page.goto("/budget");
  await expect(page.getByRole("heading", { name: "Set a budget first" })).toBeVisible();
  await page.goto("/inventory");
  await expect(heading(page, "What you already own")).toBeVisible();
});
