/**
 * The **repair screen** flows (studio-app: "A stored draft that fails the shape check
 * opens a repair screen"). The stored fixtures hold `"steps": {}`. The reload, restore
 * and kept-copy flows run on the healthy draft for flows that write, with answers
 * stubbed, so nothing they send reaches the stored rows.
 */
import { readFileSync } from "node:fs";
import type { Page, Request } from "@playwright/test";
import { test, expect, E2E_REPAIR_DISCARD_DRAFT_LABEL, E2E_REPAIR_DRAFT_LABEL } from "./fixtures.js";

const LAPTOP = JSON.parse(readFileSync(new URL("../examples/laptop-inventory.json", import.meta.url), "utf-8")) as {
  definition?: { workflow: { steps: unknown } };
  workflow?: { steps: unknown };
};
const VALID_STEPS = (LAPTOP.definition ?? LAPTOP).workflow?.steps;
expect(Array.isArray(VALID_STEPS), "the fixture's steps are an array").toBe(true);

const DRAFT_NAME = "E2E writes";
const FIELD_ID = "field_8a1c2e60-0001-4a1c-8e2f-000000000001";
const REPAIR_BANNER = "This draft cannot open.";
const KEPT_MALFORMED = "This tab kept a copy of unsaved work. Its shape is broken, so the studio cannot restore it.";

const TABS = ["Map", "Steps", "Fields", "Forms", "Checks", "Settings"];

function isDelete(request: Request): boolean {
  return request.method() === "DELETE" && /^\/drafts\/[^/]+$/.test(new URL(request.url()).pathname);
}

test("a malformed draft opens the repair screen, and a repaired text opens the process", async ({ page }) => {
  const deletes: string[] = [];
  page.on("request", (request) => {
    if (isDelete(request)) deletes.push(request.url());
  });

  await page.goto("/studio");
  await page.getByRole("link", { name: E2E_REPAIR_DRAFT_LABEL, exact: true }).click();

  // The repair screen stands in for the process surface and lists what is wrong.
  await expect(page.getByText("This draft cannot open.")).toBeVisible();
  const issues = page.getByRole("group", { name: "Issues in the stored definition" });
  await expect(issues).toBeVisible();
  await expect(issues).toContainText("1 issue to fix");
  await expect(issues.getByRole("listitem")).toHaveCount(1);
  await expect(issues).toContainText("workflow.steps");
  await expect(issues).toContainText("This needs a list in square brackets: [ ].");

  // Pressing the path puts the focus in the input and selects the key.
  await issues.getByRole("button", { name: "workflow.steps", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Stored definition (JSON)" })).toBeFocused();
  const selected = await page.evaluate(`(() => {
    const input = document.activeElement;
    return input.value.slice(input.selectionStart, input.selectionEnd);
  })()`);
  expect(selected).toBe('"steps"');
  await expect(page.getByRole("tab", { name: /^Map/ })).toHaveCount(0);

  // Discard draft asks first. Cancel sends no delete and leaves the screen.
  const discardButton = page.getByRole("button", { name: "Discard draft", exact: true });
  await discardButton.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Discard this draft?")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(discardButton).toBeFocused();
  await expect(page.getByText(REPAIR_BANNER)).toBeVisible();
  expect(deletes).toEqual([]);

  // The text still holds the stored body. Repair its steps and Apply.
  const input = page.getByRole("textbox", { name: "Stored definition (JSON)" });
  const stored = JSON.parse(await input.inputValue()) as { workflow: { steps: unknown } };
  expect(stored.workflow.steps).toEqual({});
  await input.fill(JSON.stringify({ ...stored, workflow: { ...stored.workflow, steps: VALID_STEPS } }, null, 2));
  await page.getByRole("button", { name: "Apply", exact: true }).click();

  // The process surface opens, with nothing left unsaved.
  await expect(page.getByRole("textbox", { name: "Process name" })).toHaveValue(E2E_REPAIR_DRAFT_LABEL);
  for (const tab of TABS) await expect(page.getByRole("tab", { name: new RegExp(`^${tab}`) })).toBeVisible();
  await expect(page.getByText("This draft cannot open.")).toHaveCount(0);
  await expect(page.locator("header").getByText("Unsaved changes", { exact: true })).toHaveCount(0);
  expect(deletes).toEqual([]);
});

test("an empty text on the repair screen reads in words", async ({ page }) => {
  await page.goto("/studio");
  await page.getByRole("link", { name: E2E_REPAIR_DISCARD_DRAFT_LABEL, exact: true }).click();
  await expect(page.getByText(REPAIR_BANNER)).toBeVisible();
  await page.getByRole("textbox", { name: "Stored definition (JSON)" }).fill("");
  const apply = page.getByRole("button", { name: "Apply", exact: true });
  await apply.click();
  await expect(apply).toBeInViewport({ ratio: 1 });
  await expect(apply).toBeFocused();
  const issues = page.getByRole("group", { name: "Issues in the stored definition" });
  await expect(issues.getByRole("listitem")).toHaveCount(1);
  await expect(issues.getByRole("listitem")).toHaveText("Enter the definition to save.");
  await expect(page.getByText(REPAIR_BANNER)).toBeVisible();
});

/** The field's name on the Fields tab, the change the reload flow makes. */
async function fieldName(page: Page) {
  await page.getByRole("tab", { name: /^Fields/ }).click();
  await page.locator(`[id="studio-field-rail-${FIELD_ID}"]`).click();
  return page.getByRole("textbox", { name: "Name", exact: true });
}

async function openHealthyDraft(page: Page): Promise<void> {
  await page.goto("/studio");
  await page.getByRole("link", { name: DRAFT_NAME, exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Process name" })).toHaveValue(DRAFT_NAME);
}

function keptCopies(page: Page): Promise<string[]> {
  return page.evaluate<string[]>(`Object.keys(sessionStorage).filter((key) => key.startsWith("studio.draftStash:"))`);
}

type StoredDraft = { body: { workflow: { steps: unknown } } & Record<string, unknown>; layout: unknown; revision: number };

/** The body with `workflow.steps` an object, the shape the check refuses. */
function withBrokenSteps(draft: StoredDraft): StoredDraft {
  return { ...draft, body: { ...draft.body, workflow: { ...draft.body.workflow, steps: {} } } };
}

test("a reload that answers a malformed body opens the repair screen and keeps no copy", async ({ page }) => {
  let reloading = false;
  await page.route("**/drafts/*", async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      return route.fulfill({ status: 409, json: { error: { type: "draft-conflict", message: "Stubbed by the smoke suite." } } });
    }
    if (request.method() === "GET" && reloading) {
      const response = await route.fetch();
      return route.fulfill({ response, json: withBrokenSteps((await response.json()) as StoredDraft) });
    }
    return route.fallback();
  });
  await openHealthyDraft(page);
  await (await fieldName(page)).fill("Tag dirty under a conflict");
  const reload = page.getByRole("button", { name: "Reload", exact: true });
  await expect(reload).toBeVisible();

  reloading = true;
  await reload.click();
  await expect(page.getByText(REPAIR_BANNER)).toBeVisible();
  await expect(page.getByRole("group", { name: "Issues in the stored definition" })).toContainText("workflow.steps");
  await expect(page.getByRole("tab", { name: /^Map/ })).toHaveCount(0);
  expect(await keptCopies(page)).toEqual([]);
});

test("a save point restore that answers a malformed body opens the repair screen", async ({ page }) => {
  let stored: StoredDraft | undefined;
  page.on("response", async (response) => {
    const request = response.request();
    if (request.method() === "GET" && /^\/drafts\/[^/]+$/.test(new URL(request.url()).pathname)) {
      stored = (await response.json()) as StoredDraft;
    }
  });
  const point = {
    savePointId: "spt_stub_0",
    processId: "stub",
    name: "Broken point",
    revision: 1,
    createdBy: "stub",
    createdAt: new Date().toISOString(),
    createdByDisplayName: "Roman",
  };
  await page.route("**/drafts/*/save-points**", async (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill({ json: { items: [point], limit: 50 } });
    if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/restore")) {
      return route.fulfill({ json: withBrokenSteps({ ...stored!, revision: stored!.revision + 1 }) });
    }
    return route.fallback();
  });
  await openHealthyDraft(page);
  await page.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("button", { name: "Save points", exact: true }).click();
  await page.getByRole("button", { name: "Restore “Broken point”", exact: true }).click();
  await page.getByRole("dialog", { name: "Restore “Broken point”?" }).getByRole("button", { name: "Restore", exact: true }).click();

  await expect(page.getByText(REPAIR_BANNER)).toBeVisible();
  await expect(page.getByRole("group", { name: "Issues in the stored definition" })).toContainText("workflow.steps");
  await expect(page.getByRole("tab", { name: /^Map/ })).toHaveCount(0);
});

test("a conflict on Apply offers Reload, which opens the repair screen again, and a confirmed discard leaves the list", async ({ page }) => {
  const deletes: string[] = [];
  page.on("request", (request) => {
    if (isDelete(request)) deletes.push(request.url());
  });
  await page.route("**/drafts/*", async (route) => {
    if (route.request().method() === "PUT") {
      return route.fulfill({ status: 409, json: { error: { type: "draft-conflict", message: "Stubbed by the smoke suite." } } });
    }
    return route.fallback();
  });
  await page.goto("/studio");
  await page.getByRole("link", { name: E2E_REPAIR_DISCARD_DRAFT_LABEL, exact: true }).click();
  await expect(page.getByText(REPAIR_BANNER)).toBeVisible();

  const input = page.getByRole("textbox", { name: "Stored definition (JSON)" });
  const stored = JSON.parse(await input.inputValue()) as { workflow: { steps: unknown } };
  await input.fill(JSON.stringify({ ...stored, workflow: { ...stored.workflow, steps: VALID_STEPS } }, null, 2));
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByText("This draft was changed elsewhere.")).toBeVisible();

  // Reload runs the first load again: the stored body is still malformed.
  await page.getByRole("button", { name: "Reload", exact: true }).click();
  await expect(page.getByText("This draft was changed elsewhere.")).toHaveCount(0);
  await expect(page.getByText(REPAIR_BANNER)).toBeVisible();
  expect(JSON.parse(await input.inputValue()).workflow.steps).toEqual({});

  // A confirmed discard deletes the draft and returns to the process list.
  await page.getByRole("button", { name: "Discard draft", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard draft", exact: true }).click();
  await expect(page.getByRole("link", { name: DRAFT_NAME, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: E2E_REPAIR_DISCARD_DRAFT_LABEL, exact: true })).toHaveCount(0);
  expect(deletes).toHaveLength(1);
});

test("a damaged kept copy shows its sentence and offers only Discard them", async ({ page }) => {
  await page.goto("/studio");
  // The copy belongs to the signed-in actor. Its body differs from the stored one and holds `"steps": {}`.
  await page.evaluate(`(() => {
    const sessions = Object.values(localStorage).map((raw) => {
      try { return JSON.parse(raw); } catch { return null; }
    });
    const actorId = sessions.find((session) => session && typeof session.actorId === "string").actorId;
    const key = "studio.draftStash:" + encodeURIComponent(actorId) + ":" + encodeURIComponent("proc_e2e_writes");
    sessionStorage.setItem(key, JSON.stringify({ body: { workflow: { steps: {} } }, layout: {}, revision: 0 }));
  })()`);
  expect(await keptCopies(page)).toHaveLength(1);
  await page.getByRole("link", { name: DRAFT_NAME, exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Process name" })).toHaveValue(DRAFT_NAME);

  await expect(page.getByText(KEPT_MALFORMED)).toBeVisible();
  await expect(page.getByRole("button", { name: "Restore unsaved changes", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Discard them", exact: true }).click();
  await expect(page.getByText(KEPT_MALFORMED)).toHaveCount(0);
  expect(await keptCopies(page)).toEqual([]);
});
