import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, fonts, space } from "form-ui/tokens.stylex";
import { t } from "../catalog.js";
import type { DraftRecord } from "../api/types.js";
import { deleteDraft, saveDraft } from "../api/client.js";
import { clearStash, tabStorage } from "../draft/draftStash.js";
import { DiscardDraftDialog } from "../panels/DiscardDraftDialog.js";
import { ghost } from "../panels/shared/btn.js";
import { is401 } from "../../../shell/useFail.js";
import type { DraftTextIssue } from "../panels/draftJsonLogic.js";
import { openRefusal, refuse, refusalStale, type Refusal } from "../panels/refusalState.js";
import { DraftShapeIssueList } from "../panels/shared/DraftShapeIssueList.js";
import { revealIssueList } from "../panels/shared/revealIssueList.js";
import { DraftTextInput, issueRange, selectInInput } from "../panels/shared/DraftTextInput.js";
import { failureText, repairProcessLabel, repairText, runApply, runDiscard } from "./draftRepairLogic.js";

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
});

type Failure = { kind: "conflict" } | { kind: "message"; text: string };

interface Props {
  /** The stored record, with the permission flags the process surface will need. */
  record: DraftRecord;
  /** The issues the shape check found in `record.body`. */
  issues: DraftTextIssue[];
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
  // The shown issues and the text they came from. Count 0 on open, so only the banner announces.
  const [refusal, setRefusalState] = useState<Refusal | null>(() => (initialIssues.length > 0 ? openRefusal(initialIssues, text) : null));
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [discardRefusal, setDiscardRefusal] = useState<{ message: string; detail: string | null } | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const applyRef = useRef<HTMLButtonElement>(null);
  const discardRef = useRef<HTMLButtonElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  // The screen replaces the process surface, whose focused element unmounts with it.
  // The banner is the first thing to read, so focus lands there.
  useEffect(() => bannerRef.current?.focus(), []);
  // After a refusal, the list scrolls to the top of the view when its head or Apply is out of it. Focus stays on Apply.
  useEffect(() => {
    if (refusal !== null && refusal.count > 0) revealIssueList(listRef.current, applyRef.current);
  }, [refusal?.count]);

  const apply = async () => {
    if (saving) return;
    setFailure(null);
    const result = await runApply(text, record, (id, input) => saveDraft(id, input, token), () => {
      setSaving(true);
      setRefusalState(null);
    });
    setSaving(false);
    if (result.kind === "refused") {
      setRefusalState((prev) => refuse(prev, result.issues, text));
      return;
    }
    if (result.kind === "loaded") onRepaired(result.record);
    else if (result.kind === "conflict") setFailure({ kind: "conflict" });
    else if (is401(result.error)) onUnauthorized();
    else setFailure({ kind: "message", text: failureText(result.error) });
  };

  const discard = async () => {
    setDiscardRefusal(null);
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
    else setDiscardRefusal({ message: failureText(result.error), detail: null });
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
      {refusal !== null && (
        <DraftShapeIssueList
          id={ISSUE_LIST_ID}
          listRef={listRef}
          issues={refusal.issues}
          label={t("draftRepair.issuesLabel")}
          stale={refusalStale(refusal, text)}
          refusal={refusal.count}
          onLocate={(issue) => {
            if (inputRef.current) selectInInput(inputRef.current, text, issueRange(text, issue));
          }}
        />
      )}
      <DraftTextInput
        inputRef={inputRef}
        label={t("draftRepair.inputLabel")}
        value={text}
        onChange={setText}
        invalid={refusal !== null}
        describedBy={ISSUE_LIST_ID}
      />
      <div {...stylex.props(styles.controls)}>
        <button ref={applyRef} type="button" className="btn btn-primary" aria-disabled={saving ? "true" : undefined} onClick={() => void apply()}>
          {saving ? t("draftRepair.saving") : t("draftRepair.apply")}
        </button>
        <button
          ref={discardRef}
          type="button"
          className="btn btn-secondary btn-destructive"
          disabled={saving}
          onClick={() => {
            setDiscardRefusal(null);
            setDiscardOpen(true);
          }}
        >
          {t("draftToolbar.discard")}
        </button>
      </div>
      {failure && (
        <p role="alert" {...stylex.props(styles.failure)}>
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
          refusal={discardRefusal}
          busy={discarding}
          triggerRef={discardRef}
          onCancel={() => setDiscardOpen(false)}
          onConfirm={() => void discard()}
        />
      )}
    </div>
  );
}
