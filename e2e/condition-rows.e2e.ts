/**
 * The **unfinished condition row** flows (studio-condition-builder: "An
 * unfinished row keeps its last finished form"; studio-field-validation-form:
 * "An unfinished rule row keeps its last finished form"), on the draft for
 * flows that write. The builders' inputs hold hooks, so no `bun test` can
 * press their controls over the real draft.
 *
 * Defect record: the HOLD-1 entry, `docs/decisions.md` line 1349 at 0d41d07b.
 * An unfinished row dropped its stored comparison from the written condition.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "./fixtures.js";

const DRAFT_NAME = "E2E writes";
// The single quotes are hand-written: the builder writes double quotes, so a
// held step that rewrites the text shows.
const HAND_WRITTEN = `data.asset_tag == 'A' && data.serial == "B"`;
const HELD = "Until you finish the row, the condition stays: Asset Tag is “A” and Serial Number is “B”.";
const HELD_FIELD_FLAG = "Needs a field. Until then its earlier comparison counts.";
const HELD_VALUE_FLAG = "Needs a value. Until then its earlier comparison counts.";

/** Opens the Ways out section of the first step and returns its "Only if" group. */
async function openGuard(page: Page): Promise<Locator> {
  await page.getByRole("tab", { name: "Steps" }).click();
  await page.getByRole("button", { name: /On the Shelf/ }).first().click();
  const section = page.getByRole("button", { name: /^Ways out/ });
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  const guard = page.getByRole("group", { name: "Only if" });
  await guard.getByText("Developer view", { exact: true }).click();
  return guard;
}

async function openDraft(page: Page): Promise<void> {
  await page.goto("/studio");
  await page.getByRole("link", { name: DRAFT_NAME, exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Process name" })).toHaveValue(DRAFT_NAME);
}

const saved = (page: Page): Locator => page.locator("header").getByText("Saved just now", { exact: true }).first();

test("an unfinished row keeps its comparison in the guard", async ({ page }) => {
  await openDraft(page);
  let guard = await openGuard(page);
  const cel = () => guard.getByRole("textbox", { name: "CEL" });
  const rows = () => guard.getByRole("listitem");

  await cel().fill(HAND_WRITTEN);
  await expect(rows()).toHaveCount(2);

  await rows().first().getByRole("button", { name: "Compare with a field instead" }).click();
  await expect(rows().first().getByText(HELD_FIELD_FLAG, { exact: true })).toBeVisible();
  await expect(guard.getByText(HELD, { exact: true })).toBeVisible();
  await expect(cel()).toHaveValue(HAND_WRITTEN);
  await page.getByRole("tab", { name: /^Fields/ }).click();
  await page.getByRole("tab", { name: "Steps" }).click();
  await expect(rows().first().getByText(HELD_FIELD_FLAG, { exact: true })).toBeVisible();
  await expect(guard.getByText(HELD, { exact: true })).toBeVisible();
  await expect(cel()).toHaveValue(HAND_WRITTEN);

  await rows().first().getByRole("button", { name: "Type a value instead" }).click();
  await expect(rows().first().getByText(HELD_VALUE_FLAG, { exact: true })).toBeVisible();
  await expect(guard.getByText(HELD, { exact: true })).toBeVisible();
  await expect(cel()).toHaveValue(HAND_WRITTEN);

  await rows().nth(1).getByRole("textbox", { name: "value", exact: true }).fill("C");
  await expect(cel()).toHaveValue(`data.asset_tag == "A" && data.serial == "C"`);

  await rows().nth(1).getByRole("button", { name: "Remove row" }).click();
  await expect(cel()).toHaveValue(`data.asset_tag == "A"`);

  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Process name" })).toHaveValue(DRAFT_NAME);
  guard = await openGuard(page);
  await expect(cel()).toHaveValue(`data.asset_tag == "A"`);
  // A read of the stored source ends the held form.
  await expect(guard.getByText("Asset Tag is “A”.", { exact: true })).toBeVisible();
  await expect(guard.getByText(/^Until you finish the row/)).toHaveCount(0);

  // So does a text typed over a held row.
  await rows().first().getByRole("button", { name: "Compare with a field instead" }).click();
  await expect(guard.getByText("Until you finish the row, the condition stays: Asset Tag is “A”.", { exact: true })).toBeVisible();
  await cel().fill(`data.serial == "C"`);
  await expect(rows()).toHaveCount(1);
  await expect(rows().getByRole("combobox", { name: "field", exact: true })).toHaveValue("data.serial");
  await expect(rows().getByRole("textbox", { name: "value", exact: true })).toHaveValue("C");
  await expect(guard.getByText("Serial Number is “C”.", { exact: true })).toBeVisible();
  await expect(guard.getByText(/^Until you finish the row/)).toHaveCount(0);

  // The other flows use this draft, so the guard goes again.
  await cel().fill("");
  await expect(rows()).toHaveCount(0);
  await expect(saved(page)).toBeVisible();
});

const HAND_RULE = `data.serial != 'A' && data.serial != "B"`;
const HELD_RULE = "Until you finish the row, the condition stays: this answer is not “A” and this answer is not “B”.";

/** Opens the field "Serial Number" and returns the input of its rule. */
async function openRule(page: Page): Promise<Locator> {
  await page.getByRole("tab", { name: /^Fields/ }).click();
  await page.getByRole("button", { name: "Serial Number" }).click();
  await page.getByRole("heading", { name: "More", exact: true }).click();
  const rule = page.locator("div:has(> .rule-builder)");
  await rule.getByText("Developer view", { exact: true }).click();
  return rule;
}

test("an unfinished row keeps its comparison in the rule", async ({ page }) => {
  await openDraft(page);
  let rule = await openRule(page);
  const cel = () => rule.getByRole("textbox", { name: "CEL" });
  const rows = () => rule.getByRole("listitem");

  await cel().fill(HAND_RULE);
  await expect(rows()).toHaveCount(2);

  await rows().first().getByRole("button", { name: "another field", exact: true }).click();
  await expect(rows().first().getByText(HELD_FIELD_FLAG, { exact: true })).toBeVisible();
  await expect(rule.getByText(HELD_RULE, { exact: true })).toBeVisible();
  await expect(cel()).toHaveValue(HAND_RULE);
  await page.getByRole("tab", { name: "Steps" }).click();
  await page.getByRole("tab", { name: /^Fields/ }).click();
  await expect(rows().first().getByText(HELD_FIELD_FLAG, { exact: true })).toBeVisible();
  await expect(rule.getByText(HELD_RULE, { exact: true })).toBeVisible();
  await expect(cel()).toHaveValue(HAND_RULE);

  await rows().first().getByRole("button", { name: "a value", exact: true }).click();
  await expect(rows().first().getByText(HELD_VALUE_FLAG, { exact: true })).toBeVisible();
  await expect(rule.getByText(HELD_RULE, { exact: true })).toBeVisible();
  await expect(cel()).toHaveValue(HAND_RULE);

  await rows().nth(1).getByRole("button", { name: "Remove row" }).click();
  await expect(cel()).toHaveValue(`data.serial != "A"`);
  await expect(rule.getByText("Until you finish the row, the condition stays: this answer is not “A”.", { exact: true })).toBeVisible();

  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Process name" })).toHaveValue(DRAFT_NAME);
  rule = await openRule(page);
  await expect(cel()).toHaveValue(`data.serial != "A"`);
  await expect(rule.getByText("This answer is not “A”.", { exact: true })).toBeVisible();
  await expect(rule.getByText(/^Until you finish the row/)).toHaveCount(0);

  // The other flows use this draft, so the rule goes again.
  await cel().fill("");
  await expect(rows()).toHaveCount(0);
  await expect(saved(page)).toBeVisible();
});
