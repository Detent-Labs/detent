import type { Ref } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, fonts, space } from "form-ui/tokens.stylex";
import { t } from "../../catalog.js";
import type { DraftTextIssue } from "../draftJsonLogic";
import { draftIssuePlace, draftIssueSentence, issueCountSentence } from "../draftIssues";
import { ghost } from "./btn";
import { calloutRow } from "./IssueList";

const styles = stylex.create({
  list: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
  },
  head: {
    margin: 0,
    color: colors.refusal,
  },
  stale: {
    margin: 0,
    color: colors.textMuted,
  },
  rows: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
  },
  row: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: space.s2,
  },
  // The authoring command (DESIGN.md Buttons): slate mono at 11px, a surface wash
  // on hover and an ink wash on press, both turning the text to ink. The weight
  // is 600, since mono takes 600. It pairs with `ghost()`'s reset and padding.
  place: {
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 600,
    color: {
      default: colors.textMuted,
      ":hover": colors.text,
      ":active": colors.text,
    },
    backgroundColor: {
      default: "transparent",
      ":hover": colors.surfaceMuted,
      ":active": `color-mix(in srgb, ${colors.text} 14%, transparent)`,
    },
    overflowWrap: "anywhere",
    textAlign: "start",
  },
  sentence: {
    overflowWrap: "anywhere",
  },
});

interface Props {
  /** The element id, so an input's `aria-describedby` can name the list. */
  id: string;
  issues: DraftTextIssue[];
  /** The list's accessible name. */
  label: string;
  /** The text changed after the last check. The rows stay, with a line that says so. */
  stale: boolean;
  /** The number of refused Applies. At 0 the count is plain text; above 0 it announces. */
  refusal: number;
  /** A press on an issue's place. The caller selects it in its input. */
  onLocate: (issue: DraftTextIssue) => void;
  /** The list's wrapper, so the caller can scroll it into view. */
  listRef?: Ref<HTMLDivElement>;
}

/**
 * The shared issue list of a refused draft body: a count head, an optional stale
 * line and one warning-callout row per issue. Its rows read the catalog's
 * sentence for each issue's kind; a path or a line and column is a button that
 * hands the issue to `onLocate`. With no issue it prints nothing.
 */
export function DraftShapeIssueList({ id, issues, label, stale, refusal, onLocate, listRef }: Props) {
  if (issues.length === 0) return null;
  const count = issueCountSentence(issues.length);
  return (
    <div id={id} ref={listRef} role="group" aria-label={label} {...stylex.props(styles.list)}>
      {refusal > 0 ? (
        <p key={refusal} role="alert" {...stylex.props(styles.head)}>
          {count}
        </p>
      ) : (
        <p {...stylex.props(styles.head)}>{count}</p>
      )}
      {stale && <p {...stylex.props(styles.stale)}>{t("draftIssue.stale")}</p>}
      <ul {...stylex.props(styles.rows)}>
        {issues.map((issue, i) => {
          const place = draftIssuePlace(issue) ?? (issue.segments.length > 0 ? (issue.path || '""') : undefined);
          return (
            <li key={`${issue.path}:${i}`} {...stylex.props(calloutRow.item, styles.row)}>
              {place !== undefined && (
                <button type="button" {...ghost(styles.place)} onClick={() => onLocate(issue)}>
                  {place}
                </button>
              )}
              <span {...stylex.props(styles.sentence)}>{draftIssueSentence(issue)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
