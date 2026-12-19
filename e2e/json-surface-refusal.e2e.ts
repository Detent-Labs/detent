/**
 * The refused Apply on the JSON surface (studio-json-view: "A refused Apply lists its
 * issues above the input", "The issue list announces each refusal", "A path press
 * selects its place in the text", "The JSON input grows with its text"). One flow at
 * 375 by 667 on a long draft. The refused Applies send nothing to the server.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures.js";

const DRAFT_NAME = "E2E writes";
const ISSUES = "Issues in the draft body";
const STALE = "Found before your latest edits. Apply to check again.";
const LONG_LINES = 100;

/** The textarea's members this flow reads. The e2e tsconfig has no DOM lib. */
interface Box {
  value: string;
  selectionStart: number;
  selectionEnd: number;
  scrollTop: number;
  clientHeight: number;
}
declare function getComputedStyle(el: Box): { lineHeight: string; fontSize: string };

/** The body text with `workflow` last, `"steps": {}` in it and enough fields to pass 100 lines. */
function brokenText(body: Record<string, unknown>): string {
  const { workflow, ...rest } = body as { workflow: Record<string, unknown>; fields?: unknown[] };
  const fields = [...(rest.fields ?? [])];
  const first = fields[0];
  if (first === undefined) throw new Error("the draft has no field to repeat");
  const make = (): string => JSON.stringify({ ...rest, fields, workflow: { ...workflow, steps: {} } }, null, 2);
  while (make().split("\n").length <= LONG_LINES) fields.push(structuredClone(first));
  return make();
}

async function openJsonSurface(page: Page): Promise<void> {
  await page.goto("/studio");
  await page.getByRole("link", { name: DRAFT_NAME, exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Process name" })).toHaveValue(DRAFT_NAME);
  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("button", { name: "Open the JSON surface", exact: true }).click();
}

test("a refused Apply on a long draft stays readable, announces again and selects its place", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openJsonSurface(page);

  const input = page.getByRole("textbox", { name: "Draft body (JSON)" });
  const original = await input.inputValue();
  const broken = brokenText(JSON.parse(original) as Record<string, unknown>);
  expect(broken.split("\n").length, "the draft text is long").toBeGreaterThan(LONG_LINES);
  await input.fill(broken);

  // Apply scrolls into view on click. The refusal keeps the focus there.
  const apply = page.getByRole("button", { name: "Apply", exact: true });
  await apply.click();
  const issues = page.getByRole("group", { name: ISSUES });
  const count = issues.getByRole("alert");
  await expect(count).toHaveText("1 issue to fix");
  await expect(count).toBeInViewport();
  await expect(issues.getByRole("listitem").first()).toBeInViewport();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  const listId = await issues.getAttribute("id");
  expect(listId).toBeTruthy();
  await expect(input).toHaveAttribute("aria-describedby", listId!);
  await expect(apply).toBeFocused();

  // A second refusal replaces the live region node, so a screen reader announces it again.
  await page.evaluate(`document.querySelector('[role="alert"]').setAttribute("data-tag", "first")`);
  await apply.click();
  await expect(count).toHaveText("1 issue to fix");
  await expect(page.locator('[role="alert"][data-tag]')).toHaveCount(0);
  await expect(apply).toBeFocused();

  // A press on the path selects its key, deep in the text, and scrolls it into view.
  // Fill left the input scrolled down, so reset it first to prove the press scrolls.
  expect(await input.evaluate((el: Box) => {
      el.scrollTop = 0;
      return el.scrollTop;
    })).toBe(0);
  await issues.getByRole("button", { name: "workflow.steps", exact: true }).click();
  await expect(input).toBeFocused();
  const placed = await input.evaluate((el: Box) => {
    const style = getComputedStyle(el);
    const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
    return {
      selected: el.value.slice(el.selectionStart, el.selectionEnd),
      line,
      top: (el.value.slice(0, el.selectionStart).split("\n").length - 1) * line,
      height: el.clientHeight,
      scrollTop: el.scrollTop,
    };
  });
  expect(placed.selected).toBe('"steps"');
  expect(placed.scrollTop).toBeGreaterThan(0);
  expect(placed.top).toBeGreaterThanOrEqual(placed.scrollTop - placed.line);
  expect(placed.top).toBeLessThan(placed.scrollTop + placed.height);

  // An edit keeps the rows and adds the stale line.
  await input.press("End");
  await input.pressSequentially(" ");
  await expect(issues.getByText(STALE)).toBeVisible();
  await expect(issues.getByRole("listitem")).toHaveCount(1);

  // A short text still leaves the input 12 lines tall.
  await input.fill("{}");
  const tall = await input.evaluate((el: Box) => {
    const style = getComputedStyle(el);
    const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
    return { height: el.clientHeight, line };
  });
  expect(tall.height).toBeGreaterThanOrEqual(12 * tall.line);

  // A fixed text applies, and the list goes.
  await input.fill(original);
  await apply.click();
  await expect(issues).toHaveCount(0);
  await expect(input).not.toHaveAttribute("aria-invalid", "true");
});
