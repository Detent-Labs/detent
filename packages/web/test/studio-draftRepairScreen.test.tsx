import { readFileSync } from "node:fs";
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

function render(body: unknown = RECORD.body) {
  const noop = () => {};
  return renderToStaticMarkup(
    <DraftRepairScreen
      record={{ ...RECORD, body }}
      issues={[{ path: "workflow.steps", segments: ["workflow", "steps"], kind: "array", message: "must be an array" }]}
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
    const id = /<div id="([^"]+)" role="group" aria-label="Issues in the stored definition"/.exec(html)?.[1];
    expect(id).toBeDefined();
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain(`aria-describedby="${id}"`);
  });

  it("prints the count sentence, then each issue's path and its sentence in the author's words", () => {
    expect(html).toContain("1 issue to fix");
    expect(html).toMatch(/<button[^>]*>workflow\.steps<\/button><span[^>]*>This needs a list in square brackets: \[ \]\.<\/span>/);
    expect(html).not.toContain("must be an array");
  });

  it("opens no discard dialog and no alert holds the count", () => {
    expect(html).not.toContain("<dialog");
    expect(html).toMatch(/<p class="[^"]*">1 issue to fix<\/p>/);
    // The banner is the one live region on open.
    expect(html.match(/role="alert"/g)?.length).toBe(1);
  });

  it("mounts the shared input with its 12-row floor", () => {
    expect(html).toContain('rows="12"');
  });
});

describe("the process name heading", () => {
  it("prints the base-locale label as the one h1, above the banner", () => {
    const html = render({ label: { en: "Invoice approval" }, workflow: { steps: {} } });
    expect(html.match(/<h1/g)?.length).toBe(1);
    expect(html).toContain("<h1>Invoice approval</h1>");
    expect(html.indexOf("<h1>")).toBeLessThan(html.indexOf("This draft cannot open"));
  });

  it("falls back to the untitled name for an object label", () => {
    expect(render({ label: { en: { x: 1 } } })).toContain("<h1>(untitled process)</h1>");
    expect(render({ label: "plain" })).toContain("<h1>(untitled process)</h1>");
  });
});

const SOURCE = readFileSync(new URL("../src/areas/studio/screens/DraftRepairScreen.tsx", import.meta.url), "utf8");

/** True when Apply keeps focus while saving (aria-disabled, no disabled attribute) and the failure message is a live alert. */
function keepsFocusOnApply(src: string): boolean {
  const apply = /className="btn btn-primary"(.*)$/m.exec(src)?.[1] ?? "";
  return (
    /aria-disabled=\{saving \? "true" : undefined\}/.test(apply) &&
    !/(?<![-\w])disabled=\{/.test(apply) &&
    /if \(saving\) return;/.test(src) &&
    /<p role="alert" \{\.\.\.stylex\.props\(styles\.failure\)\}>/.test(src)
  );
}

describe("focus while a save runs", () => {
  it("keeps Apply focusable and prints the failure as an alert", () => {
    expect(keepsFocusOnApply(SOURCE)).toBe(true);
  });

  it("rejects a source with the disabled attribute, no press guard or no alert", () => {
    expect(keepsFocusOnApply(SOURCE.replace('aria-disabled={saving ? "true" : undefined}', "disabled={saving}"))).toBe(false);
    expect(keepsFocusOnApply(SOURCE.replace("if (saving) return;", ""))).toBe(false);
    expect(keepsFocusOnApply(SOURCE.replace('<p role="alert" {...stylex.props(styles.failure)}>', "<p {...stylex.props(styles.failure)}>"))).toBe(false);
  });
});
