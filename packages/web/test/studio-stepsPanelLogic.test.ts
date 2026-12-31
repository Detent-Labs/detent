import { describe, expect, it } from "bun:test";
import { nextCollaborationOverride } from "../src/areas/studio/panels/stepsPanelLogic.js";
import { nextStepKey } from "../src/areas/studio/draft/deriveKey.js";
import { mergeLocalizedTextEntry } from "../src/areas/studio/draft/localized-text.js";

describe("nextStepKey", () => {
  it("derives a new step's key (key '') from its label", () => {
    const label = mergeLocalizedTextEntry(undefined, "en", "Manager review");

    expect(nextStepKey("", undefined, label, "en", new Set())).toBe("manager_review");
  });

  it("dedupes against sibling keys: two steps with the same label get X and X_2", () => {
    const label = mergeLocalizedTextEntry(undefined, "en", "Manager review");

    const first = nextStepKey("", undefined, label, "en", new Set());
    const second = nextStepKey("", undefined, label, "en", new Set([first!]));

    expect(first).toBe("manager_review");
    expect(second).toBe("manager_review_2");
  });

  it("leaves a hand-edited key untouched on a later label edit", () => {
    const priorLabel = mergeLocalizedTextEntry(undefined, "en", "Manager review");
    const newLabel = mergeLocalizedTextEntry(priorLabel, "en", "Manager review v2");

    expect(nextStepKey("mgr", priorLabel, newLabel, "en", new Set())).toBeUndefined();
  });

  it("stays empty while the content locale being typed into differs from the base locale", () => {
    // The base-locale entry never changes here: seedLocalizedText seeds under
    // the current (non-base) content locale, so both prior and new label
    // resolve to an empty base-locale string.
    const priorLabel = mergeLocalizedTextEntry(undefined, "de", "");
    const newLabel = mergeLocalizedTextEntry(priorLabel, "de", "Managerprüfung");

    expect(nextStepKey("", priorLabel, newLabel, "en", new Set())).toBe("");
  });

  it("editing a non-base-locale translation leaves an already-derived key unchanged", () => {
    const priorLabel = mergeLocalizedTextEntry(undefined, "en", "Manager review");
    const newLabel = mergeLocalizedTextEntry(priorLabel, "de", "Managerprüfung");

    // The key already reads as the base-locale derivation; the base-locale
    // text itself did not change, so the lock check sees no change to derive.
    expect(nextStepKey("manager_review", priorLabel, newLabel, "en", new Set())).toBe("manager_review");
  });

  it("returns empty for a non-Latin base-locale label even when a sibling already holds empty", () => {
    const nonLatin = mergeLocalizedTextEntry(undefined, "en", "审批");

    expect(nextStepKey("", undefined, nonLatin, "en", new Set([""]))).toBe("");
    expect(nextStepKey("", undefined, nonLatin, "en", new Set(["", "_2"]))).toBe("");

    const priorLabel = mergeLocalizedTextEntry(undefined, "en", "Review");
    const renamed = mergeLocalizedTextEntry(priorLabel, "en", "审批");
    expect(nextStepKey("review", priorLabel, renamed, "en", new Set([""]))).toBe("");
    expect(nextStepKey("custom_key", priorLabel, renamed, "en", new Set([""]))).toBeUndefined();
  });
});

describe("nextCollaborationOverride", () => {
  it("sets a key on a step with no prior override", () => {
    expect(nextCollaborationOverride(undefined, "comments", false)).toEqual({ comments: false });
  });

  it("clearing one of two overridden keys leaves the other key intact", () => {
    const current = { comments: false, attachments: true };

    expect(nextCollaborationOverride(current, "comments", undefined)).toEqual({ attachments: true });
  });

  it("clearing the last remaining key drops the whole object, not {}", () => {
    const current = { attachments: false };

    expect(nextCollaborationOverride(current, "attachments", undefined)).toBeUndefined();
  });
});
