import { t } from "../catalog";
import type { DraftTextIssue } from "./draftJsonLogic";

/** The author's sentence for an issue, from the studio catalog by the issue's kind. A `json` issue carries the parser's own text. */
export function draftIssueSentence(issue: DraftTextIssue): string {
  switch (issue.kind) {
    case "array":
      return t("draftIssue.array");
    case "object":
      return t("draftIssue.object");
    case "string":
      return t("draftIssue.string");
    case "localized-text":
      return t("draftIssue.localizedText");
    case "unknown-field":
      return t("draftIssue.unknownField");
    case "root":
      return t("draftIssue.root");
    case "json":
      return t("draftIssue.json").replace("{detail}", () => issue.detail);
    case "empty":
      return t("draftRepair.emptyText");
  }
}

/** "line 3, column 7" for a `json` issue whose parser text named a place; undefined for any other issue. */
export function draftIssuePlace(issue: DraftTextIssue): string | undefined {
  if (issue.kind !== "json" || issue.position === undefined) return undefined;
  const { line, column } = issue.position;
  return t("draftIssue.jsonAt").replace("{line}", () => String(line)).replace("{column}", () => String(column));
}

/** "1 issue to fix" or "3 issues to fix", for the list's head. */
export function issueCountSentence(count: number): string {
  return count === 1 ? t("draftIssue.countOne") : t("draftIssue.countMany").replace("{count}", () => String(count));
}

/** The accessible name of the JSON surface's issue list. The repair screen reads `draftRepair.issuesLabel`. */
export function jsonViewIssuesLabel(): string {
  return t("jsonView.issuesLabel");
}
