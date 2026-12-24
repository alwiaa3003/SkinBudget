import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
/** Next keeps recently visited routes mounted but hidden, so match only what's on screen. */
const visibleText = (page: Page, text: string | RegExp, exact = true) =>
  page.getByText(text, { exact }).filter({ visible: true });
const continueButton = (page: Page) => page.getByRole("button", { name: "Continue" });

test("a guest sets up a profile, keeps it by signing up, then exports and deletes their data", async ({ page }) => {
  // ── Onboarding as a guest ────────────────────────────────────────────────
  await page.goto("/");
  await page.getByRole("link", { name: "Start with your budget" }).click();
  await expect(heading(page, "What's your monthly skincare budget?")).toBeVisible();

  // Validation: an amount below the minimum is refused with a clear message.
  const amount = page.getByLabel("Or type an amount");
  await amount.fill("50");
  await continueButton(page).click();
  await expect(visibleText(page, "The minimum budget is ₹200")).toBeVisible();
  await expect(heading(page, "What's your monthly skincare budget?")).toBeVisible();

  await page.getByRole("button", { name: "₹2,000" }).click();
  await expect(amount).toHaveValue("2000");
  await page.getByRole("radio", { name: /^Flexible/ }).click();
  await page.getByRole("button", { name: "Up to 10%" }).click();
  await expect(visibleText(page, /Never more than\s*₹2,200\s*in a month/, false)).toBeVisible();
  await continueButton(page).click();

  await expect(heading(page, "How would you describe your skin?")).toBeVisible();
  await continueButton(page).click();
  await expect(visibleText(page, "Choose the option closest to your skin, or “Not sure”.")).toBeVisible();
  await page.getByRole("radio", { name: /^Oily/ }).click();
  await continueButton(page).click();

  await expect(heading(page, "What would you most like help with?")).toBeVisible();
  await page.getByRole("button", { name: "Breakouts" }).click();
  await page.getByRole("button", { name: "Excess oil" }).click();
  await continueButton(page).click();

  await expect(heading(page, "Ingredients to leave out")).toBeVisible();
  await continueButton(page).click();
  await expect(heading(page, "Anything you'd prefer?")).toBeVisible();
  await continueButton(page).click();

  await expect(heading(page, "Check your answers")).toBeVisible();
  await expect(visibleText(page, "₹2,000", false).first()).toBeVisible();
  await page.getByRole("button", { name: "Save my profile" }).click();

  // ── Profile, saved for a guest ───────────────────────────────────────────
  await expect(page).toHaveURL(/\/profile$/);
  await expect(heading(page, "Your skin profile")).toBeVisible();
  await expect(visibleText(page, "You're using SkinBudget as a guest")).toBeVisible();
  await expect(visibleText(page, "₹2,000", false).first()).toBeVisible();
  await expect(visibleText(page, "Oily")).toBeVisible();
  await expect(visibleText(page, "Breakouts")).toBeVisible();

  // ── Sign up: the guest's profile moves into the new account ───────────────
  await page.getByRole("link", { name: "Create account" }).click();
  await expect(heading(page, "Save your profile")).toBeVisible();
  const email = `e2e-${Date.now()}@example.test`;
  const password = "a long test password";
  await page.getByLabel("Name").fill("Priya");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/profile$/);
  await expect(heading(page, "Your skin profile")).toBeVisible();
  await expect(visibleText(page, "You're using SkinBudget as a guest")).toHaveCount(0);
  await expect(visibleText(page, "Oily")).toBeVisible();
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();

  // ── Editing loads the saved answers and updates them ─────────────────────
  await page.getByRole("link", { name: "Edit profile" }).click();
  // Starts again from the first step with the saved answers (not the earlier, stale wizard).
  await expect(heading(page, "What's your monthly skincare budget?")).toBeVisible();
  await expect(page.getByLabel("Or type an amount")).toHaveValue("2000");
  await page.getByRole("button", { name: "₹500" }).click();
  for (let i = 0; i < 5; i++) await continueButton(page).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(visibleText(page, "₹500", false).first()).toBeVisible();

  // ── Account & data: export ───────────────────────────────────────────────
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Account & data" }).click();
  await expect(heading(page, "Your account")).toBeVisible();
  await expect(visibleText(page, email)).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download my data" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^skinbudget-data-\d{4}-\d{2}-\d{2}\.json$/);
  const exported = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(exported.account.email).toBe(email);
  expect(exported.skinProfile.skinType).toBe("OILY");
  expect(exported.budget.monthlyBudgetPaise).toBe(50_000);
  expect(JSON.stringify(exported)).not.toMatch(/"password"|"token"/);

  // ── Delete account ───────────────────────────────────────────────────────
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("heading", { name: "Delete your account?" })).toBeVisible();
  await dialog.getByLabel("Your password").fill("wrong password");
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("That password isn't right. Please try again.");

  await dialog.getByLabel("Your password").fill(password);
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "No profile yet" })).toBeVisible();

  // The deleted account can't sign in any more.
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("That email and password don't match. Please try again.");
  // A failed attempt keeps what was typed, so it's quick to correct.
  await expect(page.getByLabel("Email")).toHaveValue(email);
});

test("a guest can delete their guest data", async ({ page }) => {
  await page.goto("/onboarding");
  await page.getByRole("button", { name: "₹1,000" }).click();
  await continueButton(page).click();
  await page.getByRole("radio", { name: /^Dry/ }).click();
  for (let i = 0; i < 4; i++) await continueButton(page).click();
  await page.getByRole("button", { name: "Save my profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);

  await page.goto("/account");
  await expect(heading(page, "Your guest data")).toBeVisible();
  await page.getByRole("button", { name: "Delete guest data" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "No profile yet" })).toBeVisible();
});

test("the export endpoint refuses anonymous requests", async ({ request }) => {
  const response = await request.get("/api/account/export");
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toBe("no-store");
});
