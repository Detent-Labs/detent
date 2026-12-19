import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, space } from "form-ui/tokens.stylex";
import type { Draft } from "../draft/types";
import { t } from "../catalog.js";
import { JSON_SURFACE_INPUT_ID } from "../draft/process-tabs";
import { parseDraftText, formatDraftText, type DraftTextIssue } from "./draftJsonLogic";
import { jsonViewIssuesLabel } from "./draftIssues";
import { DraftShapeIssueList } from "./shared/DraftShapeIssueList";
import { DraftTextInput, issueRange, selectInInput } from "./shared/DraftTextInput";

const styles = stylex.create({
  studioControls: {
    display: "flex",
    flexWrap: "wrap",
    gap: space.s2,
    marginBottom: space.s3,
    alignItems: "center",
  },
  issues: {
    marginBlockEnd: space.s2,
  },
  // A warning callout: refusal text beside a 3px rule in the advisory role
  // (`DESIGN.md`, Warning Callout).
  note: {
    color: colors.refusal,
    borderLeftWidth: 3,
    borderLeftStyle: "solid",
    borderLeftColor: colors.advisory,
    paddingLeft: space.s2,
    marginBlockStart: 0,
    marginBlockEnd: space.s2,
  },
});

const ISSUES_ID = "json-surface-issues";

/** The issues of the last refused Apply and the text they came from. */
interface Refusal {
  issues: DraftTextIssue[];
  text: string;
  /** Counts refused Applies, so a repeated refusal announces again. */
  count: number;
}

interface JsonViewProps {
  draft: Draft;
  onApply: (draft: Draft) => void;
  /** The sentence of the check whose Fix opened this surface, if one did. */
  note?: string;
  /** Whether the text differs from what the draft took last. One identity, so it
   * reports once per change. An unmount reports false: the text goes with the surface. */
  onUnappliedChange?: (unapplied: boolean) => void;
}

/**
 * studio-json-view: a replacing, one-way JSON surface over the draft body.
 * `text` is seeded once from `draft` on mount (no resync effect) — switching
 * away from this surface unmounts it, so switching back always remounts
 * fresh from the current draft. Typing has no effect on the draft until
 * Apply succeeds. Until then the text is unsaved work, in no draft and no save, so
 * the surface reports it upward (`studio-json-view`).
 */
export function JsonView({ draft, onApply, note, onUnappliedChange }: JsonViewProps) {
  const [text, setText] = useState(() => formatDraftText(draft));
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState(text);
  const unapplied = text !== seed;
  useEffect(() => {
    onUnappliedChange?.(unapplied);
    return () => onUnappliedChange?.(false);
  }, [unapplied]);

  // After a refusal, a list head above the viewport scrolls into view. Focus stays on Apply.
  useEffect(() => {
    const list = listRef.current;
    if (refusal !== null && list !== null && list.getBoundingClientRect().top < 0) {
      list.scrollIntoView({ block: "nearest" });
    }
  }, [refusal?.count]);

  const apply = () => {
    const parsed = parseDraftText(text);
    if ("issues" in parsed) {
      setRefusal({ issues: parsed.issues, text, count: (refusal?.count ?? 0) + 1 });
      return;
    }
    setRefusal(null);
    setSeed(text);
    onApply(parsed.draft);
  };

  return (
    <div className="studio-json-view">
      {note !== undefined && <p {...stylex.props(styles.note)}>{note}</p>}
      {refusal !== null && (
        <div {...stylex.props(styles.issues)}>
          <DraftShapeIssueList
            id={ISSUES_ID}
            listRef={listRef}
            issues={refusal.issues}
            label={jsonViewIssuesLabel()}
            stale={text !== refusal.text}
            refusal={refusal.count}
            onLocate={(issue) => {
              if (inputRef.current) selectInInput(inputRef.current, text, issueRange(text, issue));
            }}
          />
        </div>
      )}
      <DraftTextInput
        id={JSON_SURFACE_INPUT_ID}
        inputRef={inputRef}
        label={t("jsonView.label")}
        value={text}
        onChange={setText}
        invalid={refusal !== null}
        describedBy={ISSUES_ID}
      />
      <div {...stylex.props(styles.studioControls)}>
        <button type="button" className="btn btn-secondary" onClick={apply}>
          {t("jsonView.apply")}
        </button>
      </div>
    </div>
  );
}
