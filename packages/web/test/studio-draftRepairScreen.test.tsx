import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DraftRepairScreen } from "../src/areas/studio/screens/DraftRepairScreen.js";
import type { DraftRecord } from "../src/areas/studio/api/types.js";

const RECORD: DraftRecord = {
  processId: "invoice",
  body: { key: "invoice", workflow: { steps: {} } },
  layout: {},
  revision: 1,
  baseVersion: null,
  updatedBy: "someone",
  updatedAt: "2026-01-01T00:00:00Z",
  canPlanMigration: true,
  canPublish: true,
};

function render() {
  const noop = () => {};
  return renderToStaticMarkup(
    <DraftRepairScreen
      record={RECORD}
      issues={[{ path: "workflow.steps", message: "must be an array" }]}
      token="t"
      actorId="a"
      onBack={noop}
      onRepaired={noop}
      onReload={noop}
      onDiscarded={noop}
      onUnauthorized={noop}
    />,
  );
}

describe("the repair screen's first markup", () => {
  const html = render();

  it("prints the banner and the stored definition", () => {
    expect(html).toContain("This draft cannot open. Its stored definition has a shape the studio cannot read.");
    expect(html).toContain("Stored definition (JSON)");
    expect(html).toContain("&quot;steps&quot;: {}");
  });

  it("points the invalid textarea at the issue list's id", () => {
    const id = /<ul id="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeDefined();
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(`aria-describedby="${id}"`);
  });

  it("prints each issue's path in its own element", () => {
    expect(html).toMatch(/<span[^>]*>workflow\.steps<\/span><span[^>]*>must be an array<\/span>/);
  });

  it("opens no discard dialog and announces no count yet", () => {
    expect(html).not.toContain("<dialog");
    expect(html).toMatch(/<p role="alert"[^>]*><\/p>/);
  });
});
