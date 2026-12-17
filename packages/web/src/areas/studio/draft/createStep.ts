import type { Step } from "workflow-engine/schema";
import type { DraftOf } from "./types";
import { mintId } from "./ids";
import type { DraftLocalizedText } from "./localized-text";
import { nextStepKey } from "../panels/stepsPanelLogic.js";

export type DraftStep = DraftOf<Step>;

/** The three kinds the canvas palette and the steps rail's three add
 * controls both create through this one function. `end` sets
 * `terminal` on an otherwise ordinary `task` step: `Step.type` stays
 * `task`/`subprocess` regardless of `terminal` (`src/schema/definition.ts`
 * comment: "terminal is a property, not a type"). */
export type StepKind = "task" | "subprocess" | "end";

/** One Draft mutation for every "add a step" entry point: the palette's
 * drag-to-place, and the steps rail's own add controls. Two call sites, one
 * function, so neither can drift in which fields it sets (design.md). */
export function newStep(kind: StepKind, label: DraftLocalizedText): DraftStep {
  const id = mintId("step");
  const base: DraftStep = { id, key: "", label, type: "task" };
  if (kind === "subprocess") return { ...base, type: "subprocess" };
  if (kind === "end") return { ...base, terminal: true };
  return base;
}

/** A step named at creation. The label stands under the content locale. The
 * key derives from the name through `nextStepKey`, deduped against
 * `siblingKeys`. While the content locale differs from the base locale the
 * name holds no base-locale text, so the key stays `""` and derives nothing. */
export function newNamedStep(
  kind: StepKind,
  name: string,
  contentLocale: string,
  baseLocale: string,
  siblingKeys: ReadonlySet<string>,
): DraftStep {
  const step = newStep(kind, { [contentLocale]: name });
  if (contentLocale !== baseLocale) return step;
  const key = nextStepKey("", { [contentLocale]: "" }, step.label, baseLocale, siblingKeys);
  return key === undefined ? step : { ...step, key };
}

/** `newNamedStep` deduped against every step the draft already holds: the one
 * place a creation gesture builds its sibling key set (design D4). */
export function namedStepFor(
  steps: readonly { key?: string | undefined }[],
  kind: StepKind,
  name: string,
  contentLocale: string,
  baseLocale: string,
): DraftStep {
  return newNamedStep(kind, name, contentLocale, baseLocale, new Set(steps.map((s) => s.key ?? "")));
}
