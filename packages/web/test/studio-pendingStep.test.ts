import { readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";
import { pendingInputAction, pendingLabelKey, pendingName, settleOnBlur } from "../src/areas/studio/draft/pendingStep.js";
import { settlePendingOnUnmount } from "../src/areas/studio/panels/shared/usePendingInput.js";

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

// The package has no DOM event harness (`renderToStaticMarkup` only), so the
// Enter, Esc and blur machinery shared by both tabs is tested as the pure
// function `usePendingInput` calls.
describe("pendingInputAction", () => {
  const key = (k: string) => ({ type: "key", key: k }) as const;
  const blur = (windowFocused: boolean) => ({ type: "blur", windowFocused }) as const;

  it("commits a trimmed name on Enter", () => {
    expect(pendingInputAction(key("Enter"), " Review ", false)).toEqual({ do: "commit", name: "Review", by: "enter" });
  });

  it("lets an input method's Enter pick its candidate, committing nothing", () => {
    expect(pendingInputAction({ type: "key", key: "Enter", composing: true }, "审批", false)).toEqual({ do: "none" });
    expect(pendingInputAction({ type: "key", key: "Enter", composing: false }, "审批", false)).toEqual({ do: "commit", name: "审批", by: "enter" });
  });

  it("cancels a blank input on Enter and returns focus, as Esc does", () => {
    expect(pendingInputAction(key("Enter"), "  ", false)).toEqual({ do: "cancel", escape: true });
  });

  it("cancels on Esc and returns focus, typed or not", () => {
    expect(pendingInputAction(key("Escape"), "Review", false)).toEqual({ do: "cancel", escape: true });
  });

  it("ignores other keys", () => {
    expect(pendingInputAction(key("a"), "Review", false)).toEqual({ do: "none" });
  });

  it("commits a typed name on a blur, and cancels a blank one without moving focus", () => {
    expect(pendingInputAction(blur(true), "Review", false)).toEqual({ do: "commit", name: "Review", by: "blur" });
    expect(pendingInputAction(blur(true), "", false)).toEqual({ do: "cancel", escape: false });
  });

  it("waits on a blur while the window has no focus", () => {
    expect(pendingInputAction(blur(false), "Review", false)).toEqual({ do: "none" });
  });

  it("answers none to everything once settled", () => {
    expect(pendingInputAction(key("Enter"), "Review", true)).toEqual({ do: "none" });
    expect(pendingInputAction(key("Escape"), "Review", true)).toEqual({ do: "none" });
    expect(pendingInputAction(blur(true), "Review", true)).toEqual({ do: "none" });
  });
});

describe("usePendingInput unmount commit (FIRSTSTEP-2)", () => {
  it("commits non-empty typed text on unmount and marks settled", () => {
    const settled = { current: false };
    const commits: Array<[string, "enter" | "blur"]> = [];

    settlePendingOnUnmount("  Review  ", settled, (name, by) => commits.push([name, by]));
    expect(commits).toEqual([["Review", "blur"]]);
    expect(settled.current).toBe(true);

    // A second call after settling does nothing.
    settlePendingOnUnmount("  Review  ", settled, (name, by) => commits.push([name, by]));
    expect(commits).toEqual([["Review", "blur"]]);
  });

  it("does nothing on unmount when text is empty or whitespace", () => {
    for (const blank of ["", "   "]) {
      const settled = { current: false };
      const commits: Array<[string, "enter" | "blur"]> = [];

      settlePendingOnUnmount(blank, settled, (name, by) => commits.push([name, by]));
      expect(commits).toEqual([]);
      expect(settled.current).toBe(false);
    }
  });

  it("does nothing on unmount when already settled by Enter, Esc, or blur", () => {
    for (const event of [
      { type: "key", key: "Enter" } as const,
      { type: "key", key: "Escape" } as const,
      { type: "blur", windowFocused: true } as const,
    ]) {
      const settled = { current: false };
      const prior = pendingInputAction(event, "Review", settled.current);
      expect(prior.do).not.toBe("none");
      settled.current = true;

      const commits: Array<[string, "enter" | "blur"]> = [];
      settlePendingOnUnmount("Review", settled, (name, by) => commits.push([name, by]));
      expect(commits).toEqual([]);
    }
  });

  it("tracks textRef and onCommitRef and invokes unmount cleanup in usePendingInput", () => {
    const source = readFileSync(
      new URL("../src/areas/studio/panels/shared/usePendingInput.ts", import.meta.url),
      "utf8",
    );

    expect(source).toContain("const textRef = useRef(text);");
    expect(source).toContain("textRef.current = text;");
    expect(source).toContain("const onCommitRef = useRef(onCommit);");
    expect(source).toContain("onCommitRef.current = onCommit;");
    expect(source).toMatch(
      /useEffect\(\s*\(\)\s*=>\s*\(\)\s*=>\s*\{\s*settlePendingOnUnmount\(textRef\.current,\s*settled,\s*onCommitRef\.current\);\s*\},\s*\[\],?\s*\)/,
    );
  });
});
