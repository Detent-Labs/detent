import { describe, expect, it } from "bun:test";
import { locateInJsonText } from "../src/areas/studio/draft/locateInJsonText.js";

const pick = (text: string, segments: (string | number)[]) => {
  const r = locateInJsonText(text, segments);
  return r && text.slice(r.start, r.end);
};

describe("locateInJsonText", () => {
  const text = JSON.stringify({ workflow: { steps: {}, other: [10, { a: 1 }] } }, null, 2);

  it("selects a key's string token with its quotes", () => {
    expect(pick(text, ["workflow"])).toBe('"workflow"');
    expect(pick(text, ["workflow", "steps"])).toBe('"steps"');
  });

  it("selects an array element's first token", () => {
    expect(pick(text, ["workflow", "other", 0])).toBe("10");
    expect(pick(text, ["workflow", "other", 1])).toBe("{");
    expect(pick(text, ["workflow", "other", 1, "a"])).toBe('"a"');
  });

  it("finds a localized key that holds a dot", () => {
    const t = '{"label": {"en.GB": 3, "en": {}}}';
    expect(pick(t, ["label", "en.GB"])).toBe('"en.GB"');
  });

  it("finds an empty top-level key", () => {
    const t = '{ "": 1 }';
    expect(locateInJsonText(t, [""])).toEqual({ start: 2, end: 4 });
    expect(pick(t, [""])).toBe('""');
  });

  it("reads edited text that no longer parses", () => {
    const t = '{"workflow": {"steps": [1, 2,, ], "x": ';
    expect(() => JSON.parse(t)).toThrow();
    expect(pick(t, ["workflow", "steps"])).toBe('"steps"');
    expect(pick(t, ["workflow", "x"])).toBe('"x"');
  });

  it("falls back to the deepest part when the path is gone", () => {
    const t = '{"workflow": {"other": 1}}';
    expect(pick(t, ["workflow", "steps", 3, "guard"])).toBe('"workflow"');
    expect(pick(t, ["workflow", "other", "deeper"])).toBe('"other"');
  });

  it("returns undefined when no part is found", () => {
    expect(locateInJsonText('{"a": 1}', ["missing"])).toBeUndefined();
    expect(locateInJsonText("{not json", ["workflow"])).toBeUndefined();
    expect(locateInJsonText("", ["a"])).toBeUndefined();
    expect(locateInJsonText('{"a": 1}', [])).toBeUndefined();
  });

  it("takes the last of two equal keys", () => {
    const t = '{"a": 1, "a": {"b": 2}}';
    const r = locateInJsonText(t, ["a"])!;
    expect(r.start).toBe(t.lastIndexOf('"a"'));
    expect(pick(t, ["a", "b"])).toBe('"b"');
  });

  it("is not fooled by braces and quotes inside strings", () => {
    const t = '{"a": "}{\\"", "b": [1]}';
    expect(pick(t, ["b", 0])).toBe("1");
  });
});
