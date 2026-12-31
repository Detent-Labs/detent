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
  clientHeight: number;
}
declare function getComputedStyle(el: Box): { lineHeight: string; paddingTop: string; paddingBottom: string };

/** What the page measured after a path press. */
interface Placed {
  selected: string;
  top: number;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

/** The pixel top of the selection start inside the input's scrolled content. It lays the text
 * out in its own mirror of the input's computed style, apart from the app's code. */
const PLACED = `(el) => {
  const cs = getComputedStyle(el);
  const mirror = document.createElement("div");
  for (const name of cs) mirror.style.setProperty(name, cs.getPropertyValue(name));
  Object.assign(mirror.style, {
    position: "absolute", left: "-9999px", top: "0", visibility: "hidden", overflow: "hidden",
    height: "auto", minHeight: "0", maxHeight: "none", border: "0", boxSizing: "border-box",
    width: el.clientWidth + "px", whiteSpace: "pre-wrap",
  });
  mirror.textContent = el.value.slice(0, el.selectionStart);
  const marker = document.createElement("span");
  marker.textContent = "|";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const top = marker.offsetTop;
  mirror.remove();
  return {
    selected: el.value.slice(el.selectionStart, el.selectionEnd),
    top,
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  };
}`;

/** The input's own scale: its line pitch and padding, and the height its text takes. */
const SCALE = `(el) => {
  const cs = getComputedStyle(el);
  return {
    line: parseFloat(cs.lineHeight),
    padding: parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom),
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  };
}`;

interface Scale {
  line: number;
  padding: number;
  scrollHeight: number;
  clientHeight: number;
}

/** The input's 1px border, top and bottom: its floor counts them, its `clientHeight` does not. */
const BORDER = 2;
const LONG_LABEL = "A filler field label long enough to wrap on a phone screen more than once over";

/** The body text with `workflow` last, `"steps": {}` in it, and enough fields with long labels to pass 100 lines. */
function brokenText(body: Record<string, unknown>): string {
  const { workflow, ...rest } = body as { workflow: Record<string, unknown>; fields?: unknown[] };
  const fields = [...(rest.fields ?? [])];
  const first = fields[0] as { label?: unknown } | undefined;
  if (first === undefined) throw new Error("the draft has no field to repeat");
  const wide = (): unknown => {
    const copy = structuredClone(first);
    copy.label =
      typeof first.label === "object" && first.label !== null
        ? Object.fromEntries(Object.keys(first.label).map((locale) => [locale, LONG_LABEL]))
        : LONG_LABEL;
    return copy;
  };
  const make = (): string => JSON.stringify({ ...rest, fields, workflow: { ...workflow, steps: {} } }, null, 2);
  while (make().split("\n").length <= LONG_LINES) fields.push(wide());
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
  await expect(count).toBeInViewport({ ratio: 1 });
  await expect(apply).toBeInViewport({ ratio: 1 });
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

  // The lines wrap at 375 px: the text is taller than its logical lines at one pitch each.
  const scale = (await page.evaluate(`(${SCALE})(document.querySelector("textarea"))`)) as Scale;
  const logical = broken.split("\n").length;
  expect(scale.scrollHeight, "the draft's lines wrap").toBeGreaterThan(logical * scale.line + 10 * scale.line);

  // A press on the path selects its key, deep in the text, and scrolls it into view.
  // Fill left the input scrolled down, so reset it first to prove the press scrolls.
  expect(
    await input.evaluate((el: Box & { scrollTop: number }) => {
      el.scrollTop = 0;
      return el.scrollTop;
    }),
  ).toBe(0);
  await issues.getByRole("button", { name: "workflow.steps", exact: true }).click();
  await expect(input).toBeFocused();
  const placed = (await page.evaluate(`(${PLACED})(document.querySelector("textarea"))`)) as Placed;
  expect(placed.selected).toBe('"steps"');
  expect(placed.scrollTop).toBeGreaterThan(0);
  expect(placed.top).toBeGreaterThanOrEqual(placed.scrollTop);
  expect(placed.top).toBeLessThan(placed.scrollTop + placed.clientHeight);

  // An edit keeps the rows and adds the stale line.
  await input.press("End");
  await input.pressSequentially(" ");
  await expect(issues.getByText(STALE)).toBeVisible();
  await expect(issues.getByRole("listitem")).toHaveCount(1);

  // A short text still leaves the input 12 lines tall.
  await input.fill("{}");
  const floor = (await page.evaluate(`(${SCALE})(document.querySelector("textarea"))`)) as Scale;
  expect(floor.clientHeight).toBeGreaterThanOrEqual(12 * floor.line + floor.padding - BORDER);

  // About 20 lines of text, in a tall viewport, grow the input past the floor.
  await page.setViewportSize({ width: 375, height: 2000 });
  await input.fill(Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n"));
  const grown = (await page.evaluate(`(${SCALE})(document.querySelector("textarea"))`)) as Scale;
  expect(grown.clientHeight).toBeGreaterThan(12 * grown.line + grown.padding + grown.line);

  // A fixed text applies, and the list goes.
  await input.fill(original);
  await apply.click();
  await expect(issues).toHaveCount(0);
  await expect(input).not.toHaveAttribute("aria-invalid", "true");
});

/** Long wrapped draft with a malformed `key` in the middle of `fields` (not near the end). */
function midBrokenText(body: Record<string, unknown>): { text: string; path: string } {
  const { workflow, ...rest } = body as { workflow: Record<string, unknown>; fields?: unknown[] };
  const fields = [...(rest.fields ?? [])];
  const first = fields[0] as { label?: unknown; key?: unknown } | undefined;
  if (first === undefined) throw new Error("the draft has no field to repeat");
  const wide = (): Record<string, unknown> => {
    const copy = structuredClone(first) as Record<string, unknown>;
    copy.label =
      typeof first.label === "object" && first.label !== null
        ? Object.fromEntries(Object.keys(first.label).map((locale) => [locale, LONG_LABEL]))
        : LONG_LABEL;
    return copy;
  };
  const make = (): string => JSON.stringify({ ...rest, fields, workflow }, null, 2);
  while (make().split("\n").length <= LONG_LINES * 2) fields.push(wide());
  const mid = Math.floor(fields.length / 2);
  (fields[mid] as Record<string, unknown>).key = 7;
  return { text: make(), path: `fields[${mid}].key` };
}

test("a path press in the middle of a long draft scrolls without clamping at maxScrollTop", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openJsonSurface(page);

  const input = page.getByRole("textbox", { name: "Draft body (JSON)" });
  const original = await input.inputValue();
  const { text, path } = midBrokenText(JSON.parse(original) as Record<string, unknown>);
  expect(text.split("\n").length, "the draft text is long").toBeGreaterThan(LONG_LINES * 2);
  await input.fill(text);

  await page.getByRole("button", { name: "Apply", exact: true }).click();
  const issues = page.getByRole("group", { name: ISSUES });
  await expect(issues.getByRole("alert")).toHaveText("1 issue to fix");

  expect(
    await input.evaluate((el: Box & { scrollTop: number }) => {
      el.scrollTop = 0;
      return el.scrollTop;
    }),
  ).toBe(0);

  await issues.getByRole("button", { name: path, exact: true }).click();
  await expect(input).toBeFocused();
  const placed = (await page.evaluate(`(${PLACED})(document.querySelector("textarea"))`)) as Placed;
  const maxScrollTop = placed.scrollHeight - placed.clientHeight;
  expect(placed.selected).toBe('"key"');
  expect(placed.scrollTop).toBeGreaterThan(0);
  expect(placed.scrollTop).toBeLessThan(maxScrollTop);
  expect(placed.top).toBeGreaterThanOrEqual(placed.scrollTop);
  expect(placed.top).toBeLessThan(placed.scrollTop + placed.clientHeight);
});
