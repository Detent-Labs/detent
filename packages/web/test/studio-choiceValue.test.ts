import { describe, expect, it } from "bun:test";
import { applyChoiceName, applyChoiceValue, nextChoiceValue } from "../src/areas/studio/draft/choiceValue.js";
import type { Draft } from "../src/areas/studio/draft/types.js";
import type { DraftField } from "../src/areas/studio/draft/fields.js";
import { collectOptionValues } from "../src/areas/studio/draft/publishedFields.js";

const none: ReadonlySet<string> = new Set();

const draftOf = (...fields: DraftField[]) => ({ fields }) as unknown as Draft;

function field(options: { value: string; label: string }[], rest: Partial<DraftField> = {}): DraftField {
  return {
    id: "field_status",
    key: "status",
    label: { en: "Status" },
    type: "string",
    options: options.map((o) => ({ value: o.value, label: { en: o.label } })),
    ...rest,
  } as DraftField;
}

describe("nextChoiceValue", () => {
  it("derives the value from the first name an empty value meets", () => {
    expect(nextChoiceValue("", { en: "" }, { en: "In review" }, "en", none)).toBe("in_review");
  });

  it("moves a value the prior name derived", () => {
    expect(nextChoiceValue("in_review", { en: "In review" }, { en: "Under review" }, "en", none)).toBe("under_review");
  });

  it("keeps a hand-set value", () => {
    expect(nextChoiceValue("rv", { en: "In review" }, { en: "Under review" }, "en", none)).toBeUndefined();
  });

  it("steps past a sibling's value", () => {
    expect(nextChoiceValue("", { en: "" }, { en: "Yes" }, "en", new Set(["yes"]))).toBe("yes_2");
  });

  it("keeps following when the value took a dedupe suffix", () => {
    expect(nextChoiceValue("yes_2", { en: "Yes" }, { en: "Maybe" }, "en", new Set(["yes"]))).toBe("maybe");
  });

  it("reads the base locale, not the edited one", () => {
    expect(nextChoiceValue("", { en: "" }, { en: "Open", de: "Offen" }, "en", none)).toBe("open");
  });

  it("holds a locked non-empty value even while it equals the prior derivation", () => {
    expect(nextChoiceValue("open", { en: "Open" }, { en: "Opened" }, "en", none, true)).toBeUndefined();
  });

  it("derives an empty value although locked", () => {
    expect(nextChoiceValue("", { en: "" }, { en: "Open" }, "en", none, true)).toBe("open");
  });
});

describe("applyChoiceName", () => {
  it("names a new choice and sets its value from the first keystroke", () => {
    const f = field([{ value: "", label: "" }]);
    applyChoiceName(draftOf(f), f, 0, { en: "I" }, "en", false);
    applyChoiceName(draftOf(f), f, 0, { en: "In review" }, "en", false);
    expect(f.options![0]).toEqual({ value: "in_review", label: { en: "In review" } });
  });

  it("renames a derived value", () => {
    const f = field([{ value: "in_review", label: "In review" }]);
    applyChoiceName(draftOf(f), f, 0, { en: "Under review" }, "en", false);
    expect(f.options![0]!.value).toBe("under_review");
  });

  it("gives two choices named Yes the values yes and yes_2", () => {
    const f = field([
      { value: "yes", label: "Yes" },
      { value: "", label: "" },
    ]);
    applyChoiceName(draftOf(f), f, 1, { en: "Yes" }, "en", false);
    expect(f.options!.map((o) => o.value)).toEqual(["yes", "yes_2"]);
  });

  it("keeps a locked choice's value and its default through a rename", () => {
    const f = field([{ value: "open", label: "Open" }], { default: "open" });
    applyChoiceName(draftOf(f), f, 0, { en: "Opened" }, "en", true);
    expect(f.options![0]).toEqual({ value: "open", label: { en: "Opened" } });
    expect(f.default).toBe("open");
  });

  it("follows a choice added after the publish while a published sibling stays", () => {
    const published = collectOptionValues({ fields: [{ id: "field_status", options: [{ value: "open" }] }] }).get("field_status")!;
    const f = field([
      { value: "open", label: "Open" },
      { value: "", label: "" },
    ]);
    const lockedAt = (i: number) => f.options![i]!.value !== "" && published.has(f.options![i]!.value!);
    applyChoiceName(draftOf(f), f, 0, { en: "Opened" }, "en", lockedAt(0));
    applyChoiceName(draftOf(f), f, 1, { en: "In review" }, "en", lockedAt(1));
    applyChoiceName(draftOf(f), f, 1, { en: "Under review" }, "en", lockedAt(1));
    expect(f.options!.map((o) => o.value)).toEqual(["open", "under_review"]);
  });

  it("carries the field's default along with a moved value", () => {
    const f = field([{ value: "in_review", label: "In review" }], { default: "in_review" });
    applyChoiceName(draftOf(f), f, 0, { en: "Under review" }, "en", false);
    expect(f.default).toBe("under_review");
  });

  it("leaves a default that names another choice", () => {
    const f = field(
      [
        { value: "open", label: "Open" },
        { value: "in_review", label: "In review" },
      ],
      { default: "open" },
    );
    applyChoiceName(draftOf(f), f, 1, { en: "Under review" }, "en", false);
    expect(f.default).toBe("open");
  });

  it("rewrites the matching member of a list default", () => {
    const f = field(
      [
        { value: "a", label: "A" },
        { value: "b", label: "B" },
      ],
      { type: "list", default: ["a", "b"] },
    );
    applyChoiceName(draftOf(f), f, 1, { en: "Bee" }, "en", false);
    expect(f.default).toEqual(["a", "bee"]);
  });

  it("leaves an expression default", () => {
    const f = field([{ value: "a", label: "A" }], { default: { lang: "cel", src: "'a'" } });
    applyChoiceName(draftOf(f), f, 0, { en: "Alpha" }, "en", false);
    expect(f.default).toEqual({ lang: "cel", src: "'a'" });
  });

  it("writes the name alone for a hand-set value", () => {
    const f = field([{ value: "rv", label: "In review" }], { default: "rv" });
    applyChoiceName(draftOf(f), f, 0, { en: "Under review" }, "en", false);
    expect(f.options![0]).toEqual({ value: "rv", label: { en: "Under review" } });
    expect(f.default).toBe("rv");
  });
});

// A hand edit of a stored value in Choices' Developer view.
describe("applyChoiceValue", () => {
  it("writes the value and carries the field's default along", () => {
    const f = field([{ value: "in_review", label: "In review" }], { default: "in_review" });
    applyChoiceValue(draftOf(f), f, 0, "reviewing");
    expect(f.options?.[0]?.value).toBe("reviewing");
    expect(f.default).toBe("reviewing");
  });

  it("rewrites the matching member of a list default", () => {
    const f = field(
      [
        { value: "a", label: "A" },
        { value: "b", label: "B" },
      ],
      { type: "list", default: ["a", "b"] } as Partial<DraftField>,
    );
    applyChoiceValue(draftOf(f), f, 1, "bee");
    expect(f.default).toEqual(["a", "bee"]);
  });

  it("leaves a default naming another choice, and an emptied value moves no default", () => {
    const f = field(
      [
        { value: "open", label: "Open" },
        { value: "closed", label: "Closed" },
      ],
      { default: "open" },
    );
    applyChoiceValue(draftOf(f), f, 1, "shut");
    expect(f.default).toBe("open");
    applyChoiceValue(draftOf(f), f, 0, "");
    expect(f.options?.[0]?.value).toBe("");
    expect(f.default).toBe("open");
  });
});

describe("a name that derives nothing", () => {
  const open = () => field([{ value: "open", label: "Open" }], { default: "open" });

  it("keeps the value and the default when the name is cleared", () => {
    const f = open();
    applyChoiceName(draftOf(f), f, 0, { en: "" }, "en", false);
    expect(f.options![0]).toEqual({ value: "open", label: { en: "" } });
    expect(f.default).toBe("open");
  });

  it("moves the value and the default once the cleared name is retyped", () => {
    const f = open();
    applyChoiceName(draftOf(f), f, 0, { en: "" }, "en", false);
    applyChoiceName(draftOf(f), f, 0, { en: "C" }, "en", false);
    applyChoiceName(draftOf(f), f, 0, { en: "Closed" }, "en", false);
    expect(f.options![0]!.value).toBe("closed");
    expect(f.default).toBe("closed");
  });

  it("treats a name such as '!' like a cleared name", () => {
    const f = open();
    applyChoiceName(draftOf(f), f, 0, { en: "!" }, "en", false);
    expect(f.options![0]).toEqual({ value: "open", label: { en: "!" } });
    expect(f.default).toBe("open");
    applyChoiceName(draftOf(f), f, 0, { en: "Closed" }, "en", false);
    expect(f.options![0]!.value).toBe("closed");
    expect(f.default).toBe("closed");
  });

  it("follows the next name for a value under a name that derives nothing", () => {
    expect(nextChoiceValue("open", { en: "" }, { en: "Closed" }, "en", none)).toBe("closed");
    expect(nextChoiceValue("open", { en: "!" }, { en: "Closed" }, "en", none)).toBe("closed");
  });

  it("never moves the value to an empty derivation", () => {
    expect(nextChoiceValue("open", { en: "Open" }, { en: "" }, "en", none)).toBeUndefined();
    expect(nextChoiceValue("", { en: "" }, { en: "!" }, "en", none)).toBeUndefined();
  });

  it("holds a locked value through clearing and retyping", () => {
    const f = open();
    applyChoiceName(draftOf(f), f, 0, { en: "" }, "en", true);
    applyChoiceName(draftOf(f), f, 0, { en: "Closed" }, "en", true);
    expect(f.options![0]!.value).toBe("open");
    expect(f.default).toBe("open");
  });
});

describe("collectOptionValues", () => {
  it("maps each field id to its choice values, groups' nested fields included", () => {
    const map = collectOptionValues({
      fields: [
        { id: "field_a", options: [{ value: "x" }, { value: "y" }] },
        { id: "field_g", type: "group", fields: [{ id: "field_b", options: [{ value: "z" }] }, { id: "field_c" }] },
      ],
    });
    expect([...map.keys()].sort()).toEqual(["field_a", "field_b"]);
    expect([...map.get("field_a")!]).toEqual(["x", "y"]);
    expect([...map.get("field_b")!]).toEqual(["z"]);
  });

  it("answers an empty map for a body with no catalog", () => {
    expect(collectOptionValues(null).size).toBe(0);
    expect(collectOptionValues({}).size).toBe(0);
  });
});

describe("comparisons with a moved value", () => {
  const cel = (src: string) => ({ lang: "cel", src });
  const withGuards = (f: DraftField, ...srcs: string[]): Draft =>
    ({
      fields: [f],
      workflow: { steps: [{ id: "step_a", paths: srcs.map((src, i) => ({ id: `p${i}`, guard: cel(src) })) }] },
    }) as unknown as Draft;
  const guardsOf = (draft: Draft) => (draft.workflow as unknown as { steps: { paths: { guard: { src: string } }[] }[] }).steps[0]!.paths.map((p) => p.guard.src);

  it("moves the guards of a derived value with a rename", () => {
    const f = field([{ value: "in_review", label: "In review" }]);
    const draft = withGuards(f, `data.status == "in_review"`);
    applyChoiceName(draft, f, 0, { en: "Under review" }, "en", false);
    expect(guardsOf(draft)).toEqual([`data.status == "under_review"`]);
  });

  it("leaves a locked choice's guards through a rename", () => {
    const f = field([{ value: "open", label: "Open" }]);
    const draft = withGuards(f, `data.status == "open"`);
    applyChoiceName(draft, f, 0, { en: "Opened" }, "en", true);
    expect(guardsOf(draft)).toEqual([`data.status == "open"`]);
  });

  it("moves the guards of a locked value on a hand commit", () => {
    const f = field([{ value: "open", label: "Open" }]);
    const draft = withGuards(f, `data.status == "open"`);
    applyChoiceValue(draft, f, 0, "opened");
    expect(f.options![0]!.value).toBe("opened");
    expect(guardsOf(draft)).toEqual([`data.status == "opened"`]);
  });

  it("steps a name that derives an orphaned value to the suffixed one", () => {
    const f = field([{ value: "", label: "" }]);
    const draft = withGuards(f, `data.status == "held"`);
    applyChoiceName(draft, f, 0, { en: "Held" }, "en", false);
    expect(f.options![0]!.value).toBe("held_2");
    expect(guardsOf(draft)).toEqual([`data.status == "held"`]);
  });

  it("leaves an orphaned guard while a name is typed through it", () => {
    const f = field([{ value: "", label: "" }]);
    const draft = withGuards(f, `data.status == "held"`);
    for (const name of ["H", "He", "Hel", "Held", "Helde", "Helder"]) applyChoiceName(draft, f, 0, { en: name }, "en", false);
    expect(f.options![0]!.value).toBe("helder");
    expect(guardsOf(draft)).toEqual([`data.status == "held"`]);
  });

  it("adopts an orphaned value on a hand commit", () => {
    const f = field([{ value: "open", label: "Open" }]);
    const draft = withGuards(f, `data.status == "held"`);
    applyChoiceValue(draft, f, 0, "held");
    expect(guardsOf(draft)).toEqual([`data.status == "held"`]);
  });
});
