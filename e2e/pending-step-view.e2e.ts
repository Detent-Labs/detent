/**
 * The **pending step's view** flows (studio-first-steps-stay-calm): a focused
 * name input stands where the author sees it, draws the field rule's accent
 * border, and holds the canvas bar's selection commands back. The header bar
 * keeps Publish where it stands whatever its reason says. Each flow runs on the
 * suite's draft and stubs the draft's `PUT`, so nothing reaches the server.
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
