/**
 * The **pending step's view** flows (studio-first-steps-stay-calm): a focused
 * name input stands where the author sees it, draws the field rule's accent
 * border, and holds the canvas bar's selection commands back. The header bar
 * keeps Publish where it stands whatever its reason says. Each flow runs on the
 * suite's draft and stubs the draft's `PUT`, so nothing reaches the server.
 *
 * The two rail filter flows hold the two events that empty the steps rail's
 * filter. Defect record: `StepsRail.tsx:334-342` at 119b505e, filter state
 * nothing cleared.
 *
 * The row press flows and the add press flows hold a press on a rail row or a
 * foot add control while a name is open. Defect record: `StepsRail.tsx:369-385`
 * at b76fe3d2, a blur commit that moved the list and the foot before the
 * release. The grip flow holds the press on a grip: at 583bdac7 a drag from a
 * grip moved the step that the commit had shifted under the pointer. The flow
 * "a typed query shows the list from its top" holds the scroll to the top (the
 * same file's filter `onChange`).
 */
import type { Locator, Page } from "@playwright/test";
import { test, expect } from "./fixtures.js";

const DRAFT_NAME = "E2E draft";

/** Answers every `PUT` of a draft as the server does when a save lands. */
async function stubDraftSave(page: Page): Promise<void> {
  await page.route("**/drafts/*", async (route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    const sent = route.request().postDataJSON() as { body: unknown; layout: unknown; revision: number };
    await route.fulfill({ json: { body: sent.body, layout: sent.layout, revision: sent.revision + 1 } });
  });
}

/** Opens the suite's draft and returns the process name input. */
async function openDraft(page: Page): Promise<Locator> {
  await stubDraftSave(page);
  await page.goto("/studio");
  await page.getByRole("link", { name: DRAFT_NAME, exact: true }).click();
  const name = page.getByRole("textbox", { name: "Process name" });
  await expect(name).toHaveValue(DRAFT_NAME);
  return name;
}

/** The accent role as the browser computes a color, read from a probe. */
async function accentColor(page: Page): Promise<string> {
  return page.locator("body").evaluate((body) => {
    const doc = body.ownerDocument;
    const probe = doc.createElement("span");
    probe.style.color = "var(--color-accent)";
    body.append(probe);
    const color = doc.defaultView?.getComputedStyle(probe).color ?? "";
    probe.remove();
    return color;
  });
}

/** True when `inner` lies wholly inside `outer`, to the pixel. */
function within(inner: { y: number; height: number }, top: number, bottom: number): boolean {
  return inner.y >= top - 0.5 && inner.y + inner.height <= bottom + 0.5;
}

for (const size of [
  { width: 1024, height: 768 },
  { width: 375, height: 812 },
]) {
  test(`the steps rail's name input, label and hint stand in view at ${size.width} px, at 14px with an accent border`, async ({ page }) => {
    await page.setViewportSize(size);
    await openDraft(page);
    await page.getByRole("tab", { name: "Steps" }).click();
    await page.getByRole("button", { name: "Add a step", exact: true }).click();
    const input = page.getByRole("textbox", { name: "New step" });
    await expect(input).toBeFocused();

    const rail = page.locator("nav", { has: input }).last();
    const hint = page.locator("#studio-steps-rail-pending-hint");
    const label = page.locator('label[for="studio-steps-rail-pending"]');
    // The scroll settles in the effect after the focus: poll the measure.
    await expect
      .poll(async () => {
        const railBox = await rail.boundingBox();
        const boxes = [await label.boundingBox(), await input.boundingBox(), await hint.boundingBox()];
        if (!railBox || boxes.some((b) => !b)) return false;
        return boxes.every((b) => within(b!, Math.max(railBox.y, 0), Math.min(railBox.y + railBox.height, size.height)));
      })
      .toBe(true);

    const drawn = await input.evaluate((el) => {
      const style = el.ownerDocument.defaultView?.getComputedStyle(el);
      return { border: style?.borderTopColor, size: style?.fontSize };
    });
    expect(drawn.border).toBe(await accentColor(page));
    expect(drawn.size).toBe("14px");
    await page.keyboard.press("Escape");
    await expect(input).toHaveCount(0);
  });
}

test("the steps rail's Esc returns focus to the pressed add control and writes nothing", async ({ page }) => {
  await openDraft(page);
  await page.getByRole("tab", { name: "Steps" }).click();
  const rows = page.locator("nav", { has: page.locator("#studio-steps-rail-add-first") }).locator("ol > li");
  const steps = await rows.count();
  const addEnd = page.getByRole("button", { name: "Add an end", exact: true });
  await addEnd.click();
  const input = page.getByRole("textbox", { name: "New end" });
  await expect(input).toBeFocused();
  await page.keyboard.type("Not kept");
  await page.keyboard.press("Escape");
  await expect(input).toHaveCount(0);
  await expect(rows).toHaveCount(steps);
  await expect(addEnd).toBeFocused();
});

test("the steps rail's Enter adds the step and moves focus to its row", async ({ page }) => {
  await openDraft(page);
  await page.getByRole("tab", { name: "Steps" }).click();
  const rows = page.locator("nav", { has: page.locator("#studio-steps-rail-add-first") }).locator("ol > li");
  const steps = await rows.count();
  await page.getByRole("button", { name: "Add a step", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "New step" })).toBeFocused();
  await page.keyboard.type("Rail step");
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(steps + 1);
  const current = page.locator("#studio-steps-rail-current");
  await expect(current).toBeFocused();
  await expect(current).toContainText("Rail step");
});

/** Opens the Steps tab and adds `count` steps from the foot, after the draft's
 * own two. */
async function openRail(page: Page, size: { width: number; height: number }, count: number) {
  await page.setViewportSize(size);
  await openDraft(page);
  await page.getByRole("tab", { name: "Steps" }).click();
  const rail = page.locator("nav", { has: page.locator("#studio-steps-rail-add-first") });
  const rows = rail.locator("ol > li");
  await expect(rows).toHaveCount(2);
  for (let n = 1; n <= count; n++) {
    await page.getByRole("button", { name: "Add a step", exact: true }).click();
    await page.getByRole("textbox", { name: "New step" }).fill(`Filler ${n}`);
    await page.keyboard.press("Enter");
    await expect(rows).toHaveCount(2 + n);
  }
  return {
    rail,
    rows,
    /** The box that holds the list, which scrolls above 64rem. */
    rowsBox: rail.locator("ol").locator(".."),
    filter: page.getByRole("searchbox", { name: "Filter steps" }),
    input: page.getByRole("textbox", { name: "New step" }),
    current: page.locator("#studio-steps-rail-current"),
  };
}

/** At 1280 x 800 with four added steps, so the rail holds six rows and shows its
 * filter. */
async function openFilteredRail(page: Page) {
  const opened = await openRail(page, { width: 1280, height: 800 }, 4);
  await expect(opened.filter).toBeVisible();
  return opened;
}

/** Scrolls the rows box and the rail to their ends. */
async function scrollToEnd(...boxes: Locator[]): Promise<void> {
  for (const box of boxes) {
    await box.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
  }
}

/** The point low on a row's button, where a real press lands. */
async function pressPoint(button: Locator): Promise<{ x: number; y: number }> {
  const box = await button.boundingBox();
  if (!box) throw new Error("the row has no box");
  return { x: box.x + box.width / 2, y: box.y + box.height - 6 };
}

/** A real press and release on the spot, with no scroll of Playwright's own. */
async function pressRow(page: Page, button: Locator): Promise<void> {
  const at = await pressPoint(button);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.up();
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 420, height: 900 },
]) {
  test(`a press on a row at the rail's scroll end selects it and adds the named step, at ${size.width} px`, async ({ page }) => {
    const { rail, rows, rowsBox, input, current } = await openRail(page, size, 12);
    await rows.first().locator("button").first().click();
    await page.getByRole("button", { name: "Add a step", exact: true }).click();
    await input.fill("Pressed away");
    await scrollToEnd(rowsBox, rail);

    const row = rows.filter({ hasText: "Filler 12" }).locator("button").first();
    await expect(row).toBeInViewport();
    await pressRow(page, row);
    await expect(rows).toHaveCount(15);
    await expect(input).toHaveCount(0);
    await expect(current).toContainText("Filler 12");
    await expect(current).toBeFocused();
    await expect(current).toBeInViewport();
  });

  test(`a press on a row lands while its commit brings the filter, at ${size.width} px`, async ({ page }) => {
    const { rail, rows, rowsBox, filter, input, current } = await openRail(page, size, 3);
    await expect(filter).toHaveCount(0);
    await rows.first().locator("button").first().click();
    await page.getByRole("button", { name: "Add a step", exact: true }).click();
    await input.fill("Sixth");
    await scrollToEnd(rowsBox, rail);
    const row = rows.filter({ hasText: "Filler 3" }).locator("button").first();

    // Released away from the row: no click, so the name stays open.
    const at = await pressPoint(row);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(size.width - 5, 5);
    await page.mouse.up();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Sixth");
    await expect(rows).toHaveCount(5);

    await pressRow(page, row);
    await expect(rows).toHaveCount(6);
    await expect(filter).toBeVisible();
    await expect(current).toContainText("Filler 3");
    await expect(current).toBeFocused();
    await expect(current).toBeInViewport();
  });
}

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true });

  test("a tap on a row commits the open name and selects the row", async ({ page }) => {
    const { rows, filter, input, current } = await openRail(page, { width: 1280, height: 800 }, 3);
    await page.getByRole("button", { name: "Add a step", exact: true }).click();
    await input.fill("Sixth");
    await rows.filter({ hasText: "Filler 1" }).locator("button").first().tap();
    await expect(rows).toHaveCount(6);
    await expect(filter).toBeVisible();
    await expect(current).toContainText("Filler 1");
  });
});

for (const size of [
  { width: 1280, height: 800 },
  { width: 420, height: 900 },
]) {
  test(`an add control pressed with a typed name adds it and opens the next name, at ${size.width} px`, async ({ page }) => {
    const { rail, rows, rowsBox, filter, input } = await openRail(page, size, 2);
    await expect(filter).toHaveCount(0);
    const addStep = page.getByRole("button", { name: "Add a step", exact: true });
    const addEnd = page.getByRole("button", { name: "Add an end", exact: true });
    await addStep.click();
    await input.fill("Fifth");
    await scrollToEnd(rowsBox, rail);

    // Released away from the control: no click, so the name stays open.
    await expect(addStep).toBeInViewport();
    const at = await pressPoint(addStep);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(size.width - 5, 5);
    await page.mouse.up();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Fifth");
    await expect(rows).toHaveCount(4);

    // The same kind again, twice in a row. The second commit brings the filter.
    await pressRow(page, addStep);
    await expect(rows).toHaveCount(5);
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport({ ratio: 1 });
    await input.fill("Sixth");
    await scrollToEnd(rowsBox, rail);
    await pressRow(page, addStep);
    await expect(rows).toHaveCount(6);
    await expect(filter).toHaveValue("");
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport({ ratio: 1 });

    // Another kind.
    await input.fill("Seventh");
    await scrollToEnd(rowsBox, rail);
    await pressRow(page, addEnd);
    await expect(rows).toHaveCount(7);
    await expect(rows.last()).toContainText("Seventh");
    const end = page.getByRole("textbox", { name: "New end" });
    await expect(end).toHaveValue("");
    await expect(end).toBeFocused();
    await expect(end).toBeInViewport({ ratio: 1 });

    // A blank name adds nothing, and the pressed kind opens.
    await end.fill("   ");
    await scrollToEnd(rowsBox, rail);
    await pressRow(page, addStep);
    await expect(input).toHaveValue("");
    await expect(input).toBeFocused();
    await expect(end).toHaveCount(0);
    await expect(rows).toHaveCount(7);
  });
}

test("a grip drag with a name open moves no step", async ({ page }) => {
  const { rows, input } = await openRail(page, { width: 1280, height: 800 }, 3);
  const names = async () => (await rows.locator("button:first-child > span:nth-child(2)").allTextContents()).map((t) => t.trim());
  const before = await names();
  await page.getByRole("button", { name: "Add a step", exact: true }).click();
  await input.fill("Sixth");

  const grip = rows.filter({ hasText: "Filler 2" }).locator("button").nth(1);
  const from = await pressPoint(grip);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  // Read after the press, which may have moved the rows.
  const top = await rows.first().boundingBox();
  if (!top) throw new Error("the first row has no box");
  await page.mouse.move(from.x, top.y + 8, { steps: 8 });
  await page.mouse.move(from.x - 100, top.y + 6);
  await page.mouse.up();
  // A disabled grip takes no press: the name stays open and nothing moves.
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Sixth");
  await expect(rows).toHaveCount(5);
  expect(await names()).toEqual(before);
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(6);
  expect(await names()).toEqual([...before, "Sixth"]);
});

test("a press on a row with a blank name open selects it and adds nothing", async ({ page }) => {
  const { rail, rows, rowsBox, input, current } = await openRail(page, { width: 1280, height: 800 }, 12);
  await rows.first().locator("button").first().click();
  await page.getByRole("button", { name: "Add a step", exact: true }).click();
  await input.fill("   ");
  // At the scroll end the leaving input moves the rows.
  await scrollToEnd(rowsBox, rail);
  await pressRow(page, rows.filter({ hasText: "Filler 12" }).locator("button").first());
  await expect(input).toHaveCount(0);
  await expect(rows).toHaveCount(14);
  await expect(current).toContainText("Filler 12");
  await expect(current).toBeFocused();
});

test("a typed query shows the list from its top", async ({ page }) => {
  const { rail, rows, rowsBox, filter } = await openRail(page, { width: 1280, height: 600 }, 12);
  await scrollToEnd(rowsBox, rail);
  await expect(rows.filter({ hasText: "Filler 1" }).first()).not.toBeInViewport();
  // Every filler matches, so the matches still overflow the box.
  await filter.fill("Filler");
  await expect(rows).toHaveCount(12);
  await expect(rows.first()).toContainText("Filler 1");
  await expect(rows.first()).toBeInViewport({ ratio: 1 });
});

test("an add control empties the rail's filter before the name is typed, so a press on a row lands", async ({ page }) => {
  const { rail, rows, filter, current } = await openFilteredRail(page);
  await filter.fill("Filler");
  await expect(rows).toHaveCount(4);
  await expect(rail.getByRole("status").filter({ hasText: "4 of 6 steps" })).toHaveCount(1);

  await page.getByRole("button", { name: "Add a step", exact: true }).click();
  await expect(filter).toHaveValue("");
  await expect(rows).toHaveCount(6);
  const input = page.getByRole("textbox", { name: "New step" });
  await input.fill("Filler 5");

  // A real press on another row, which commits the name.
  await pressRow(page, rows.filter({ hasText: "Filler 2" }).locator("button").first());
  await expect(rows).toHaveCount(7);
  await expect(current).toContainText("Filler 2");
});

test("a walk to a step the rail's filter hides empties the filter", async ({ page }) => {
  const { rows, filter, current } = await openFilteredRail(page);
  await rows.filter({ hasText: "Issued" }).locator("button").first().click();
  await filter.fill("Filler");
  // Typing a query that hides the current step keeps both.
  await expect(filter).toHaveValue("Filler");
  await expect(page.locator("#step-page-name")).toHaveValue("Issued");

  await filter.fill("Issued");
  await expect(rows).toHaveCount(1);
  const next = page.locator("#studio-step-walk-next");
  await next.click();
  await expect(filter).toHaveValue("");
  await expect(rows).toHaveCount(6);
  await expect(current).toContainText("Filler 1");
  await expect(current).toBeInViewport();
  await expect(next).toBeFocused();
});

test("the Map's pending node stands inside the page at 375 x 667, with an accent border", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openDraft(page);
  await page.getByRole("tab", { name: "Map" }).click();
  await expect(page.locator(".canvas-node").first()).toBeVisible();
  await page.locator("#studio-canvas-bar-add-step").click();
  const input = page.getByRole("textbox", { name: "New step" });
  await expect(input).toBeFocused();
  await expect
    .poll(async () => {
      const box = await input.boundingBox();
      return box !== null && within(box, 0, 667);
    })
    .toBe(true);
  expect(await input.evaluate((el) => el.ownerDocument.defaultView?.getComputedStyle(el).borderTopColor)).toBe(await accentColor(page));
  await page.keyboard.press("Escape");
  await expect(input).toHaveCount(0);
});

test("Remove step stays unavailable while a step waits for its name, and a press keeps the name", async ({ page }) => {
  await openDraft(page);
  await page.getByRole("tab", { name: "Map" }).click();
  const nodes = page.locator(".canvas-node");
  await expect(nodes.first()).toBeVisible();
  const steps = await nodes.count();
  await nodes.first().click();
  const remove = page.getByRole("button", { name: "Remove step", exact: true });
  await expect(remove).toBeVisible();
  await expect(remove).not.toHaveAttribute("aria-disabled", "true");

  await page.locator("#studio-canvas-bar-add-step").click();
  const input = page.getByRole("textbox", { name: "New step" });
  await expect(input).toBeFocused();
  await page.keyboard.type("Held");
  await expect(remove).toHaveAttribute("aria-disabled", "true");

  // A real press at the control's centre, past Playwright's own enabled check.
  const box = await remove.boundingBox();
  if (!box) throw new Error("Remove step has no box");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Held");
  await expect(nodes).toHaveCount(steps);

  await page.keyboard.press("Escape");
  await expect(input).toHaveCount(0);
  await expect(remove).not.toHaveAttribute("aria-disabled", "true");
});

test("a press on the Group name label keeps the pending name focused", async ({ page }) => {
  await openDraft(page);
  await page.getByRole("tab", { name: "Map" }).click();
  const nodes = page.locator(".canvas-node");
  await expect(nodes.nth(1)).toBeVisible();
  const steps = await nodes.count();
  await nodes.nth(0).click();
  await nodes.nth(1).click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "Group these steps", exact: true }).click();
  const groupName = page.getByRole("textbox", { name: "Group name" });
  await expect(groupName).toBeVisible();

  await page.locator("#studio-canvas-bar-add-step").click();
  const input = page.getByRole("textbox", { name: "New step" });
  await expect(input).toBeFocused();
  await page.keyboard.type("Held");
  await expect(groupName).toHaveAttribute("readonly", "");

  // A real press on the label's own text, not on its input.
  const label = page.locator("label", { has: groupName }).locator("span").first();
  const box = await label.boundingBox();
  if (!box) throw new Error("the Group name label has no box");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Held");
  await expect(nodes).toHaveCount(steps);

  await page.keyboard.press("Escape");
  await expect(input).toHaveCount(0);
});

test("Publish keeps its place when its reason appears, and a narrow bar's name sentence spans the bar", async ({ page }) => {
  const name = await openDraft(page);
  const publish = page.getByRole("button", { name: "Publish", exact: true });
  const reason = page.locator("#studio-publish-reason");
  await expect(reason).toHaveCount(0);
  const ready = await publish.boundingBox();

  await name.fill("");
  await expect(reason).toHaveText(/blocks? publishing$/);
  const blocked = await publish.boundingBox();
  expect(blocked?.y).toBe(ready?.y);
  expect(blocked?.x).toBe(ready?.x);

  await page.setViewportSize({ width: 375, height: 812 });
  const sentence = page.locator("#process-header-name-check");
  await expect(sentence).toBeVisible();
  const sentenceBox = await sentence.boundingBox();
  const nameBox = await name.boundingBox();
  if (!sentenceBox || !nameBox) throw new Error("a header part has no box");
  // The sentence starts left of the name: it no longer sits in the name's column.
  expect(sentenceBox.x).toBeLessThan(nameBox.x);

  await name.fill(DRAFT_NAME);
  await expect(reason).toHaveCount(0);
});
