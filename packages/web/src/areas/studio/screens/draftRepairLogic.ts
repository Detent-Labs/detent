import { checkDraftShape, type DraftShapeIssue } from "workflow-engine/schema/draft-shape";
import { t } from "../catalog.js";
import type { DraftRecord } from "../api/types.js";
import type { FetchedDraftRecord } from "../panels/DraftToolbar.js";
import type { SaveDraftInput } from "../api/client.js";
import { describeCaughtError } from "../errors.js";
import { StudioClientError } from "../api/client.js";
import { parseDraftText } from "../panels/draftJsonLogic.js";

/** The issues of a stored body, empty when it passes. */
export function storedBodyIssues(body: unknown): DraftShapeIssue[] {
  return checkDraftShape(body);
}

/**
 * The record the repair screen opens over. The fetched record wins. A save point
 * restore answer carries no permission flags, so `canPublish` falls to the value the
 * process surface held and `canPlanMigration` to the last load's.
 */
export function malformedRecord(loaded: DraftRecord, surfaceCanPublish: boolean, fetched: FetchedDraftRecord): DraftRecord {
  return { ...loaded, canPublish: surfaceCanPublish, ...fetched };
}

/** The text the repair input starts with: the stored body, pretty-printed. */
export function repairText(body: unknown): string {
  return JSON.stringify(body, null, 2) ?? "";
}

/** "1 issue remains" or "3 issues remain", for the alert region. */
export function issueCountSentence(count: number): string {
  return count === 1 ? t("draftRepair.countOne") : t("draftRepair.countMany").replace("{count}", () => String(count));
}

/** The process name the discard dialog prints: the base-locale label when it is a string, else the untitled fallback. */
export function repairProcessLabel(body: unknown): string {
  const draft = (typeof body === "object" && body !== null ? body : {}) as { label?: unknown; baseLocale?: unknown };
  const locale = typeof draft.baseLocale === "string" ? draft.baseLocale : "en";
  const label = typeof draft.label === "object" && draft.label !== null ? (draft.label as Record<string, unknown>)[locale] : undefined;
  return typeof label === "string" && label !== "" ? label : t("headerBar.unnamedProcess");
}

export type ApplyPlan = { kind: "refuse"; issues: DraftShapeIssue[] } | { kind: "save"; input: SaveDraftInput };

/** What Apply does with `text`: refuse with the issues that stand, or save with the stored revision and layout. An empty text never saves. */
export function planApply(text: string, record: DraftRecord): ApplyPlan {
  if (text.trim() === "") return { kind: "refuse", issues: [{ path: "", segments: [], kind: "root", message: t("draftRepair.emptyText") }] };
  const parsed = parseDraftText(text);
  if ("error" in parsed) return { kind: "refuse", issues: parsed.issues };
  return { kind: "save", input: { body: parsed.draft, layout: record.layout, revision: record.revision } };
}

export type ApplyOutcome = { kind: "loaded"; record: DraftRecord } | { kind: "conflict" };

/** `saveDraft` answers a bare draft, or undefined on a 409. The draft merges over the record, which keeps the permission flags. */
export function applyOutcome(record: DraftRecord, answer: Omit<DraftRecord, "canPublish" | "canPlanMigration"> | undefined): ApplyOutcome {
  return answer === undefined ? { kind: "conflict" } : { kind: "loaded", record: { ...record, ...answer } };
}

export type ApplyResult = { kind: "refused"; issues: DraftShapeIssue[] } | ApplyOutcome | { kind: "failed"; error: unknown };

/** Apply end to end: plan, save when the text passes, map the answer. A refused text sends nothing. `save` is `saveDraft` bound to the token. */
export async function runApply(
  text: string,
  record: DraftRecord,
  save: (processId: string, input: SaveDraftInput) => Promise<Omit<DraftRecord, "canPublish" | "canPlanMigration"> | undefined>,
  onSending: () => void,
): Promise<ApplyResult> {
  const plan = planApply(text, record);
  if (plan.kind === "refuse") return { kind: "refused", issues: plan.issues };
  onSending();
  try {
    return applyOutcome(record, await save(record.processId, plan.input));
  } catch (error) {
    return { kind: "failed", error };
  }
}

/** A confirmed discard: delete the draft, then the kept copy. A refused delete keeps the copy. */
export async function runDiscard(
  record: DraftRecord,
  remove: (processId: string) => Promise<void>,
  clear: () => void,
): Promise<{ ok: true } | { ok: false; error: unknown }> {
  try {
    await remove(record.processId);
  } catch (error) {
    return { ok: false, error };
  }
  clear();
  return { ok: true };
}

/** The sentence under the controls for a refused save or discard. A 400 prints the server's own message. */
export function failureText(error: unknown): string {
  if (error instanceof StudioClientError && error.error.type === "request-shape" && error.error.message !== "") return error.error.message;
  return describeCaughtError(error);
}
