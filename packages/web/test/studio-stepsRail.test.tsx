import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { ValidationResult } from "../src/areas/studio/draft/validation.js";
import type { Draft } from "../src/areas/studio/draft/types.js";
import type { EditorIssue } from "../src/areas/studio/draft/issues.js";
import { DraftContext, type DraftContextValue } from "../src/areas/studio/draft/store.js";
import { StepsRail, StepsRailView } from "../src/areas/studio/panels/StepsRail.js";
import { stepText } from "../src/areas/studio/panels/shared/optionText.js";
import type { PendingStep } from "../src/areas/studio/draft/pendingStep.js";
import type { DraftStep } from "../src/areas/studio/draft/createStep.js";

/**
 * The Steps tab's leading column (`studio-step-page`: "The steps rail lists
 * each step in the draft's own order", "A rail row carries its own open issue
 * count", "The rail reorders steps and adds new ones").
 *
 * `development-toolchain`'s split rule sends these to assertions: the row
 * order, the numbers, the badge and the disabled state of each end control
 * are all properties of the rendered string.
 *
 * `StepsRail` reads `draft`, `validation` and `contentLocale` off
 * `useDraft()`, which reads `useContext(DraftContext)` — never a live
 * `DraftProvider`, whose registry and chaining fetches resolve async and never
 * fire under `renderToStaticMarkup`. Rendering `<DraftContext.Provider>`
 * directly supplies exactly the shape each case needs, the way
 * `studio-actionListEditor-registryBadge.test.tsx` already does.
 */

function validation(issues: EditorIssue[]): ValidationResult {
  return {
    zodValid: true,
    issues,
    dimensions: {
      zod: "ran",
      duration: "ran",
      structural: "ran",
      actionType: "ran",
      assignmentType: "ran",
      dataSourceType: "ran",
      registryConfig: "not-run",
      cel: "ran",
    },
    subprocessStepStatus: {},
    chainingSiteStatus: {},
  };
}

function contextValue(draft: Draft, issues: EditorIssue[]): DraftContextValue {
  return {
    draft,
    mutate: () => {},
    replace: () => {},
    validation: validation(issues),
    loadedChildren: {},
    setChildForStep: () => {},
    registry: undefined,
    loadedChainingTargets: {},
    contentLocale: "en",
    setContentLocale: () => {},
    usedLocales: ["en"],
    loadGeneration: 0,
  };
}

/** Three kinds in one draft: a task step, a call to another process, and an
 * end. `step_a` reaches `step_b`, which reaches `step_end`. */
const DRAFT = {
  baseLocale: "en",
  workflow: {
    initialStep: "step_a",
    steps: [
      {
        id: "step_a",
        key: "intake",
        label: { en: "Intake" },
        type: "task",
        assignment: { strategy: { type: "org.group-members", config: { groupId: "grp_1" } } },
        view: { fields: [{ ref: "field_1" }, { ref: "field_2" }] },
        paths: [{ id: "path_1", to: "step_b" }],
      },
      {
        id: "step_b",
        key: "check",
        label: { en: "Credit check" },
        type: "subprocess",
        subprocess: { processId: "proc_credit" },
        paths: [{ id: "path_2", to: "step_end" }],
      },
      { id: "step_end", key: "done", label: { en: "Done" }, type: "task", terminal: true, outcome: "approved" },
    ],
  },
} as unknown as Draft;

/** A second draft: `workflow.steps` runs call, end, task, while the paths run
 * call to task to end. Proves the rail numbers rows by that array order, not
 * by the walk from `initialStep` — the walk would reach the call directly and
 * the end two hops down, ranking the end after the task instead of before
 * it. */
const ORDER_DRAFT = {
  baseLocale: "en",
  workflow: {
    initialStep: "step_call",
    steps: [
      {
        id: "step_call",
        key: "check",
        label: { en: "Credit check" },
        type: "subprocess",
        subprocess: { processId: "proc_credit" },
        paths: [{ id: "path_1", to: "step_task" }],
      },
      { id: "step_end", key: "done", label: { en: "Done" }, type: "task", terminal: true, outcome: "approved" },
      {
        id: "step_task",
        key: "intake",
        label: { en: "Intake" },
        type: "task",
        assignment: { strategy: { type: "org.group-members", config: { groupId: "grp_1" } } },
        paths: [{ id: "path_2", to: "step_end" }],
      },
    ],
  },
} as unknown as Draft;

function render(over: { current?: string; issues?: EditorIssue[]; draft?: Draft; pending?: PendingStep } = {}): string {
  return renderToStaticMarkup(
    <DraftContext.Provider value={contextValue(over.draft ?? DRAFT, over.issues ?? [])}>
      <StepsRail
        currentStepId={over.current}
        onSelectStep={() => {}}
        onMove={() => {}}
        onAddStep={() => {}}
        pendingStep={over.pending}
        onPendingCommit={() => undefined}
        onPendingClear={() => {}}
      />
    </DraftContext.Provider>,
  );
}

/** Every `<button ...>` open tag in a rendered string, in DOM order. */
function buttonTags(html: string): string[] {
  return html.match(/<button[^>]*>/g) ?? [];
}

/** Every rendered rail `<li>…</li>` row, tags intact. */
function rawRows(html: string): string[] {
  return html.match(/<li[^>]*>[\s\S]*?<\/li>/g) ?? [];
}

/** Every rendered rail row, one `<li>…</li>` per step, with every kind mark's
 * span and text, then every tag, stripped. A move control's name sits in an
 * attribute, so the strip removes it. */
function rowTexts(html: string): string[] {
  return rawRows(html).map((row) => row.replace(/<span[^>]*data-kind-mark[^>]*>[^<]*<\/span>/g, "").replace(/<[^>]+>/g, ""));
}

describe("The steps rail's order and numbering", () => {
  it("renders a row for every step of the draft", () => {
    const html = render();
    const expected = (DRAFT.workflow?.steps ?? []).map((s) => s.label?.en as string);

    let cursor = -1;
    for (const name of expected) {
      const at = html.indexOf(`>${name}<`);
      expect(at).toBeGreaterThan(cursor);
      cursor = at;
    }
  });

  it("numbers the call one, the end two and the task three, when the array runs call, end, task", () => {
    const rows = rowTexts(render({ draft: ORDER_DRAFT }));

    expect(rows).toEqual(["1Credit check", "2Done", "3Intake"]);
  });

  it("numbers the rows from one", () => {
    const html = render();

    expect(html).toContain(">1<");
    expect(html).toContain(">2<");
    expect(html).toContain(">3<");
  });

  it("marks the row the step page holds, and only that one", () => {
    const marked = buttonTags(render({ current: "step_b" })).filter((b) => b.includes('aria-current="true"'));

    expect(marked).toHaveLength(1);
  });
});

describe("An unnamed step's row", () => {
  const UNNAMED_DRAFT = {
    baseLocale: "en",
    workflow: {
      initialStep: "step_x",
      steps: [{ id: "step_x", key: "review", label: { en: "" }, type: "task", paths: [] }],
    },
  } as unknown as Draft;

  it("reads the placeholder and never the step's key", () => {
    const rows = rowTexts(render({ draft: UNNAMED_DRAFT }));

    expect(rows).toEqual(["1(unnamed step)"]);
    expect(render({ draft: UNNAMED_DRAFT })).not.toContain(">review<");
  });

  it("names the grip after the placeholder", () => {
    const html = render({ draft: UNNAMED_DRAFT });
    const grip = buttonTags(html).find((b) => b.includes('aria-label="Reorder '));

    expect(grip).toContain('aria-label="Reorder (unnamed step). Alt+Up or Alt+Down moves it."');
    expect(html).not.toMatch(/aria-label="[^"]*review[^"]*"/);
  });
});

describe("stepText, the one label the rail and the walk read", () => {
  it("returns the placeholder for an empty label, whatever the key", () => {
    const step = { id: "step_x", key: "review", label: { en: "" } } as unknown as DraftStep;

    expect(stepText(step, "en", "en")).toBe("(unnamed step)");
  });

  it("returns the placeholder for an absent label", () => {
    const step = { id: "step_x", key: "review" } as unknown as DraftStep;

    expect(stepText(step, "en", "en")).toBe("(unnamed step)");
  });
});

/**
 * `spa-accessibility`: "A disclosure is a button that carries its expanded
 * state". A rail row is not a disclosure. It opens the step page, so it takes
 * `aria-current` and never `aria-expanded`.
 */
describe("A steps rail row selects rather than discloses", () => {
  it("gives each row a button that carries `aria-current` and no `aria-expanded`", () => {
    // The row's own button is the one carrying neither a move control's
    // `aria-label` nor an add control's shared `btn` class.
    const rows = buttonTags(render({ current: "step_b" })).filter(
      (b) => !b.includes("aria-label=") && !b.includes("btn-secondary"),
    );

    expect(rows).toHaveLength(3);
    expect(rows.filter((b) => b.includes('aria-current="true"'))).toHaveLength(1);
    for (const row of rows) expect(row).not.toContain("aria-expanded");
  });
});

describe("A steps-rail row carries only its number and label", () => {
  it("gives a task row its number and label, and no assignment or field count", () => {
    expect(rowTexts(render())[0]).toBe("1Intake");
  });

  it("gives a call row its number and label, and no process name", () => {
    expect(rowTexts(render())[1]).toBe("2Credit check");
  });

  it("gives an end row its number and label, and no outcome", () => {
    expect(rowTexts(render())[2]).toBe("3Done");
  });
});

describe("A steps-rail row's issue badge", () => {
  it("carries no badge on a step with no issue", () => {
    expect(render()).not.toContain("open issue");
  });

  it("counts the step's own issues and those of its paths", () => {
    const issues: EditorIssue[] = [
      { entityType: "step", entityId: "step_a", message: "no", source: "zod", loc: "" },
      { entityType: "path", entityId: "path_1", message: "no", source: "cel", loc: "" },
    ];

    expect(render({ issues })).toContain('aria-label="2 open issues"');
  });

  it("names one issue in the singular", () => {
    const issues: EditorIssue[] = [{ entityType: "step", entityId: "step_a", message: "no", source: "zod", loc: "" }];

    expect(render({ issues })).toContain('aria-label="1 open issue"');
  });

  it("names one badge per step carrying an issue, and no other", () => {
    const issues: EditorIssue[] = [{ entityType: "step", entityId: "step_end", message: "no", source: "zod", loc: "" }];
    const html = render({ issues });

    expect(html.match(/open issue"/g)).toHaveLength(1);
  });
});

describe("The steps rail's reorder controls", () => {
  it("gives every row a drag handle naming the step it reorders", () => {
    const grips = buttonTags(render()).filter((b) => b.includes('aria-label="Reorder '));

    expect(grips).toHaveLength(3);
    expect(grips[0]).toContain('aria-label="Reorder Intake. Alt+Up or Alt+Down moves it."');
    expect(grips[1]).toContain('aria-label="Reorder Credit check. Alt+Up or Alt+Down moves it."');
    expect(grips[2]).toContain('aria-label="Reorder Done. Alt+Up or Alt+Down moves it."');
  });

  it("enables every drag handle when the rail holds more than one step", () => {
    const grips = buttonTags(render()).filter((b) => b.includes('aria-label="Reorder '));

    for (const grip of grips) expect(grip).not.toContain("disabled");
  });

  it("disables the drag handle when the rail holds exactly one step", () => {
    const one = {
      baseLocale: "en",
      workflow: { initialStep: "step_a", steps: [{ id: "step_a", key: "only", label: { en: "Only" }, type: "task" }] },
    } as unknown as Draft;
    const grips = buttonTags(render({ draft: one })).filter((b) => b.includes('aria-label="Reorder '));

    expect(grips).toHaveLength(1);
    expect(grips[0]).toContain("disabled");
  });

  it("renders the grip as a sibling of the row's own button, never nested inside it", () => {
    const rows = rawRows(render());

    for (const row of rows) {
      // The row's own button opens and closes before the grip's button
      // opens: two sibling `<button>` elements, not one nested in the other.
      const rowMainClose = row.indexOf("</button>");
      const gripOpen = row.indexOf('aria-label="Reorder ');

      expect(rowMainClose).toBeGreaterThan(-1);
      expect(gripOpen).toBeGreaterThan(rowMainClose);
    }
  });
});

describe("The steps rail's keyboard-move announcement", () => {
  it("renders a visually-hidden `aria-live=\"polite\"` region, empty before any move", () => {
    const html = render();

    expect(html).toMatch(/<p[^>]*aria-live="polite"[^>]*><\/p>/);
  });
});

describe("The steps rail's foot", () => {
  it("carries three add controls: a step, a call to another process, and an end", () => {
    const html = render();

    expect(html).toContain("Add a step");
    expect(html).toContain("Add a call to another process");
    expect(html).toContain("Add an end");
  });

  it("keeps the add controls on a draft holding no step, and says the rail is empty", () => {
    const none = { baseLocale: "en", workflow: {} } as unknown as Draft;
    const html = render({ draft: none });

    expect(html).toContain("This process carries no step yet.");
    expect(html).toContain("Add an end");
  });
});

describe("The steps rail's pending step", () => {
  it("draws one input labelled New step, with its hint", () => {
    const html = render({ pending: { origin: "rail", kind: "task" } });

    expect(html.match(/<input[^>]*type="text"/g)?.length).toBe(1);
    expect(html).toContain(">New step</label>");
    const inputId = html.match(/<input[^>]*id="([^"]+)"/)?.[1];
    expect(inputId).toBeDefined();
    expect(html).toContain(`for="${inputId}"`);
    expect(html).toContain("Enter or leaving the box adds the step, and Esc cancels.");
    const describedBy = html.match(/<input[^>]*aria-describedby="([^"]+)"/)?.[1];
    expect(describedBy).toBeDefined();
    expect(html).toContain(`id="${describedBy}"`);
  });

  it("labels the end control's input New end, and keeps the three control ids", () => {
    const html = render({ pending: { origin: "rail", kind: "end" } });

    expect(html).toContain(">New end</label>");
    expect(html).toContain('id="studio-steps-rail-add-first"');
    expect(html).toContain('id="studio-steps-rail-add-subprocess"');
    expect(html).toContain('id="studio-steps-rail-add-end"');
  });

  it("disables every grip while a name is open", () => {
    const grips = buttonTags(render({ pending: { origin: "rail", kind: "task" } })).filter((b) => b.includes('aria-label="Reorder '));

    expect(grips).toHaveLength(3);
    for (const grip of grips) expect(grip).toContain("disabled");
  });

  it("draws no input without a pending step, or for a canvas origin", () => {
    expect(render()).not.toContain('type="text"');
    expect(render({ pending: { origin: "menu", at: { x: 0, y: 0 }, sourceStepId: "step_a" } })).not.toContain('type="text"');
  });
});

/** `n` plain task steps named "Step 1" to "Step n"; the first is the initial step. */
function plainSteps(n: number, labelOf: (i: number) => string = (i) => `Step ${i}`): DraftStep[] {
  return Array.from({ length: n }, (_, k) => ({ id: `step_${k + 1}`, key: `k${k + 1}`, label: { en: labelOf(k + 1) }, type: "task" }) as unknown as DraftStep);
}

function renderView(steps: DraftStep[], query: string, current?: string): string {
  return renderToStaticMarkup(
    <StepsRailView
      steps={steps}
      issues={[]}
      initialStepId={steps[0]?.id}
      contentLocale="en"
      baseLocale="en"
      currentStepId={current}
      query={query}
      onQueryChange={() => {}}
      onSelectStep={() => {}}
      onMove={() => {}}
      onAddStep={() => {}}
    />,
  );
}

describe("The steps rail's filter", () => {
  it("draws no input for five steps and one for six", () => {
    expect(renderView(plainSteps(5), "")).not.toContain('type="search"');
    expect(renderView(plainSteps(6), "").match(/type="search"/g)).toHaveLength(1);
  });

  it("names the input and its placeholder from the catalog", () => {
    const html = renderView(plainSteps(6), "");

    expect(html).toContain('aria-label="Filter steps"');
    expect(html).toContain('placeholder="Filter steps…"');
  });

  it("keeps only the rows whose label holds the query, each with its draft number", () => {
    const steps = plainSteps(7, (i) => (i === 3 || i === 6 ? `Review ${i}` : `Other ${i}`));

    expect(rowTexts(renderView(steps, " REVIEW "))).toEqual(["3Review 3", "6Review 6"]);
  });

  it("never matches a step key", () => {
    const steps = plainSteps(6);
    (steps[0] as { key?: string }).key = "review_gate";

    expect(rowTexts(renderView(steps, "review"))).toEqual([]);
  });

  it("prints the no-match words and no row for a query with no match", () => {
    const html = renderView(plainSteps(6), "zzz");

    expect(html).toContain("No matching steps.");
    expect(rawRows(html)).toHaveLength(0);
  });

  it("disables every grip of the visible rows while a query applies", () => {
    const grips = buttonTags(renderView(plainSteps(6), "step 2")).filter((b) => b.includes('aria-label="Reorder '));

    expect(grips).toHaveLength(1);
    expect(grips[0]).toContain("disabled");
  });

  it("applies a held query to nothing at five steps: all rows, enabled grips, no input", () => {
    const html = renderView(plainSteps(5), "zzz");
    const grips = buttonTags(html).filter((b) => b.includes('aria-label="Reorder '));

    expect(rawRows(html)).toHaveLength(5);
    expect(html).not.toContain("No matching steps.");
    expect(grips).toHaveLength(5);
    for (const grip of grips) expect(grip).not.toContain("disabled");
  });

  it("counts the shown rows against the draft in the status region", () => {
    const steps = plainSteps(7, (i) => (i <= 2 ? `Review ${i}` : `Other ${i}`));

    expect(renderView(steps, "review")).toMatch(/role="status"[^>]*>2 of 7 steps<\/p>/);
  });

  it("reads nothing in the status region without a query", () => {
    expect(renderView(plainSteps(7), "")).toMatch(/role="status"[^>]*><\/p>/);
    expect(renderView(plainSteps(5), "zzz")).toMatch(/role="status"[^>]*><\/p>/);
  });
});

describe("A steps-rail row's kind mark", () => {
  const html = render({ draft: DRAFT });
  const [task, call, end] = rawRows(html);

  it("gives the first step's row the word and a tooltip on a hidden icon", () => {
    expect(task).toContain('title="First step"');
    expect(task).toMatch(/<span[^>]*data-kind-mark[^>]*>First step<\/span>/);
    expect(task).toMatch(/<span aria-hidden="true" title="First step"/);
  });

  it("gives the call row its word and tooltip", () => {
    expect(call).toContain('title="Calls another process"');
    expect(call).toMatch(/<span[^>]*data-kind-mark[^>]*>Calls another process<\/span>/);
  });

  it("gives the end row its word and tooltip", () => {
    expect(end).toContain('title="End"');
    expect(end).toMatch(/<span[^>]*data-kind-mark[^>]*>End<\/span>/);
  });

  it("gives a plain task row no mark", () => {
    const plain = rawRows(renderView(plainSteps(3), ""))[1]!;

    expect(plain).not.toContain("data-kind-mark");
    expect(plain).not.toContain("title=");
  });
});
