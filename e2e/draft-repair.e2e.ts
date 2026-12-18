/**
 * The **repair screen** flow (studio-app: "A stored draft that fails the shape check
 * opens a repair screen"), on the draft `scripts/e2e.ts` stores with `"steps": {}`.
 */
import { readFileSync } from "node:fs";
import type { Request } from "@playwright/test";
import { test, expect, E2E_REPAIR_DRAFT_LABEL } from "./fixtures.js";

const LAPTOP = JSON.parse(readFileSync(new URL("../examples/laptop-inventory.json", import.meta.url), "utf-8")) as {
  definition?: { workflow: { steps: unknown } };
  workflow?: { steps: unknown };
};
const VALID_STEPS = (LAPTOP.definition ?? LAPTOP).workflow?.steps;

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
  const issues = page.getByRole("list", { name: "Problems in the stored definition" });
  await expect(issues).toBeVisible();
  await expect(issues.getByRole("listitem")).toHaveCount(1);
  await expect(issues).toContainText("workflow.steps");
  await expect(issues).toContainText("must be an array if present");
  await expect(page.getByRole("tab", { name: /^Map/ })).toHaveCount(0);

  // Discard draft asks first. Cancel sends no delete and leaves the screen.
  await page.getByRole("button", { name: "Discard draft", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Discard this draft?")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("This draft cannot open.")).toBeVisible();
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
