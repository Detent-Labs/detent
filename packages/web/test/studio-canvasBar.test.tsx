import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CANVAS_BAR_ADD_MORE_ID, CANVAS_BAR_ADD_STEP_ID, CanvasBar } from "../src/areas/studio/canvas/CanvasBar.js";
import { t } from "../src/areas/studio/catalog.js";
import { newStepNote, newStepPhrase } from "../src/areas/studio/draft/guided-labels.js";
import type { StepKind } from "../src/areas/studio/draft/createStep.js";
import type { StepGroup } from "../src/areas/studio/canvas/groups.js";

/**
 * The bar follows the same split `studio-processTabRow.test.tsx` states in
 * its own header: these tests render through `renderToStaticMarkup` and mount
 * no DOM, so none of them can move focus, fire a key, run an effect, or
 * measure a height.
 *
 * `development-toolchain`'s split rule decides what lands here. The four
 * selection states rendering one bar element with one class is a property of
 * the rendered string; that the bar's height never actually changes across
 * them needs a real browser. The popover's wiring — `aria-expanded`,
 * `aria-haspopup`, `popovertarget`, the panel's `popover` and `role="menu"`,
 * and one `role="menuitem"` per entry — is a property of the rendered string
 * too. That Escape dismisses the open menu and returns focus to the caret
 * trigger needs a real browser. Both land in `docs/browser-checks.md`.
 */
const MENU_KINDS: readonly StepKind[] = ["subprocess", "end"];

function render(
  over: {
    selectedStepIds?: string[];
    unconnected?: boolean;
    groups?: StepGroup[];
    pendingStands?: boolean;
  } = {},
): string {
  return renderToStaticMarkup(
    <CanvasBar
      onAddStep={() => {}}
      onDrop={() => {}}
      onDragMove={() => {}}
      selectedStepIds={over.selectedStepIds ?? []}
      unconnected={over.unconnected ?? false}
      onDeleteSelection={() => {}}
      groups={over.groups ?? []}
      onGroupsChange={() => {}}
      pendingStands={over.pendingStands}
    />,
  );
}

/** The bar's own root `<div ...>` opening tag, whole. `CanvasBar` returns
 * nothing above it, so it is the rendered string's first element. */
function barTag(html: string): string {
  const found = /^<div[^>]*>/.exec(html);
  if (!found) throw new Error("no root div in rendered output");
  return found[0];
}

describe("CanvasBar with nothing selected", () => {
  it("renders the Add step button, the caret trigger, and no selection report", () => {
    const html = render();

    expect(html).toContain(`>${t("canvas.addStep")}<`);
    expect(html).toContain(`aria-label="${t("canvas.addStepMore")}"`);
    expect(html).not.toContain(t("canvas.selectionHeading"));
    expect(html).not.toContain(t("canvas.unconnected"));
    expect(html).not.toContain(`>${t("canvas.selectionRemoveOne")}<`);
    expect(html).not.toContain(`>${t("canvas.selectionRemove")}<`);
  });
});

describe("CanvasBar's add controls", () => {
  // Esc in a pending step returns focus to the control that opened it, found
  // by these two ids (design D2).
  it("gives the step button and the caret stable ids", () => {
    const html = render();
    const step = new RegExp(`<button[^>]*\\sid="${CANVAS_BAR_ADD_STEP_ID}"[^>]*>([^<]*)</button>`).exec(html);
    const caret = new RegExp(`<button[^>]*\\sid="${CANVAS_BAR_ADD_MORE_ID}"[^>]*>`).exec(html);

    expect(CANVAS_BAR_ADD_STEP_ID).toBe("studio-canvas-bar-add-step");
    expect(CANVAS_BAR_ADD_MORE_ID).toBe("studio-canvas-bar-add-more");
    expect(step?.[1]).toBe(t("canvas.addStep"));
    expect(caret?.[0]).toContain(`aria-label="${t("canvas.addStepMore")}"`);
  });
});

describe("CanvasBar with one step selected", () => {
  it("reports nothing about reachability for a step a path chain reaches", () => {
    const html = render({ selectedStepIds: ["s1"], unconnected: false });

    expect(html).not.toContain(t("canvas.unconnected"));
    expect(html).not.toContain(t("canvas.selectionHeading"));
  });

  it("stands the unconnected text for a step no path chain reaches", () => {
    const html = render({ selectedStepIds: ["s1"], unconnected: true });

    expect(html).toContain(t("canvas.unconnected"));
  });

  it("renders the Remove control labelled for one step, with no count and no group control", () => {
    const html = render({ selectedStepIds: ["s1"] });

    expect(html).toContain(`>${t("canvas.selectionRemoveOne")}<`);
    expect(html).not.toContain(t("canvas.selectionHeading"));
    expect(html).not.toContain(`>${t("canvas.groupCreate")}<`);
    expect(html).not.toContain(t("canvas.groupName"));
  });

  it("pins the order for an unconnected step: its report, then Remove step", () => {
    const html = render({ selectedStepIds: ["s1"], unconnected: true });

    const reportIndex = html.indexOf(t("canvas.unconnected"));
    const removeIndex = html.indexOf(`>${t("canvas.selectionRemoveOne")}<`);

    expect(reportIndex).toBeGreaterThan(-1);
    expect(removeIndex).toBeGreaterThan(reportIndex);
  });
});

describe("CanvasBar with two steps selected", () => {
  it("stands the count and drops the unconnected text, even where the caller passes it true", () => {
    // unconnected only ever means something for a lone selected step
    // (studio-canvas); setting it true here would leak the text if the
    // bar keyed the report on `unconnected` alone instead of also on count.
    const html = render({ selectedStepIds: ["s1", "s2"], unconnected: true });

    expect(html).toContain(t("canvas.selectionHeading"));
    expect(html).toContain(">2<");
    expect(html).not.toContain(t("canvas.unconnected"));
  });

  it("renders the delete control, with no matching group", () => {
    const html = render({ selectedStepIds: ["s1", "s2"] });

    expect(html).toContain(`>${t("canvas.selectionRemove")}<`);
    expect(html).not.toContain(t("canvas.groupName"));
  });

  it("pins the order: the count, then Remove steps, then the group control", () => {
    const html = render({ selectedStepIds: ["s1", "s2"] });

    const countIndex = html.indexOf(t("canvas.selectionHeading"));
    const removeIndex = html.indexOf(`>${t("canvas.selectionRemove")}<`);
    const groupIndex = html.indexOf(`>${t("canvas.groupCreate")}<`);

    expect(countIndex).toBeGreaterThan(-1);
    expect(removeIndex).toBeGreaterThan(countIndex);
    expect(groupIndex).toBeGreaterThan(removeIndex);
  });

  it("renders that group's own name, collapse and ungroup controls instead of the group control, for a selection matching one group", () => {
    const groups: StepGroup[] = [{ id: "g1", stepIds: ["s1", "s2"], name: "Approvals" }];
    const html = render({ selectedStepIds: ["s1", "s2"], groups });

    expect(html).toContain('value="Approvals"');
    expect(html).toContain(`>${t("canvas.groupCollapse")}<`);
    expect(html).toContain(`>${t("canvas.groupUngroup")}<`);
    expect(html).not.toContain(`>${t("canvas.groupCreate")}<`);
  });

  it("pins the order for a selection matching one group: the count, then Remove steps, then the group's own controls", () => {
    const groups: StepGroup[] = [{ id: "g1", stepIds: ["s1", "s2"], name: "Approvals" }];
    const html = render({ selectedStepIds: ["s1", "s2"], groups });

    const countIndex = html.indexOf(t("canvas.selectionHeading"));
    const removeIndex = html.indexOf(`>${t("canvas.selectionRemove")}<`);
    const groupIndex = html.indexOf(t("canvas.groupName"));

    expect(countIndex).toBeGreaterThan(-1);
    expect(removeIndex).toBeGreaterThan(countIndex);
    expect(groupIndex).toBeGreaterThan(removeIndex);
  });
});

describe("CanvasBar while a pending step stands", () => {
  /** Every `<button>` opening tag whose text is `label`. */
  const buttonTag = (html: string, label: string): string => {
    const found = new RegExp(`<button[^>]*>${label}</button>`).exec(html);
    if (!found) throw new Error(`no ${label} button`);
    return found[0];
  };

  it("marks Remove step unavailable for a selection of one", () => {
    const html = render({ selectedStepIds: ["step_a"], pendingStands: true });

    expect(buttonTag(html, t("canvas.selectionRemoveOne"))).toContain('aria-disabled="true"');
  });

  it("marks Remove steps and Group unavailable for a selection of two", () => {
    const html = render({ selectedStepIds: ["step_a", "step_b"], pendingStands: true });

    expect(buttonTag(html, t("canvas.selectionRemove"))).toContain('aria-disabled="true"');
    expect(buttonTag(html, t("canvas.groupCreate"))).toContain('aria-disabled="true"');
  });

  it("marks a group's own controls unavailable and its name read-only", () => {
    const group: StepGroup = { id: "grp_1", stepIds: ["step_a", "step_b"], name: "Intake" };
    const html = render({ selectedStepIds: ["step_a", "step_b"], groups: [group], pendingStands: true });

    expect(buttonTag(html, t("canvas.groupCollapse"))).toContain('aria-disabled="true"');
    expect(buttonTag(html, t("canvas.groupUngroup"))).toContain('aria-disabled="true"');
    expect(html).toMatch(/<input[^>]*readOnly=""[^>]*value="Intake"|<input[^>]*value="Intake"[^>]*readOnly=""/);
  });

  it("leaves the add controls available", () => {
    const html = render({ selectedStepIds: ["step_a"], pendingStands: true });

    expect(buttonTag(html, t("canvas.addStep"))).not.toContain("aria-disabled");
  });

  it("marks nothing unavailable with no pending step", () => {
    const html = render({ selectedStepIds: ["step_a", "step_b"] });

    expect(html).not.toContain("aria-disabled");
    expect(html).not.toContain("readOnly");
  });
});

describe("The bar's own element", () => {
  it("stays one element carrying one class across every selection state", () => {
    const renders = [
      render(),
      render({ selectedStepIds: ["s1"], unconnected: false }),
      render({ selectedStepIds: ["s1"], unconnected: true }),
      render({ selectedStepIds: ["s1", "s2"] }),
    ];
    const tags = renders.map(barTag);

    for (const tag of tags) expect(tag).toBe(tags[0]);
    for (const html of renders) {
      const occurrences = html.split(tags[0]!).length - 1;
      expect(occurrences).toBe(1);
    }
  });
});

describe("The add-step menu", () => {
  it("lists two menu items, the kinds Add step does not add, each with its own phrase and note", () => {
    const html = render();
    const items = html.match(/<button[^>]*role="menuitem"[^>]*>[\s\S]*?<\/button>/g) ?? [];

    expect(items).toHaveLength(MENU_KINDS.length);
    for (const kind of MENU_KINDS) {
      const item = items.find((b) => b.includes(`>${newStepPhrase(kind)}<`));
      expect(item).toBeDefined();
      expect(item).toContain(`>${newStepNote(kind)}<`);
    }
  });

  it("offers no step someone works", () => {
    const html = render();
    const items = html.match(/<button[^>]*role="menuitem"[^>]*>[\s\S]*?<\/button>/g) ?? [];

    expect(items.some((b) => b.includes(`>${newStepPhrase("task")}<`))).toBe(false);
  });
});

describe("The caret trigger and its panel", () => {
  it("wires aria-haspopup, aria-expanded, and a popovertarget naming the panel's own id", () => {
    const html = render();
    const trigger = /<button[^>]*aria-haspopup="menu"[^>]*>/.exec(html)?.[0];

    expect(trigger).toBeDefined();
    expect(trigger).toContain('aria-expanded="false"');
    // React passes popoverTarget through as written rather than lowering it
    // to the HTML attribute name; a browser's HTML parser lowercases it on
    // ingestion, so this camelCase form is what the rendered string carries.
    const target = /popoverTarget="([^"]+)"/.exec(trigger!);
    expect(target).not.toBeNull();

    const panelId = target![1];
    const panel = new RegExp(`<div id="${panelId}"[^>]*>`).exec(html)?.[0];

    expect(panel).toBeDefined();
    expect(panel).toContain('role="menu"');
    expect(panel).toContain('popover="auto"');
  });
});
