/**
 * The Versions screen's version-pair selection and JSON diff (process-version-inspection
 * spec), extracted so both are directly testable (studio-app spec's "Studio's testable
 * logic is extracted from its components").
 */
import { canonicalize } from "workflow-engine/schema/canonical-json";
import type { DraftRecord, ProcessSummary } from "../api/types.js";
import { t } from "../catalog.js";
import type { Route } from "../routing.js";
import { localizedText } from "./processListLogic.js";

export interface VersionSelection {
  a?: number;
  b?: number;
}

/** A pair is diffable once both sides are chosen and distinct — diffing a version against itself is never useful. */
export function canDiff(selection: VersionSelection): selection is { a: number; b: number } {
  return selection.a !== undefined && selection.b !== undefined && selection.a !== selection.b;
}

export type DiffKind = "added" | "removed" | "changed";
export interface DiffEntry {
  path: string;
  kind: DiffKind;
  from?: unknown;
  to?: unknown;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * A flat structural diff over two JSON-shaped values — no library, per the repo's
 * minimal-dependency convention (no JSON-diff tool exists anywhere else in the repo).
 * Objects recurse key-by-key; anything else (including arrays, compared whole) is
 * reported as one "changed" leaf rather than diffed element-by-element — a compiled
 * published body is small enough that array-level noise isn't worth a real array-diff
 * algorithm.
 *
 * Leaves compare by canonical JSON, the same rule `definitionHash` defines a body's
 * identity by: key order is not part of it, so two bodies that hash alike diff as
 * identical. Plain `JSON.stringify` disagreed with the hash whenever the two sides
 * came from different sources — a draft read back from a `jsonb` column arrives in
 * Postgres's normalized key order, a published body in `processBody.parse`'s schema
 * order, and every array of objects then read as changed.
 */
export function diffJson(a: unknown, b: unknown, path = ""): DiffEntry[] {
  if (a === b) return [];
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    const entries: DiffEntry[] = [];
    for (const key of keys) {
      const childPath = path ? `${path}.${key}` : key;
      if (!(key in a)) entries.push({ path: childPath, kind: "added", to: b[key] });
      else if (!(key in b)) entries.push({ path: childPath, kind: "removed", from: a[key] });
      else entries.push(...diffJson(a[key], b[key], childPath));
    }
    return entries;
  }
  if (canonicalize(a) === canonicalize(b)) return [];
  return [{ path: path || "(root)", kind: "changed", from: a, to: b }];
}

function stringLabelRecord(value: unknown): Record<string, string> | undefined {
  if (!isPlainObject(value)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

/**
 * Resolves the process display name for the Versions screen from the loaded
 * draft body first, falling back to the matching published summary from
 * `listProcesses`. Returns `undefined` when neither holds usable text.
 */
export function resolveVersionsProcessName(
  processId: string,
  draft: DraftRecord | undefined,
  processes: readonly ProcessSummary[],
): string | undefined {
  const summary = processes.find((p) => p.processId === processId);
  if (draft && isPlainObject(draft.body)) {
    const body = draft.body;
    const baseLocale = typeof body.baseLocale === "string" ? body.baseLocale : (summary?.baseLocale ?? "en");
    const draftName = localizedText(stringLabelRecord(body.label), baseLocale);
    if (draftName) return draftName;
  }
  if (summary) return localizedText(summary.label, summary.baseLocale);
  return undefined;
}

export interface VersionsHeaderState {
  hasDraft: boolean;
  backLabel: string;
  backRoute: Route;
  heading: string;
}

/**
 * Decides the Versions screen's back control and `<h1>` text. Without a
 * confirmed draft (including while loading), Back returns to the process list
 * instead of hitting the edit route's missing-draft error.
 */
export function describeVersionsHeader(input: {
  processId: string;
  loading: boolean;
  loadError: string | undefined;
  hasDraft: boolean;
  processName: string | undefined;
}): VersionsHeaderState {
  const backLabel = input.hasDraft ? t("versionsScreen.backToProcess") : t("versionsScreen.backToProcesses");
  const backRoute: Route = input.hasDraft
    ? { name: "edit", processId: input.processId }
    : { name: "processes" };
  const heading =
    input.loading || input.loadError !== undefined
      ? t("versionsScreen.heading")
      : t("versionsScreen.headingNamed").replace("{name}", () => input.processName || t("processList.untitled"));
  return { hasDraft: input.hasDraft, backLabel, backRoute, heading };
}
