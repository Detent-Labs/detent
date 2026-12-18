import { localizedText } from "workflow-engine/schema";

/** Walks a Zod 4 schema through its definition API (`_zod.def`) and lists every
 * node that holds an array, an object or a record. `containerNodes` skips
 * leaves. `shapeNodes` adds the string leaves and `LocalizedText` sites, and
 * reads a union of objects as the merge of its members. */
export type ContainerKind = "array" | "object" | "record";
export type ShapeKind = ContainerKind | "string" | "localized";

export interface ContainerNode {
  /** `workflow.steps` for the array, `workflow.steps[]` for its element object. */
  path: string;
  kind: ShapeKind;
  schema: any;
}

/** Marks where a lazy node repeats on its own ancestry, as in `fields[].fields[]`. */
export const RECURSION = " (recursion)";

const WRAPPERS = new Set(["optional", "nullable", "default", "prefault", "readonly", "catch", "nonoptional"]);

/** A union of objects: every option unwraps to an object. */
function isObjectUnion(schema: any): boolean {
  const def = schema._zod.def;
  return def.type === "union" && def.options.every((option: any) => unwrap(option).schema._zod.def.type === "object");
}

/** A string leaf: `z.string()`, or an enum or literal whose values are all strings. */
function isStringLeaf(schema: any): boolean {
  const def = schema._zod.def;
  if (def.type === "string") return true;
  if (def.type === "enum") return Object.values(def.entries).every((v) => typeof v === "string");
  if (def.type === "literal") return def.values.every((v: unknown) => typeof v === "string");
  return false;
}

/** Whether a `nullable` wrapper stands between `schema` and its core: the value may be `null`, so the check must not demand a string. */
function underNullable(schema: any): boolean {
  let current = schema;
  for (;;) {
    const def = current._zod.def;
    if (def.type === "nullable") return true;
    if (WRAPPERS.has(def.type)) current = def.innerType;
    else if (def.type === "pipe") current = def.in;
    else return false;
  }
}

/** What a node is to the draft shape check, or `undefined` for a node it does not read. A string under `nullable` is not read. */
function classify(schema: any): ShapeKind | undefined {
  const node = unwrap(schema).schema;
  const type = node._zod.def.type;
  const nullable = underNullable(schema);
  if (node === localizedText) return nullable ? undefined : "localized";
  if (isStringLeaf(node)) return nullable ? undefined : "string";
  if (type === "array" || type === "object" || type === "record") return type;
  return isObjectUnion(node) ? "object" : undefined;
}

function unwrap(schema: any, lazyAncestry: Set<any> = new Set()): { schema: any; recursion: boolean } {
  let current = schema;
  for (;;) {
    const def = current._zod.def;
    if (WRAPPERS.has(def.type)) current = def.innerType;
    else if (def.type === "pipe") current = def.in;
    else if (def.type === "lazy") {
      // The getter builds a fresh schema on every call, so the lazy node is the key.
      if (lazyAncestry.has(current)) return { schema: current, recursion: true };
      lazyAncestry.add(current);
      current = def.getter();
    } else return { schema: current, recursion: false };
  }
}

export function containerNodes(root: any): ContainerNode[] {
  return collect(root, false).filter((node) => node.kind === "array" || node.kind === "object" || node.kind === "record");
}

/** Every container, string leaf and `LocalizedText` site, with a union of
 * objects merged: a key whose kind differs between members is left out. */
export function shapeNodes(root: any): ContainerNode[] {
  return collect(root, true);
}

function collect(root: any, merge: boolean): ContainerNode[] {
  const nodes: ContainerNode[] = [];

  const walkObject = (shape: Record<string, any>, path: string, ancestry: Set<any>): void => {
    for (const [key, child] of Object.entries<any>(shape)) walk(child, path ? `${path}.${key}` : key, ancestry, false);
  };

  const walk = (schema: any, path: string, lazyAncestry: Set<any>, isElement: boolean): void => {
    const ancestry = new Set(lazyAncestry);
    const resolved = unwrap(schema, ancestry);
    if (resolved.recursion) {
      nodes.push({ path: path + RECURSION, kind: "object", schema: resolved.schema });
      return;
    }
    const node = resolved.schema;
    const type = node._zod.def.type;
    if (merge && (node === localizedText || isStringLeaf(node))) {
      if (!underNullable(schema)) nodes.push({ path, kind: node === localizedText ? "localized" : "string", schema: node });
    } else if (type === "array") {
      nodes.push({ path, kind: "array", schema: node });
      walk(node._zod.def.element, path + "[]", ancestry, true);
    } else if (type === "object") {
      nodes.push({ path, kind: "object", schema: node });
      walkObject(node._zod.def.shape, path, ancestry);
    } else if (type === "record") {
      nodes.push({ path, kind: "record", schema: node });
    } else if ((isElement || merge) && isObjectUnion(node)) {
      nodes.push({ path, kind: "object", schema: node });
      if (merge) {
        const members = node._zod.def.options.map((option: any) => unwrap(option).schema._zod.def.shape as Record<string, any>);
        const keys = new Set<string>(members.flatMap((shape: Record<string, any>) => Object.keys(shape)));
        for (const key of keys) {
          const children = members.filter((shape: Record<string, any>) => key in shape).map((shape: Record<string, any>) => shape[key]);
          const kinds = new Set(children.map(classify));
          if (kinds.size === 1 && !kinds.has(undefined)) walk(children[0], path ? `${path}.${key}` : key, ancestry, false);
        }
      }
    }
  };

  walk(root, "", new Set(), false);
  return nodes;
}
