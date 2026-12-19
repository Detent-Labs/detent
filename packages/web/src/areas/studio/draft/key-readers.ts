import { parseAst } from "workflow-engine/cel/check";
import { isCelNode, memberPath, type CelNode } from "../panels/shared/conditionLogic";
import { draftFields } from "./fields";
import type { Draft } from "./types";

// The CEL expressions that read a field's key. `keyReader` tests one source
// against a set of keys, `keyReaderSites` finds the expressions in a draft
// that read one key, and `rewriteKeyReaders` moves them onto a new key.

/** The CEL nodes an argument holds: an operand, an argument list or a map entry. */
export function nodesIn(value: unknown): CelNode[] {
  if (isCelNode(value)) return [value];
  return Array.isArray(value) ? value.flatMap(nodesIn) : [];
}

function holdsPath(node: CelNode, paths: ReadonlySet<string>): boolean {
  const path = memberPath(node);
  if (path !== undefined && paths.has(path)) return true;
  return nodesIn(node.args).some((child) => holdsPath(child, paths));
}

/** A node the parser placed: every node of `parseAst` carries its range. */
type PlacedNode = CelNode & { end: number };

/** The root a read starts from: the process's `data`, or a subprocess step's `child.data`. */
export type ReadRoot = "data" | "child.data";

/** Every `<root>.<name>` member node in the tree, at any depth. */
function dataReads(
  node: CelNode,
  root: ReadRoot = "data",
  out: { name: string; node: PlacedNode }[] = [],
): { name: string; node: PlacedNode }[] {
  if (node.op === "." && Array.isArray(node.args)) {
    const [target, name] = node.args as [unknown, unknown];
    if (isCelNode(target) && memberPath(target) === root && typeof name === "string") {
      out.push({ name, node: node as PlacedNode });
    }
  }
  for (const child of nodesIn(node.args)) dataReads(child, root, out);
  return out;
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The text match for unparseable source: `<root>.<key>` on word boundaries,
 * with no identifier character or dot before the root. `keyPattern` is regex
 * source for the key; its match is capture group 1. */
const textReadSource = (keyPattern: string, root: ReadRoot = "data") => `(?<![\\w.])${escapeRegExp(root)}\\.(${keyPattern})\\b`;

/**
 * A test for whether CEL source reads `data.<key>` for one of `keys`. The
 * parsed tree decides, through `memberPath`, the way the condition builder
 * reads CEL: `'data.amount'` inside a string literal reads nothing, and an
 * index read such as `data["amount"]` goes uncounted. Source that fails to
 * parse reads a key when its text holds `data.<key>` on word boundaries, with
 * no identifier character or dot before `data`. So `child.data.<key>` reads
 * nothing there either, as in the tree.
 */
export function keyReader(keys: readonly string[]): (src: string) => boolean {
  if (keys.length === 0) return () => false;
  const paths = new Set(keys.map((key) => `data.${key}`));
  const pattern = new RegExp(textReadSource(keys.map(escapeRegExp).join("|")));
  return (src) => {
    const ast = parseAst(src);
    if (!ast || !isCelNode(ast)) return pattern.test(src);
    return holdsPath(ast, paths);
  };
}

/**
 * `src` with every read of `<root>.<k>` reading `<root>.<renames[k]>`, all in
 * one pass, so a swap of two keys stays correct. The parsed tree decides which
 * reads count, as in `keyReader`. Only the name's own characters change, the
 * last `k.length` of the member node's range, so spacing and parentheses stay
 * as written. A range whose slice is not `k` stays. Source that fails to parse
 * changes by a text match per root. An entry with an empty side, or with both
 * sides equal, is ignored.
 */
export function rewriteReads(src: string, root: ReadRoot, renames: ReadonlyMap<string, string>): string {
  const active = new Map([...renames].filter(([from, to]) => from !== "" && to !== "" && from !== to));
  if (active.size === 0) return src;
  const ast = parseAst(src);
  if (!ast || !isCelNode(ast)) {
    const pattern = new RegExp(textReadSource([...active.keys()].map(escapeRegExp).join("|"), root), "g");
    return src.replace(pattern, (_whole, key: string) => `${root}.${active.get(key)}`);
  }
  const edits = new Map<number, { from: string; to: string }>();
  for (const read of dataReads(ast, root)) {
    const to = active.get(read.name);
    const end = read.node.end;
    if (to === undefined || typeof end !== "number" || src.slice(end - read.name.length, end) !== read.name) continue;
    edits.set(end, { from: read.name, to });
  }
  let out = src;
  for (const end of [...edits.keys()].sort((a, b) => b - a)) {
    const { from, to } = edits.get(end)!;
    out = out.slice(0, end - from.length) + to + out.slice(end);
  }
  return out;
}

/**
 * `src` with every read of `data.<from>` reading `data.<to>`. The one-entry
 * case of `rewriteReads` on the `data` root.
 */
export function rewriteFieldRead(src: string, from: string, to: string): string {
  return rewriteReads(src, "data", new Map([[from, to]]));
}

/**
 * The `child.data` keys `src` reads, by the parsed tree, and by the text match
 * for source that fails to parse.
 */
export function childKeyReads(src: string): Set<string> {
  const ast = parseAst(src);
  if (ast && isCelNode(ast)) return new Set(dataReads(ast, "child.data").map((read) => read.name));
  return new Set([...src.matchAll(new RegExp(textReadSource("[A-Za-z_]\\w*", "child.data"), "g"))].map((match) => match[1]!));
}

/** One expression that reads a key: its JSON path from the draft root, and its source. */
export interface KeyReaderSite {
  path: (string | number)[];
  src: string;
}

/** Every expression in `draft`: any object that carries `lang: "cel"` and a string `src`. */
export function expressionSites(draft: Draft, keep: (src: string) => boolean): KeyReaderSite[] {
  const sites: KeyReaderSite[] = [];
  const visit = (value: unknown, path: (string | number)[]): void => {
    if (typeof value !== "object" || value === null) return;
    if (Array.isArray(value)) {
      value.forEach((child, index) => visit(child, [...path, index]));
      return;
    }
    const record = value as Record<string, unknown>;
    if (record.lang === "cel" && typeof record.src === "string") {
      if (keep(record.src)) sites.push({ path, src: record.src });
      return;
    }
    for (const [name, child] of Object.entries(record)) visit(child, [...path, name]);
  };
  visit(draft, []);
  return sites;
}

/**
 * The CEL expressions in `draft` that read `data.<key>`, each with its JSON
 * path. The walk skips none, so the field's own `validation.rule` and a
 * `process.start` mapping value inside a plugin `config` count too. One
 * expression counts once, however often it reads the key. The empty key reads
 * nothing.
 */
export function keyReaderSites(draft: Draft, key: string): KeyReaderSite[] {
  if (key === "") return [];
  const reads = keyReader([key]);
  return expressionSites(draft, (src) => src.includes(key) && reads(src));
}

/** The number of expressions in `draft` that read `data.<key>`. */
// ponytail: walks the whole draft on each call, and parses only the sources
// whose text holds the key. The ceiling is a draft with thousands of
// expressions changing on every keystroke. Cache per draft value under
// `cut-studio-render-cost`.
export function countKeyReaders(draft: Draft, key: string): number {
  return keyReaderSites(draft, key).length;
}

/** The expressions a move of `fieldId`'s key from `from` to `to` rewrites,
 * each with its new source. Empty under `rewriteKeyReaders`'s refusals. */
function rewritePlan(draft: Draft, fieldId: string, from: string, to: string): { site: KeyReaderSite; next: string }[] {
  if (from === "" || to === "" || from === to) return [];
  if (draftFields(draft).some((field) => field.id !== fieldId && (field.key === from || field.key === to))) return [];
  return keyReaderSites(draft, from)
    .map((site) => ({ site, next: rewriteFieldRead(site.src, from, to) }))
    .filter(({ site, next }) => next !== site.src);
}

/** Writes each planned source into `draft`, in place, and answers how many
 * expressions changed. */
export function applyRewritePlan(draft: Draft, plan: { site: KeyReaderSite; next: string }[]): number {
  for (const { site, next } of plan) {
    const expression = site.path.reduce<unknown>((node, step) => (node as Record<string | number, unknown>)[step], draft) as {
      src: string;
    };
    expression.src = next;
  }
  return plan.length;
}

/**
 * The expressions that already read `data.<to>` when `fieldId`'s key moves
 * from `from` to `to`, and that the same move does not rewrite. They belonged
 * to no field before the write and the field inherits them. Counted from the
 * draft before the write. An empty `to` has none.
 */
export function countInheritedReaders(draft: Draft, fieldId: string, from: string, to: string): number {
  if (to === "" || from === to) return 0;
  const rewritten = new Set(rewritePlan(draft, fieldId, from, to).map(({ site }) => site.path.join("/")));
  return keyReaderSites(draft, to).filter((site) => !rewritten.has(site.path.join("/"))).length;
}

/**
 * Moves every expression in `draft` that reads `data.<from>` onto
 * `data.<to>`, in place, and answers how many changed. While a field other
 * than `fieldId` carries `from`, the readers may be that field's, so nothing
 * changes and the answer is 0. While a field other than `fieldId` carries
 * `to`, the move would merge two fields' readers, so nothing changes either.
 * An empty `from` or `to` changes nothing.
 */
export function rewriteKeyReaders(draft: Draft, fieldId: string, from: string, to: string): number {
  return applyRewritePlan(draft, rewritePlan(draft, fieldId, from, to));
}

/**
 * The answer `rewriteKeyReaders` would give for the same arguments, read
 * without a write. A `mutate` recipe's return never reaches its caller, so a
 * count the UI shows comes from the draft before the write.
 */
export function countKeyRewrites(draft: Draft, fieldId: string, from: string, to: string): number {
  return rewritePlan(draft, fieldId, from, to).length;
}

const TEXT_READ = /(?<![\w.])data\.([A-Za-z_]\w*)/g;

/**
 * Every name the draft reads as `data.<name>`, by the parsed tree, and by the
 * text match for source that fails to parse.
 */
// ponytail: parses every expression in the draft on each call, and a label
// keystroke calls it twice. The ceiling is a draft with thousands of
// expressions. Cache per draft value under `cut-studio-render-cost`.
export function readKeys(draft: Draft): Set<string> {
  const keys = new Set<string>();
  expressionSites(draft, () => true).forEach(({ src }) => {
    const ast = parseAst(src);
    if (ast && isCelNode(ast)) {
      for (const read of dataReads(ast)) keys.add(read.name);
      return;
    }
    for (const match of src.matchAll(TEXT_READ)) keys.add(match[1]!);
  });
  return keys;
}
