import { readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";
import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DraftShapeIssueList } from "../src/areas/studio/panels/shared/DraftShapeIssueList.js";
import { openRefusal, refuse, refusalStale } from "../src/areas/studio/panels/refusalState.js";
import { computeVisibleSpan, listNeedsReveal, revealMode } from "../src/areas/studio/panels/shared/revealIssueList.js";
import { DraftTextInput, issueRange } from "../src/areas/studio/panels/shared/DraftTextInput.js";
import type { DraftTextIssue } from "../src/areas/studio/panels/draftJsonLogic.js";

const shape: DraftTextIssue = { path: "workflow.steps", segments: ["workflow", "steps"], kind: "array", message: "must be an array if present" };
const root: DraftTextIssue = { path: "", segments: [], kind: "root", message: "x" };
const json: DraftTextIssue = { path: "", segments: [], kind: "json", message: "m", detail: "Unexpected token", position: { offset: 9, line: 2, column: 4 } };
const jsonNoPlace: DraftTextIssue = { path: "", segments: [], kind: "json", message: "m", detail: "Unexpected end" };

function list(over: Partial<Parameters<typeof DraftShapeIssueList>[0]> = {}) {
  return { id: "l", issues: [shape], label: "Issues in the draft body", stale: false, refusal: 0, onLocate: () => {}, ...over };
}
const html = (over = {}) => renderToStaticMarkup(<DraftShapeIssueList {...list(over)} />);

/** The buttons of a rendered element tree, by walking props.children. The component is a plain function. */
function buttons(node: ReactNode, out: { text: string; onClick: () => void }[] = []) {
  if (Array.isArray(node)) node.forEach((n) => buttons(n, out));
  else if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode; onClick?: () => void };
    if (node.type === "button") out.push({ text: String(props.children), onClick: props.onClick! });
    buttons(props.children, out);
  }
  return out;
}

describe("DraftShapeIssueList", () => {
  it("prints nothing with no issues", () => {
    expect(html({ issues: [] })).toBe("");
  });

  it("leads with the count and a row per issue in the catalog's words", () => {
    const out = html({ issues: [shape, root] });
    expect(out).toContain("2 issues to fix");
    expect(out).toContain("This needs a list in square brackets");
    expect(out).not.toContain("must be an array if present");
    expect(html()).toContain("1 issue to fix");
  });

  it("prints the stale line only when stale, outside the alert", () => {
    expect(html()).not.toContain("Found before your latest edits");
    const out = html({ stale: true, refusal: 1 });
    expect(out).toContain("Found before your latest edits. Apply to check again.");
    const alert = out.match(/<p role="alert"[^>]*>[\s\S]*?<\/p>/)![0];
    expect(alert).not.toContain("Found before");
  });

  it("prints a row's path as a button, and no button for an empty segments list", () => {
    const out = html({ issues: [shape, root] });
    expect(out.match(/<button/g)?.length).toBe(1);
    expect(out).toContain("workflow.steps</button>");
  });

  it("renders a clickable path button for an unknown empty top-level key and locates it", () => {
    const emptyKeyQuoted: DraftTextIssue = { path: '""', segments: [""], kind: "unknown-field", message: "is not a top-level field of a process body" };
    const emptyKeyRaw: DraftTextIssue = { path: "", segments: [""], kind: "unknown-field", message: "is not a top-level field of a process body" };
    for (const issue of [emptyKeyQuoted, emptyKeyRaw]) {
      const out = html({ issues: [issue] });
      expect(out.match(/<button/g)?.length).toBe(1);
      expect(out).toContain("&quot;&quot;</button>");
      expect(out).toContain("A process has no setting by this name. Check the spelling.");
      const got: DraftTextIssue[] = [];
      const found = buttons(DraftShapeIssueList(list({ issues: [issue], onLocate: (i: DraftTextIssue) => got.push(i) })));
      expect(found.map((b) => b.text)).toEqual(['""']);
      found[0]!.onClick();
      expect(got).toEqual([issue]);
      expect(issueRange('{ "": 1 }', issue)).toEqual({ start: 2, end: 4 });
    }
  });

  it("reads a json row with a position as a line and column button", () => {
    expect(html({ issues: [json] })).toContain("line 2, column 4</button>");
    expect(html({ issues: [jsonNoPlace] })).not.toContain("<button");
  });

  it("announces in a live region only from the first refusal", () => {
    expect(html({ refusal: 0 })).not.toContain('role="alert"');
    expect(html({ refusal: 0 })).toMatch(/<p[^>]*>1 issue to fix<\/p>/);
    expect(html({ refusal: 2 })).toMatch(/<p role="alert"[^>]*>1 issue to fix<\/p>/);
  });

  it("names the group by its label and id", () => {
    const out = html();
    expect(out).toContain('id="l"');
    expect(out).toContain('aria-label="Issues in the draft body"');
  });

  it("hands the issue to onLocate on a path press and on a line and column press", () => {
    const got: DraftTextIssue[] = [];
    const tree = DraftShapeIssueList(list({ issues: [shape, json], onLocate: (i: DraftTextIssue) => got.push(i) }));
    const found = buttons(tree);
    expect(found.map((b) => b.text)).toEqual(["workflow.steps", "line 2, column 4"]);
    found.forEach((b) => b.onClick());
    expect(got).toEqual([shape, json]);
  });
});

describe("issueRange", () => {
  it("selects a json issue's one character at its offset", () => {
    expect(issueRange("0123456789", json)).toEqual({ start: 9, end: 10 });
    expect(issueRange("x", jsonNoPlace)).toBeUndefined();
  });

  it("clamps a json issue at or beyond EOF to the last character of non-empty text", () => {
    const missingBrace = '{"key": "a"';
    const eofIssue: DraftTextIssue = {
      path: "",
      segments: [],
      kind: "json",
      message: "m",
      detail: "Unexpected end of JSON input",
      position: { offset: missingBrace.length, line: 1, column: missingBrace.length + 1 },
    };
    expect(issueRange(missingBrace, eofIssue)).toEqual({ start: missingBrace.length - 1, end: missingBrace.length });
    expect(missingBrace.slice(missingBrace.length - 1, missingBrace.length)).toBe('"');
    expect(issueRange("{", eofIssue)).toEqual({ start: 0, end: 1 });
    expect(issueRange("", { ...eofIssue, position: { offset: 0, line: 1, column: 1 } })).toEqual({ start: 0, end: 0 });
  });

  it("selects the key of a shape issue's path", () => {
    const text = '{"workflow":{"steps":{}}}';
    expect(issueRange(text, shape)).toEqual({ start: 13, end: 20 });
  });
});

describe("the JSON surface's compiled styles", () => {
  const read = (f: string) => readFileSync(new URL(`../src/areas/studio/panels/${f}`, import.meta.url).pathname, "utf8");
  for (const file of ["JsonView.tsx", "shared/DraftShapeIssueList.tsx", "shared/DraftTextInput.tsx"]) {
    it(`${file} reads form-ui/tokens.stylex and names no studio- stylesheet class`, () => {
      const src = read(file);
      expect(src).toContain('from "form-ui/tokens.stylex"');
      expect(src).not.toMatch(/className="studio-(?!json-view)/);
    });
  }

  it("a path button takes the authoring command: slate mono at 11px, weight 600, no accent", () => {
    const src = read("shared/DraftShapeIssueList.tsx");
    const place = src.slice(src.indexOf("place: {"), src.indexOf("sentence: {"));
    expect(place).toContain("fontFamily: fonts.mono");
    expect(place).toContain("fontSize: 11");
    expect(place).toContain("fontWeight: 600");
    expect(place).toContain("colors.textMuted");
    expect(place).toContain("colors.surfaceMuted");
    expect(place).toContain("14%");
    expect(place).not.toContain("colors.accent");
  });

  it("the input holds a 12-row floor and a viewport cap", () => {
    const src = read("shared/DraftTextInput.tsx");
    expect(src).toContain("12lh");
    expect(src).toContain("100dvh - 20rem");
    expect(src).toContain('fieldSizing: "content"');
  });
});

describe("the alert's key", () => {
  /** The element carrying role="alert" in the unrendered tree. */
  function alertKey(node: ReactNode): string | null | undefined {
    if (Array.isArray(node)) {
      for (const n of node) {
        const k = alertKey(n);
        if (k !== undefined) return k;
      }
      return undefined;
    }
    if (!isValidElement(node)) return undefined;
    const props = node.props as { role?: string; children?: ReactNode };
    if (props.role === "alert") return node.key;
    return alertKey(props.children);
  }

  it("changes between two refusals, so the second announces again", () => {
    const one = alertKey(DraftShapeIssueList(list({ refusal: 1 })));
    const two = alertKey(DraftShapeIssueList(list({ refusal: 2 })));
    expect(one).toBe("1");
    expect(two).toBe("2");
  });

  it("has no alert at refusal 0", () => {
    expect(alertKey(DraftShapeIssueList(list({ refusal: 0 })))).toBeUndefined();
  });
});

describe("refusal state", () => {
  const issues = [shape];

  it("counts each refusal, on the same text too", () => {
    const first = refuse(null, issues, "a");
    const second = refuse(first, issues, "a");
    expect([first.count, second.count]).toEqual([1, 2]);
  });

  it("counts on from issues that stood on open at 0", () => {
    const open = openRefusal(issues, "a");
    expect(open.count).toBe(0);
    expect(refuse(open, issues, "a").count).toBe(1);
  });

  it("replaces the issues and the text of the last check", () => {
    const next = refuse(refuse(null, issues, "a"), [root], "b");
    expect(next).toEqual({ issues: [root], text: "b", count: 2 });
  });

  it("is stale after an edit and fresh again when the text returns", () => {
    const r = refuse(null, issues, "a");
    expect(refusalStale(r, "a")).toBe(false);
    expect(refusalStale(r, "ab")).toBe(true);
    expect(refusalStale(r, "a")).toBe(false);
  });
});

describe("DraftTextInput", () => {
  const render = (over = {}) =>
    renderToStaticMarkup(<DraftTextInput id="x" label="JSON" value="" onChange={() => {}} describedBy="l" {...over} />);

  it("keeps the caller's id and 12 rows", () => {
    const out = render();
    expect(out).toContain('id="x"');
    expect(out).toContain('rows="12"');
  });

  it("marks itself invalid and names the list while issues stand", () => {
    const out = render({ invalid: true });
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="l"');
  });

  it("carries neither attribute with no issues", () => {
    const out = render();
    expect(out).not.toContain("aria-invalid");
    expect(out).not.toContain("aria-describedby");
  });
});

describe("listNeedsReveal", () => {
  const view = { top: 0, bottom: 667 };
  it("reveals when the list head stands above the view", () => {
    expect(listNeedsReveal({ top: -10, bottom: 100 }, { top: 300, bottom: 340 }, view)).toBe(true);
    expect(revealMode({ top: -10, bottom: 100 }, { top: 300, bottom: 340 }, view)).toBe("list-start");
  });
  it("reveals when Apply ends below the view", () => {
    expect(listNeedsReveal({ top: 118, bottom: 260 }, { top: 722, bottom: 759 }, view)).toBe(true);
    expect(revealMode({ top: 118, bottom: 260 }, { top: 722, bottom: 759 }, view)).toBe("list-start");
  });
  it("does nothing when both stand inside, even flush against the edges", () => {
    expect(listNeedsReveal({ top: 0, bottom: 100 }, { top: 600, bottom: 667 }, view)).toBe(false);
    expect(revealMode({ top: 0, bottom: 100 }, { top: 600, bottom: 667 }, view)).toBe("none");
  });
  it("compares against a narrowed view too", () => {
    expect(listNeedsReveal({ top: 50, bottom: 100 }, { top: 300, bottom: 340 }, { top: 120, bottom: 600 })).toBe(true);
  });
});

describe("computeVisibleSpan", () => {
  it("advances view.top past scrollPaddingTop and pinned top sticky headers", () => {
    const view = computeVisibleSpan({ top: 0, bottom: 667 }, [
      { top: 0, bottom: 667, scrollPaddingTop: 12, stickyHeaders: [{ top: 0, bottom: 48 }, { top: 48, bottom: 84 }] },
    ]);
    expect(view).toEqual({ top: 84, bottom: 667 });
    // A list head tucked under the 84px sticky stack counts as out of view.
    expect(revealMode({ top: 60, bottom: 140 }, { top: 400, bottom: 440 }, view)).toBe("list-start");
    expect(revealMode({ top: 84, bottom: 140 }, { top: 400, bottom: 440 }, view)).toBe("none");
  });

  it("ignores sticky footers and full-height sticky wrappers while honoring scrollPaddingBottom", () => {
    const view = computeVisibleSpan({ top: 0, bottom: 667 }, [
      {
        top: 40,
        bottom: 640,
        scrollPaddingTop: 8,
        scrollPaddingBottom: 16,
        stickyHeaders: [
          { top: 580, bottom: 640 },
          { top: 40, bottom: 640 },
        ],
      },
    ]);
    expect(view).toEqual({ top: 48, bottom: 624 });
  });
});

describe("revealMode for tall issue lists", () => {
  const view = { top: 0, bottom: 667 };

  it("aligns Apply to view.bottom instead of pushing Apply off-screen when list + input + Apply exceed view", () => {
    expect(revealMode({ top: 40, bottom: 540 }, { top: 800, bottom: 840 }, view)).toBe("apply-end");
    expect(revealMode({ top: -300, bottom: 200 }, { top: 460, bottom: 500 }, view)).toBe("apply-end");
  });

  it("does nothing when a tall list already leaves focused Apply aligned with view.bottom", () => {
    expect(revealMode({ top: -133, bottom: 367 }, { top: 627, bottom: 667 }, view)).toBe("none");
  });
});
