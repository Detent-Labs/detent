import type { CallsState } from "../../draft/callFetch";
import { bodyKey } from "../../draft/callFetch";
import { boundVersion } from "../../draft/callVersions";
import type { DraftSubprocessSpec } from "../../draft/subprocessSpec";
import { fieldsToRefs, type TargetRef } from "./useTargetProcessCatalog";

/** One input field of the called process: the id the mapping stores and the label the select prints, read in the child's base locale. */
export type ChildInputRef = TargetRef;

/**
 * `idle` when the step names no readable child yet, `loading` while a read
 * runs, `ready` once the body arrived (`fields` may still be empty), `failed`
 * when a read threw, `unmatched` when no version carries the step's
 * `contractRef`. `fields` is empty in every state but `ready`.
 */
export interface ChildInputFields {
  status: "idle" | "loading" | "ready" | "failed" | "unmatched";
  fields: ChildInputRef[];
}

const IDLE: ChildInputFields = { status: "idle", fields: [] };
const LOADING: ChildInputFields = { status: "loading", fields: [] };

/**
 * The refs a child body's `contract.inputFields` names, in the contract's
 * order. The body is read loosely, like every fetched body in the studio. A
 * body with no contract, no `inputFields` or no matching field yields none.
 * A field nested in a group resolves too.
 */
export function childInputRefs(body: unknown): ChildInputRef[] {
  if (typeof body !== "object" || body === null) return [];
  const loose = body as { baseLocale?: string; fields?: unknown; contract?: { inputFields?: unknown } };
  const ids = loose.contract?.inputFields;
  if (!Array.isArray(ids) || !Array.isArray(loose.fields)) return [];
  const byId = new Map(fieldsToRefs(loose.fields, loose.baseLocale ?? "en").map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const ref = typeof id === "string" ? byId.get(id) : undefined;
    return ref ? [ref] : [];
  });
}

/**
 * The editor's input-field state for a call, read from the provider's `calls`.
 * No spec, no process, or a pinned binding with no `pinnedVersion` reads
 * `idle`. A pinned binding reads its `pinnedVersion` body. A
 * `latest-at-spawn` binding reads `loading` or `failed` with its version
 * list, `unmatched` when the ready list holds no version carrying
 * `contractRef`, and the bound version's body otherwise. An absent or
 * loading body reads `loading`.
 */
export function childInputsFromCalls(spec: DraftSubprocessSpec | undefined, calls: CallsState | undefined): ChildInputFields {
  const processId = spec?.processId;
  if (!spec || !processId) return IDLE;
  let version: number | undefined;
  if (spec.versionBinding === "pinned") {
    version = spec.pinnedVersion;
  } else if (spec.versionBinding === "latest-at-spawn") {
    const list = calls?.versions[processId];
    if (list?.status === "failed") return { status: "failed", fields: [] };
    if (list?.status !== "ready") return LOADING;
    version = boundVersion(spec, list.versions);
    if (version === undefined) return { status: "unmatched", fields: [] };
  }
  if (version === undefined) return IDLE;
  const body = calls?.bodies[bodyKey(processId, version)];
  if (body?.status === "failed") return { status: "failed", fields: [] };
  if (body?.status !== "ready") return LOADING;
  return { status: "ready", fields: childInputRefs(body.body) };
}
