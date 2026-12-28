/**
 * The rule-row builder's pure half — a field's `validation.rule`, read and
 * written as rows. A new component, not a `ConditionBuilder` instance
 * (design.md's decision: its default operand and its field-against-field
 * comparison have no counterpart on the guard sites `ConditionBuilder`
 * drives). It reuses `conditionLogic`'s AST walk, its literal formatting and
 * its comparator list directly rather than re-deriving them.
 *
 * Rows join by "and" only — no "or" toggle, per the mockup. A row compares
 * "this answer" (the field's own key, `data.<key>`) or another catalog
 * field, against a literal or another catalog field.
 *
 * An unfinished row keeps its last finished form in `last`, which the writer
 * and the sentence read (`conditionLogic.keepLast`).
 */

import { parseAst, serializeAst } from "workflow-engine/cel/check";
import type { DraftField } from "../../draft/fields";
import { flattenDraftFields } from "../../draft/fields";
import { t } from "../../catalog.js";
import { fill, numberRepeats } from "./optionText";
import {
  capitalize,
  celLiteral,
  CMP_OPS,
  conjuncts,
  fieldOperand,
  isCelNode,
  joinClauses,
  literalOf,
  memberPath,
  OP_NAMES,
  operatorsFor,
  standingForm,
  summarizeValue,
  type CelNode,
  type CmpOp,
  type Operand,
  type RowValue,
  type Tally,
} from "./conditionLogic";

export type RuleOperand = Operand;

export type RuleValue = RowValue;

/** What a row says, and what `toRuleCel` can write once it is complete. */
type RuleForm = { kind: "cmp"; operand: string; op: CmpOp; value: RuleValue } | { kind: "raw"; src: string };

/** A row. `last` is the finished form an incomplete row still writes. */
export type RuleRow = RuleForm & { last?: RuleForm };

export interface RuleCondition {
  rows: RuleRow[];
}

/** `celType` reads a `list` field as `list<string>`, which
 * `operatorsFor` offers `in` and `!in` alone for — comparators this builder
 * never writes. Excluding it here, once, keeps every call site (the operand
 * picker, `addRow`'s default comparator) from needing its own guard. */
function isSupportedCelType(t: string): boolean {
  return t !== "list<string>";
}

/**
 * The row builder's operand list for one field's `rule`: "this answer" first
 * (the field being edited, so it needs no own entry twice), then every other
 * leaf catalog field. `field.key` empty yields no "this answer" entry — an
 * unnamed field authors no CEL identifier yet (`compile.ts::checkFieldKeyFormat`).
 * A second and later other field sharing a label takes a count, in catalog
 * order ("Name (2)"), the way the condition picker numbers its fields;
 * "this answer" takes none.
 */
export function buildRuleOperands(opts: {
  field: DraftField;
  fields: DraftField[] | undefined;
  locale: string;
  baseLocale: string;
  thisAnswerLabel: string;
}): RuleOperand[] {
  const ownKey = opts.field.key;
  const thisAnswer: RuleOperand[] = [];
  if (ownKey) {
    const own = fieldOperand(opts.field, "data", opts.locale, opts.baseLocale);
    if (own && isSupportedCelType(own.celType)) thisAnswer.push({ ...own, label: opts.thisAnswerLabel });
  }
  const others = flattenDraftFields(opts.fields)
    .filter((f) => f.type !== "group" && f.key && f.key !== ownKey)
    .flatMap((f) => {
      const o = fieldOperand(f, "data", opts.locale, opts.baseLocale);
      return o && isSupportedCelType(o.celType) ? [o] : [];
    });
  const labels = numberRepeats(others, (o) => o.label);
  return [...thisAnswer, ...others.map((o, i) => ({ ...o, label: labels[i]! }))];
}

/** The "another field" picker for a row's value side (task 4.7): every
 * operand but the row's own left operand, filtered to a matching `celType`.
 * An unfiltered picker would let an author compare a `number` against a
 * `string`, a guaranteed publish-time type-check failure. */
export function fieldValueOperandsFor(leftPath: string, operands: RuleOperand[]): RuleOperand[] {
  const left = operands.find((o) => o.path === leftPath);
  if (!left) return [];
  return operands.filter((o) => o.path !== leftPath && o.celType === left.celType);
}

// --- reading ----------------------------------------------------------------

function rawRuleRow(node: CelNode): RuleRow {
  return { kind: "raw", src: serializeAst(node as never) };
}

function readRuleRow(node: CelNode, byPath: Map<string, RuleOperand>): RuleRow {
  const row = readRuleComparison(node, byPath);
  if (row.kind !== "cmp" || isRuleRowComplete(row, byPath)) return row;
  // The builder cannot write this comparison. An empty text is valid CEL, so it
  // stays raw. A literal of the wrong type keeps its controls for the repair.
  const emptyText = byPath.get(row.operand)!.celType === "string" && row.value.kind === "literal" && row.value.value === "";
  return emptyText ? rawRuleRow(node) : { ...row, last: rawRuleRow(node) };
}

function readRuleComparison(node: CelNode, byPath: Map<string, RuleOperand>): RuleRow {
  // A bare boolean operand reads as an explicit `== true`, the same
  // normalisation `conditionLogic.readRow` applies.
  const bare = memberPath(node);
  if (bare !== undefined && byPath.get(bare)?.celType === "bool") {
    return { kind: "cmp", operand: bare, op: "==", value: { kind: "literal", value: true } };
  }

  if (!Array.isArray(node.args) || node.args.length !== 2) return rawRuleRow(node);
  const [left, right] = node.args as [unknown, unknown];
  if (!isCelNode(left) || !isCelNode(right)) return rawRuleRow(node);
  if (!CMP_OPS.includes(node.op as CmpOp)) return rawRuleRow(node);

  const leftPath = memberPath(left);
  if (leftPath === undefined || !byPath.has(leftPath)) return rawRuleRow(node);

  const literal = literalOf(right);
  if (literal !== undefined) {
    return { kind: "cmp", operand: leftPath, op: node.op as CmpOp, value: { kind: "literal", value: literal } };
  }
  const rightPath = memberPath(right);
  if (rightPath !== undefined && byPath.has(rightPath)) {
    return { kind: "cmp", operand: leftPath, op: node.op as CmpOp, value: { kind: "field", path: rightPath } };
  }
  return rawRuleRow(node);
}

/** Read a stored `rule` into rows. `null` means the source does not parse at
 * all, the builder's one closed state (the site opens in "Developer view"
 * instead, mirroring `ConditionInput`'s `unparseable` handling). A source
 * that parses but whose top operator is `||` (the rule builder writes no
 * "or") reads as one whole raw row, never split. */
export function fromRuleCel(src: string | undefined, operands: RuleOperand[]): RuleCondition | null {
  if (!src?.trim()) return { rows: [] };
  const ast = parseAst(src);
  if (!ast || !isCelNode(ast)) return null;
  const byPath = new Map(operands.map((o) => [o.path, o]));
  const nodes = ast.op === "&&" ? conjuncts(ast, "&&") : [ast];
  return { rows: nodes.map((n) => readRuleRow(n, byPath)) };
}

// --- writing ------------------------------------------------------------

/** The CEL text a row's value side writes: a field reference written
 * literally (its own `data.<key>` path), or a literal formatted for the
 * operand's declared CEL type. `undefined` for a row not yet fit to write —
 * an empty literal, or no field chosen. */
export function ruleValueOf(value: RuleValue, celTypeName: string): string | undefined {
  if (value.kind === "field") return value.path === "" ? undefined : value.path;
  if (value.value === undefined || value.value === "") return undefined;
  return celLiteral(value.value, celTypeName);
}

/** True when a row, as it reads now, carries everything `toRuleCel` needs to
 * write it. */
export function isRuleRowComplete(row: RuleRow, byPath: Map<string, RuleOperand>): boolean {
  if (row.kind === "raw") return row.src.trim().length > 0;
  const operand = byPath.get(row.operand);
  if (!operand) return false;
  return ruleValueOf(row.value, operand.celType) !== undefined;
}

/** The rows that write, each in its standing form. A row never finished stays
 * out. */
function standingRuleRows(condition: RuleCondition, byPath: Map<string, RuleOperand>): RuleRow[] {
  return condition.rows.flatMap((row) => standingForm(row, (r) => isRuleRowComplete(r, byPath)) ?? []);
}

/** Write the rows back to `rule`'s CEL, each in its standing form, joined by
 * `&&` only. A row never finished stays out, the same "never emit half-written
 * CEL" rule `conditionLogic.toCel` applies. */
export function toRuleCel(condition: RuleCondition, operands: RuleOperand[]): string | undefined {
  const byPath = new Map(operands.map((o) => [o.path, o]));
  const usable = standingRuleRows(condition, byPath);
  const parenthesise = usable.length > 1;

  const parts = usable.map((row) => {
    if (row.kind === "raw") return parenthesise ? `(${row.src})` : row.src;
    const operand = byPath.get(row.operand)!;
    return `${operand.path} ${row.op} ${ruleValueOf(row.value, operand.celType)!}`;
  });

  return parts.length ? parts.join(" && ") : undefined;
}

/** A rule's tally for `commitDecision`. Source that does not parse has no
 * rows. */
export function ruleTally(condition: RuleCondition | null, operands: RuleOperand[]): Tally {
  if (!condition) return { written: undefined, rows: 0, unfinished: 0 };
  const byPath = new Map(operands.map((o) => [o.path, o]));
  return {
    written: toRuleCel(condition, operands),
    rows: condition.rows.length,
    unfinished: condition.rows.filter((r) => !isRuleRowComplete(r, byPath)).length,
  };
}

/** A fresh row: "this answer" (or the first operand, if none) and that
 * operand's first comparator, per design.md's default. */
export function newRuleRow(operands: RuleOperand[]): RuleRow {
  const first = operands[0];
  return { kind: "cmp", operand: first?.path ?? "", op: operatorsFor(first?.celType ?? "string")[0]!, value: { kind: "literal", value: undefined } };
}

/** What a read of `rule` depended on, so a holder of builder state knows
 * when to re-read — the same signature shape `conditionLogic.operandSignature`
 * builds, over this builder's own operand list. */
export function ruleOperandSignature(operands: RuleOperand[]): string {
  return operands.map((o) => `${o.path}:${o.celType}`).join("|");
}

// --- the rule in words (studio-field-validation-form) ----------------------

/** One standing row's clause. A field value prints the other field's label. A
 * raw row reads as the catalog's phrase, never its CEL text. */
function ruleClause(row: RuleRow, byPath: Map<string, RuleOperand>): string {
  if (row.kind === "raw") return t("condition.clause.raw");
  const operand = byPath.get(row.operand);
  const value =
    row.value.kind === "field"
      ? (byPath.get(row.value.path)?.label ?? t("condition.unnamedField"))
      : summarizeValue(row.value.value, operand);
  return fill(t(`condition.clause.${OP_NAMES[row.op]}`), { field: operand?.clauseLabel ?? operand?.label ?? row.operand, value });
}

/** The standing rows' clauses joined by "and", `""` for none. */
function summarizeRule(condition: RuleCondition, byPath: Map<string, RuleOperand>): string {
  return joinClauses(
    standingRuleRows(condition, byPath).map((r) => ruleClause(r, byPath)),
    "&&",
  );
}

/**
 * The rule builder's sentence under its rows, `conditionLogic.conditionSentence`'s
 * twin over a `RuleCondition`, in the same four states. `stored` is the source
 * the draft holds.
 *
 * - Every standing row complete: the clauses, joined by "and", ending in a
 *   period.
 * - A row on its last finished form: the clauses, held until the author
 *   finishes the row.
 * - No row and nothing stored: every answer passes (`ruleBuilder.empty`).
 * - No standing row otherwise: the author finishes a row first.
 */
export function ruleSentence(condition: RuleCondition, operands: RuleOperand[], stored: string | undefined): string {
  const byPath = new Map(operands.map((o) => [o.path, o]));
  const clauses = summarizeRule(condition, byPath);
  if (clauses) {
    const held = condition.rows.some((r) => r.last !== undefined && !isRuleRowComplete(r, byPath));
    if (held) return fill(t("condition.sentence.held"), { condition: clauses });
    return capitalize(fill(t("condition.sentence"), { condition: clauses }));
  }
  if (!condition.rows.length && !stored?.trim()) return t("ruleBuilder.empty");
  return t("condition.sentence.none");
}
