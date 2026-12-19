import type { VersionSummary } from "../../../api/types.js";
import type { Draft } from "./types";
import type { DraftSubprocessSpec } from "./subprocessSpec";

export interface CallSite {
  stepId: string;
  processId: string;
  spec: DraftSubprocessSpec;
}

/**
 * Every subprocess step that names a process in a raw, possibly-incomplete
 * `Draft`. A shape-tolerant walk with optional chaining, like
 * `collectChainingActionSites`: a stored or hand-edited draft can lack any key.
 */
export function collectCallSites(draft: Draft): CallSite[] {
  const out: CallSite[] = [];
  for (const step of draft.workflow?.steps ?? []) {
    const spec = step.subprocess;
    if (step.id && spec?.processId) out.push({ stepId: step.id, processId: spec.processId, spec });
  }
  return out;
}

/** The newest listed version, or `undefined` for an empty list. */
export function newestOf(versions: readonly VersionSummary[]): VersionSummary | undefined {
  return versions.reduce<VersionSummary | undefined>((best, v) => (best === undefined || v.version > best.version ? v : best), undefined);
}

/**
 * The version the engine would spawn. A pinned binding names its
 * `pinnedVersion`, with no list. A `latest-at-spawn` binding names the highest
 * version whose `contractSignature` equals `contractRef`. Anything else, or no
 * match, gives `undefined`.
 */
export function boundVersion(spec: DraftSubprocessSpec | undefined, versions: readonly VersionSummary[] | undefined): number | undefined {
  if (spec?.versionBinding === "pinned") return spec.pinnedVersion;
  if (spec?.versionBinding !== "latest-at-spawn" || versions === undefined) return undefined;
  let best: number | undefined;
  for (const v of versions) {
    if (v.contractSignature !== undefined && v.contractSignature === spec.contractRef && (best === undefined || v.version > best)) best = v.version;
  }
  return best;
}

export type BindingStatus =
  | { kind: "newest"; version: number }
  | { kind: "older"; version: number; newest: number }
  | { kind: "none"; newest: number | undefined };

/**
 * How a `latest-at-spawn` binding stands against the listed versions. Any
 * other binding has no status.
 */
export function bindingStatus(spec: DraftSubprocessSpec | undefined, versions: readonly VersionSummary[]): BindingStatus | undefined {
  if (spec?.versionBinding !== "latest-at-spawn") return undefined;
  const newest = newestOf(versions)?.version;
  const bound = boundVersion(spec, versions);
  if (bound === undefined) return { kind: "none", newest };
  return bound === newest ? { kind: "newest", version: bound } : { kind: "older", version: bound, newest: newest as number };
}
