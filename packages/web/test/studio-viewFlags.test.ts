import { describe, expect, it } from "bun:test";
import {
  checkCalledChoiceValues,
  checkViewFlags,
  checkUnwrittenTechnicalFields,
  effectiveFlag,
  fieldIsWritten,
  FLAG_DEFAULT,
  gatedKeys,
  isFlagGated,
  setFlag,
  writtenFieldCounts,
  type WrittenAccessor,
} from "../src/areas/studio/draft/view-flags.js";
import type { Draft } from "../src/areas/studio/draft/types.js";
import type { ProcessBody } from "workflow-engine/schema";
import type { DraftViewField } from "../src/areas/studio/draft/view-layout.js";

describe("effectiveFlag", () => {
  it("reads an absent visible as true", () => {
    expect(effectiveFlag(undefined, "visible")).toBe(true);
  });

  it("reads an absent required as false", () => {
    expect(effectiveFlag(undefined, "required")).toBe(false);
  });

  it("returns an expression unchanged", () => {
    const expr = { lang: "cel" as const, src: "true" };
    expect(effectiveFlag(expr, "visible")).toBe(expr);
  });

  it("returns a literal value unchanged", () => {
    expect(effectiveFlag(false, "visible")).toBe(false);
  });
});

/** Every literal `ref` below is a plain string, and `DraftViewField.ref` is
 * the branded `FieldId`. Runtime-shaped test data, cast once at the
 * boundary — the same escape hatch `baseBody` below takes for the same
 * reason. */
function vf(entry: Record<string, unknown>): DraftViewField {
  return entry as DraftViewField;
}

describe("setFlag", () => {
  it("writes a departure from the default", () => {
    const entry = vf({ ref: "field_a" });
    const next = setFlag(entry, "visible", false);
    expect(next.visible).toBe(false);
  });

  it("deletes the key on a return to the default", () => {
    const entry = vf({ ref: "field_a", visible: false });
    const next = setFlag(entry, "visible", true);
    expect("visible" in next).toBe(false);
  });

  it("deletes the key for an undefined next", () => {
    const entry = vf({ ref: "field_a", required: true, readonly: true });
    const next = setFlag(entry, "visible", { lang: "cel", src: "true" });
    const back = setFlag(next, "visible", FLAG_DEFAULT.visible);
    expect("visible" in back).toBe(false);
    expect(back.required).toBe(true);
    expect(back.readonly).toBe(true);
  });

  it("deletes required and readonly when visible goes to literal false", () => {
    const entry = vf({ ref: "field_a", required: true, readonly: true });
    const next = setFlag(entry, "visible", false);
    expect("required" in next).toBe(false);
    expect("readonly" in next).toBe(false);
  });
});

describe("gatedKeys", () => {
  const none: WrittenAccessor = () => 0;
  const noTechnical = new Set<string>();

  it("returns required and readonly for a literal false visible", () => {
    expect(gatedKeys(vf({ ref: "field_a", visible: false }), none, noTechnical, 0)).toEqual(["required", "readonly"]);
  });

  it("returns nothing for a CEL visible", () => {
    expect(gatedKeys(vf({ ref: "field_a", visible: { lang: "cel", src: "true" } }), none, noTechnical, 0)).toEqual([]);
  });

  it("returns nothing for an absent visible", () => {
    expect(gatedKeys(vf({ ref: "field_a" }), none, noTechnical, 0)).toEqual([]);
  });

  it("gates readonly on an unwritten field", () => {
    expect(gatedKeys(vf({ ref: "field_a", required: true }), none, noTechnical, 0)).toEqual(["readonly"]);
  });

  it("gates required once readonly is true, on an unwritten field", () => {
    expect(gatedKeys(vf({ ref: "field_a", readonly: true }), none, noTechnical, 0)).toEqual(["required"]);
  });

  it("gates neither key once both required and readonly are already true", () => {
    expect(gatedKeys(vf({ ref: "field_a", required: true, readonly: true }), none, noTechnical, 0)).toEqual([]);
  });

  it("gates neither key when a structural source writes the field", () => {
    const written: WrittenAccessor = () => Infinity;
    expect(gatedKeys(vf({ ref: "field_a", required: true }), written, noTechnical, 0)).toEqual([]);
  });

  it("gates neither key when another view entry, on a dominating step, also writes the field", () => {
    const written: WrittenAccessor = () => 1;
    expect(gatedKeys(vf({ ref: "field_a", required: true }), written, noTechnical, 0)).toEqual([]);
  });

  it("derives the self-exclusion correctly from a real draft via writtenFieldCounts: a solo entry never counts as its own writer", () => {
    // No other step writes field_vendor here — the entry itself is still
    // visible and non-readonly, so under the OLD flat, non-step-aware
    // computation it would have counted once toward its own field. The
    // step-aware accessor excludes a field's own step from the
    // editable-entry count entirely (an entry never counts as an "other"
    // writer of itself under the dominance rule), so this now needs no
    // separate self-subtraction the way `writtenByOther` used to.
    const body = withViewField(baseBody(), "step_a", { ref: "field_vendor", required: true });
    const written = writtenFieldCounts(body);
    expect(gatedKeys(body.workflow!.steps![0]!.view!.fields![0]!, written, noTechnical, 0)).toEqual(["readonly"]);
  });

  it("gates both keys unconditionally for a technical field, even when both already read true", () => {
    const technical = new Set(["field_a"]);
    expect(gatedKeys(vf({ ref: "field_a", required: true, readonly: true }), none, technical, 0)).toEqual(["required", "readonly"]);
  });
});

describe("isFlagGated", () => {
  it("wraps gatedKeys: true for a gated flag, with no simulated DOM click", () => {
    const written: WrittenAccessor = () => 0;
    const entry = vf({ ref: "field_a", required: true });
    expect(isFlagGated(entry, written, new Set(), "readonly", 0)).toBe(true);
    expect(isFlagGated(entry, written, new Set(), "required", 0)).toBe(false);
  });
});

// --- checkViewFlags ---

const baseBody = (): Draft =>
  ({
    key: "p",
    label: { en: "P" },
    baseLocale: "en",
    fields: [
      { id: "field_vendor", key: "vendor", label: { en: "Vendor" }, type: "text" },
      {
        id: "field_group",
        key: "line_item",
        label: { en: "Line item" },
        type: "group",
        fields: [{ id: "field_nested", key: "qty", label: { en: "Qty" }, type: "number" }],
      },
    ],
    workflow: {
      initialStep: "step_a",
      steps: [
        {
          id: "step_a",
          key: "a",
          label: { en: "A" },
          type: "task",
          view: { fields: [{ ref: "field_vendor" }] },
        },
        {
          id: "step_b",
          key: "b",
          label: { en: "B" },
          type: "task",
          terminal: true,
        },
      ],
    },
  }) as unknown as Draft;

function withViewField(body: Draft, stepId: string, entry: Record<string, unknown>): Draft {
  const b = structuredClone(body) as any;
  const step = b.workflow.steps.find((s: any) => s.id === stepId);
  step.view = { fields: [entry] };
  return b as Draft;
}

/** step_a -> step_b -> step_c, initialStep step_a. step_a and step_b both
 * genuinely dominate step_c — unlike `baseBody()`'s two-step, pathless
 * topology, where nothing but step_a ever dominates step_a itself (task
 * 3.4, mirroring test/compile-validation.test.ts's `chainBody`). */
const chainBody = (): Draft =>
  ({
    key: "p",
    label: { en: "P" },
    baseLocale: "en",
    fields: [
      { id: "field_vendor", key: "vendor", label: { en: "Vendor" }, type: "text" },
      {
        id: "field_group",
        key: "line_item",
        label: { en: "Line item" },
        type: "group",
        fields: [{ id: "field_nested", key: "qty", label: { en: "Qty" }, type: "number" }],
      },
    ],
    workflow: {
      initialStep: "step_a",
      steps: [
        { id: "step_a", key: "a", label: { en: "A" }, type: "task", paths: [{ id: "path_ab", key: "ab", label: "Ab", to: "step_b", trigger: "manual" }] },
        { id: "step_b", key: "b", label: { en: "B" }, type: "task", paths: [{ id: "path_bc", key: "bc", label: "Bc", to: "step_c", trigger: "manual" }] },
        { id: "step_c", key: "c", label: { en: "C" }, type: "task", terminal: true },
      ],
    },
  }) as unknown as Draft;

describe("checkViewFlags: hidden required field", () => {
  it("reports a view entry with visible: false and required: true", () => {
    const body = withViewField(baseBody(), "step_a", { ref: "field_vendor", visible: false, required: true });
    const issues = checkViewFlags(body);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ entityType: "step", entityId: "step_a", source: "view" });
    expect(issues[0].message).toContain("vendor");
  });

  it("raises nothing for a CEL visible", () => {
    const body = withViewField(baseBody(), "step_a", {
      ref: "field_vendor",
      visible: { lang: "cel", src: "true" },
      required: true,
    });
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("raises nothing on a group-container ref", () => {
    const body = withViewField(baseBody(), "step_a", { ref: "field_group", visible: false, required: true });
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("draws no finding for a note with visible: false, but still reports a field entry beside it", () => {
    const b = structuredClone(baseBody()) as any;
    b.workflow.steps[0].view = {
      fields: [{ kind: "note", text: { en: "Note" }, visible: false }, { ref: "field_vendor", visible: false, required: true }],
    };
    const issues = checkViewFlags(b as Draft);
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain("vendor");
  });
});

describe("checkViewFlags: unwritable required field", () => {
  const readonlyRequired = { ref: "field_vendor", readonly: true, required: true } as const;

  it("reports a view entry with readonly: true and required: true, unwritten", () => {
    const body = withViewField(baseBody(), "step_a", readonlyRequired);
    const issues = checkViewFlags(body);
    expect(issues).toHaveLength(1);
    expect(issues[0].entityId).toBe("step_a");
  });

  it("flags it where the only writer is an editable entry on a non-dominating step", () => {
    // baseBody()'s two-step, pathless topology: nothing but step_a itself
    // ever dominates step_a, so a writer on step_b (unreachable from step_a,
    // and not an ancestor of it either) never satisfies the gate.
    const body = baseBody() as any;
    body.workflow.steps[0].view = { fields: [readonlyRequired] };
    body.workflow.steps[1].view = { fields: [{ ref: "field_vendor" }] };
    body.workflow.steps[1].terminal = false;
    body.workflow.steps.push({ id: "step_c", key: "c", label: { en: "C" }, type: "task", terminal: true });
    expect(checkViewFlags(body)).toHaveLength(1);
  });

  it("suppresses it where a dominating step's view makes the field editable", () => {
    const body = chainBody() as any;
    body.workflow.steps[2].view = { fields: [readonlyRequired] };
    body.workflow.steps[0].view = { fields: [{ ref: "field_vendor" }] };
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("suppresses it where an action output targets the field", () => {
    const body = withViewField(baseBody(), "step_a", readonlyRequired) as any;
    body.workflow.steps[0].onEntry = [
      { id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } },
    ];
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("flags it where the only writer is the entry's own step's reminder timer, which declares no targetPath", () => {
    const body = withViewField(baseBody(), "step_a", readonlyRequired) as any;
    body.workflow.steps[0].timers = [
      {
        id: "timer_1",
        duration: "PT1H",
        onFire: {
          actions: [{ id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } }],
        },
      },
    ];
    expect(checkViewFlags(body)).toHaveLength(1);
  });

  it("flags it where the only writer is an onExit action output on the entry's own step", () => {
    // A third divergence, closed by this change: an own-step onExit/onPath/
    // onCancel action fires after the submission gate it cannot help, so it
    // no longer suppresses this finding — mirroring computeWriterSet's own
    // `!own` guard (src/schema/compile.ts).
    const body = withViewField(baseBody(), "step_a", readonlyRequired) as any;
    body.workflow.steps[0].onExit = [
      { id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } },
    ];
    expect(checkViewFlags(body)).toHaveLength(1);
  });

  it("suppresses it where a dominating OTHER step's onExit action output targets the field", () => {
    const body = chainBody() as any;
    body.workflow.steps[2].view = { fields: [readonlyRequired] };
    body.workflow.steps[0].onExit = [
      { id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } },
    ];
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("flags it where the only writer is an onCancel action output on the entry's own step", () => {
    const body = withViewField(baseBody(), "step_a", readonlyRequired) as any;
    body.workflow.steps[0].onCancel = [
      { id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } },
    ];
    expect(checkViewFlags(body)).toHaveLength(1);
  });

  it("suppresses it where a dominating OTHER step's onCancel action output targets the field", () => {
    const body = chainBody() as any;
    body.workflow.steps[2].view = { fields: [readonlyRequired] };
    body.workflow.steps[1].onCancel = [
      { id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } },
    ];
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("flags it where the only writer is an onPath action output on the entry's own step", () => {
    const body = withViewField(baseBody(), "step_a", readonlyRequired) as any;
    body.workflow.steps[0].paths = [
      {
        id: "path_1",
        to: "step_b",
        trigger: "manual",
        onPath: [{ id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } }],
      },
    ];
    expect(checkViewFlags(body)).toHaveLength(1);
  });

  it("suppresses it where a dominating OTHER step's onPath action output targets the field", () => {
    const body = chainBody() as any;
    body.workflow.steps[2].view = { fields: [readonlyRequired] };
    body.workflow.steps[0].paths[0].onPath = [
      { id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } },
    ];
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("suppresses it where a subprocess outputMapping targets the field", () => {
    const body = withViewField(baseBody(), "step_a", readonlyRequired) as any;
    body.workflow.steps[0].type = "subprocess";
    body.workflow.steps[0].subprocess = {
      processId: "proc_child",
      versionBinding: "latest-at-spawn",
      inputMapping: {},
      outputMapping: { field_vendor: { lang: "cel", src: "child.data.x" } },
    };
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("suppresses it where a columnMapping targets the field, including on a nested field", () => {
    const body = withViewField(baseBody(), "step_a", readonlyRequired) as any;
    body.fields[1].fields[0].columnMapping = { some_column: "field_vendor" };
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("suppresses it where the process's own contract.inputFields names the field", () => {
    const body = withViewField(baseBody(), "step_a", readonlyRequired) as any;
    body.contract = { inputFields: ["field_vendor"] };
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("raises nothing for a CEL readonly or required", () => {
    const body = withViewField(baseBody(), "step_a", {
      ref: "field_vendor",
      readonly: true,
      required: { lang: "cel", src: "true" },
    });
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  it("raises nothing on a group-container ref", () => {
    const body = withViewField(baseBody(), "step_a", { ref: "field_group", readonly: true, required: true });
    expect(checkViewFlags(body)).toHaveLength(0);
  });

  // task 4.1: the reproduction case from proposal.md's Why — a field
  // editable on three linear steps, required+readonly set on the first.
  it("flags the reproduction case: required+readonly at the first of three linear steps has no dominating writer", () => {
    const body = chainBody() as any;
    body.workflow.steps[0].view = { fields: [{ ref: "field_vendor", required: true, readonly: true }] };
    body.workflow.steps[1].view = { fields: [{ ref: "field_vendor" }] };
    body.workflow.steps[2].view = { fields: [{ ref: "field_vendor" }] };
    const issues = checkViewFlags(body);
    expect(issues).toHaveLength(1);
    expect(issues[0].entityId).toBe("step_a");
  });

  it("does not flag a required+readonly pair on a later step a dominating earlier step's editable entry writes", () => {
    const body = chainBody() as any;
    body.workflow.steps[0].view = { fields: [{ ref: "field_vendor" }] };
    body.workflow.steps[1].view = { fields: [{ ref: "field_vendor", required: true, readonly: true }] };
    body.workflow.steps[2].view = { fields: [{ ref: "field_vendor" }] };
    expect(checkViewFlags(body)).toHaveLength(0);
  });
});

// technical-field-marker: the inverse finding. field_vendor is baseBody's
// plain top-level field, placed by default on step_a's view with no flags.
describe("checkUnwrittenTechnicalFields", () => {
  const withTechnical = (mutate?: (b: any) => void): Draft => {
    const b = structuredClone(baseBody()) as any;
    b.fields[0].technical = true; // field_vendor
    mutate?.(b);
    return b as Draft;
  };

  it("fires for a technical field no step's view places and no structural source writes", () => {
    const b = withTechnical((body) => {
      body.workflow.steps[0].view = undefined;
    });
    const issues = checkUnwrittenTechnicalFields(b);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ entityType: "field", entityId: "field_vendor", source: "view" });
  });

  it("fires for a technical field placed visibly on a step that no structural source writes", () => {
    // baseBody already places field_vendor visibly on step_a with no flags.
    const issues = checkUnwrittenTechnicalFields(withTechnical());
    expect(issues).toHaveLength(1);
    expect(issues[0].entityId).toBe("field_vendor");
  });

  it("a default does not exempt an unwritten technical field", () => {
    const b = withTechnical((body) => {
      body.workflow.steps[0].view = undefined;
      body.fields[0].default = "x";
    });
    expect(checkUnwrittenTechnicalFields(b)).toHaveLength(1);
  });

  it("does not fire for a technical field an action list targets", () => {
    const b = withTechnical((body) => {
      body.workflow.steps[0].view = undefined;
      body.workflow.steps[0].onEntry = [
        { id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } },
      ];
    });
    expect(checkUnwrittenTechnicalFields(b)).toHaveLength(0);
  });

  it("does not fire for a technical field whose only writer is a same-step reminder timer's onFire output", () => {
    // structuralWriterIds stays body-wide and position-unconditional (task
    // 3.5): a technical field's requiredness is forced engine-wide, not
    // per-step, so its "does anything write it" check must not fold across
    // writtenFieldCounts's dominance-scoped, own-step-reminder-timer-
    // excluded per-step counts, which would wrongly miss this case.
    const b = withTechnical((body) => {
      body.workflow.steps[0].view = undefined;
      body.workflow.steps[0].timers = [
        {
          id: "timer_1",
          duration: "PT1H",
          onFire: {
            actions: [{ id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } }],
          },
        },
      ];
    });
    expect(checkUnwrittenTechnicalFields(b)).toHaveLength(0);
  });

  it("does not fire for a technical field a subprocess.outputMapping targets", () => {
    const b = withTechnical((body) => {
      body.workflow.steps[0].view = undefined;
      body.workflow.steps[0].type = "subprocess";
      body.workflow.steps[0].subprocess = {
        processId: "proc_child",
        versionBinding: "latest-at-spawn",
        inputMapping: {},
        outputMapping: { field_vendor: { lang: "cel", src: "child.data.x" } },
      };
    });
    expect(checkUnwrittenTechnicalFields(b)).toHaveLength(0);
  });

  it("does not fire for a technical field a columnMapping targets", () => {
    const b = withTechnical((body) => {
      body.workflow.steps[0].view = undefined;
      body.fields[1].fields[0].columnMapping = { some_column: "field_vendor" };
    });
    expect(checkUnwrittenTechnicalFields(b)).toHaveLength(0);
  });

  it("does not fire for a technical field contract.inputFields names", () => {
    const b = withTechnical((body) => {
      body.workflow.steps[0].view = undefined;
      body.contract = { inputFields: ["field_vendor"] };
    });
    expect(checkUnwrittenTechnicalFields(b)).toHaveLength(0);
  });

  it("does not fire for a non-technical field nothing writes", () => {
    const b = structuredClone(baseBody()) as any;
    b.workflow.steps[0].view = undefined;
    expect(checkUnwrittenTechnicalFields(b as Draft)).toHaveLength(0);
  });

  it("a field declaring technical: false with no structural writer raises no finding", () => {
    const b = structuredClone(baseBody()) as any;
    b.fields[0].technical = false;
    b.workflow.steps[0].view = undefined;
    expect(checkUnwrittenTechnicalFields(b as Draft)).toHaveLength(0);
  });
});

describe("writtenFieldCounts: the per-accessor cache", () => {
  /** chainBody() with an editable `field_vendor` entry on step_a, so the
   * count for step_c (index 2) is 1: step_a dominates step_c. */
  const withWriter = (): Draft => withViewField(chainBody(), "step_a", { ref: "field_vendor" });

  /** Wraps the draft's `steps` array so each `entries()` call, the walk the
   * accessor makes once per uncached pair, bumps `walks.count`. */
  function countWalks(body: Draft): { body: Draft; walks: { count: number } } {
    const walks = { count: 0 };
    const steps = body.workflow!.steps!;
    const counted = new Proxy(steps, {
      get(target, prop, receiver) {
        if (prop === "entries") walks.count += 1;
        return Reflect.get(target, prop, receiver);
      },
    });
    return { body: { ...body, workflow: { ...body.workflow!, steps: counted } }, walks };
  }

  it("returns the same number on every repeated call and walks the steps once per pair", () => {
    const { body, walks } = countWalks(withWriter());
    const written = writtenFieldCounts(body);
    walks.count = 0;

    const first = written("field_vendor", 2);
    const repeats = [written("field_vendor", 2), written("field_vendor", 2), written("field_vendor", 2)];

    expect(first).toBe(1);
    expect(repeats).toEqual([1, 1, 1]);
    expect(walks.count).toBe(1);

    // A different pair is a different cache entry: one more walk, not zero.
    expect(written("field_vendor", 0)).toBe(0);
    expect(written("field_vendor", 0)).toBe(0);
    expect(walks.count).toBe(2);
  });

  it("caches a zero result as well as a positive one", () => {
    const { body, walks } = countWalks(chainBody());
    const written = writtenFieldCounts(body);
    walks.count = 0;
    expect(written("field_vendor", 2)).toBe(0);
    expect(written("field_vendor", 2)).toBe(0);
    expect(walks.count).toBe(1);
  });

  it("matches a fresh accessor's answer for every pair", () => {
    const body = withWriter();
    const shared = writtenFieldCounts(body);
    for (const fieldId of ["field_vendor", "field_nested", "field_missing"]) {
      for (const stepIndex of [0, 1, 2, 7]) {
        shared(fieldId, stepIndex);
        expect(shared(fieldId, stepIndex)).toBe(writtenFieldCounts(body)(fieldId, stepIndex));
      }
    }
  });

  it("shares nothing between the accessors of two drafts", () => {
    const withEntry = writtenFieldCounts(withWriter());
    const without = writtenFieldCounts(chainBody());

    // The same (fieldId, stepIndex) pair, asked of both: a module-level
    // cache would hand the second accessor the first one's number.
    expect(withEntry("field_vendor", 2)).toBe(1);
    expect(without("field_vendor", 2)).toBe(0);
    expect(withEntry("field_vendor", 2)).toBe(1);

    // And the other way round, from a cold cache.
    const without2 = writtenFieldCounts(chainBody());
    const withEntry2 = writtenFieldCounts(withWriter());
    expect(without2("field_vendor", 2)).toBe(0);
    expect(withEntry2("field_vendor", 2)).toBe(1);
  });
});

describe("fieldIsWritten", () => {
  const manual = { id: "path_m", key: "m", label: "Go", to: "step_b", trigger: "manual" };
  const auto = { id: "path_u", key: "u", label: "Go", to: "step_b", trigger: "automatic", priority: 0 };
  const body = (mutate?: (b: any) => void): Draft => {
    const b = structuredClone(baseBody()) as any;
    b.workflow.steps[0].paths = [manual];
    mutate?.(b);
    return b as Draft;
  };

  it("counts an editable entry on a step with a manual path", () => {
    expect(fieldIsWritten(body(), "field_vendor")).toBe(true);
  });

  it("does not count a read-only entry", () => {
    const b = body((x) => (x.workflow.steps[0].view.fields[0].readonly = true));
    expect(fieldIsWritten(b, "field_vendor")).toBe(false);
  });

  it("does not count a hidden entry", () => {
    const b = body((x) => (x.workflow.steps[0].view.fields[0].visible = false));
    expect(fieldIsWritten(b, "field_vendor")).toBe(false);
  });

  it("does not count the entry of a technical field", () => {
    const b = body((x) => (x.fields[0].technical = true));
    expect(fieldIsWritten(b, "field_vendor")).toBe(false);
  });

  it("does not count an entry on a non-initial step with automatic paths alone", () => {
    const b = body((x) => ((x.workflow.initialStep = "step_b"), (x.workflow.steps[0].paths = [auto])));
    expect(fieldIsWritten(b, "field_vendor")).toBe(false);
  });

  it("does not count an entry on a non-initial step with no path", () => {
    const b = body((x) => ((x.workflow.initialStep = "step_b"), delete x.workflow.steps[0].paths));
    expect(fieldIsWritten(b, "field_vendor")).toBe(false);
  });

  it("counts an editable entry on the initial step with automatic paths alone", () => {
    const b = body((x) => (x.workflow.steps[0].paths = [auto]));
    expect(String(b.workflow?.initialStep)).toBe("step_a");
    expect(fieldIsWritten(b, "field_vendor")).toBe(true);
  });

  it("does not count a read-only or technical entry on the initial step", () => {
    const ro = body((x) => ((x.workflow.steps[0].paths = [auto]), (x.workflow.steps[0].view.fields[0].readonly = true)));
    const tech = body((x) => ((x.workflow.steps[0].paths = [auto]), (x.fields[0].technical = true)));
    expect(fieldIsWritten(ro, "field_vendor")).toBe(false);
    expect(fieldIsWritten(tech, "field_vendor")).toBe(false);
  });

  it("counts a literal and an expression default", () => {
    const unplaced = (x: any) => delete x.workflow.steps[0].view;
    expect(fieldIsWritten(body((x) => (unplaced(x), (x.fields[0].default = "x"))), "field_vendor")).toBe(true);
    expect(fieldIsWritten(body((x) => (unplaced(x), (x.fields[0].default = { lang: "cel", src: "1 + 1" }))), "field_vendor")).toBe(true);
  });

  it("counts a default on a technical field", () => {
    const b = body((x) => ((x.fields[0].technical = true), (x.fields[0].default = "x")));
    expect(fieldIsWritten(b, "field_vendor")).toBe(true);
  });

  it("counts an action output", () => {
    const b = body((x) => {
      delete x.workflow.steps[0].view;
      x.workflow.steps[0].onEntry = [{ id: "action_1", type: "core.noop", output: { field_vendor: { lang: "cel", src: "result" } } }];
    });
    expect(fieldIsWritten(b, "field_vendor")).toBe(true);
  });

  it("is false for a field nothing places", () => {
    expect(fieldIsWritten(body((x) => delete x.workflow.steps[0].view), "field_vendor")).toBe(false);
  });
});

describe("checkCalledChoiceValues", () => {
  const child = (over: Record<string, unknown> = {}) =>
    ({
      baseLocale: "en",
      fields: [{ id: "field_cs", key: "status", label: { en: "Status" }, type: "string", options: [{ value: "pending" }, { value: "closed" }], ...over }],
      contract: { outputFields: ["field_cs"] },
    }) as unknown as ProcessBody;
  const caller = (guards: string[], mapping: Record<string, string> = {}): Draft =>
    ({
      key: "p",
      label: { en: "P" },
      baseLocale: "en",
      workflow: {
        initialStep: "step_c",
        steps: [
          {
            id: "step_c",
            key: "c",
            label: { en: "C" },
            type: "subprocess",
            subprocess: { processId: "proc_x", versionBinding: "pinned", pinnedVersion: 1, outputMapping: Object.fromEntries(Object.entries(mapping).map(([k, src]) => [k, { lang: "cel", src }])) },
            paths: guards.map((src, i) => ({ id: `path_${i}`, key: `p${i}`, label: "P", to: "step_c", trigger: "automatic", priority: i, guard: { lang: "cel", src } })),
          },
        ],
      },
    }) as unknown as Draft;
  const run = (d: Draft, c: ProcessBody | undefined = child()) => checkCalledChoiceValues(d, c ? { step_c: c } : {});

  it("raises one view issue per step, field and value, however many guards compare it", () => {
    const found = run(caller(['child.data.status == "open"', 'child.data.status != "open"']));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ source: "view", message: `The called process's field "Status" is compared with "open", which none of its choices stores.`, loc: "workflow.steps[0].paths[0].guard", entityType: "path" });
  });

  it("raises one row per distinct value", () => {
    expect(run(caller(['child.data.status == "a" || child.data.status in ["b", "pending"]']))).toHaveLength(2);
  });

  it("locates the first comparing site: guards by index before outputMapping", () => {
    const found = run(caller(["true", 'child.data.status == "open"'], { field_m: 'child.data.status == "open"' }));
    expect(found[0]!.loc).toBe("workflow.steps[0].paths[1].guard");
    expect(run(caller(["true"], { field_m: 'child.data.status == "open"' }))[0]!.loc).toBe("workflow.steps[0].subprocess.outputMapping.field_m");
  });

  it("raises none for a stored value", () => {
    expect(run(caller(['child.data.status == "pending"']))).toHaveLength(0);
  });

  it("raises none for a data-source field, a field with no choices, an empty literal or an unloaded child", () => {
    expect(run(caller(['child.data.status == "open"']), child({ dataSource: "ds_a" }))).toHaveLength(0);
    expect(run(caller(['child.data.status == "open"']), child({ options: undefined }))).toHaveLength(0);
    expect(run(caller(['child.data.status == ""']))).toHaveLength(0);
    expect(checkCalledChoiceValues(caller(['child.data.status == "open"']), {})).toHaveLength(0);
  });

  it("ignores a plain data read of the same key", () => {
    expect(run(caller(['data.status == "open"']))).toHaveLength(0);
  });

  it("names an unnamed field by the catalog's placeholder", () => {
    expect(run(caller(['child.data.status == "open"']), child({ label: {} }))[0]!.message).toContain('field "(unnamed field)"');
  });
});
