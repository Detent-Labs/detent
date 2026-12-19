import { describe, expect, it } from "bun:test";
import { draftIssuePlace, draftIssueSentence, issueCountSentence, jsonViewIssuesLabel } from "../src/areas/studio/panels/draftIssues.js";
import type { DraftTextIssue, JsonTextIssue } from "../src/areas/studio/panels/draftJsonLogic.js";

const shape = (kind: "array" | "object" | "string" | "localized-text" | "unknown-field" | "root"): DraftTextIssue => ({ path: "x", segments: ["x"], kind, message: "technical" });

describe("draftIssueSentence", () => {
  it("words every kind in the author's language, never the check's message", () => {
    expect(draftIssueSentence(shape("array"))).toBe("This needs a list in square brackets: [ ].");
    expect(draftIssueSentence(shape("object"))).toBe("This needs named values in braces: { }.");
    expect(draftIssueSentence(shape("string"))).toBe("This needs text in quotes.");
    expect(draftIssueSentence(shape("localized-text"))).toBe('This needs text for each language, such as { "en": "…" }.');
    expect(draftIssueSentence(shape("unknown-field"))).toBe("A process has no setting by this name. Check the spelling.");
    expect(draftIssueSentence(shape("root"))).toBe("The definition needs to start with { and end with }.");
    expect(draftIssueSentence({ path: "", segments: [], kind: "empty", message: "x" })).toBe("Enter the definition to save.");
    expect(draftIssueSentence({ path: "", segments: [], kind: "json", message: "m", detail: "Expected '}' at $&" })).toBe("This is not valid JSON. The browser says: Expected '}' at $&");
  });
});

describe("draftIssuePlace", () => {
  it("prints line and column for a json issue with a position only", () => {
    const base: JsonTextIssue = { path: "", segments: [], kind: "json", message: "m", detail: "m" };
    expect(draftIssuePlace({ ...base, position: { offset: 14, line: 3, column: 3 } })).toBe("line 3, column 3");
    expect(draftIssuePlace(base)).toBeUndefined();
    expect(draftIssuePlace(shape("array"))).toBeUndefined();
  });
});

describe("issueCountSentence", () => {
  it("counts the issues to fix", () => {
    expect(issueCountSentence(1)).toBe("1 issue to fix");
    expect(issueCountSentence(3)).toBe("3 issues to fix");
  });
});

describe("jsonViewIssuesLabel", () => {
  it("names the JSON surface's list", () => {
    expect(jsonViewIssuesLabel()).toBe("Issues in the draft body");
  });
});
