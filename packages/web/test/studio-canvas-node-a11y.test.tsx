import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { SENTENCE_MAX_LINES, SENTENCE_PADDING } from "../src/areas/studio/canvas/sentencePlacement.js";
import { DraftProvider } from "../src/areas/studio/draft/store.js";
import { CanvasView } from "../src/areas/studio/canvas/CanvasView.js";
import { t } from "../src/areas/studio/catalog.js";
import type { Draft } from "../src/areas/studio/draft/types.js";
import type { StepGroup } from "../src/areas/studio/canvas/groups.js";
import { PendingStepNode } from "../src/areas/studio/canvas/PendingStepNode.js";
import type { PendingStep } from "../src/areas/studio/draft/pendingStep.js";

/**
 * What a screen reader and a keyboard find on the canvas, read off the markup
 * `CanvasView` renders. `packages/web` carries no DOM harness, so
 * `renderToStaticMarkup` is the whole observation surface: a role, a
 * `tabindex`, an `aria-label` and an attribute value are visible here, and a
 * focus move and a key press are not. Those stay in `docs/browser-checks.md`.
 *
 * The harness is `studio-fieldMatrixGrid-bulkBadges.test.tsx`'s: a `useDraft`
 * component inside `DraftProvider`, rendered to a string.
 */

const DRAFT: Draft = {
  baseLocale: "en",
  fields: [{ id: "field_00000000-0000-4000-8000-0000000000a1" as never, key: "amount", type: "number", label: { en: "Amount" } }],
  workflow: {
    initialStep: "step_capture" as never,
    steps: [
      {
        id: "step_capture" as never,
        key: "capture",
        type: "task",
        label: { en: "Capture the request" },
        paths: [{ id: "path_review" as never, to: "step_review" as never, trigger: "manual", label: "Send for review" }],
      },
      {
        id: "step_review" as never,
        key: "review",
        type: "task",
        label: { en: "Review the request" },
        paths: [
          // Guarded and ranked first, beside a guardless default: the two
          // automatic sentences, "First, only if" and "Otherwise".
          {
            id: "path_approve" as never,
            to: "step_approve" as never,
            trigger: "automatic",
            label: "Approve",
            priority: 1,
            guard: { lang: "cel", src: "data.amount > 10" },
          },
          { id: "path_reject" as never, to: "step_reject" as never, trigger: "automatic", label: "Reject", priority: 2 },
        ],
      },
      { id: "step_approve" as never, key: "approve", type: "task", label: { en: "Approve" } },
      { id: "step_archive" as never, key: "archive", type: "task", label: { en: "Archive" } },
      { id: "step_reject" as never, key: "reject", type: "task", label: { en: "Reject" }, terminal: true, outcome: "rejected" },
    ],
  },
};

/** Every step carries a position, so both groups below reach the two members
 * `groups.ts` wants before it draws a box at all. */
const LAYOUT: Record<string, unknown> = {
  step_capture: { x: 0, y: 0 },
  step_review: { x: 240, y: 0 },
  step_approve: { x: 520, y: 0 },
  step_archive: { x: 760, y: 0 },
  step_reject: { x: 520, y: 220 },
};

/** One expanded group and one collapsed group, two members apiece. A group of
 * fewer than two present members draws no box, and would leave every group
 * assertion below testing nothing. */
const GROUPS: StepGroup[] = [
  { id: "group_intake", stepIds: ["step_capture", "step_review"], name: "Intake" },
  { id: "group_outcome", stepIds: ["step_approve", "step_archive"], name: "Outcome", collapsed: true },
];

function renderCanvas(pendingStep?: PendingStep): string {
  return renderToStaticMarkup(
    <DraftProvider initial={DRAFT} token="token">
      <CanvasView
        layout={LAYOUT}
        onMoveStep={() => {}}
        onMoveSteps={() => {}}
        onArrange={() => {}}
        selectedStepIds={[]}
        onSelectStep={() => {}}
        onSelectSteps={() => {}}
        edgeStyle="step"
        onEdgeStyleChange={() => {}}
        waypoints={{}}
        dockingPoints={{}}
        onDockingPointsChange={() => {}}
        onWaypointsChange={() => {}}
        groups={GROUPS}
        onGroupsChange={() => {}}
        pendingStep={pendingStep}
      />
    </DraftProvider>,
  );
}

interface Tag {
  name: string;
  open: boolean;
  selfClosing: boolean;
  text: string;
  start: number;
  end: number;
}

/** Every tag in the markup, in document order. React escapes `<`, `>` and `"`
 * inside an attribute value, so no quoted value holds a `>` and the scan needs
 * no quote tracking of its own. */
function tagsOf(html: string): Tag[] {
  const found: Tag[] = [];
  const pattern = /<(\/?)([a-zA-Z][\w:-]*)([^>]*)>/g;
  let match = pattern.exec(html);
  while (match !== null) {
    found.push({
      name: match[2],
      open: match[1] !== "/",
      selfClosing: match[3].endsWith("/"),
      text: match[0],
      start: match.index,
      end: pattern.lastIndex,
    });
    match = pattern.exec(html);
  }
  return found;
}

interface Element {
  open: string;
  inner: string;
}

/** Every element whose open tag `matches`, with the markup it encloses.
 * Depth-aware over its own tag name, so a `<g>` inside a `<g>`, and the icon's
 * `<svg>` inside the canvas's own, both nest correctly. */
function elementsOf(html: string, matches: (openTag: string) => boolean): Element[] {
  const tags = tagsOf(html);
  const found: Element[] = [];
  for (let i = 0; i < tags.length; i++) {
    const start = tags[i];
    if (!start.open || start.selfClosing || !matches(start.text)) continue;
    let depth = 1;
    let j = i + 1;
    while (j < tags.length && depth > 0) {
      const tag = tags[j];
      if (tag.name === start.name && !tag.selfClosing) depth += tag.open ? 1 : -1;
      j++;
    }
    found.push({ open: start.text, inner: html.slice(start.end, tags[j - 1].start) });
  }
  return found;
}

function attr(openTag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(openTag)?.[1];
}

/** Whether an open tag names an element of `tag` carrying `className` as one
 * whole class token. `canvas-node` must not match `canvas-node-rect`. */
function isTag(openTag: string, tag: string, className: string): boolean {
  if (!openTag.startsWith(`<${tag} `)) return false;
  return (attr(openTag, "class") ?? "").split(" ").includes(className);
}

const HTML = renderCanvas();

/** The canvas's own `<svg>`, and everything inside it. Every assertion below
 * reads one of the two: the toolbar's buttons are HTML siblings outside it. */
const CANVAS = elementsOf(HTML, (openTag) => isTag(openTag, "svg", "svg"))[0];

const NODES = elementsOf(CANVAS.inner, (openTag) => isTag(openTag, "g", "canvas-node"));
const EDGES = elementsOf(CANVAS.inner, (openTag) => isTag(openTag, "g", "edgeGroup"));
const DISCLOSURES = elementsOf(CANVAS.inner, (openTag) => isTag(openTag, "button", "groupDisclosure"));

describe("the canvas node's accessibility markup", () => {
  // The defect: a step node drawn as a bare `<g>`, carrying no role, no name
  // and no tab stop, so a screen reader read nothing and Tab walked past it.
  it("draws every step node as a named button, not a bare group", () => {
    // capture and review inside the expanded box, reject outside it. approve
    // and archive hide inside the collapsed one.
    expect(NODES.length).toBe(3);
    for (const node of NODES) {
      expect(attr(node.open, "role")).toBe("button");
      expect(attr(node.open, "tabindex")).toMatch(/^(0|-1)$/);
      expect(attr(node.open, "aria-label")).toBeString();
      expect(attr(node.open, "aria-label")).not.toBe("");
    }
  });

  // The defect: an `<svg>` carrying neither role nor name. `application` is
  // what lets an arrow key reach the canvas's own handler rather than a screen
  // reader's browse mode, and a nameless canvas announces as "graphic".
  it("names the canvas svg and gives it a role", () => {
    expect(attr(CANVAS.open, "role")).toBe("application");
    expect(attr(CANVAS.open, "aria-label")).toBe(t("canvas.svgLabel"));
  });

  // The defect: the node rectangle's `rx="2"`. The design language draws
  // square corners, and one rounded rect reads as a different component.
  it("draws every node rect with square corners", () => {
    for (const node of NODES) {
      const rects = elementsOf(node.inner, (openTag) => openTag.startsWith("<rect"));
      expect(rects.length).toBeGreaterThan(0);
      for (const rect of rects) expect(attr(rect.open, "rx")).toBe("0");
    }
  });

  // The defect: the nameless edge `<g>`, which no keyboard could reach and a
  // screen reader announced as nothing at all.
  it("draws every path as a named button", () => {
    expect(EDGES.length).toBe(3);
    for (const edge of EDGES) {
      expect(attr(edge.open, "role")).toBe("button");
      expect(attr(edge.open, "tabindex")).toMatch(/^(0|-1)$/);
      expect(attr(edge.open, "aria-label")).toBeString();
      expect(attr(edge.open, "aria-label")).not.toBe("");
    }
  });

  // The defect: a node named by its key and a "priority"/"initial" vocabulary
  // the author never reads anywhere else.
  it("names each node by its text, its kind, its ways out and its stamps", () => {
    const named = Object.fromEntries(NODES.map((node) => [attr(node.open, "data-step-id"), attr(node.open, "aria-label")]));
    expect(named).toEqual({
      step_capture: "Capture the request, A step someone works, 1 way out, Start",
      step_review: "Review the request, A step someone works, 2 ways out",
      step_reject: "Reject, An end, 0 ways out, End: rejected",
    });
  });

  // The defect: a path named by its trigger's enum value, "priority 1" and
  // "no guard".
  it("names each path by its label, both steps, how it is taken and its sentence", () => {
    const named = Object.fromEntries(EDGES.map((edge) => [attr(edge.open, "data-path-id"), attr(edge.open, "aria-label")]));
    expect(named).toEqual({
      path_review: "Send for review, from Capture the request to Review the request, a person chooses, no condition",
      path_approve: "Approve, from Review the request to Approve, happens by itself, First, only if Amount is greater than 10",
      path_reject: "Reject, from Review the request to Reject, happens by itself, Otherwise",
    });
  });

  // The defect: a four-letter outcome cut and a lone "start" in a circle. A
  // stamp reads its whole word and leaves the accessibility tree, since the
  // node's name carries it.
  it("draws each stamp in words, hidden from the accessibility tree", () => {
    const stampsOf = (stepId: string) =>
      elementsOf(NODES.find((node) => attr(node.open, "data-step-id") === stepId)?.inner ?? "", (openTag) =>
        isTag(openTag, "div", "stamp"),
      );
    expect(stampsOf("step_capture").map((stamp) => stamp.inner)).toEqual(["Start"]);
    expect(stampsOf("step_review")).toEqual([]);
    expect(stampsOf("step_reject").map((stamp) => stamp.inner)).toEqual(["End: rejected"]);
    for (const stamp of [...stampsOf("step_capture"), ...stampsOf("step_reject")]) {
      expect(attr(stamp.open, "aria-hidden")).toBe("true");
    }
    expect(CANVAS.inner).not.toContain(">reje<");
    expect(CANVAS.inner).not.toContain("•");
    expect(CANVAS.inner).not.toContain("<circle r=\"16\"");
  });

  // The defect: a mono number badge and an "else" marker over the line, and a
  // guard label that fell back to CEL. Each line now draws one sentence, out
  // of the accessibility tree, since the path's name carries it.
  it("draws each way out's sentence, hidden, with no badge and no else", () => {
    const sentences = elementsOf(CANVAS.inner, (openTag) => isTag(openTag, "div", "edgeLabel"));
    expect(sentences.map((sentence) => sentence.inner)).toEqual(["First, only if Amount is greater than 10", "Otherwise"]);
    for (const sentence of sentences) expect(attr(sentence.open, "aria-hidden")).toBe("true");
    for (const edge of EDGES) expect(edge.inner).not.toContain("<text");
    expect(CANVAS.inner).not.toContain(">else<");
    expect(CANVAS.inner).not.toContain("data.amount");
  });

  // The defect: a 52-unit host, three lines high, centred on the midpoint of
  // a 60-unit gap, which covered both neighbours' labels and stamps. The
  // host is now six lines high at the width `placeSentences` chose, and it
  // stands clear of every drawn node.
  it("draws each sentence's host six lines high, at a placed width clear of the nodes", () => {
    const hosts = elementsOf(CANVAS.inner, (openTag) => openTag.startsWith("<foreignObject")).filter((holder) =>
      holder.inner.includes("edgeLabel"),
    );
    expect(hosts.length).toBe(2);
    const drawn = NODES.map((node) => /translate\((-?[\d.]+), (-?[\d.]+)\)/.exec(attr(node.open, "transform") ?? ""));
    expect(drawn.every((at) => at !== null)).toBe(true);
    for (const host of hosts) {
      expect(attr(host.open, "height")).toBe("96");
      const x = Number(attr(host.open, "x"));
      const width = Number(attr(host.open, "width"));
      expect(width).toBeGreaterThanOrEqual(56);
      expect(width).toBeLessThanOrEqual(200);
      const centreY = Number(attr(host.open, "y")) + 48;
      for (const at of drawn) {
        const nodeX = Number(at?.[1]);
        const nodeY = Number(at?.[2]);
        // The text block's centre line never runs through a node.
        const crossesRow = centreY > nodeY && centreY < nodeY + 60;
        const crossesColumn = x < nodeX + 180 && nodeX < x + width;
        expect(crossesRow && crossesColumn).toBe(false);
      }
    }
    const source = readFileSync(new URL("../src/areas/studio/canvas/CanvasView.tsx", import.meta.url), "utf8");
    const block = /\n {2}edgeLabel: \{([\s\S]*?)\n {2}\},/.exec(source)?.[1] ?? "";
    expect(block).toContain(`WebkitLineClamp: ${SENTENCE_MAX_LINES},`);
    // The estimate's padding is the padding the block draws.
    expect(block).toContain(`paddingInline: ${SENTENCE_PADDING},`);
  });

  // A resting canvas draws no handle and no docking point. The points draw on a
  // pointed-at or selected step (`studio-canvas-dockingPoints.test.tsx`).
  it("draws no connect handle on a resting canvas", () => {
    expect(CANVAS.inner).not.toContain("data-connect-step-id");
    expect(CANVAS.inner).not.toContain("data-docking-point");
    for (const node of NODES) expect(node.inner).not.toContain("<circle");
    expect(t("canvas.connectHandle")).toBe("Drag to a step to add a way out, or to empty space to add a new step.");
    expect(t("canvas.connectHandleEnd")).toBe("An end has no way out.");
  });

  // The defect: a disclosure reporting one state in both, so the author never
  // heard whether the group was open or shut.
  it("reports a collapsed group as collapsed and an expanded one as expanded", () => {
    const collapsed = DISCLOSURES.find((d) => attr(d.open, "data-group-id") === "group_outcome");
    const expanded = DISCLOSURES.find((d) => attr(d.open, "data-group-id") === "group_intake");
    expect(attr(collapsed?.open ?? "", "aria-expanded")).toBe("false");
    expect(attr(expanded?.open ?? "", "aria-expanded")).toBe("true");
  });

  // The defect: a hidden member drawn anyway, which puts a node the author
  // folded away back under the collapsed box.
  it("renders no member node for a collapsed group", () => {
    expect(NODES.map((node) => attr(node.open, "data-step-id"))).toEqual(["step_capture", "step_review", "step_reject"]);
    const members = elementsOf(CANVAS.inner, (openTag) => attr(openTag, "id") === "canvas-group-members-group_outcome");
    expect(members.length).toBe(1);
    expect(members[0].inner).toBe("");
  });

  // The defect class: a second focusable HTML control smuggled into a
  // `<foreignObject>` — a way out's sentence turned into a button, say —
  // which would sit in the tab order the roving `tabindex` is meant to own.
  it("holds no focusable HTML inside the canvas beyond the disclosure buttons", () => {
    const focusable = tagsOf(CANVAS.inner).filter(
      (tag) => tag.open && ["a", "button", "input", "select", "textarea"].includes(tag.name),
    );
    expect(focusable.map((tag) => tag.name)).toEqual(["button", "button"]);
    expect(focusable.every((tag) => (attr(tag.text, "class") ?? "").split(" ").includes("groupDisclosure"))).toBe(true);
  });

  // The defect class: a disclosure inside its group's own `<g>`, where the
  // box's drag handlers take the press meant for the button.
  it("sizes each disclosure's foreignObject at 28 by 28, outside every group", () => {
    const holders = elementsOf(CANVAS.inner, (openTag) => openTag.startsWith("<foreignObject")).filter((holder) =>
      holder.inner.includes("groupDisclosure"),
    );
    expect(holders.length).toBe(2);
    for (const holder of holders) {
      expect(attr(holder.open, "width")).toBe("28");
      expect(attr(holder.open, "height")).toBe("28");
    }
    const boxes = elementsOf(CANVAS.inner, (openTag) => isTag(openTag, "g", "group"));
    expect(boxes.length).toBe(2);
    for (const box of boxes) expect(box.inner).not.toContain("groupDisclosure");
  });

  // The defect class: two tab stops inside one roving group, which puts the
  // canvas into the page's tab order twice.
  it("carries exactly one tab stop inside the canvas on first render", () => {
    expect((CANVAS.inner.match(/tabindex="0"/g) ?? []).length).toBe(1);
    const stop = NODES.find((node) => attr(node.open, "tabindex") === "0");
    expect(attr(stop?.open ?? "", "data-step-id")).toBe("step_capture");
  });

  // The defect class: a disclosure drawn as an SVG shape with a click handler,
  // which answers no Enter and takes no focus.
  it("draws each disclosure as a real button inside a foreignObject", () => {
    expect(DISCLOSURES.length).toBe(2);
    for (const disclosure of DISCLOSURES) expect(attr(disclosure.open, "type")).toBe("button");
    const holders = elementsOf(CANVAS.inner, (openTag) => openTag.startsWith("<foreignObject"));
    expect(holders.filter((holder) => holder.inner.includes("groupDisclosure")).length).toBe(DISCLOSURES.length);
  });

  // The defect class: an `aria-controls` pointing at an element the markup
  // does not hold, which a collapsed group would produce the moment its
  // members `<g>` rendered only while expanded.
  it("points each disclosure's aria-controls at a group element the markup holds", () => {
    expect(DISCLOSURES.length).toBe(2);
    for (const disclosure of DISCLOSURES) {
      const controls = attr(disclosure.open, "aria-controls");
      expect(controls).toBeString();
      expect(elementsOf(CANVAS.inner, (openTag) => openTag.startsWith("<g") && attr(openTag, "id") === controls).length).toBe(1);
    }
  });

  // The defect class: a live region added at the moment its text arrives,
  // which no engine announces reliably.
  it("renders an empty polite status region in the first markup", () => {
    const regions = [...HTML.matchAll(/<p\b[^>]*role="status"[^>]*>([^<]*)<\/p>/g)];
    expect(regions.length).toBe(1);
    expect(regions[0][0]).toContain('aria-live="polite"');
    expect(regions[0][1]).toBe("");
    expect(HTML.indexOf(regions[0][0])).toBeGreaterThan(HTML.indexOf("</svg>"));
  });

  // A screen reader learns the way-out menu's key; no visible hint draws.
  it("tells a screen reader each step answers C", () => {
    for (const node of NODES) expect(attr(node.open, "aria-keyshortcuts")).toBe("C");
    expect(CANVAS.inner).not.toContain(">C<");
  });
});

describe("the way-out menu's markup", () => {
  const POPOVER = elementsOf(HTML, (openTag) => openTag.startsWith("<div ") && attr(openTag, "popover") === "auto")[0];
  const MENU = elementsOf(POPOVER.inner, (openTag) => attr(openTag, "role") === "menu")[0];
  const HEADING = elementsOf(POPOVER.inner, (openTag) => openTag.startsWith("<p "))[0];

  // Panzoom's press handler and the wheel zoom bind on the frame, the root
  // element, so a menu inside it would pan on a press.
  it("stands outside the canvas frame", () => {
    const frame = elementsOf(HTML, (openTag) => openTag.startsWith("<div "))[0];
    expect(frame.inner).not.toContain('popover="auto"');
    expect(HTML.indexOf('popover="auto"')).toBeGreaterThan(HTML.indexOf("</svg>"));
  });

  it("heads the menu outside role=menu, and labels the menu by that heading", () => {
    expect(HEADING.inner).toBe(t("canvas.wayOutMenuHeading"));
    expect(MENU.inner).not.toContain(t("canvas.wayOutMenuHeading"));
    expect(attr(MENU.open, "aria-labelledby")).toBe(attr(HEADING.open, "id"));
  });

  it("lists the visible steps in draft order as menu items, then a separator and a new step", () => {
    const items = elementsOf(MENU.inner, (openTag) => openTag.startsWith("<button "));
    for (const item of items) {
      expect(attr(item.open, "role")).toBe("menuitem");
      expect(attr(item.open, "tabindex")).toBe("-1");
    }
    // approve and archive hide inside the collapsed group.
    expect(items.map((item) => item.inner)).toEqual(["Capture the request", "Review the request", "Reject", t("canvas.wayOutMenuNewStep")]);
    const separator = MENU.inner.indexOf('role="separator"');
    expect(separator).toBeGreaterThan(MENU.inner.indexOf("Reject"));
    expect(separator).toBeLessThan(MENU.inner.indexOf(t("canvas.wayOutMenuNewStep")));
  });
});

describe("the pending step's markup on the canvas", () => {
  const PENDING: PendingStep = { origin: "bar", kind: "task", at: { x: 0, y: 400 }, returnFocus: { kind: "canvas" } };
  const PENDING_CANVAS = elementsOf(renderCanvas(PENDING), (openTag) => isTag(openTag, "svg", "svg"))[0];

  // The input exists only while a pending step stands, and it is the one text
  // input the canvas then holds. A second would join the roving tab order.
  it("holds one text input, labelled New step, while one pending step stands", () => {
    const inputs = tagsOf(PENDING_CANVAS.inner).filter((tag) => tag.open && tag.name === "input");
    expect(inputs.length).toBe(1);
    expect(attr(inputs[0].text, "type")).toBe("text");
    const id = attr(inputs[0].text, "id");
    const labels = elementsOf(PENDING_CANVAS.inner, (openTag) => openTag.startsWith("<label ") && attr(openTag, "for") === id);
    expect(labels.map((label) => label.inner)).toEqual([t("pendingStep.task")]);
    expect(t("pendingStep.task")).toBe("New step");
  });

  // The label names the kind: an end from the bar's menu reads "New end".
  it("labels an end's pending input New end", () => {
    const end = elementsOf(
      renderCanvas({ origin: "bar", kind: "end", at: { x: 0, y: 400 }, returnFocus: { kind: "element", id: "caret" } }),
      (openTag) => isTag(openTag, "svg", "svg"),
    )[0];
    const labels = elementsOf(end.inner, (openTag) => openTag.startsWith("<label "));
    expect(labels.map((label) => label.inner)).toEqual(["New end"]);
  });

  // Nothing that counts steps may count the pending node.
  it("draws the pending node with no canvas-node class and no step id", () => {
    const host = elementsOf(PENDING_CANVAS.inner, (openTag) => openTag.includes("data-pending-step"))[0];
    expect(host).toBeDefined();
    expect(attr(host.open, "class")).toBeUndefined();
    expect(attr(host.open, "data-step-id")).toBeUndefined();
    expect(elementsOf(PENDING_CANVAS.inner, (openTag) => isTag(openTag, "g", "canvas-node")).length).toBe(3);
  });

  // The hint is the input's description, visually hidden on the node.
  it("describes the input by the hint", () => {
    const input = tagsOf(PENDING_CANVAS.inner).find((tag) => tag.open && tag.name === "input");
    const hintId = attr(input?.text ?? "", "aria-describedby");
    const hint = elementsOf(PENDING_CANVAS.inner, (openTag) => attr(openTag, "id") === hintId)[0];
    expect(hint?.inner).toBe(t("pendingStep.hint"));
  });

  // At a 40 % zoom the input's text would read at about 5px. Its box scales by
  // the inverse of the zoom, and the dashed box keeps the canvas scale.
  it("scales the input's box by 2.5 at a zoom of 0.4", () => {
    const html = renderToStaticMarkup(
      <svg>
        <PendingStepNode kind="task" at={{ x: 0, y: 0 }} zoom={0.4} onCommit={() => {}} onClear={() => {}} onEscape={() => {}} />
      </svg>,
    );
    const scaled = elementsOf(html, (openTag) => openTag.startsWith("<g ") && attr(openTag, "transform") === "scale(2.5)");
    expect(scaled.length).toBe(1);
    expect(scaled[0].inner).toContain("<input");
    expect(scaled[0].inner).not.toContain("<rect");
  });
});
