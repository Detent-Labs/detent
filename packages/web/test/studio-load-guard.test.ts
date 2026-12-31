import { describe, expect, it } from "bun:test";
import { z } from "zod";
import { processBody } from "workflow-engine/schema";
import { DRAFT_SHAPE, KNOWN_KEYS, checkDraftShape, type Shape } from "workflow-engine/schema/draft-shape";
import { RECURSION, containerNodes, shapeNodes } from "./zodContainerPaths.js";

/** `DRAFT_SHAPE` as the `path kind` rows `shapeNodes` yields, with the same marker where the table refers to itself. */
function flatten(shape: Shape, prefix: string, ancestry: ReadonlySet<Shape>): string[] {
  const rows: string[] = [];
  const within = new Set(ancestry).add(shape);
  const at = (key: string) => (prefix ? `${prefix}.${key}` : key);
  for (const key of shape.strings ?? []) rows.push(`${at(key)} string`);
  for (const key of shape.localized ?? []) rows.push(`${at(key)} localized`);
  for (const [key, child] of Object.entries(shape.objects ?? {})) {
    rows.push(`${at(key)} object`, ...flatten(child, at(key), within));
  }
  for (const [key, element] of Object.entries(shape.arrays ?? {})) {
    rows.push(`${at(key)} array`);
    if (element === "strings") {
      rows.push(`${at(key)}[] string`);
      continue;
    }
    if (within.has(element)) rows.push(`${at(key)}[]${RECURSION} object`);
    else rows.push(`${at(key)}[] object`, ...flatten(element, `${at(key)}[]`, within));
  }
  return rows;
}

describe("DRAFT_SHAPE", () => {
  // A record other than `localizedText` holds free-form keys, so the check treats it as the object it is.
  const schemaRows = shapeNodes(processBody)
    .filter((node) => node.path !== "")
    .map((node) => `${node.path} ${node.kind === "record" ? "object" : node.kind}`);

  it("has a row for every container, string leaf and LocalizedText site processBody declares, and none else", () => {
    const tableRows = flatten(DRAFT_SHAPE, "", new Set());
    expect({
      missingFromTable: schemaRows.filter((row) => !tableRows.includes(row)).sort(),
      notInSchema: tableRows.filter((row) => !schemaRows.includes(row)).sort(),
    }).toEqual({ missingFromTable: [], notInSchema: [] });
  });

  it("reaches the containers the studio iterates, view.fields[] and the nested group included", () => {
    expect(schemaRows).toContain("workflow.steps[].view.fields[] object");
    expect(schemaRows).toContain("fields[].fields[] (recursion) object");
    expect(schemaRows).toContain("workflow.steps[].view.fields[].validation object");
  });

  it("reads a view entry as the merge of a note and a field reference", () => {
    for (const row of [
      "workflow.steps[].view.fields[].text localized",
      "workflow.steps[].view.fields[].kind string",
      "workflow.steps[].view.fields[].ref string",
      "workflow.steps[].view.fields[].group string",
      "workflow.steps[].view.fields[].tab string",
      "workflow.steps[].view.fields[].validationMode string",
    ]) {
      expect(schemaRows).toContain(row);
    }
  });

  it("reads no leaf below a mixed union and no record but LocalizedText", () => {
    const paths = schemaRows.map((row) => row.split(" ")[0]);
    expect(paths).not.toContain("fields[].type");
    expect(paths).not.toContain("workflow.steps[].view.fields[].visible");
    expect(paths.filter((path) => path.includes(".config."))).toEqual([]);
  });
});

describe("KNOWN_KEYS", () => {
  it("lists exactly the top-level keys processBody declares", () => {
    expect([...KNOWN_KEYS].sort()).toEqual(Object.keys(processBody.shape).sort());
  });
});

const stepsOf = (...steps: unknown[]) => ({ workflow: { steps } });

describe("checkDraftShape nested containers", () => {
  it("flags workflow.steps typed as an object", () => {
    expect(checkDraftShape({ workflow: { steps: {} } })).toEqual([{ path: "workflow.steps", segments: ["workflow", "steps"], kind: "array", message: "must be an array if present" }]);
  });

  it("flags a string where a step belongs, by index", () => {
    expect(checkDraftShape(stepsOf({ id: "step_a" }, "oops"))).toEqual([{ path: "workflow.steps[1]", segments: ["workflow", "steps", 1], kind: "object", message: "must be an object" }]);
    expect(checkDraftShape(stepsOf(null))).toEqual([{ path: "workflow.steps[0]", segments: ["workflow", "steps", 0], kind: "object", message: "must be an object" }]);
    expect(checkDraftShape(stepsOf([]))).toEqual([{ path: "workflow.steps[0]", segments: ["workflow", "steps", 0], kind: "object", message: "must be an object" }]);
  });

  it("flags a null view", () => {
    expect(checkDraftShape(stepsOf({ view: null }))).toEqual([
      { path: "workflow.steps[0].view", segments: ["workflow", "steps", 0, "view"], kind: "object", message: "must be an object if present" },
    ]);
  });

  it("flags a step's paths typed as an object, naming the step's index", () => {
    expect(checkDraftShape(stepsOf({ paths: [] }, { paths: [] }, { paths: {} }))).toEqual([
      { path: "workflow.steps[2].paths", segments: ["workflow", "steps", 2, "paths"], kind: "array", message: "must be an array if present" },
    ]);
  });

  it("flags a null container at every depth", () => {
    for (const body of [
      { label: null },
      { contract: { inputFields: null } },
      { fields: [{ options: null }] },
      { workflow: null },
      { workflow: { steps: null } },
      stepsOf({ paths: null }),
      stepsOf({ timers: [{ onFire: null }] }),
    ]) {
      expect(checkDraftShape(body)).toHaveLength(1);
    }
  });

  it("flags every malformed step container in one pass", () => {
    const issues = checkDraftShape(stepsOf({ paths: "x", timers: {}, onEntry: 3, view: [] }));
    expect(issues.map((i) => i.path).sort()).toEqual([
      "workflow.steps[0].onEntry",
      "workflow.steps[0].paths",
      "workflow.steps[0].timers",
      "workflow.steps[0].view",
    ]);
  });

  it("checks the action lists under paths, timers and the entry hooks", () => {
    expect(checkDraftShape(stepsOf({ paths: [{ onPath: {} }] }))).toEqual([
      { path: "workflow.steps[0].paths[0].onPath", segments: ["workflow", "steps", 0, "paths", 0, "onPath"], kind: "array", message: "must be an array if present" },
    ]);
    expect(checkDraftShape(stepsOf({ timers: [{ onFire: { actions: "x" } }] }))).toEqual([
      { path: "workflow.steps[0].timers[0].onFire.actions", segments: ["workflow", "steps", 0, "timers", 0, "onFire", "actions"], kind: "array", message: "must be an array if present" },
    ]);
    expect(checkDraftShape(stepsOf({ onCancel: [{ type: "a", config: [] }] }))).toEqual([
      { path: "workflow.steps[0].onCancel[0].config", segments: ["workflow", "steps", 0, "onCancel", 0, "config"], kind: "object", message: "must be an object if present" },
    ]);
  });

  it("checks view fields, their elements and the tabs", () => {
    expect(checkDraftShape(stepsOf({ view: { fields: {} } }))).toEqual([
      { path: "workflow.steps[0].view.fields", segments: ["workflow", "steps", 0, "view", "fields"], kind: "array", message: "must be an array if present" },
    ]);
    expect(checkDraftShape(stepsOf({ view: { fields: [{ ref: "fld_a" }, "oops"] } }))).toEqual([
      { path: "workflow.steps[0].view.fields[1]", segments: ["workflow", "steps", 0, "view", "fields", 1], kind: "object", message: "must be an object" },
    ]);
    expect(checkDraftShape(stepsOf({ view: { tabs: [{ label: "x" }] } }))).toEqual([
      { path: "workflow.steps[0].view.tabs[0].label", segments: ["workflow", "steps", 0, "view", "tabs", 0, "label"], kind: "localized-text", message: "must be an object if present" },
    ]);
  });

  it("checks a nested group's members and options at any depth", () => {
    const group = { type: "group", fields: [{ type: "string" }, { type: "group", fields: { not: "an array" } }] };
    expect(checkDraftShape({ fields: [{ type: "string" }, group] })).toEqual([
      { path: "fields[1].fields[1].fields", segments: ["fields", 1, "fields", 1, "fields"], kind: "array", message: "must be an array if present" },
    ]);
    expect(checkDraftShape({ fields: [{ options: [{ value: "a" }, 7] }] })).toEqual([
      { path: "fields[0].options[1]", segments: ["fields", 0, "options", 1], kind: "object", message: "must be an object" },
    ]);
  });

  it("checks the id lists as arrays and their elements as strings", () => {
    expect(checkDraftShape({ allowedGroups: ["g"], contract: { inputFields: ["fld_a"], outcomes: ["done"] } })).toEqual([]);
    expect(checkDraftShape({ allowedGroups: [1, null, "g"] }).map((i) => i.path)).toEqual(["allowedGroups[0]", "allowedGroups[1]"]);
    expect(checkDraftShape({ contract: { outcomes: "done" } })).toEqual([{ path: "contract.outcomes", segments: ["contract", "outcomes"], kind: "array", message: "must be an array if present" }]);
  });

  it("does not descend into a container that failed its own type check", () => {
    expect(checkDraftShape({ workflow: { steps: { paths: 3 } } })).toHaveLength(1);
  });

  it("reads a view entry's containers and string leaves", () => {
    expect(checkDraftShape(stepsOf({ view: { fields: [{ ref: "fld_a", validation: "oops", group: 4 }] } })).map((i) => i.path)).toEqual([
      "workflow.steps[0].view.fields[0].group",
      "workflow.steps[0].view.fields[0].validation",
    ]);
  });

  it("accepts a step that omits its optional containers", () => {
    expect(checkDraftShape(stepsOf({ id: "step_a" }))).toEqual([]);
    expect(checkDraftShape(stepsOf({ paths: undefined, timers: undefined, view: undefined }))).toEqual([]);
    expect(checkDraftShape({ workflow: {} })).toEqual([]);
  });

  it("accepts a well-typed body that breaks a contract rule", () => {
    // No outgoing path on a non-terminal step, an initialStep that resolves to nothing, and a duplicate field key.
    expect(
      checkDraftShape({
        key: "broken",
        fields: [{ key: "a" }, { key: "a" }],
        workflow: { initialStep: "step_missing", steps: [{ id: "step_a", type: "task", paths: [] }] },
      }),
    ).toEqual([]);
  });
});

describe("checkDraftShape top-level keys", () => {
  it("accepts a body carrying process-level collaboration", () => {
    expect(checkDraftShape({ label: { en: "Expense" }, collaboration: { comments: false } })).toEqual([]);
  });

  it("flags a misspelled collaboration key by name", () => {
    expect(checkDraftShape({ colaboration: {} })).toEqual([
      { path: "colaboration", segments: ["colaboration"], kind: "unknown-field", message: "is not a top-level field of a process body" },
    ]);
  });

  it("flags collaboration that is not an object", () => {
    expect(checkDraftShape({ collaboration: "off" })).toEqual([{ path: "collaboration", segments: ["collaboration"], kind: "object", message: "must be an object if present" }]);
    expect(checkDraftShape({ collaboration: null })).toEqual([{ path: "collaboration", segments: ["collaboration"], kind: "object", message: "must be an object if present" }]);
  });
});

describe("checkDraftShape", () => {
  it("rejects a non-object root", () => {
    expect(checkDraftShape([])).toEqual([{ path: "", segments: [], kind: "root", message: "root is not a JSON object" }]);
    expect(checkDraftShape(null)).toEqual([{ path: "", segments: [], kind: "root", message: "root is not a JSON object" }]);
    expect(checkDraftShape("hello")).toEqual([{ path: "", segments: [], kind: "root", message: "root is not a JSON object" }]);
    expect(checkDraftShape(42)).toEqual([{ path: "", segments: [], kind: "root", message: "root is not a JSON object" }]);
  });

  it("flags an unrecognized top-level key", () => {
    const issues = checkDraftShape({ notAField: true });
    expect(issues).toContainEqual({ path: "notAField", segments: ["notAField"], kind: "unknown-field", message: "is not a top-level field of a process body" });
  });

  it("formats an empty unknown top-level key as quotes while keeping the raw empty segment", () => {
    expect(checkDraftShape({ "": 1 })).toEqual([
      { path: '""', segments: [""], kind: "unknown-field", message: "is not a top-level field of a process body" },
    ]);
    expect(checkDraftShape({ label: { "": 5 } })).toEqual([
      { path: 'label.""', segments: ["label", ""], kind: "string", message: "must be a string" },
    ]);
  });

  it("flags a known field with the wrong type", () => {
    expect(checkDraftShape({ key: 42 })).toContainEqual({ path: "key", segments: ["key"], kind: "string", message: "must be a string if present" });
    expect(checkDraftShape({ fields: "oops" })).toContainEqual({ path: "fields", segments: ["fields"], kind: "array", message: "must be an array if present" });
    expect(checkDraftShape({ dataSources: "oops" })).toContainEqual({ path: "dataSources", segments: ["dataSources"], kind: "array", message: "must be an array if present" });
    expect(checkDraftShape({ contract: [] })).toContainEqual({ path: "contract", segments: ["contract"], kind: "object", message: "must be an object if present" });
    expect(checkDraftShape({ label: "oops" })).toContainEqual({ path: "label", segments: ["label"], kind: "localized-text", message: "must be an object if present" });
    expect(checkDraftShape({ description: "oops" })).toContainEqual({ path: "description", segments: ["description"], kind: "localized-text", message: "must be an object if present" });
    expect(checkDraftShape({ workflow: "oops" })).toContainEqual({ path: "workflow", segments: ["workflow"], kind: "object", message: "must be an object if present" });
  });

  it("returns no issues for an empty object", () => {
    expect(checkDraftShape({})).toEqual([]);
  });

  it("returns no issues for a fully-valid object", () => {
    expect(
      checkDraftShape({
        key: "expense-approval",
        label: { en: "Expense approval" },
        description: { en: "..." },
        baseLocale: "en",
        contract: { inputFields: [], outputFields: [], outcomes: [] },
        fields: [],
        dataSources: [],
        workflow: { steps: [], initialStep: "step_1" },
      }),
    ).toEqual([]);
  });
});

describe("checkDraftShape string leaves and LocalizedText values", () => {
  it("flags an object among contract.outcomes", () => {
    expect(checkDraftShape({ contract: { outcomes: [{}] } })).toEqual([{ path: "contract.outcomes[0]", segments: ["contract", "outcomes", 0], kind: "string", message: "must be a string" }]);
  });

  it("flags a number in fields[0].key", () => {
    expect(checkDraftShape({ fields: [{ key: 7 }] })).toEqual([{ path: "fields[0].key", segments: ["fields", 0, "key"], kind: "string", message: "must be a string if present" }]);
  });

  it("flags a LocalizedText value that is an object", () => {
    expect(checkDraftShape({ label: { en: {} } })).toEqual([{ path: "label.en", segments: ["label", "en"], kind: "string", message: "must be a string" }]);
  });

  it("flags a null string leaf", () => {
    expect(checkDraftShape({ fields: [{ key: null }] })).toEqual([{ path: "fields[0].key", segments: ["fields", 0, "key"], kind: "string", message: "must be a string if present" }]);
    expect(checkDraftShape({ key: null })).toEqual([{ path: "key", segments: ["key"], kind: "string", message: "must be a string if present" }]);
  });

  it("flags a note's text holding an object", () => {
    expect(checkDraftShape(stepsOf({ view: { fields: [{ kind: "note", text: { en: {} } }] } }))).toEqual([
      { path: "workflow.steps[0].view.fields[0].text.en", segments: ["workflow", "steps", 0, "view", "fields", 0, "text", "en"], kind: "string", message: "must be a string" },
    ]);
  });

  it("names the kind and the segments of a nested container", () => {
    const [issue] = checkDraftShape(stepsOf({ paths: [] }, { paths: [] }, { paths: {} }));
    expect(issue?.kind).toBe("array");
    expect(issue?.segments).toEqual(["workflow", "steps", 2, "paths"]);
  });

  it("keeps a localized key holding a dot as one segment", () => {
    const [issue] = checkDraftShape({ label: { "en.x": 5 } });
    expect(issue?.kind).toBe("string");
    expect(issue?.segments).toEqual(["label", "en.x"]);
  });

  it("flags a LocalizedText that is no object", () => {
    expect(checkDraftShape({ label: "oops" })).toEqual([{ path: "label", segments: ["label"], kind: "localized-text", message: "must be an object if present" }]);
  });

  it("passes an absent leaf", () => {
    expect(checkDraftShape({ fields: [{}, { type: "string" }] })).toEqual([]);
    expect(checkDraftShape({ fields: [{ key: undefined, label: undefined }] })).toEqual([]);
  });

  it("leaves a plugin config unread", () => {
    expect(checkDraftShape({ dataSources: [{ config: { url: {}, n: 3, nested: [null] } }] })).toEqual([]);
    expect(checkDraftShape(stepsOf({ onEntry: [{ type: "a", config: { to: {} } }] }))).toEqual([]);
  });

  it("flags a string leaf below an action, a guard and a timer", () => {
    expect(checkDraftShape(stepsOf({ onEntry: [{ type: 3 }], paths: [{ guard: { lang: "cel", src: {} } }], timers: [{ deadline: { src: 1 } }] })).map((i) => i.path).sort()).toEqual([
      "workflow.steps[0].onEntry[0].type",
      "workflow.steps[0].paths[0].guard.src",
      "workflow.steps[0].timers[0].deadline.src",
    ]);
  });
});

describe("the schema walk", () => {
  it("reads no string under nullable as a string leaf, since null is a valid value there", () => {
    const schema = z.object({ plain: z.string(), maybe: z.string().nullable(), either: z.string().nullable().optional() });
    expect(shapeNodes(schema).map((node) => `${node.path} ${node.kind}`)).toEqual([" object", "plain string"]);
  });

  it("throws with the Zod node type and path when it meets an unhandled Zod type", () => {
    const withTuple = z.object({ pair: z.tuple([z.string(), z.number()]) });
    expect(() => shapeNodes(withTuple)).toThrow(/tuple.*pair|pair.*tuple/);
    expect(() => containerNodes(withTuple)).toThrow(/tuple.*pair|pair.*tuple/);

    const withIntersection = z.object({
      both: z.intersection(z.object({ a: z.string() }), z.object({ b: z.string() })),
    });
    expect(() => shapeNodes(withIntersection)).toThrow(/intersection.*both|both.*intersection/);
  });

  it("walks every object-union member's children for a shared container key and deduplicates rows", () => {
    const union = z.union([
      z.object({
        meta: z.object({ a: z.string(), shared: z.string() }),
        items: z.array(z.object({ left: z.string() })),
      }),
      z.object({
        meta: z.object({ b: z.string(), shared: z.string() }),
        items: z.array(z.object({ right: z.string() })),
      }),
    ]);
    const rows = shapeNodes(union).map((node) => `${node.path} ${node.kind}`);
    expect(rows).toEqual([
      " object",
      "meta object",
      "meta.a string",
      "meta.shared string",
      "meta.b string",
      "items array",
      "items[] object",
      "items[].left string",
      "items[].right string",
    ]);
  });
});
