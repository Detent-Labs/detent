/**
 * The **admin edits** flow (`keep-admin-edits-on-refresh`, design D8). Two
 * admin screens refetch on a window `focus`, and only a real page observes
 * that event.
 *
 * - F-1, `openspec/changes/archive/2026-10-10-audit-record/AUDIT.md` line 173:
 *   a refetch wiped unsaved input. The first test types an override on the UI
 *   strings screen, refocuses the window, and asserts the input keeps its text.
 * - F-18, `openspec/changes/archive/2026-10-10-audit-record/AUDIT.md` line 365:
 *   the Users screen loaded the whole directory on every focus. The second test
 *   asserts that a focus within 30 seconds of the load sends no directory
 *   request, while the Refresh button still sends one.
 * - `UiStringsScreen.tsx:142-152` at c43193e8 (`switchSlice` dropped the drafts): an area or locale switch dropped unsaved
 *   input with no question. The third test switches with and without input and
 *   asserts the confirm, its count and what each answer keeps.
 * - `UiStringsScreen.tsx:57-61` at c43193e8 (the `table` style had no narrow layout): the table had no narrow layout, so a long key
 *   widened the page past a 390px window. The fourth test reads the `main`
 *   element's `scrollWidth` against its `clientWidth` there.
 */
import type { Dialog, Page, Request, Response } from "@playwright/test";
import { test, expect } from "./fixtures.js";

/** A `GET` the page sends with fetch. The page document shares the path with the API route, so the resource type tells the two apart. */
function isApiRead(req: Request, path: string): boolean {
  return req.method() === "GET" && ["fetch", "xhr"].includes(req.resourceType()) && new URL(req.url()).pathname === path;
}

/** Resolves on the next successful API read of `path`. Start it before the action that triggers the read. */
function nextApiRead(page: Page, path: string): Promise<Response> {
  return page.waitForResponse((r) => isApiRead(r.request(), path) && r.ok());
}

/**
 * Resolves once the page has handled `read`: the body is complete, and two
 * frames have passed for React to apply the answer. The response event alone
 * fires on the headers, before the screen has seen the data.
 */
async function handled(page: Page, read: Promise<Response>): Promise<void> {
  await (await read).finished();
  await page.evaluate("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
}

/** The suite's tsconfig has no DOM lib, so the page-side code travels as a string. */
const focusWindow = (page: Page) => page.evaluate("window.dispatchEvent(new Event('focus'))");

test("a typed UI-strings override survives a window refocus", async ({ page }) => {
  const text = "Typed before the refocus";

  // The first load seeds the inputs and clears any draft, so type only after it.
  const firstRead = nextApiRead(page, "/admin/ui-strings");
  await page.goto("/admin/ui-strings");
  await handled(page, firstRead);

  const input = page.getByRole("table").getByRole("textbox").first();
  await input.fill(text);

  const refetch = nextApiRead(page, "/admin/ui-strings");
  await focusWindow(page);
  // Without this the assertion below could pass before a refetch ran at all.
  await handled(page, refetch);

  await expect(input).toHaveValue(text);
});

test("a focus within 30 seconds does not reload the Users directory", async ({ page }) => {
  await page.goto("/admin/users");
  await expect(page.getByRole("cell", { name: "e2e-operator@example.test", exact: true })).toBeVisible();

  let reads = 0;
  page.on("request", (req) => {
    if (isApiRead(req, "/admin/users")) reads += 1;
  });

  await focusWindow(page);
  // An absent request has no event to wait for.
  await page.waitForTimeout(1000);
  expect(reads, "directory reads after a focus within the throttle interval").toBe(0);

  // The counter sees requests, and the Refresh button is never throttled.
  await page.getByRole("main").getByRole("button", { name: "Refresh", exact: true }).click();
  await expect.poll(() => reads, "directory reads after Refresh").toBeGreaterThan(0);
});

test("a UI-strings switch asks before it drops unsaved input", async ({ page }) => {
  const firstRead = nextApiRead(page, "/admin/ui-strings");
  await page.goto("/admin/ui-strings");
  await handled(page, firstRead);

  const areaPicker = page.getByRole("combobox", { name: "Area" });
  const localePicker = page.getByRole("combobox", { name: "Locale" });
  const inputs = page.getByRole("table").getByRole("textbox");
  const status = page.locator("main span[aria-live='polite']");

  // Step 1: no input, no question. The operator reads English, so the screen opens on `en`.
  await expect(localePicker).toHaveValue("en");
  let asked = false;
  const noQuestion = (dialog: Dialog) => {
    asked = true;
    void dialog.dismiss();
  };
  page.on("dialog", noQuestion);
  await localePicker.selectOption("de");
  await expect(localePicker).toHaveValue("de");
  expect(asked, "a dialog fired on a switch with no unsaved input").toBe(false);
  page.off("dialog", noQuestion);
  await localePicker.selectOption("en");

  // Step 2: two inputs, a dismissed confirm keeps everything.
  await inputs.nth(0).fill("first typed");
  await inputs.nth(1).fill("second typed");
  let message = "";
  page.once("dialog", (dialog) => {
    message = dialog.message();
    void dialog.dismiss();
  });
  await localePicker.selectOption("de");
  await expect.poll(() => message, "the confirm message").toContain("(2)");
  await expect(localePicker).toHaveValue("en");
  await expect(inputs.nth(0)).toHaveValue("first typed");
  await expect(inputs.nth(1)).toHaveValue("second typed");

  // Step 3: an accepted confirm switches and drops the input.
  let areaMessage = "";
  page.once("dialog", (dialog) => {
    areaMessage = dialog.message();
    void dialog.accept();
  });
  await areaPicker.selectOption("studio");
  await expect(areaPicker).toHaveValue("studio");
  expect(areaMessage, "the area switch's confirm message").toContain("(2)");
  await expect(inputs.first()).toHaveValue("");
  await expect(status).toHaveText("");

  // Back on the first area, the dropped input stays dropped. No dialog may fire.
  page.once("dialog", (dialog) => {
    areaMessage = `unexpected: ${dialog.message()}`;
    void dialog.dismiss();
  });
  await areaPicker.selectOption("shell");
  await expect(areaPicker).toHaveValue("shell");
  await expect(inputs.first()).toHaveValue("");
  await expect(inputs.nth(1)).toHaveValue("");
  expect(areaMessage, "a dialog fired on the switch back").not.toContain("unexpected");
});

test("the UI-strings table stays inside a 390px window", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const firstRead = nextApiRead(page, "/admin/ui-strings");
  await page.goto("/admin/ui-strings");
  await handled(page, firstRead);

  // The studio slice holds the longest keys and has no drafts, so no dialog.
  const areaPicker = page.getByRole("combobox", { name: "Area" });
  await areaPicker.selectOption("studio");
  await expect(areaPicker).toHaveValue("studio");
  await expect(page.getByRole("table").getByRole("textbox").first()).toBeVisible();

  // `main` keeps `overflow: visible`, so an overflowing child raises its `scrollWidth`.
  const widths = (await page.evaluate(
    "(() => { const m = document.querySelector('main'); return [m.scrollWidth, m.clientWidth]; })()",
  )) as [number, number];
  expect(widths[0], "main scrollWidth against clientWidth").toBe(widths[1]);
});

test("a UI-strings draft hidden by the search still saves", async ({ page }) => {
  const text = "Typed under a hidden row";
  const firstRead = nextApiRead(page, "/admin/ui-strings");
  await page.goto("/admin/ui-strings");
  await handled(page, firstRead);

  // The last row of the first area: no other flow types into it.
  const status = page.locator("main span[aria-live='polite']");
  const input = page.getByRole("table").getByRole("textbox").last();
  await input.fill(text);
  await expect(status).toHaveText("1 unsaved");

  const search = page.getByRole("searchbox", { name: "Search" });
  await search.fill("zzz-no-key-has-this");
  await expect(page.getByText("No key matches this filter.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filter" }).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await search.fill("zzz-no-key-has-this");
  await expect(page.getByText("No key matches this filter.")).toBeVisible();

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(status).toHaveText("Saved.");

  await search.fill("");
  await expect(input).toHaveValue(text);

  // Remove the override again so no other flow sees it.
  await input.fill("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(status).toHaveText("Saved.");
  await expect(input).toHaveValue("");
});
