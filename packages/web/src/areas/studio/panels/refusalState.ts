import type { DraftTextIssue } from "./draftJsonLogic";

/** The issues of the last check and the text they came from. */
export interface Refusal {
  issues: DraftTextIssue[];
  text: string;
  /** Refused Applies so far. 0 for issues that stood on open; each refusal adds one, so a repeated refusal announces again. */
  count: number;
}

/** Issues that stand before any Apply, such as a stored body's. Count 0. */
export function openRefusal(issues: DraftTextIssue[], text: string): Refusal {
  return { issues, text, count: 0 };
}

/** The state after an Apply refused `text` with `issues`. The count rises by one. A passing Apply sets the state to null. */
export function refuse(prev: Refusal | null, issues: DraftTextIssue[], text: string): Refusal {
  return { issues, text, count: (prev?.count ?? 0) + 1 };
}

/** Whether `text` differs from the text the shown issues came from. */
export function refusalStale(refusal: Refusal, text: string): boolean {
  return text !== refusal.text;
}
