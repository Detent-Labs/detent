/**
 * The `drafts` table: one mutable, pre-publish draft per process. The stored
 * body is the authored (uncompiled) shape and is never parsed against
 * `processBody`. A save checks its envelope and the draft shape (container and
 * string-leaf types), never the authoring-time invariants a draft under
 * construction routinely violates. Saving is
 * revision-checked optimistic concurrency, the same pattern `transitionSeq`
 * establishes: a conditional `UPDATE` with a caller-supplied expected value,
 * zero affected rows reported as a conflict, never merged.
 */
import type { SQL } from "bun";
import { sql, withTransaction } from "./store.js";
import type { ProcessId } from "../schema/definition.js";
import { RequestShapeError } from "../errors.js";
import { checkDraftShape } from "../schema/draft-shape.js";

export type Draft = {
  processId: ProcessId;
  body: unknown;
  layout: Record<string, unknown>;
  revision: number;
  baseVersion: number | null;
  updatedBy: string;
  updatedAt: string;
};

export type DraftSummary = {
  processId: ProcessId;
  revision: number;
  baseVersion: number | null;
  updatedBy: string;
  updatedAt: string;
  /** The body's `key` when it is a string, else `null`. */
  key: string | null;
  /** The body's `label` when it is a JSON object, reduced to its string-valued entries, else `null`. */
  label: Record<string, string> | null;
  /** The body's `baseLocale` when it is a string, else `null`. */
  baseLocale: string | null;
};

export type SaveDraftInput = {
  body: unknown;
  layout: unknown;
  revision: number;
  updatedBy: string;
  /**
   * The published version this draft is identical to as of this save — the
   * studio sends it when seeding a draft from a published version. Omitted
   * leaves the stored `base_version` alone, so an ordinary editing save does
   * not clear what a seed or a publish stamped.
   */
  baseVersion?: number;
};

/** A save's expected `revision` no longer matches the stored one, or a create lost the primary-key race. Distinct from `runtime/api.ts::ConcurrencyConflict`, which means an instance `transitionSeq` mismatch to every existing client. */
export class DraftConflictError extends Error {
  constructor(processId: string) {
    super(`draft conflict: '${processId}' is not at the expected revision`);
    this.name = "DraftConflictError";
  }
}

type DraftRow = {
  process_id: string;
  body: unknown;
  layout: unknown;
  revision: number;
  base_version: number | null;
  updated_by: string;
  updated_at: string | Date;
};

/** jsonb columns arrive already parsed under Bun.sql; the string guard is portability only. */
export function parseJsonb(raw: unknown): unknown {
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}

function toDraft(row: DraftRow): Draft {
  return {
    processId: row.process_id as ProcessId,
    body: parseJsonb(row.body),
    layout: parseJsonb(row.layout) as Record<string, unknown>,
    revision: row.revision,
    baseVersion: row.base_version,
    updatedBy: row.updated_by,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

/** A JSON object, excluding arrays, `null`, and scalars. */
function isJsonObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

type DraftSummaryRow = Omit<DraftRow, "body" | "layout"> & {
  body_key: unknown;
  body_label: unknown;
  body_base_locale: unknown;
};

/** The body is stored as authored, so each name field may hold any JSON type. */
function toDraftSummary(row: DraftSummaryRow): DraftSummary {
  const label = row.body_label;
  return {
    processId: row.process_id as ProcessId,
    revision: row.revision,
    baseVersion: row.base_version,
    updatedBy: row.updated_by,
    updatedAt: new Date(row.updated_at).toISOString(),
    key: typeof row.body_key === "string" ? row.body_key : null,
    label: isJsonObject(label)
      ? Object.fromEntries(Object.entries(label).filter((e): e is [string, string] => typeof e[1] === "string"))
      : null,
    baseLocale: typeof row.body_base_locale === "string" ? row.body_base_locale : null,
  };
}

// Sized to the largest plausible legitimate draft (a few megabytes of body and
// layout together). The HTTP server now declares its own maxRequestBodySize
// (src/http/server.ts), which covers a draft save arriving over HTTP — but
// drafts.ts is a module boundary in its own right, so this bound exists to
// hold for a caller that does not arrive over HTTP too.
// Exported for templates.ts: a template seeds a draft, so one bound covers both
// and a body cannot be legal as one and oversized as the other. Also read by
// instance-drafts.ts, so the two draft tables share one bound.
export const MAX_DRAFT_ENVELOPE_BYTES = 8 * 1024 * 1024; // 8 MiB

/**
 * The half of the envelope check a template shares: both object guards and
 * the size bound. `kind` carries the noun ("draft" or "template") into every
 * thrown message, so each stays the string it is today. Exported for
 * `templates.ts`, which has neither a `revision` nor a `baseVersion` to check
 * beyond this shared half.
 */
export function checkJsonEnvelope(kind: string, body: unknown, layout: unknown): void {
  if (!isJsonObject(body)) {
    throw new RequestShapeError(`${kind} body must be a JSON object`);
  }
  if (!isJsonObject(layout)) {
    throw new RequestShapeError(`${kind} layout must be a JSON object`);
  }
  const size = Buffer.byteLength(JSON.stringify(body), "utf8") + Buffer.byteLength(JSON.stringify(layout), "utf8");
  if (size > MAX_DRAFT_ENVELOPE_BYTES) {
    throw new RequestShapeError(`${kind} envelope exceeds the ${MAX_DRAFT_ENVELOPE_BYTES}-byte bound`);
  }
}

const MAX_NAMED_SHAPE_ISSUES = 10;

function checkEnvelope(input: SaveDraftInput): void {
  checkJsonEnvelope("draft", input.body, input.layout);
  const issues = checkDraftShape(input.body);
  if (issues.length > 0) {
    const named = issues
      .slice(0, MAX_NAMED_SHAPE_ISSUES)
      .map((i) => (i.path === "" ? i.message : `${i.path} ${i.message}`))
      .join("; ");
    const rest = issues.length - MAX_NAMED_SHAPE_ISSUES;
    throw new RequestShapeError(
      `draft body has a malformed shape: ${named}${rest > 0 ? `; and ${rest} more` : ""}`,
    );
  }
  if (typeof input.revision !== "number" || !Number.isInteger(input.revision) || input.revision < 0) {
    throw new RequestShapeError("draft revision must be a non-negative integer");
  }
  if (
    input.baseVersion !== undefined &&
    (typeof input.baseVersion !== "number" || !Number.isInteger(input.baseVersion) || input.baseVersion < 1)
  ) {
    throw new RequestShapeError("draft baseVersion must be a positive integer");
  }
}

/**
 * `base_version` is the one part of the envelope that is a reference rather
 * than opaque client state: the studio's Versions screen dereferences it to
 * diff a draft against the version it came from. An unresolvable value would
 * offer a comparison that fails at the point of use, so it is checked on the
 * write path — where this project puts validation that can tighten. The body
 * is not compiled here.
 */
async function checkBaseVersionResolves(processId: ProcessId, baseVersion: number, db: SQL): Promise<void> {
  const rows = (await db`
    SELECT 1 FROM definitions WHERE process_id = ${processId} AND version = ${baseVersion} LIMIT 1
  `) as unknown[];
  if (rows.length === 0) {
    throw new RequestShapeError(`draft baseVersion ${baseVersion} is not a published version of '${processId}'`);
  }
}

export async function getDraft(processId: ProcessId, db: SQL = sql): Promise<Draft | undefined> {
  const rows = (await db`
    SELECT process_id, body, layout, revision, base_version, updated_by, updated_at
    FROM drafts WHERE process_id = ${processId}
  ` as unknown) as DraftRow[];
  return rows[0] ? toDraft(rows[0]) : undefined;
}

/**
 * Adds `principal` to the new process's Developer list, in the same
 * transaction as the draft insert that creates the process
 * (process-access-roles, "Process creation writes the creator onto the
 * Developer list"). Ungated, unlike `addAccessPrincipal`: the actor creating
 * a fresh process cannot pass a write-access check against a Developer list
 * that does not exist yet, so this follows `appendInstancePrincipals`'s style
 * — a direct, idempotent append against the transaction handle already in
 * hand, rather than the gated function.
 */
export async function appendCreatorAsDeveloper(tx: SQL, processId: ProcessId, principal: string): Promise<void> {
  await tx`
    INSERT INTO process_access_roles (process_id, kind, principal) VALUES (${processId}, 'developer', ${principal})
    ON CONFLICT DO NOTHING
  `;
}

/**
 * True exactly when processId has no draft and no published version — the
 * spec's own definition of process creation (process-drafts: "no existing
 * draft and no published version"). Exported so a caller checking whether a
 * PUT /drafts/:processId is a genuine creation checks this identical
 * condition, not a second, driftable copy of it.
 */
export async function hasNoDraftAndNoPublishedVersion(processId: ProcessId, db: SQL = sql): Promise<boolean> {
  const drafted = (await db`SELECT 1 FROM drafts WHERE process_id = ${processId} LIMIT 1`) as unknown[];
  if (drafted.length > 0) return false;
  const published = (await db`SELECT 1 FROM definitions WHERE process_id = ${processId} LIMIT 1`) as unknown[];
  return published.length === 0;
}

/**
 * `revision === 0` with no existing row is a create (`INSERT`); everything
 * else — including `revision === 0` against an already-created row — is the
 * conditional `UPDATE`. A racing create that loses the primary-key insert
 * between the existence check and the insert is reported as the same
 * `DraftConflictError`, never silently overwritten.
 */
export async function saveDraft(processId: ProcessId, input: SaveDraftInput, db: SQL = sql): Promise<Draft> {
  checkEnvelope(input);
  const { body, layout, revision, updatedBy, baseVersion } = input;
  if (baseVersion !== undefined) await checkBaseVersionResolves(processId, baseVersion, db);
  const base = baseVersion ?? null;

  if (revision === 0) {
    const existing = (await db`SELECT 1 FROM drafts WHERE process_id = ${processId} LIMIT 1`) as unknown[];
    if (existing.length === 0) {
      return withTransaction(db, async (tx) => {
        const isCreation = await hasNoDraftAndNoPublishedVersion(processId, tx);
        const inserted = (await tx`
          INSERT INTO drafts (process_id, body, layout, revision, base_version, updated_by, updated_at)
          VALUES (${processId}, ${body}, ${layout}, 0, ${base}::integer, ${updatedBy}, now())
          ON CONFLICT (process_id) DO NOTHING
          RETURNING process_id, body, layout, revision, base_version, updated_by, updated_at
        ` as unknown) as DraftRow[];
        if (!inserted[0]) throw new DraftConflictError(processId);
        if (isCreation) await appendCreatorAsDeveloper(tx, processId, updatedBy);
        return toDraft(inserted[0]);
      });
    }
  }

  // COALESCE, not an assignment: an omitted baseVersion must leave a stamped
  // base_version standing, since every editing save omits it.
  const updated = (await db`
    UPDATE drafts SET body = ${body}, layout = ${layout}, revision = revision + 1,
      base_version = COALESCE(${base}::integer, base_version),
      updated_by = ${updatedBy}, updated_at = now()
    WHERE process_id = ${processId} AND revision = ${revision}
    RETURNING process_id, body, layout, revision, base_version, updated_by, updated_at
  ` as unknown) as DraftRow[];
  if (!updated[0]) throw new DraftConflictError(processId);
  return toDraft(updated[0]);
}

/**
 * One summary per draft, newest-saved first, carrying no body. The body's
 * `key`, `label` and `baseLocale` are read in SQL; the key names are literals,
 * since a bound key name answers `null`. Bun.sql decodes each jsonb value, so
 * `toDraftSummary` narrows them without `parseJsonb`.
 */
export async function listDrafts(db: SQL = sql): Promise<DraftSummary[]> {
  const rows = (await db`
    SELECT process_id, revision, base_version, updated_by, updated_at,
      body->'key' AS body_key, body->'label' AS body_label, body->'baseLocale' AS body_base_locale
    FROM drafts ORDER BY updated_at DESC
  ` as unknown) as DraftSummaryRow[];
  return rows.map(toDraftSummary);
}

/**
 * Reads a draft `FOR UPDATE`, so the rest of the transaction holds the row.
 * Save points create and restore under this lock; their module reads the
 * draft only through here.
 */
export async function lockDraft(processId: ProcessId, tx: SQL): Promise<Draft | undefined> {
  const rows = (await tx`
    SELECT process_id, body, layout, revision, base_version, updated_by, updated_at
    FROM drafts WHERE process_id = ${processId} FOR UPDATE
  ` as unknown) as DraftRow[];
  return rows[0] ? toDraft(rows[0]) : undefined;
}

/**
 * The write half of a save point restore: the restored body and layout at
 * `revision + 1`. `base_version` stays. The caller holds `lockDraft`'s lock and
 * has checked the revision, so no conditional is needed. Throws
 * `DraftConflictError` when the row is gone.
 */
export async function writeRestoredDraft(
  processId: ProcessId,
  input: { body: unknown; layout: unknown; updatedBy: string },
  tx: SQL,
): Promise<Draft> {
  const updated = (await tx`
    UPDATE drafts SET body = ${input.body}, layout = ${input.layout}, revision = revision + 1,
      updated_by = ${input.updatedBy}, updated_at = now()
    WHERE process_id = ${processId}
    RETURNING process_id, body, layout, revision, base_version, updated_by, updated_at
  ` as unknown) as DraftRow[];
  if (!updated[0]) throw new DraftConflictError(processId);
  return toDraft(updated[0]);
}

/**
 * Removes the row and its save points in one transaction, and touches no
 * `definitions` row. Reports whether a draft existed to remove. The draft goes
 * first: that takes its row lock, so a save point insert that held the lock
 * has committed before the points are deleted.
 */
export async function deleteDraft(processId: ProcessId, db: SQL = sql): Promise<boolean> {
  return withTransaction(db, async (tx) => {
    const rows = (await tx`DELETE FROM drafts WHERE process_id = ${processId} RETURNING process_id`) as unknown[];
    await tx`DELETE FROM draft_save_points WHERE process_id = ${processId}`;
    return rows.length > 0;
  });
}

/**
 * Stamps `base_version` after a successful publish. Not routed through
 * `saveDraft` — it touches neither `body`, `layout`, nor `revision`, so it
 * carries none of `saveDraft`'s revision-checked optimistic concurrency.
 */
export async function markDraftPublished(processId: ProcessId, version: number, db: SQL = sql): Promise<void> {
  await db`UPDATE drafts SET base_version = ${version} WHERE process_id = ${processId}`;
}
