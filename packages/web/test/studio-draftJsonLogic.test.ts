import { describe, expect, it } from "bun:test";
import { parseDraftText, formatDraftText } from "../src/areas/studio/panels/draftJsonLogic.js";

describe("parseDraftText", () => {
  it("treats empty or whitespace-only text as an empty draft", () => {
    expect(parseDraftText("")).toEqual({ draft: {} });
    expect(parseDraftText("   \n  ")).toEqual({ draft: {} });
  });

  it("parses and round-trips a valid draft object", () => {
    const text = formatDraftText({ key: "expense-approval", fields: [] });
    expect(parseDraftText(text)).toEqual({ draft: { key: "expense-approval", fields: [] } });
  });

  it("reports an error for malformed JSON, never throws", () => {
    const result = parseDraftText("{not json");
    expect("error" in result).toBe(true);
  });

  it("reports an error for a non-object JSON value", () => {
    expect("error" in parseDraftText("[]")).toBe(true);
    expect("error" in parseDraftText('"hello"')).toBe(true);
    expect("error" in parseDraftText("42")).toBe(true);
    expect("error" in parseDraftText("null")).toBe(true);
  });

  it("reports an error mentioning the field for a wrong-typed known field", () => {
    const result = parseDraftText('{"fields": "oops"}');
    expect("error" in result).toBe(true);
    if ("error" in result) expect(result.error).toContain("fields");
  });
});

describe("parseDraftText issues", () => {
  it("prints each path once, with one issue, for steps typed as an object", () => {
    const result = parseDraftText('{"workflow": {"steps": {}}}');
    expect(result).toEqual({
      error: "workflow.steps: must be an array if present",
      issues: [{ path: "workflow.steps", segments: ["workflow", "steps"], kind: "array", message: "must be an array if present" }],
    });
  });

  it("returns one pathless issue for text that is no JSON", () => {
    const result = parseDraftText("{not json");
    if (!("issues" in result)) throw new Error("expected an error");
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]!.path).toBe("");
    expect(result.issues[0]!.message).toBe(result.error);
  });

  it("lists every issue of a body with several", () => {
    const result = parseDraftText('{"contract": {"outcomes": [{}]}, "label": {"en": 3}}');
    if (!("issues" in result)) throw new Error("expected an error");
    expect(result.issues.map((i) => i.path)).toEqual(["label.en", "contract.outcomes[0]"]);
  });

  it("names a field's localized label holding an object once, with one issue", () => {
    const result = parseDraftText('{"fields":[{"id":"fld_a","key":"a","label":{"en":{}}}]}');
    if (!("issues" in result)) throw new Error("expected an error");
    expect(result.error.split("fields[0].label.en").length - 1).toBe(1);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]!.path).toBe("fields[0].label.en");
  });
});

describe("formatDraftText", () => {
  it("pretty-prints a draft", () => {
    expect(formatDraftText({ key: "a" })).toBe('{\n  "key": "a"\n}');
  });
});
