import { describe, expect, it, spyOn } from "bun:test";
import { parseDraftText, formatDraftText, readJsonPosition } from "../src/areas/studio/panels/draftJsonLogic.js";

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
    expect("issues" in result).toBe(true);
  });

  it("reports an error for a non-object JSON value", () => {
    expect("issues" in parseDraftText("[]")).toBe(true);
    expect("issues" in parseDraftText('"hello"')).toBe(true);
    expect("issues" in parseDraftText("42")).toBe(true);
    expect("issues" in parseDraftText("null")).toBe(true);
  });

  it("reports an error mentioning the field for a wrong-typed known field", () => {
    const result = parseDraftText('{"fields": "oops"}');
    expect("issues" in result).toBe(true);
    if ("issues" in result) expect(result.issues.map((i) => i.path)).toContain("fields");
  });
});

describe("parseDraftText issues", () => {
  it("prints each path once, with one issue, for steps typed as an object", () => {
    const result = parseDraftText('{"workflow": {"steps": {}}}');
    expect(result).toEqual({
      issues: [{ path: "workflow.steps", segments: ["workflow", "steps"], kind: "array", message: "must be an array if present" }],
    });
  });

  it("returns one pathless issue for text that is no JSON", () => {
    const result = parseDraftText("{not json");
    if (!("issues" in result)) throw new Error("expected an error");
    expect(result.issues).toHaveLength(1);
    const issue = result.issues[0]!;
    expect(issue.path).toBe("");
    expect(issue.kind).toBe("json");
    if (issue.kind !== "json") throw new Error("expected a json issue");
    expect(issue.message).toBe(issue.detail);
  });

  it("lists every issue of a body with several", () => {
    const result = parseDraftText('{"contract": {"outcomes": [{}]}, "label": {"en": 3}}');
    if (!("issues" in result)) throw new Error("expected an error");
    expect(result.issues.map((i) => i.path)).toEqual(["label.en", "contract.outcomes[0]"]);
  });

  it("names a field's localized label holding an object once, with one issue", () => {
    const result = parseDraftText('{"fields":[{"id":"fld_a","key":"a","label":{"en":{}}}]}');
    if (!("issues" in result)) throw new Error("expected an error");
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]!.path).toBe("fields[0].label.en");
  });
});

describe("formatDraftText", () => {
  it("pretty-prints a draft", () => {
    expect(formatDraftText({ key: "a" })).toBe('{\n  "key": "a"\n}');
  });
});

describe("readJsonPosition", () => {
  const text = '{\n  "a": 1,\n  nope\n}';
  // "nope" starts at offset 14: line 3, column 3.
  it("reads V8's `at position N`", () => {
    expect(readJsonPosition("Expected double-quoted property name in JSON at position 14 (line 3 column 3)", text)).toEqual({ offset: 14, line: 3, column: 3 });
    expect(readJsonPosition('Unexpected token \'n\', "{not json" is not valid JSON', "{not json")).toBeUndefined();
    expect(readJsonPosition("Expected property name or '}' in JSON at position 1", "{not json")).toEqual({ offset: 1, line: 1, column: 2 });
  });

  it("reads Firefox's `line N column M`", () => {
    expect(readJsonPosition("JSON.parse: expected double-quoted property name at line 3 column 3 of the JSON data", text)).toEqual({ offset: 14, line: 3, column: 3 });
  });

  it("returns undefined for JavaScriptCore's text, which names no place", () => {
    expect(readJsonPosition("JSON Parse error: Expected '}'", text)).toBeUndefined();
    expect(readJsonPosition("Unexpected end of JSON input", text)).toBeUndefined();
  });

  it("returns undefined for a place outside the text", () => {
    expect(readJsonPosition("Unexpected token in JSON at position 99", text)).toBeUndefined();
    expect(readJsonPosition("JSON.parse: bad at line 9 column 1 of the JSON data", text)).toBeUndefined();
  });

  it("returns undefined for a Firefox column past the end of its line", () => {
    // Line 3 is "  nope": 6 characters, so column 7 is the end and column 8 is past it.
    expect(readJsonPosition("JSON.parse: bad at line 3 column 7 of the JSON data", text)).toEqual({ offset: 18, line: 3, column: 7 });
    expect(readJsonPosition("JSON.parse: bad at line 3 column 8 of the JSON data", text)).toBeUndefined();
  });

  it("reads V8's position for text after the root value", () => {
    const trailing = "{}}";
    const message = "Unexpected non-whitespace character after JSON at position 2 (line 1 column 3)";
    expect(readJsonPosition(message, trailing)).toEqual({ offset: 2, line: 1, column: 3 });
  });

  it("ignores a place the author's own quoted text names", () => {
    const quoted = '{"x": at position 3 oops, 1}';
    const message = `Unexpected token 'a', ..."{"x": at position 3 oops"... is not valid JSON`;
    expect(readJsonPosition(message, quoted)).toBeUndefined();
    const real = `${message} in JSON at position 6`;
    expect(readJsonPosition(real, quoted)).toEqual({ offset: 6, line: 1, column: 7 });
  });

  // Bun parses with JavaScriptCore, which names no place, so each engine's text is stubbed in.
  const TEXT = '{"a": 1,\n nope}';
  const parseWithParserText = (parserText: string) => {
    const spy = spyOn(JSON, "parse").mockImplementation(() => {
      throw new SyntaxError(parserText);
    });
    try {
      return parseDraftText(TEXT);
    } finally {
      spy.mockRestore();
    }
  };

  it("stores a V8-style position on the json issue", () => {
    const detail = "Expected double-quoted property name in JSON at position 11 (line 2 column 3)";
    expect(parseWithParserText(detail)).toEqual({
      issues: [{ path: "", segments: [], kind: "json", message: detail, detail, position: { offset: 11, line: 2, column: 3 } }],
    });
  });

  it("stores a Firefox-style position on the json issue", () => {
    const detail = "JSON.parse: expected double-quoted property name at line 2 column 3 of the JSON data";
    expect(parseWithParserText(detail)).toEqual({
      issues: [{ path: "", segments: [], kind: "json", message: detail, detail, position: { offset: 11, line: 2, column: 3 } }],
    });
  });

  it("stores no position when the parser names none", () => {
    const detail = "JSON Parse error: Expected '}'";
    expect(parseWithParserText(detail)).toEqual({ issues: [{ path: "", segments: [], kind: "json", message: detail, detail }] });
  });
});
