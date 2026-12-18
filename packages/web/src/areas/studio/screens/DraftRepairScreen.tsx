import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, fonts, space } from "form-ui/tokens.stylex";
import type { DraftShapeIssue } from "workflow-engine/schema/draft-shape";
import { t } from "../catalog.js";
import type { DraftRecord } from "../api/types.js";
import { deleteDraft, saveDraft } from "../api/client.js";
import { clearStash, tabStorage } from "../draft/draftStash.js";
import { DiscardDraftDialog } from "../panels/DiscardDraftDialog.js";
import { ghost } from "../panels/shared/btn.js";
import { is401 } from "../../../shell/useFail.js";
import { failureText, issueCountSentence, repairProcessLabel, repairText, runApply, runDiscard } from "./draftRepairLogic.js";

const ISSUE_LIST_ID = "draft-repair-issues";

const styles = stylex.create({
  screen: {
    display: "flex",
    flexDirection: "column",
    gap: space.s3,
  },
  back: {
    display: "block",
    alignSelf: "flex-start",
    paddingLeft: 0,
  },
  banner: {
    display: "flex",
    alignItems: "baseline",
    gap: space.s3,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: colors.refusal,
    paddingBlock: space.s2,
    paddingInline: space.s3,
  },
  stamp: {
    flex: "none",
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    color: colors.refusal,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: "currentcolor",
    paddingBlock: 2,
    paddingInline: 7,
    transform: "rotate(-2deg)",
  },
  bannerMessage: {
    flex: 1,
    color: colors.text,
  },
  issues: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
  },
  issue: {
    display: "flex",
    flexWrap: "wrap",
    columnGap: space.s2,
    color: colors.refusal,
    borderLeftWidth: 3,
    borderLeftStyle: "solid",
    borderLeftColor: colors.advisory,
    paddingLeft: space.s2,
  },
  issuePath: {
    fontFamily: fonts.mono,
    fontSize: 12,
    overflowWrap: "anywhere",
  },
  issueMessage: {
    overflowWrap: "anywhere",
  },
  label: {
    display: "block",
  },
  input: {
    display: "block",
    width: "100%",
    boxSizing: "border-box",
    marginTop: space.s1,
    fontFamily: fonts.mono,
    fontSize: "0.85rem",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    padding: space.s2,
    backgroundColor: colors.surface,
    resize: "vertical",
  },
  controls: {
    display: "flex",
    flexWrap: "wrap",
    gap: space.s2,
    alignItems: "center",
  },
  failure: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: space.s3,
    margin: 0,
    color: colors.refusal,
    whiteSpace: "pre-line",
  },
  count: {
    margin: 0,
    color: colors.refusal,
  },
});

type Failure = { kind: "conflict" } | { kind: "message"; text: string };

interface Props {
  /** The stored record, with the permission flags the process surface will need. */
  record: DraftRecord;
  /** The issues the shape check found in `record.body`. */
  issues: DraftShapeIssue[];
  token: string;
  /** The signed-in actor, who owns the kept copy. */
  actorId: string;
  onBack: () => void;
  /** A repaired body saved: the record to open, the answer merged over it. */
  onRepaired: (record: DraftRecord) => void;
  /** Reload after a conflict: the first load, again. */
  onReload: () => void;
  /** A confirmed discard deleted the draft. */
  onDiscarded: () => void;
  onUnauthorized: () => void;
}

/**
 * The studio's stand-in for the process surface when a stored draft fails the
 * shape check (`studio-app`: "A stored draft that fails the shape check opens a
 * repair screen"). The author reads the issues, repairs the JSON and saves it, or
 * discards the draft.
 */
export function DraftRepairScreen({ record, issues: initialIssues, token, actorId, onBack, onRepaired, onReload, onDiscarded, onUnauthorized }: Props) {
  const [text, setText] = useState(() => repairText(record.body));
  const [issues, setIssues] = useState(initialIssues);
  // `seq` rises on every refused Apply and keys the alert, so a repeat of the same sentence still announces.
  const [count, setCount] = useState({ seq: 0, text: "" });
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [refusal, setRefusal] = useState<{ message: string; detail: string | null } | null>(null);
  const discardRef = useRef<HTMLButtonElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const failureRef = useRef<HTMLParagraphElement>(null);
  // The screen replaces the process surface, whose focused element unmounts with it.
  // The banner is the first thing to read, so focus lands there.
  useEffect(() => bannerRef.current?.focus(), []);
  // Apply is disabled while saving, so it loses focus. The answer prints under the controls and takes focus.
  useEffect(() => {
    if (failure) failureRef.current?.focus();
  }, [failure]);

  const apply = async () => {
    setFailure(null);
    const result = await runApply(text, record, (id, input) => saveDraft(id, input, token), () => {
      setSaving(true);
      setIssues([]);
    });
    setSaving(false);
    if (result.kind === "refused") {
      setIssues(result.issues);
      setCount((c) => ({ seq: c.seq + 1, text: issueCountSentence(result.issues.length) }));
      return;
    }
    setCount((c) => ({ seq: c.seq, text: "" }));
    if (result.kind === "loaded") onRepaired(result.record);
    else if (result.kind === "conflict") setFailure({ kind: "conflict" });
    else if (is401(result.error)) onUnauthorized();
    else setFailure({ kind: "message", text: failureText(result.error) });
  };

  const discard = async () => {
    setRefusal(null);
    setDiscarding(true);
    const result = await runDiscard(
      record,
      (id) => deleteDraft(id, token),
      () => clearStash(tabStorage(), actorId, record.processId),
    );
    if (result.ok) {
      onDiscarded();
      return;
    }
    setDiscarding(false);
    if (is401(result.error)) onUnauthorized();
    else setRefusal({ message: failureText(result.error), detail: null });
  };

  return (
    <div {...stylex.props(styles.screen)}>
      <button type="button" {...ghost(styles.back)} onClick={onBack}>
        {t("draftRepair.back")}
      </button>
      <h1>{repairProcessLabel(record.body)}</h1>
      <div ref={bannerRef} tabIndex={-1} {...stylex.props(styles.banner)} role="alert">
        <span {...stylex.props(styles.stamp)}>{t("error.failed")}</span>
        <span {...stylex.props(styles.bannerMessage)}>{t("draftRepair.banner")}</span>
      </div>
      <ul id={ISSUE_LIST_ID} aria-label={t("draftRepair.issuesLabel")} {...stylex.props(styles.issues)}>
        {issues.map((issue, i) => (
          <li key={`${issue.path}:${i}`} {...stylex.props(styles.issue)}>
            {issue.path !== "" && <span {...stylex.props(styles.issuePath)}>{issue.path}</span>}
            <span {...stylex.props(styles.issueMessage)}>{issue.message}</span>
          </li>
        ))}
      </ul>
      <label {...stylex.props(styles.label)}>
        {t("draftRepair.inputLabel")}
        <textarea
          {...stylex.props(styles.input)}
          rows={24}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          aria-invalid={issues.length > 0 ? "true" : undefined}
          aria-describedby={issues.length > 0 ? ISSUE_LIST_ID : undefined}
        />
      </label>
      <p key={count.seq} role="alert" {...stylex.props(styles.count)}>
        {count.text}
      </p>
      <div {...stylex.props(styles.controls)}>
        <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void apply()}>
          {saving ? t("draftRepair.saving") : t("draftRepair.apply")}
        </button>
        <button
          ref={discardRef}
          type="button"
          className="btn btn-secondary btn-destructive"
          disabled={saving}
          onClick={() => {
            setRefusal(null);
            setDiscardOpen(true);
          }}
        >
          {t("draftToolbar.discard")}
        </button>
      </div>
      {failure && (
        <p ref={failureRef} tabIndex={-1} {...stylex.props(styles.failure)}>
          {failure.kind === "conflict" ? (
            <>
              <span>{t("draftRepair.conflict")}</span>
              <button type="button" className="btn btn-secondary" onClick={onReload}>
                {t("draftRepair.reload")}
              </button>
            </>
          ) : (
            failure.text
          )}
        </p>
      )}
      {discardOpen && (
        <DiscardDraftDialog
          processLabel={repairProcessLabel(record.body)}
          refusal={refusal}
          busy={discarding}
          triggerRef={discardRef}
          onCancel={() => setDiscardOpen(false)}
          onConfirm={() => void discard()}
        />
      )}
    </div>
  );
}
