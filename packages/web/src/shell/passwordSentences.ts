import type { PasswordIssue, PasswordRulesView } from "../api/types.js";

/** The catalog keys the two sentence builders read. Each catalog that prints password rules holds all of them. */
export type PasswordSentenceKey =
  | "hint.minLength"
  | "hint.classes"
  | "hint.common"
  | "hint.containsName"
  | "hint.history"
  | "hint.historyOne"
  | "refusal.minLength"
  | "refusal.maxLength"
  | "refusal.classes"
  | "refusal.common"
  | "refusal.containsName"
  | "refusal.sameAsCurrent"
  | "refusal.history"
  | "refusal.historyOne";

/** A catalog lookup with its `{name}` placeholders filled in; the caller binds a locale and a catalog. */
export type Translate = (key: PasswordSentenceKey, vars?: Record<string, string | number>) => string;

/** The rules a password input states under itself, one sentence each, from the effective rules. */
export function hintSentences(policy: PasswordRulesView, tr: Translate): string[] {
  const out = [tr("hint.minLength", { min: policy.minLength })];
  if (policy.requiredClasses > 0) out.push(tr("hint.classes", { required: policy.requiredClasses }));
  if (policy.blockCommon) out.push(tr("hint.common"));
  if (policy.blockName) out.push(tr("hint.containsName"));
  if (policy.historyCount > 0) {
    out.push(policy.historyCount === 1 ? tr("hint.historyOne") : tr("hint.history", { count: policy.historyCount }));
  }
  return out;
}

/** One catalog sentence per broken rule, with that rule's value filled in. */
export function issueSentence(issue: PasswordIssue, tr: Translate): string {
  switch (issue.rule) {
    case "min-length":
      return tr("refusal.minLength", { min: issue.min });
    case "max-length":
      return tr("refusal.maxLength", { max: issue.max });
    case "classes":
      return tr("refusal.classes", { required: issue.required, found: issue.found });
    case "common":
      return tr("refusal.common");
    case "contains-name":
      return tr("refusal.containsName");
    case "same-as-current":
      return tr("refusal.sameAsCurrent");
    case "history":
      return issue.count === 1 ? tr("refusal.historyOne") : tr("refusal.history", { count: issue.count });
  }
}
