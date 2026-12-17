import { describe, expect, it } from "bun:test";
import { pendingLabelKey, pendingName, settleOnBlur } from "../src/areas/studio/draft/pendingStep.js";

describe("pendingName", () => {
  it("trims the typed name", () => {
    expect(pendingName("  Review ")).toBe("Review");
  });

  it("answers undefined for an empty input", () => {
    expect(pendingName("")).toBeUndefined();
  });

  it("answers undefined for spaces alone", () => {
    expect(pendingName("   ")).toBeUndefined();
  });
});

describe("pendingLabelKey", () => {
  it("answers one key per kind", () => {
    expect(pendingLabelKey("task")).toBe("pendingStep.task");
    expect(pendingLabelKey("subprocess")).toBe("pendingStep.subprocess");
    expect(pendingLabelKey("end")).toBe("pendingStep.end");
  });
});

describe("settleOnBlur", () => {
  it("commits a typed name", () => {
    expect(settleOnBlur("Review", true)).toBe("commit");
  });

  it("cancels a blank input", () => {
    expect(settleOnBlur("", true)).toBe("cancel");
    expect(settleOnBlur("   ", true)).toBe("cancel");
  });

  it("waits while the window has no focus, typed or not", () => {
    expect(settleOnBlur("Review", false)).toBe("wait");
    expect(settleOnBlur("", false)).toBe("wait");
  });
});
