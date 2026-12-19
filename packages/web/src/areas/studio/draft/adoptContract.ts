import { childKeyReads, rewriteReads } from "./key-readers";
import { flattenDraftFields, type DraftField } from "./fields";
import type { Draft } from "./types";

/** The part of a version's body the adoption reads: its field catalog and contract. */
export interface ContractBody {
  fields?: DraftField[];
  contract?: { outputFields?: string[] };
}

export interface AdoptionPlan {
  /** The sites whose source changes. */
  moved: number;
  /** The sites that read a value the newest version does not give back. */
  stale: number;
  /** The newest version's signature, written as `contractRef`. */
  contractRef: string;
  /** The rewritten sources, in the order `sitesOf` lists the expressions. */
  sources: string[];
}

/** The id to key map of a body's output fields. A group field and an unresolved id stay out. */
function outputKeys(body: ContractBody): Map<string, string> {
  const out = new Map<string, string>();
  const ids = new Set(body.contract?.outputFields ?? []);
  for (const f of flattenDraftFields(body.fields)) {
    if (f.type !== "group" && f.id !== undefined && f.key !== undefined && ids.has(f.id)) out.set(f.id, f.key);
  }
  return out;
}

type Expression = { src: string };

/** The step's own path guards, then its `outputMapping` values: the places `child` is in scope. */
function sitesOf(draft: Draft, stepId: string): Expression[] {
  const step = draft.workflow?.steps?.find((s) => s.id === stepId);
  if (!step) return [];
  const out: Expression[] = [];
  for (const path of step.paths ?? []) if (path.guard && typeof path.guard.src === "string") out.push(path.guard as Expression);
  for (const value of Object.values(step.subprocess?.outputMapping ?? {})) {
    if (value && typeof value.src === "string") out.push(value as Expression);
  }
  return out;
}

/**
 * What adopting the newest version does to the step `stepId`, read without a
 * write. `from` is the bound version's body, `undefined` for a binding that
 * resolves none. A caller holds the bound body before it plans, since
 * `undefined` then means the bound version resolves to nothing (design D11). `to` is the newest version's body.
 *
 * The rename map holds the key of each output field both bodies carry, where
 * the keys differ. Each site moves every mapped `child.data.<key>` read at
 * once. A comparison literal stays as written. With `from` known, a site is
 * stale when it reads the key of a `from` output field the newest version
 * lacks, even when another field took the key, or a key no output field of
 * either version holds. With `from` undefined, a site is stale when it reads a
 * key no output field of the newest version holds.
 */
export function planAdoption(draft: Draft, stepId: string, from: ContractBody | undefined, to: ContractBody, contractRef: string): AdoptionPlan {
  const fromKeys = from ? outputKeys(from) : new Map<string, string>();
  const toKeys = outputKeys(to);
  const toKeySet = new Set(toKeys.values());
  const renames = new Map<string, string>();
  for (const [id, oldKey] of fromKeys) {
    const newKey = toKeys.get(id);
    if (newKey !== undefined && newKey !== oldKey) renames.set(oldKey, newKey);
  }
  const goneKeys = new Set<string>();
  for (const [id, key] of fromKeys) if (!toKeys.has(id)) goneKeys.add(key);
  const fromKeySet = new Set(fromKeys.values());

  const sources: string[] = [];
  let moved = 0;
  let stale = 0;
  for (const { src } of sitesOf(draft, stepId)) {
    const next = rewriteReads(src, "child.data", renames);
    sources.push(next);
    if (next !== src) moved += 1;
    const reads = [...childKeyReads(src)];
    const isStale = from
      ? reads.some((k) => (fromKeySet.has(k) ? goneKeys.has(k) : !toKeySet.has(k)))
      : reads.some((k) => !toKeySet.has(k));
    if (isStale) stale += 1;
  }
  return { moved, stale, contractRef, sources };
}

/** Writes `plan` into the draft in place: each moved source and the step's `contractRef`. */
export function applyAdoption(draft: Draft, stepId: string, plan: AdoptionPlan): void {
  sitesOf(draft, stepId).forEach((expression, index) => {
    const next = plan.sources[index];
    if (next !== undefined) expression.src = next;
  });
  const spec = draft.workflow?.steps?.find((s) => s.id === stepId)?.subprocess;
  if (spec) spec.contractRef = plan.contractRef;
}
