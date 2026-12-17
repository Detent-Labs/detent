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
