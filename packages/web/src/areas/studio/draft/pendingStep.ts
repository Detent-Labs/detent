import type { Point } from "../canvas/geometry.js";
import type { PathDockingEnds } from "../canvas/layout.js";
import type { StepKind } from "./createStep.js";

/** Where focus returns when a pending step cancels. */
export type PendingReturn = { kind: "element"; id: string } | { kind: "canvas" };

/** A step the author is still naming. It stands outside the draft until a name
 * commits, so no unnamed step reaches autosave, the checks or the banner. */
export type PendingStep =
  | { origin: "rail"; kind: StepKind }
  | { origin: "bar"; kind: StepKind; at: Point; split?: { sourceStepId: string; pathId: string }; returnFocus: PendingReturn }
  | { origin: "connect"; at: Point; sourceStepId: string; ends?: PathDockingEnds }
  | { origin: "menu"; at: Point; sourceStepId: string };

/** The trimmed name, or undefined for an empty or blank input. */
export function pendingName(text: string): string | undefined {
  const name = text.trim();
  return name === "" ? undefined : name;
}

/** The pending step's input label key, by kind. */
export function pendingLabelKey(kind: StepKind): "pendingStep.task" | "pendingStep.subprocess" | "pendingStep.end" {
  if (kind === "subprocess") return "pendingStep.subprocess";
  if (kind === "end") return "pendingStep.end";
  return "pendingStep.task";
}

/** What a blur does: commit a typed name, cancel an empty one, or wait while
 * the window has no focus. */
export function settleOnBlur(text: string, windowFocused: boolean): "commit" | "cancel" | "wait" {
  if (!windowFocused) return "wait";
  return pendingName(text) === undefined ? "cancel" : "commit";
}

/** What a pending input does with one event. `commit` carries the trimmed
 * name; `cancel` carries whether focus returns to the opening control
 * (`escape`). A settled input answers `none` to everything, so one gesture
 * settles once even when unmounting fires a blur of its own. */
export type PendingInputAction =
  | { do: "none" }
  | { do: "commit"; name: string; by: "enter" | "blur" }
  | { do: "cancel"; escape: boolean };

/** `composing` is true while an input method composes text: its Enter picks a
 * candidate and must not commit the name. */
export type PendingInputEvent = { type: "key"; key: string; composing?: boolean } | { type: "blur"; windowFocused: boolean };

/** The one rule both tabs' pending inputs share (D1, D3): Enter commits a
 * typed name and cancels a blank one, Esc cancels, a blur follows
 * `settleOnBlur`. */
export function pendingInputAction(event: PendingInputEvent, text: string, settled: boolean): PendingInputAction {
  if (settled) return { do: "none" };
  const name = pendingName(text);
  if (event.type === "key") {
    if (event.composing === true) return { do: "none" };
    if (event.key === "Escape") return { do: "cancel", escape: true };
    if (event.key !== "Enter") return { do: "none" };
    return name === undefined ? { do: "cancel", escape: true } : { do: "commit", name, by: "enter" };
  }
  const verdict = settleOnBlur(text, event.windowFocused);
  if (verdict === "wait") return { do: "none" };
  return verdict === "commit" && name !== undefined ? { do: "commit", name, by: "blur" } : { do: "cancel", escape: false };
}
