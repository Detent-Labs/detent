import { parseAst } from "workflow-engine/cel/check";
import { isCelNode, memberPath, type CelNode } from "../panels/shared/conditionLogic";
import { draftFields } from "./fields";
import { applyRewritePlan, expressionSites, nodesIn, type KeyReaderSite, type ReadRoot } from "./key-readers";
import type { Draft } from "./types";

// The comparisons of a choice field with string literals. `choiceComparisons`
// finds them in one source, `rewriteChoiceLiterals` edits them, the draft-wide
// `rewriteChoiceComparisons` and `countChoiceRewrites` plan a value move, and
// `orphanedValues` reads the values no choice stores.

/** A string literal a comparison of the field holds: its text and the range
 * its source occupies, quotes included. */
export interface ChoiceComparison {
  value: string;
  start: number;
  end: number;
}

type PlacedNode = CelNode & { start: number; end: number };

const isStringLiteral = (node: unknown): node is PlacedNode & { args: string } =>
  isCelNode(node) &&
  node.op === "value" &&
  typeof node.args === "string" &&
  typeof (node as PlacedNode).start === "number" &&
  typeof (node as PlacedNode).end === "number";

/** Whether `node` is the read `data.<key>`. */
const readsField = (node: unknown, path: string): boolean => isCelNode(node) && memberPath(node) === path;

/** The string literals in `node` that compare with `data.<key>`, in four
 * shapes: `F == "v"`, `F != "v"` (either side), `F in [.., "v", ..]` and
 * `"v" in F`. */
function collect(node: CelNode, path: string, out: ChoiceComparison[]): void {
  const args = node.args;
  if (Array.isArray(args) && args.length === 2) {
    const [left, right] = args as [unknown, unknown];
    const take = (literal: unknown) => {
      if (isStringLiteral(literal)) out.push({ value: literal.args, start: literal.start, end: literal.end });
    };
    if (node.op === "==" || node.op === "!=") {
      if (readsField(left, path)) take(right);
      else if (readsField(right, path)) take(left);
    } else if (node.op === "in") {
      if (readsField(left, path) && isCelNode(right) && right.op === "list") nodesIn(right.args).forEach(take);
      else if (readsField(right, path)) take(left);
    }
  }
  for (const child of nodesIn(args)) collect(child, path, out);
}

/**
 * The comparisons of `<root>.<key>` with a string literal in `src`, read from
 * the parsed tree. A string anywhere else, such as a `matches` pattern, is no
 * comparison. Source that fails to parse and an empty key answer none.
 */
export function choiceComparisons(src: string, key: string, root: ReadRoot = "data"): ChoiceComparison[] {
  if (key === "") return [];
  const ast = parseAst(src);
  return ast && isCelNode(ast) ? comparisonsIn(ast, key, root) : [];
}

export function comparisonsIn(ast: CelNode, key: string, root: ReadRoot = "data"): ChoiceComparison[] {
  const out: ChoiceComparison[] = [];
  collect(ast, `${root}.${key}`, out);
  return out;
}

/** The literal's text as written when it is a plain quoted string: one quote
 * character each side, no prefix, no escape. Otherwise `undefined`. */
function plainLiteralText(src: string, comparison: ChoiceComparison): { quote: string; text: string } | undefined {
  const written = src.slice(comparison.start, comparison.end);
  const quote = written[0];
  if ((quote !== '"' && quote !== "'") || written.length < 2 || written[written.length - 1] !== quote) return undefined;
  const text = written.slice(1, -1);
  return text === comparison.value && written.length === comparison.value.length + 2 ? { quote, text } : undefined;
}

/** `value` as the inside of a literal quoted with `quote`. */
const escapeLiteral = (value: string, quote: string): string =>
  value
    .replace(/\\/g, "\\\\")
    .replace(quote === '"' ? /"/g : /'/g, `\\${quote}`)
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r");

/**
 * `src` with each comparison of `data.<key>` against the literal `from`
 * reading `to`. Only the text between the quotes changes, and the literal's
 * own quote character stays. A literal with an escape, and a raw,
 * triple-quoted or bytes literal, stays. Source that fails to parse, an empty
 * `from` or `to`, and a `to` equal to `from` answer `src` as it is.
 */
export function rewriteChoiceLiterals(src: string, key: string, from: string, to: string): string {
  if (key === "" || from === "" || to === "" || from === to) return src;
  const edits = choiceComparisons(src, key)
    .filter((comparison) => comparison.value === from)
    .flatMap((comparison) => {
      const plain = plainLiteralText(src, comparison);
      return plain === undefined ? [] : [{ at: comparison.start + 1, quote: plain.quote }];
    })
    .sort((a, b) => b.at - a.at);
  let out = src;
  for (const { at, quote } of edits) {
    out = out.slice(0, at) + escapeLiteral(to, quote) + out.slice(at + from.length);
  }
  return out;
}

/** The expressions a move of the choice at `index` from `from` to `to`
 * rewrites, each with its new source. Empty under the refusals of
 * `rewriteChoiceComparisons`. */
function rewritePlan(
  draft: Draft,
  fieldId: string,
  index: number,
  from: string,
  to: string,
): { site: KeyReaderSite; next: string }[] {
  if (from === "" || to === "" || from === to) return [];
  const fields = draftFields(draft);
  const field = fields.find((f) => f.id === fieldId);
  const key = field?.key ?? "";
  if (field === undefined || key === "") return [];
  if (fields.some((f) => f.id !== fieldId && f.key === key)) return [];
  const siblings = (field.options ?? []).filter((_, i) => i !== index);
  if (siblings.some((o) => o.value === from || o.value === to)) return [];
  return expressionSites(draft, (src) => src.includes(from) && src.includes(key))
    .map((site) => ({ site, next: rewriteChoiceLiterals(site.src, key, from, to) }))
    .filter(({ site, next }) => next !== site.src);
}

/**
 * Moves every comparison of the field with `from` onto `to`, in place, and
 * answers how many expressions changed. `index` is the moving choice. A
 * sibling choice that stores `from` or `to` stops the move, since the
 * comparisons may be that choice's. So does another field that carries the
 * field's key. An empty `from` or `to`, and a field with no key, move nothing.
 */
export function rewriteChoiceComparisons(draft: Draft, fieldId: string, index: number, from: string, to: string): number {
  return applyRewritePlan(draft, rewritePlan(draft, fieldId, index, from, to));
}

/**
 * The answer `rewriteChoiceComparisons` would give for the same arguments,
 * read without a write. A `mutate` recipe's return never reaches the card, so
 * a count it shows comes from the draft before the write.
 */
export function countChoiceRewrites(draft: Draft, fieldId: string, index: number, from: string, to: string): number {
  return rewritePlan(draft, fieldId, index, from, to).length;
}

/**
 * The expressions a hand write of `to` onto the choice at `index` adopts: the
 * comparisons of the field with `to` while no choice stores it. An expression
 * the same write rewrites (`rewriteChoiceComparisons`) is left out. Another
 * field that carries the field's key makes it 0, since the comparisons may be
 * that field's. Counted from the draft before the write.
 */
export function countAdoptedComparisons(draft: Draft, fieldId: string, index: number, from: string, to: string): number {
  if (to === "" || from === to) return 0;
  const fields = draftFields(draft);
  const field = fields.find((f) => f.id === fieldId);
  const key = field?.key ?? "";
  if (field === undefined || key === "" || field.dataSource !== undefined) return 0;
  if (fields.some((f) => f.id !== fieldId && f.key === key)) return 0;
  if ((field.options ?? []).some((o) => o.value === to)) return 0;
  const rewritten = new Set(rewritePlan(draft, fieldId, index, from, to).map(({ site }) => site.path.join("/")));
  return expressionSites(draft, (src) => src.includes(key) && src.includes(to)).filter(
    (site) => !rewritten.has(site.path.join("/")) && choiceComparisons(site.src, key).some((c) => c.value === to),
  ).length;
}

/**
 * The values a comparison of the field reads that no choice stores, each with
 * the number of expressions that compare with it. An expression counts once
 * per value. A field with no choices, or bound to a data source, has none,
 * since its values live outside the draft. The empty string is never a value.
 */
// ponytail: parses every expression that holds the key on each call. The
// ceiling is a draft with thousands of expressions changing on every
// keystroke. Cache per draft value under `cut-studio-render-cost`.
export function orphanedValues(draft: Draft, fieldId: string): Map<string, number> {
  const field = draftFields(draft).find((f) => f.id === fieldId);
  const key = field?.key ?? "";
  const options = field?.options ?? [];
  const counts = new Map<string, number>();
  if (field === undefined || key === "" || options.length === 0 || field.dataSource !== undefined) return counts;
  const stored = new Set(options.map((o) => o.value ?? ""));
  for (const site of expressionSites(draft, (src) => src.includes(key))) {
    const values = new Set(choiceComparisons(site.src, key).map((c) => c.value));
    for (const value of values) {
      if (value !== "" && !stored.has(value)) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return counts;
}

/** The values `ast` compares with `<root>.<key>` that are not empty and not in `stored`, in reading order, each once. */
export function unstoredValues(ast: CelNode, key: string, stored: ReadonlySet<string>, root: ReadRoot = "data"): string[] {
  const values = new Set(comparisonsIn(ast, key, root).map((c) => c.value));
  return [...values].filter((value) => value !== "" && !stored.has(value));
}

/**
 * `orphanedValues` for every field at once, keyed by field id. Only a field
 * with at least one orphaned value has an entry. Each expression is parsed
 * once, however many fields it reads.
 */
// ponytail: walks every expression on each call. The ceiling is a draft with
// thousands of expressions changing on every keystroke. Cache per draft value
// under `cut-studio-render-cost`.
export function orphanedValuesByField(draft: Draft): Map<string, Map<string, number>> {
  const targets = draftFields(draft).flatMap((field) => {
    const options = field.options ?? [];
    if (field.id === undefined || (field.key ?? "") === "" || options.length === 0 || field.dataSource !== undefined) return [];
    return [{ id: field.id, key: field.key!, stored: new Set(options.map((o) => o.value ?? "")) }];
  });
  const result = new Map<string, Map<string, number>>();
  if (targets.length === 0) return result;
  for (const site of expressionSites(draft, (src) => targets.some((t) => src.includes(t.key)))) {
    const ast = parseAst(site.src);
    if (!ast || !isCelNode(ast)) continue;
    for (const target of targets) {
      if (!site.src.includes(target.key)) continue;
      for (const value of unstoredValues(ast, target.key, target.stored)) {
        const counts = result.get(target.id) ?? new Map<string, number>();
        counts.set(value, (counts.get(value) ?? 0) + 1);
        result.set(target.id, counts);
      }
    }
  }
  return result;
}
