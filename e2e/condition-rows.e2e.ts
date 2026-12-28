/**
 * The **unfinished condition row** flow (studio-condition-builder: "An
 * unfinished row keeps its last finished form"), on the draft for flows that
 * write. The builder's components hold hooks, so no `bun test` can press
 * their controls over the real draft.
 *
 * Defect record: the HOLD-1 entry, `docs/decisions.md` line 1349 at 0d41d07b.
 * An unfinished row dropped its stored comparison from the written guard.
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "./fixtures.js";

const DRAFT_NAME = "E2E writes";
// The single quotes are hand-written: the builder writes double quotes, so a
// held step that rewrites the text shows.
const HAND_WRITTEN = `data.asset_tag == 'A' && data.serial == "B"`;
const HELD = "Until you finish the row, the condition stays: Asset Tag is “A” and Serial Number is “B”.";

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
  await expect(guard.getByText(HELD, { exact: true })).toBeVisible();
  await expect(cel()).toHaveValue(HAND_WRITTEN);
  await page.getByRole("tab", { name: /^Fields/ }).click();
  await page.getByRole("tab", { name: "Steps" }).click();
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

  // The other flows use this draft, so the guard goes again.
  await cel().fill("");
  await expect(rows()).toHaveCount(0);
  await expect(saved(page)).toBeVisible();
});
