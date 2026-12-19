import { describe, expect, it } from "bun:test";
import {
  choiceComparisons,
  countChoiceRewrites,
  orphanedValues,
  orphanedValuesByField,
  rewriteChoiceComparisons,
  rewriteChoiceLiterals,
} from "../src/areas/studio/draft/choice-comparisons.js";
import type { Draft } from "../src/areas/studio/draft/types.js";

const cel = (src: string) => ({ lang: "cel", src });

/** A draft whose one field `status` stores `values`, and whose guards read `srcs`. */
function draftOf(values: string[], srcs: string[], extraFields: object[] = []): Draft {
  return {
    baseLocale: "en",
    fields: [
      { id: "field_status", key: "status", label: { en: "Status" }, type: "string", options: values.map((value) => ({ value, label: { en: value } })) },
      ...extraFields,
    ],
    workflow: {
      initialStep: "step_a",
      steps: [
        {
          id: "step_a",
          key: "a",
          label: { en: "A" },
          type: "task",
          paths: srcs.map((src, i) => ({ id: `path_${i}`, key: `p${i}`, label: "P", to: "step_a", trigger: "automatic", guard: cel(src) })),
        },
      ],
    },
  } as unknown as Draft;
}

const guards = (draft: Draft): string[] =>
  (draft.workflow as unknown as { steps: { paths: { guard: { src: string } }[] }[] }).steps[0]!.paths.map((p) => p.guard.src);

describe("choiceComparisons", () => {
  const values = (src: string) => choiceComparisons(src, "status").map((c) => c.value);

  it("reads both sides of == and !=", () => {
    expect(values(`data.status == "a"`)).toEqual(["a"]);
    expect(values(`"a" == data.status`)).toEqual(["a"]);
    expect(values(`data.status != 'a'`)).toEqual(["a"]);
    expect(values(`'a' != data.status`)).toEqual(["a"]);
  });

  it("reads each member of a list literal and a membership on the field", () => {
    expect(values(`data.status in ["a", 'b', "c"]`)).toEqual(["a", "b", "c"]);
    expect(values(`!("a" in data.status)`)).toEqual(["a"]);
  });

  it("ignores look-alikes, other fields and unparseable source", () => {
    expect(values(`data.status.matches("a")`)).toEqual([]);
    expect(values(`data.other == "a"`)).toEqual([]);
    expect(values(`child.data.status == "a"`)).toEqual([]);
    expect(values(`data.status == "a" &&`)).toEqual([]);
    expect(choiceComparisons(`data.status == "a"`, "")).toEqual([]);
  });
});

describe("rewriteChoiceLiterals", () => {
  const rw = (src: string, from = "open", to = "opened") => rewriteChoiceLiterals(src, "status", from, to);

  it("keeps the quote character", () => {
    expect(rw(`data.status == 'open'`)).toBe(`data.status == 'opened'`);
    expect(rw(`data.status != "open"`)).toBe(`data.status != "opened"`);
  });

  it("edits every shape and leaves other members", () => {
    expect(rw(`"open" == data.status`)).toBe(`"opened" == data.status`);
    expect(rw(`data.status in ["open", "held"]`)).toBe(`data.status in ["opened", "held"]`);
    expect(rw(`!("open" in data.status)`)).toBe(`!("opened" in data.status)`);
    expect(rw(`data.status == "open" || data.status == "open"`)).toBe(`data.status == "opened" || data.status == "opened"`);
  });

  it("escapes a backslash and the quote character in the new value", () => {
    expect(rw(`data.status == "open"`, "open", `a"b\\c`)).toBe(`data.status == "a\\"b\\\\c"`);
    expect(rw(`data.status == 'open'`, "open", `it's`)).toBe(`data.status == 'it\\'s'`);
  });

  it("leaves an escaped, raw, triple-quoted and bytes literal", () => {
    for (const src of [`data.status == "op\\x65n"`, `data.status == r"open"`, `data.status == """open"""`, `data.status == b"open"`]) {
      expect(rw(src)).toBe(src);
    }
  });

  it("leaves a literal whose text differs, other fields and unparseable source", () => {
    expect(rw(`data.status == "opened"`)).toBe(`data.status == "opened"`);
    expect(rw(`data.status.matches("open")`)).toBe(`data.status.matches("open")`);
    expect(rw(`data.priority == "open"`)).toBe(`data.priority == "open"`);
    expect(rw(`data.status == "open" &&`)).toBe(`data.status == "open" &&`);
  });

  it("changes nothing for an empty or equal value", () => {
    expect(rw(`data.status == "open"`, "", "x")).toBe(`data.status == "open"`);
    expect(rw(`data.status == "open"`, "open", "")).toBe(`data.status == "open"`);
    expect(rw(`data.status == "open"`, "open", "open")).toBe(`data.status == "open"`);
  });
});

describe("rewriteChoiceComparisons", () => {
  it("rewrites every guard and answers how many, counting an expression once", () => {
    const draft = draftOf(["open"], [`data.status == "open"`, `data.status in ["open", "x"] || data.status == "open"`, `data.status == "x"`]);

    expect(countChoiceRewrites(draft, "field_status", 0, "open", "opened")).toBe(2);
    expect(rewriteChoiceComparisons(draft, "field_status", 0, "open", "opened")).toBe(2);
    expect(guards(draft)).toEqual([`data.status == "opened"`, `data.status in ["opened", "x"] || data.status == "opened"`, `data.status == "x"`]);
  });

  it("moves nothing while a sibling stores the old value", () => {
    const draft = draftOf(["open", "open"], [`data.status == "open"`]);

    expect(rewriteChoiceComparisons(draft, "field_status", 0, "open", "opened")).toBe(0);
    expect(guards(draft)).toEqual([`data.status == "open"`]);
  });

  it("moves nothing while a sibling stores the new value", () => {
    const draft = draftOf(["open", "opened"], [`data.status == "open"`]);

    expect(countChoiceRewrites(draft, "field_status", 0, "open", "opened")).toBe(0);
    expect(rewriteChoiceComparisons(draft, "field_status", 0, "open", "opened")).toBe(0);
    expect(guards(draft)).toEqual([`data.status == "open"`]);
  });

  it("moves nothing while another field carries the key", () => {
    const draft = draftOf(["open"], [`data.status == "open"`], [{ id: "field_other", key: "status", label: { en: "Other" }, type: "string" }]);

    expect(rewriteChoiceComparisons(draft, "field_status", 0, "open", "opened")).toBe(0);
    expect(guards(draft)).toEqual([`data.status == "open"`]);
  });

  it("moves nothing for a field with no key or an empty value", () => {
    const draft = draftOf(["open"], [`data.status == "open"`]);
    (draft.fields as { key?: string }[])[0]!.key = "";

    expect(rewriteChoiceComparisons(draft, "field_status", 0, "open", "opened")).toBe(0);
    expect(rewriteChoiceComparisons(draftOf(["open"], [`data.status == "open"`]), "field_status", 0, "", "x")).toBe(0);
  });
});

describe("orphanedValues", () => {
  it("counts each value no choice stores once per expression", () => {
    const draft = draftOf(["open"], [`data.status == "held"`, `data.status == "held" || data.status == "held"`, `data.status == "open"`, `data.status != "gone"`]);

    expect([...orphanedValues(draft, "field_status")]).toEqual([
      ["held", 2],
      ["gone", 1],
    ]);
  });

  it("reads nothing for a field without choices or with a data source, and never the empty string", () => {
    expect(orphanedValues(draftOf([], [`data.status == "held"`]), "field_status").size).toBe(0);
    const bound = draftOf(["open"], [`data.status == "held"`]);
    (bound.fields as { dataSource?: string }[])[0]!.dataSource = "ds_a";
    expect(orphanedValues(bound, "field_status").size).toBe(0);
    expect(orphanedValues(draftOf(["open"], [`data.status == ""`]), "field_status").size).toBe(0);
  });
});

describe("orphanedValuesByField", () => {
  it("answers the per-field map orphanedValues gives, for every field in one call", () => {
    const other = { id: "field_kind", key: "kind", label: { en: "Kind" }, type: "string", options: [{ value: "a", label: { en: "a" } }] };
    const draft = draftOf(["open"], [`data.status == "held" && data.kind == "b"`, `data.status == "held"`, `data.kind == "a"`], [other]);
    const all = orphanedValuesByField(draft);
    expect([...all.keys()]).toEqual(["field_status", "field_kind"]);
    expect(all.get("field_status")).toEqual(orphanedValues(draft, "field_status"));
    expect(all.get("field_kind")).toEqual(orphanedValues(draft, "field_kind"));
    expect([...all.get("field_status")!]).toEqual([["held", 2]]);
  });

  it("holds no entry for a field without choices, with a data source, or with a stored value", () => {
    expect(orphanedValuesByField(draftOf([], [`data.status == "held"`])).size).toBe(0);
    const bound = draftOf(["open"], [`data.status == "held"`]);
    (bound.fields as { dataSource?: string }[])[0]!.dataSource = "ds_a";
    expect(orphanedValuesByField(bound).size).toBe(0);
    expect(orphanedValuesByField(draftOf(["open"], [`data.status == "open"`, `data.status == ""`])).size).toBe(0);
  });
});

describe("choiceComparisons on the child.data root", () => {
  const values = (src: string, root: "data" | "child.data" = "child.data") =>
    choiceComparisons(src, "status", root).map((c) => c.value);

  it("reads the four shapes on child.data.<key>", () => {
    expect(values(`child.data.status == "a"`)).toEqual(["a"]);
    expect(values(`"b" != child.data.status`)).toEqual(["b"]);
    expect(values(`child.data.status in ["c", "d"]`)).toEqual(["c", "d"]);
    expect(values(`"e" in child.data.status`)).toEqual(["e"]);
  });

  it("is ignored by the data root", () => {
    expect(values(`child.data.status == "a"`, "data")).toEqual([]);
    expect(choiceComparisons(`child.data.status == "a"`, "status")).toEqual([]);
  });

  it("leaves a data comparison out of the child.data root", () => {
    expect(values(`data.status == "a"`)).toEqual([]);
  });
});
