/**
 * The **canvas keyboard** flows (studio-canvas-keyboard-access): the frame that
 * never scrolls, the Enter and double-click landings, the way-out menu and the
 * zoom announcement. Each runs on the suite's draft, and no flow changes what
 * publish.e2e.ts finds. A draft saves itself, so every flow stubs the `PUT`:
 * nothing reaches the server.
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

/** Opens the suite's draft on its Map tab and returns the canvas's node group. */
async function openMap(page: Page): Promise<Locator> {
  await stubDraftSave(page);
  await page.goto("/studio");
  await page.getByRole("link", { name: DRAFT_NAME, exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Process name" })).toHaveValue(DRAFT_NAME);
  await page.getByRole("tab", { name: "Map" }).click();
  const nodes = page.locator(".canvas-node");
  await expect(nodes.first()).toBeVisible();
  return nodes;
}

/** Moves the focus onto the first node with `.focus()`, so the keyboard acts on it. */
async function focusFirstNode(nodes: Locator): Promise<void> {
  await nodes.first().focus();
  await expect(nodes.first()).toBeFocused();
}

test("the canvas frame keeps its scroll offsets at 0 when focus moves at 200 percent", async ({ page }) => {
  const nodes = await openMap(page);
  await focusFirstNode(nodes);
  const status = page.getByRole("status").filter({ hasText: /^Map at \d+ percent$/ });
  await page.keyboard.press("0");
  await expect(status).toHaveText(/^Map at \d+ percent$/);
  const fitSentence = (await status.textContent()) ?? "";
  for (let press = 0; press < 4; press += 1) await page.keyboard.press("+");
  await expect(page.getByRole("status").filter({ hasText: /^Map at \d+ percent$/ })).toContainText("200 percent");
  const focusedId = () => page.locator(".canvas-node:focus").getAttribute("data-step-id");
  const before = await focusedId();
  await page.keyboard.press("ArrowDown");
  await expect.poll(focusedId).not.toBe(before);
  const frame = page.locator("[role=application]").locator("..");
  const offsets = await frame.evaluate((el) => ({ top: el.scrollTop, left: el.scrollLeft }));
  expect(offsets).toEqual({ top: 0, left: 0 });
  await expect(frame.locator(".canvas-node:focus")).toHaveCount(1);
  const box = await frame.boundingBox();
  const node = await page.locator(".canvas-node:focus").boundingBox();
  expect(
    box &&
      node &&
      node.x >= box.x - 1 &&
      node.x + node.width <= box.x + box.width + 1 &&
      node.y >= box.y - 1 &&
      node.y + node.height <= box.y + box.height + 1,
  ).toBe(true);

  // Fit to view after the sweep frames the graph as a fresh fit does.
  await page.keyboard.press("0");
  await expect(status).toHaveText(fitSentence);
});

test("Enter and a double-click land on a Name input", async ({ page }) => {
  const nodes = await openMap(page);

  // Enter on a step lands on the step page's Name input.
  await focusFirstNode(nodes);
  await page.keyboard.press("Enter");
  await expect(page.locator("#step-page-name")).toBeFocused();

  // Enter on a way out lands on that row's Name input.
  await page.getByRole("tab", { name: "Map" }).click();
  await focusFirstNode(nodes);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("[data-kind=edge]:focus")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("input[id^=way-out-name-]:focus")).toBeFocused();

  // A double-click on a step lands on the step page's Name input.
  await page.getByRole("tab", { name: "Map" }).click();
  await nodes.first().dblclick();
  await expect(page.locator("#step-page-name")).toBeFocused();
});

test("a lowercase c opens the way-out menu and Enter adds a way out that holds the focus", async ({ page }) => {
  const nodes = await openMap(page);
  const before = await page.locator("[data-kind=edge]").count();
  await focusFirstNode(nodes);
  await page.keyboard.press("c");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  await expect(page.locator("[data-kind=edge]")).toHaveCount(before + 1);
  await expect(page.locator("[data-kind=edge]:focus")).toHaveCount(1);
  await expect(page.getByRole("status").filter({ hasText: /^Added a way out from .+ to .+\.$/ })).toHaveCount(1);

  // C answers a step alone: on the focused way out it opens nothing.
  await page.keyboard.press("c");
  await expect(menu).toBeHidden();
});

test("the zoom key announces the level and Escape in the menu returns to the step", async ({ page }) => {
  const nodes = await openMap(page);
  await focusFirstNode(nodes);
  await page.keyboard.press("+");
  await expect(page.getByRole("status").filter({ hasText: "Map at 125 percent" })).toHaveText("Map at 125 percent");

  await page.keyboard.press("Shift+C");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(nodes.first()).toBeFocused();

  // A press outside the menu closes it and adds nothing.
  const edges = await page.locator("[data-kind=edge]").count();
  await page.keyboard.press("c");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(page.locator("[data-kind=edge]")).toHaveCount(edges);
});

test("End then Enter on the new-step item asks the name, then adds a step and a way out and focuses the new way out", async ({ page }) => {
  const nodes = await openMap(page);
  const steps = await nodes.count();
  const edges = await page.locator("[data-kind=edge]").count();
  const source = ((await nodes.first().locator("foreignObject").first().textContent()) ?? "").trim();
  await focusFirstNode(nodes);
  await page.keyboard.press("c");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.getByRole("menuitem", { name: "A new step" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeHidden();
  // A pending step asks the name first and writes nothing yet.
  await expect(page.getByRole("textbox", { name: "New step" })).toBeFocused();
  await expect(nodes).toHaveCount(steps);
  await page.keyboard.type("Approve");
  await page.keyboard.press("Enter");
  await expect(nodes).toHaveCount(steps + 1);
  await expect(page.locator("[data-kind=edge]")).toHaveCount(edges + 1);
  await expect(page.locator("[data-kind=edge]:focus")).toHaveCount(1);
  await expect(page.getByRole("status").filter({ hasText: `Added a way out from ${source} to Approve.` })).toHaveCount(1);
  // The new step comes into view with its way out.
  const frameBox = await page.locator("[role=application]").locator("..").boundingBox();
  const added = nodes.nth(steps);
  await expect(added).toBeVisible();
  await expect
    .poll(async () => {
      const box = await added.boundingBox();
      return (
        !!frameBox &&
        !!box &&
        box.x >= frameBox.x - 1 &&
        box.x + box.width <= frameBox.x + frameBox.width + 1 &&
        box.y >= frameBox.y - 1 &&
        box.y + box.height <= frameBox.y + frameBox.height + 1
      );
    })
    .toBe(true);
});

/** A client point on the canvas where a press meets no node, path or pending
 * step: the canvas `<svg>` itself or the frame around it. */
async function emptyCanvasPoint(page: Page): Promise<{ x: number; y: number }> {
  const svg = page.locator("[role=application]");
  const box = await svg.locator("..").boundingBox();
  if (!box) throw new Error("the canvas frame has no box");
  const candidates: { x: number; y: number }[] = [];
  for (let fy = 0.9; fy >= 0.3; fy -= 0.1) {
    for (let fx = 0.1; fx <= 0.9; fx += 0.1) candidates.push({ x: box.x + box.width * fx, y: box.y + box.height * fy });
  }
  const found = await svg.evaluate(
    (el, spots) =>
      spots.find((spot) => {
        const hit = el.ownerDocument.elementFromPoint(spot.x, spot.y);
        return hit === el || hit === el.parentElement;
      }) ?? null,
    candidates,
  );
  if (found === null) throw new Error("no empty canvas point in the frame");
  return found;
}

test("the canvas bar's Add step asks the name: Esc returns to the button, Enter adds, selects and focuses the step", async ({ page }) => {
  const nodes = await openMap(page);
  const steps = await nodes.count();
  const addStep = page.locator("#studio-canvas-bar-add-step");
  const name = page.getByRole("textbox", { name: "New step" });

  // Esc writes nothing and hands focus back to the pressed control.
  await addStep.click();
  await expect(name).toBeFocused();
  await expect(nodes).toHaveCount(steps);
  await page.keyboard.press("Escape");
  await expect(name).toHaveCount(0);
  await expect(nodes).toHaveCount(steps);
  await expect(addStep).toBeFocused();

  // Enter adds the named step, selects it, and moves focus to its node.
  await addStep.click();
  await expect(name).toBeFocused();
  await page.keyboard.type("Bar step");
  await page.keyboard.press("Enter");
  await expect(nodes).toHaveCount(steps + 1);
  await expect(page.locator(".canvas-node:focus")).toHaveCount(1);
  await expect(page.locator(".canvas-node:focus")).toContainText("Bar step");
  await expect(page.getByRole("button", { name: "Remove step", exact: true })).toBeVisible();
});

test("a press on empty canvas commits a typed pending name and leaves focus on the canvas", async ({ page }) => {
  const nodes = await openMap(page);
  const steps = await nodes.count();
  await page.locator("#studio-canvas-bar-add-step").click();
  await expect(page.getByRole("textbox", { name: "New step" })).toBeFocused();
  await page.keyboard.type("Blur step");
  const empty = await emptyCanvasPoint(page);
  await page.mouse.click(empty.x, empty.y);
  await expect(nodes).toHaveCount(steps + 1);
  await expect(page.locator(".canvas-node", { hasText: "Blur step" })).toHaveCount(1);
  // The press moves focus to the canvas, never to the page body.
  await expect(page.locator("[role=application]")).toBeFocused();
});

test("a connect drop on empty canvas asks the name, then adds the step and its way out and focuses the step", async ({ page }) => {
  const nodes = await openMap(page);
  const steps = await nodes.count();
  const edges = await page.locator("[data-kind=edge]").count();
  const source = nodes.first();
  const sourceId = await source.getAttribute("data-step-id");
  await source.hover();
  const point = page.locator(`[data-docking-step-id="${sourceId}"] [data-docking-point^="right"] rect`).first();
  await expect(point).toBeVisible();
  const from = await point.boundingBox();
  if (!from) throw new Error("the docking point has no box");
  const empty = await emptyCanvasPoint(page);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(empty.x, empty.y, { steps: 8 });
  await page.mouse.up();
  const name = page.getByRole("textbox", { name: "New step" });
  await expect(name).toBeFocused();
  await expect(nodes).toHaveCount(steps);
  await page.keyboard.type("Connect step");
  await page.keyboard.press("Enter");
  await expect(nodes).toHaveCount(steps + 1);
  await expect(page.locator("[data-kind=edge]")).toHaveCount(edges + 1);
  await expect(page.locator(".canvas-node:focus")).toContainText("Connect step");
});
