import { canonicalize } from "workflow-engine/schema/canonical-json";
import { checkDraftShape } from "workflow-engine/schema/draft-shape";
import type { Draft } from "./types.js";

/**
 * The unsaved work of one draft, kept in the tab when a request answers 401 or a
 * browser Back leaves a save that failed (`studio-app`: "A session that ends with
 * unsaved changes keeps the draft").
 * The revision is the one the work was built on, so a restore saved against a
 * moved draft answers 409.
 */
export interface DraftStash {
  body: Draft;
  layout: Record<string, unknown>;
  revision: number;
}

/** What `readRestorable` answers. `malformed` is set only when the copy's body
 * fails the draft shape check, and the studio then offers its discard alone. */
export interface RestorableStash extends DraftStash {
  malformed?: true;
}

/** The three `Storage` methods this module calls. `undefined` stands for a
 * tab with no usable storage, and every function then does nothing. */
export type StashStorage = Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined;

/** The tab's `sessionStorage`, or `undefined` where it is missing or its
 * access throws (blocked site data). */
export function tabStorage(): StashStorage {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}

/** Both ids are encoded, so no actor id and process id pair can produce the
 * key of another pair. */
function stashKey(actorId: string, processId: string): string {
  return `studio.draftStash:${encodeURIComponent(actorId)}:${encodeURIComponent(processId)}`;
}

/** Writes the stash. A refused write (quota, blocked storage) is dropped: the
 * logout that follows must run either way. */
export function stashDraft(storage: StashStorage, actorId: string, processId: string, stash: DraftStash): void {
  try {
    storage?.setItem(stashKey(actorId, processId), JSON.stringify(stash));
  } catch {
    // The write is lost; the caller's logout proceeds as it would without it.
  }
}

export function clearStash(storage: StashStorage, actorId: string, processId: string): void {
  try {
    storage?.removeItem(stashKey(actorId, processId));
  } catch {
    // The removal is lost. Where `getItem` throws too, `readRestorable` returns nothing.
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseStash(raw: string): DraftStash | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (
    !isObject(parsed) ||
    !isObject(parsed.body) ||
    !isObject(parsed.layout) ||
    typeof parsed.revision !== "number" ||
    !Number.isFinite(parsed.revision)
  ) {
    return undefined;
  }
  return { body: parsed.body as Draft, layout: parsed.layout, revision: parsed.revision };
}

/**
 * Advances a kept copy's stored revision while preserving its body and layout.
 * Used when the repair screen saves a repaired draft outside `ProcessSurface`,
 * so a kept copy still waiting for the author does not hit a false conflict.
 * Does nothing when no valid copy exists or storage throws.
 */
export function followStashRevision(storage: StashStorage, actorId: string, processId: string, revision: number): void {
  let raw: string | null;
  try {
    raw = storage?.getItem(stashKey(actorId, processId)) ?? null;
  } catch {
    return;
  }
  if (raw === null) return;
  const stash = parseStash(raw);
  if (stash === undefined) return;
  stashDraft(storage, actorId, processId, { ...stash, revision });
}

/**
 * The stash for this actor and process, when it differs from the loaded
 * record. A value that does not parse as a stash, or one whose body and layout
 * equal the loaded record under `canonicalize`, is cleared and reads as
 * nothing. `canonicalize` sorts keys, so a layout in another key order still
 * reads as equal. A body that fails `checkDraftShape` still answers, with
 * `malformed` set, so the notice can offer its discard.
 */
export function readRestorable(
  storage: StashStorage,
  actorId: string,
  processId: string,
  loaded: { body: unknown; layout: Record<string, unknown> },
): RestorableStash | undefined {
  let raw: string | null;
  try {
    raw = storage?.getItem(stashKey(actorId, processId)) ?? null;
  } catch {
    return undefined;
  }
  if (raw === null) return undefined;

  const stash = parseStash(raw);
  if (stash === undefined) {
    clearStash(storage, actorId, processId);
    return undefined;
  }

  if (canonicalize(stash.body) === canonicalize(loaded.body) && canonicalize(stash.layout) === canonicalize(loaded.layout)) {
    clearStash(storage, actorId, processId);
    return undefined;
  }
  return checkDraftShape(stash.body).length > 0 ? { ...stash, malformed: true } : stash;
}
