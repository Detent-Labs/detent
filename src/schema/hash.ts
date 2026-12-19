/**
 * definitionHash: the canonical-JSON (JCS) hash of a ProcessBody.
 *
 * Instances pin this and rehydrate against exactly the body that hashes to it;
 * the publish pass will use the same function to freeze a version. Kept beside
 * definition.ts because the hash is part of the contract, not the engine.
 */

import { createHash } from "node:crypto";
import { canonicalize } from "./canonical-json.js";
import { collectFieldsDeep, type ProcessBody } from "./definition.js";

/** sha256 (hex) of the canonical JSON of a ProcessBody. */
export function definitionHash(body: ProcessBody): string {
  return createHash("sha256").update(canonicalize(body)).digest("hex");
}

type SignedField = { id: string; key?: string; type?: string | { plugin: string }; format?: string; choices?: string[] };

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sortedUnique = (xs: string[]): string[] => [...new Set(xs)].sort(byString);

/**
 * The contract signature: sha256 (hex) of the canonical JSON of what a caller
 * reads from a child's `contract`. A subprocess step pins it via `contractRef`,
 * and latest-at-spawn resolves the newest child version that signs to it.
 *
 * The signed object is `{ inputFields, outputFields, outcomes }`. Each field
 * id in the two lists becomes one entry of its own `id`, `key` and `type`
 * (a plugin type signs as `{ plugin: <type> }`, never its config), plus
 * `format` when declared and `choices` (the option values) when `options` is
 * non-empty. An id that resolves to no field signs as `{ id }` alone. A nested
 * field signs its own key, never its group's, and a group signs no children.
 * Labels, descriptions, `control`, data sources and every other field key stay
 * out. Every list counts as a set: entries sort by id, outcomes and choices
 * sort as strings, and duplicates drop. An absent list reads as empty.
 *
 * A body with no `contract` has no signature.
 */
export function contractSignature(body: Pick<ProcessBody, "contract" | "fields">): string | undefined {
  const contract = body.contract;
  if (!contract) return undefined;
  const byId = new Map(collectFieldsDeep(body.fields ?? []).map((f) => [f.id as string, f]));
  const entries = (ids: string[] | undefined): SignedField[] =>
    sortedUnique(ids ?? []).map((id) => {
      const f = byId.get(id);
      if (!f) return { id };
      const entry: SignedField = { id, key: f.key, type: typeof f.type === "string" ? f.type : { plugin: f.type.type } };
      if (f.format !== undefined) entry.format = f.format;
      if (f.options && f.options.length > 0) entry.choices = sortedUnique(f.options.map((o) => o.value));
      return entry;
    });
  const signed = {
    inputFields: entries(contract.inputFields),
    outputFields: entries(contract.outputFields),
    outcomes: sortedUnique(contract.outcomes ?? []),
  };
  return createHash("sha256").update(canonicalize(signed)).digest("hex");
}
