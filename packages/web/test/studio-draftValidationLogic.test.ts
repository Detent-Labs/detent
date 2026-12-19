import { describe, expect, it } from "bun:test";
import { runValidation } from "../src/areas/studio/draft/validation.js";
import { groupChecksBySource, issueSeverity } from "../src/areas/studio/draft/checksRail.js";
import type { ProcessBody } from "workflow-engine/schema";
import type { Draft } from "../src/areas/studio/draft/types.js";

// harden-publish-validation: compileProcessBody now also throws
// CompileValidationError (the six write-path structural checks — unknown
// keys, the reserved action prefix, pattern compile/length, id resolution,
// field-key format, length bounds), alongside the pre-existing
// DurationValidationError. runValidation must catch it and render it as
// "structural" EditorIssues, the same way it already handles
// DurationValidationError — not let it propagate and crash the validation
// panel (design.md's stated risk for this change).

const cleanBody = (): Draft =>
  ({
    key: "p",
    label: { en: "P" },
    baseLocale: "en",
    fields: [{ id: "field_amount", key: "amount", label: { en: "Amount" }, type: "number" }],
    workflow: {
      initialStep: "step_a",
      steps: [
        {
          id: "step_a",
          key: "a",
          label: { en: "A" },
          type: "task",
          terminal: true,
        },
      ],
    },
  }) as unknown as Draft;

describe("runValidation: structural (compile-pass) issues", () => {
  it("does not throw on a body carrying an unknown key", () => {
    const body = cleanBody() as unknown as Record<string, unknown>;
    body.uiMeta = { editor: "v1" };
    expect(() => runValidation(body as Draft, undefined, {}, {})).not.toThrow();
  });

  it("reports a non-identifier field key as a 'structural' issue, not an unhandled throw", () => {
    const body = cleanBody();
    (body.fields![0] as { key: string }).key = "my-field";

    const result = runValidation(body, undefined, {}, {});
    expect(result.zodValid).toBe(true);
    const issue = result.issues.find((i) => i.source === "structural");
    expect(issue).toBeDefined();
    expect(issue!.message).toContain("field key must match");
  });

  it("an uncompilable validation.pattern is reported as a 'structural' issue", () => {
    const body = cleanBody();
    (body.fields![0] as { validation?: unknown }).validation = { pattern: "(" };

    const result = runValidation(body, undefined, {}, {});
    const issue = result.issues.find((i) => i.source === "structural");
    expect(issue).toBeDefined();
    expect(issue!.message).toContain("does not compile");
  });

  it("a clean draft raises no structural issue", () => {
    const result = runValidation(cleanBody(), undefined, {}, {});
    expect(result.issues.some((i) => i.source === "structural")).toBe(false);
  });

  // validation-sequence-module: validateStructure (src/validate.ts) now runs
  // compileProcessBody on the SAME raw `authored` value it received, shared
  // identically between publishBody and runValidation, so checkUnknownKeys
  // CAN now fire against a raw studio Draft when the offending key happens
  // to survive to that call. The rail no longer promises it never will:
  // CheckGroup.unknownKeysHeldBack (checksRail.ts) is unconditionally `true`
  // on the structural group regardless, so the rail never claims a clean
  // pass on this dimension either way — this test pins that promise, not
  // the old "never fires" boundary. See design.md's "The unknown-key check
  // stays held back in the studio" decision.
  it("unknownKeysHeldBack stays true on the structural group regardless of whether an unknown key happens to surface", () => {
    const body = cleanBody() as unknown as Record<string, unknown>;
    body.uiMeta = { editor: "v1" };
    const result = runValidation(body as Draft, undefined, {}, {});
    const groups = groupChecksBySource(result);
    expect(groups.find((g) => g.source === "structural")!.unknownKeysHeldBack).toBe(true);
  });
});

// validation-sequence-module task 4.6: ValidationResult's per-dimension
// record replaces structurallyValid/structuralChecked. "ran with no issue"
// (old structurallyValid) is dimensions.structural === "ran" with no
// structural-source issue; "ran at all" (old structuralChecked) is
// dimensions.structural === "ran" on its own, regardless of issues — a
// Zod-valid, duration-failing draft never reaches structuralIssues, so it
// must NOT read the same as a draft with no structural issue.
describe("runValidation: dimensions.duration / dimensions.structural", () => {
  it("a Zod-invalid draft reports both not-run", () => {
    const result = runValidation({} as Draft, undefined, {}, {});
    expect(result.zodValid).toBe(false);
    expect(result.dimensions.duration).toBe("not-run");
    expect(result.dimensions.structural).toBe("not-run");
  });

  it("a duration-only failure leaves structural not-run (structural checks never ran)", () => {
    const body = cleanBody();
    (body.workflow!.steps![0] as { timers?: unknown[] }).timers = [
      { id: "timer_x", duration: "P99999Y", onFire: {} },
    ];
    const result = runValidation(body, undefined, {}, {});
    expect(result.zodValid).toBe(true);
    expect(result.issues.some((i) => i.source === "duration")).toBe(true);
    expect(result.dimensions.duration).toBe("ran");
    expect(result.dimensions.structural).toBe("not-run");
  });

  it("a structural-only failure reports structural ran, with an open structural issue", () => {
    const body = cleanBody();
    (body.fields![0] as { key: string }).key = "my-field";
    const result = runValidation(body, undefined, {}, {});
    expect(result.zodValid).toBe(true);
    expect(result.issues.some((i) => i.source === "structural")).toBe(true);
    expect(result.dimensions.structural).toBe("ran");
  });

  it("a clean, compilable draft reports both ran with no issue", () => {
    const result = runValidation(cleanBody(), undefined, {}, {});
    expect(result.dimensions.duration).toBe("ran");
    expect(result.dimensions.structural).toBe("ran");
    expect(result.issues.some((i) => i.source === "structural" || i.source === "duration")).toBe(false);
  });
});

// add-step-assignment-warning: the studio's assignment-less-step warning
// (inlined in StepPage.tsx) stays outside this pipeline entirely, the
// same way the "db.list" missing-key warning does. This pins that as a
// regression test rather than relying only on the absence of an import.
describe("runValidation: an assignment-less step", () => {
  it("raises no EditorIssue for a non-terminal step with no assignment", () => {
    const body: Draft = {
      key: "p",
      label: { en: "P" },
      baseLocale: "en",
      fields: [{ id: "field_amount", key: "amount", label: { en: "Amount" }, type: "number" }],
      workflow: {
        initialStep: "step_a",
        steps: [
          {
            id: "step_a",
            key: "a",
            label: { en: "A" },
            type: "task",
            paths: [{ id: "path_ab", key: "ab", label: "Ab", to: "step_b", trigger: "manual" }],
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
    } as unknown as Draft;

    const result = runValidation(body, undefined, {}, {});
    expect(result.zodValid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });
});

// harden-cel-check-sites: a process.start action's mapping values are checked CEL
// sites. The studio reaches them through validateReferences with no registry, so
// the issue must appear before publish, located at the mapping entry and anchored
// on the action.
describe("runValidation: a process.start mapping value", () => {
  const MAP_LOC = "steps[0].onEntry[0].config.inputMapping.field_t_amount";
  const chainDraft = (config: unknown): Draft => {
    const body = cleanBody();
    (body.workflow!.steps![0] as unknown as { onEntry?: unknown[] }).onEntry = [
      { id: "action_chain", type: "process.start", config },
    ];
    return body;
  };
  const mapping = (src: string): Draft =>
    chainDraft({ processId: "proc_target", inputMapping: { field_t_amount: { lang: "cel", src } } });

  it("reports a time function as a 'cel' issue naming the mapping entry", () => {
    const result = runValidation(mapping('timestamp("2020-01-01T00:00:00Z")'), undefined, {}, {});
    expect(result.zodValid).toBe(true);
    const issue = result.issues.find((i) => i.source === "cel");
    expect(issue).toBeDefined();
    expect(issue!.loc).toBe(MAP_LOC);
    expect(issue!.message).toContain("time function not allowed");
    expect(issue!.entityType).toBe("action");
    expect(issue!.entityId).toBe("action_chain");
  });

  it("reports an unknown field reference at the mapping entry", () => {
    const result = runValidation(mapping("data.missing"), undefined, {}, {});
    const issue = result.issues.find((i) => i.source === "cel");
    expect(issue).toBeDefined();
    expect(issue!.loc).toBe(MAP_LOC);
    expect(issue!.message.toLowerCase()).toContain("missing");
  });

  it("raises no 'cel' issue for a well-typed mapping value", () => {
    const result = runValidation(mapping("data.amount * 2.0"), undefined, {}, {});
    expect(result.dimensions.cel).toBe("ran");
    expect(result.issues.some((i) => i.source === "cel")).toBe(false);
  });

  it("does not throw on a malformed mapping", () => {
    for (const config of [null, "text", { inputMapping: "text" }, { inputMapping: null }, { inputMapping: [1] }]) {
      expect(() => runValidation(chainDraft(config), undefined, {}, {})).not.toThrow();
    }
  });
});

// technical-field-marker: compile.ts::checkTechnicalFields' two rules anchor
// through resolveLoc's dotted-loc conventions — the view rule on its step,
// the group rule on its field — never on the process root.
describe("runValidation: technical-field structural issues anchor on the right entity", () => {
  it("a technical field's view entry violation anchors on its step", () => {
    const body = cleanBody();
    (body.fields![0] as { technical?: boolean }).technical = true;
    (body.workflow!.steps![0] as unknown as { view?: unknown }).view = {
      fields: [{ ref: "field_amount", required: true }],
    };

    const result = runValidation(body, undefined, {}, {});
    const issue = result.issues.find((i) => i.source === "structural" && i.message.includes("required"));
    expect(issue).toBeDefined();
    expect(issue!.entityType).toBe("step");
    expect(issue!.entityId).toBe("step_a");
  });

  it("a technical group field anchors on the field", () => {
    const body = cleanBody();
    (body.fields as unknown[]).push({ id: "field_g", key: "g", label: { en: "G" }, type: "group", technical: true, fields: [] });

    const result = runValidation(body, undefined, {}, {});
    const issue = result.issues.find((i) => i.source === "structural" && i.message.includes("group"));
    expect(issue).toBeDefined();
    expect(issue!.entityType).toBe("field");
    expect(issue!.entityId).toBe("field_g");
  });
});

// technical-field-marker: checkUnwrittenTechnicalFields is a sibling of
// checkViewFlags, wired into runValidation under the "view" source. This pins
// that wiring end to end, not just the sibling function in isolation.
describe("runValidation: an unwritten technical field surfaces under the view source", () => {
  it("reports a field-anchored 'view' issue for a technical field no structural source writes", () => {
    const body = cleanBody();
    (body.fields![0] as { technical?: boolean }).technical = true;

    const result = runValidation(body, undefined, {}, {});
    expect(result.zodValid).toBe(true);
    const issue = result.issues.find((i) => i.source === "view" && i.entityId === "field_amount");
    expect(issue).toBeDefined();
    expect(issue!.entityType).toBe("field");
  });

  it("raises no 'view' issue for a technical field an action output writes", () => {
    const body = cleanBody();
    (body.fields![0] as { technical?: boolean }).technical = true;
    (body.workflow!.steps![0] as unknown as { onEntry?: unknown[] }).onEntry = [
      { id: "action_x", type: "core.noop", output: { field_amount: { lang: "cel", src: "result" } } },
    ];

    const result = runValidation(body, undefined, {}, {});
    expect(result.issues.some((i) => i.source === "view" && i.entityId === "field_amount")).toBe(false);
  });
});

// keep-readers-on-renamed-values: checkChoiceValuesMissing runs under the same
// guard as the view-flag checks and reports under the "view" source.
describe("runValidation: a comparison with a value no choice stores", () => {
  const withGuard = (src: string, mutate?: (b: Draft) => void): Draft => {
    const body = cleanBody();
    body.fields = [{ id: "field_status", key: "status", label: { en: "Status" }, type: "string", options: [{ value: "open", label: { en: "Open" } }] }] as unknown as Draft["fields"];
    const steps = body.workflow!.steps as unknown as Record<string, unknown>[];
    steps[0] = { id: "step_a", key: "a", label: { en: "A" }, type: "task", paths: [{ id: "path_a", key: "p", label: "P", to: "step_b", trigger: "automatic", guard: { lang: "cel", src } }] };
    steps.push({ id: "step_b", key: "b", label: { en: "B" }, type: "task", terminal: true });
    mutate?.(body);
    return body;
  };
  const rows = (body: Draft) => runValidation(body, undefined, {}, {}).issues.filter((i) => i.message.includes("none of its choices stores"));

  it("raises one view issue on the field, located at its options", () => {
    const found = rows(withGuard('data.status == "held" || data.status == "held"'));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ entityType: "field", entityId: "field_status", source: "view", loc: "fields.field_status.options" });
  });

  it("raises none for a stored value, an empty string or a data-source field", () => {
    expect(rows(withGuard('data.status == "open"'))).toHaveLength(0);
    expect(rows(withGuard('data.status == ""'))).toHaveLength(0);
    expect(rows(withGuard('data.status == "held"', (b) => ((b.fields![0] as { dataSource?: string }).dataSource = "ds_a")))).toHaveLength(0);
  });
});

describe("runValidation: a comparison with a value no choice of the called process stores", () => {
  const body = (): Draft => {
    const b = cleanBody();
    const steps = b.workflow!.steps as unknown as Record<string, unknown>[];
    steps[0] = {
      id: "step_a",
      key: "a",
      label: { en: "A" },
      type: "subprocess",
      subprocess: { processId: "proc_x", versionBinding: "pinned", pinnedVersion: 1, inputMapping: {}, outputMapping: {} },
      paths: [{ id: "path_a", key: "p", label: "P", to: "step_b", trigger: "automatic", guard: { lang: "cel", src: 'child.data.status == "open"' } }],
    };
    steps.push({ id: "step_b", key: "b", label: { en: "B" }, type: "task", terminal: true });
    return b;
  };
  const child = {
    baseLocale: "en",
    fields: [{ id: "field_cs", key: "status", label: { en: "Status" }, type: "string", options: [{ value: "pending" }] }],
    contract: { outputFields: ["field_cs"] },
  } as unknown as ProcessBody;
  const rows = (children: Record<string, ProcessBody>) =>
    runValidation(body(), undefined, {}, {}, children).issues.filter((i) => i.message.includes("of its choices stores") && i.message.startsWith("The called"));

  it("reads boundChildren and raises a Worth a look row", () => {
    const found = rows({ step_a: child });
    expect(found).toHaveLength(1);
    expect(found[0]!.source).toBe("view");
    expect(found[0]!.sentence).toBe("A condition on “A” compares “Status” of the called process with “open”, which none of its choices stores. Under Ways out, fix the condition.");
    expect(issueSeverity(found[0]!)).toBe("advisory");
  });

  it("raises nothing with no bound child", () => {
    expect(rows({})).toHaveLength(0);
  });
});
