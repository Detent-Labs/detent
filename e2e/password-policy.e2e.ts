/**
 * The **password policy** flow (`password-policy`, design D10). Three things
 * only a real page shows: the policy view's save reaches the Accounts view's
 * hint with no reload, the refusal of a too-short password names the rule with
 * its number, and the create row stays open with its input.
 *
 * The flow restores the defaults at its end. Later flows share this run's
 * database, and none of them meets a 20-character floor.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.js";

/** 16 characters, four classes, off the common list, and no part of the new account's email. */
const SHORT_PASSWORD = "Vq7!mTz4#kRw9@Lp";

async function savePolicy(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Save policy", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Policy saved.");
}

test("a saved minimum length reaches the create row and its refusal", async ({ page }) => {
  await page.goto("/admin/users");
  await page.getByRole("tab", { name: "Password policy", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users\/password-policy$/);

  // The operator holds every admin role, so the nav keeps all eight entries and Users stays current on both views.
  const areaNav = page.getByRole("navigation").filter({ has: page.getByRole("button", { name: "Users", exact: true }) });
  await expect(areaNav.getByRole("button")).toHaveCount(8);
  await expect(areaNav.getByRole("button", { name: "Users", exact: true })).toHaveAttribute("aria-current", "page");

  // The sub-row moves by keyboard: ArrowRight from Accounts reaches Password policy.
  await page.getByRole("tab", { name: "Accounts", exact: true }).click();
  await expect(areaNav.getByRole("button", { name: "Users", exact: true })).toHaveAttribute("aria-current", "page");
  await page.getByRole("tab", { name: "Accounts", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Password policy", exact: true })).toBeFocused();
  await page.getByRole("tab", { name: "Password policy", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/users\/password-policy$/);

  try {
    await page.getByLabel("Minimum length", { exact: true }).fill("20");
    await savePolicy(page);
    await expect(page.getByText("Saved by E2E Operator on", { exact: false })).toBeVisible();

    await page.getByRole("tab", { name: "Accounts", exact: true }).click();
    await page.getByRole("button", { name: "New user", exact: true }).click();
    await expect(page.getByText("At least 20 characters.", { exact: false })).toBeVisible();

    await page.getByLabel("Email", { exact: true }).fill("policy-flow@example.test");
    await page.getByLabel("Password", { exact: true }).fill(SHORT_PASSWORD);
    await page.getByRole("button", { name: "Create user", exact: true }).click();

    await expect(page.getByText("The password needs at least 20 characters.", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue(SHORT_PASSWORD);
    await expect(page.getByRole("button", { name: "Create user", exact: true })).toBeVisible();
  } finally {
    await page.getByRole("tab", { name: "Password policy", exact: true }).click();
    await page.getByRole("button", { name: "Restore defaults", exact: true }).click();
    await savePolicy(page);
    await expect(page.getByLabel("Minimum length", { exact: true })).toHaveValue("15");
  }
});
