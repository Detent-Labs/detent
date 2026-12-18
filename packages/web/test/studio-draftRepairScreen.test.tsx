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

/** True when a server answer moves focus to the focusable message under the controls. */
function movesFocusToAnswer(src: string): boolean {
  return (
    /<p ref=\{failureRef\} tabIndex=\{-1\}/.test(src) &&
    /useEffect\(\(\) => \{\s*if \(failure\) failureRef\.current\?\.focus\(\);\s*\}, \[failure\]\)/.test(src)
  );
}

describe("focus after a server answer", () => {
  it("focuses the failure message when it renders", () => {
    expect(movesFocusToAnswer(SOURCE)).toBe(true);
  });

  it("rejects a source without the focus effect or without tabIndex", () => {
    expect(movesFocusToAnswer(SOURCE.replace("failureRef.current?.focus()", "void 0"))).toBe(false);
    expect(movesFocusToAnswer(SOURCE.replace("tabIndex={-1} {...stylex.props(styles.failure)}", "{...stylex.props(styles.failure)}"))).toBe(false);
  });
});
