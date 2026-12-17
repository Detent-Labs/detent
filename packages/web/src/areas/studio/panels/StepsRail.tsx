import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { colors, focus, fonts, space } from "form-ui/tokens.stylex";
import { t } from "../catalog.js";
import { useDraft } from "../draft/store.js";
import type { StepKind } from "../draft/createStep.js";
import { stepText } from "./shared/optionText.js";
import { pendingLabelKey, pendingName, settleOnBlur, type PendingStep } from "../draft/pendingStep.js";
import { railRowIssues, scrollCurrentRowIntoView, STEPS_RAIL_ADD_IDS, STEPS_RAIL_CURRENT_ID } from "./stepRailRow.js";

/** The width below which the Steps tab stands one column, so the rail gives
 * up its own and caps its height instead of pushing the step page a screen
 * down. `EntityTabs` turns its own rail at this same width. */
const NARROW = "@media (max-width: 64rem)";

const styles = stylex.create({
  rail: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    minHeight: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    borderRightWidth: { default: 2, [NARROW]: 0 },
    borderRightStyle: "solid",
    borderRightColor: colors.divider,
    // Above the breakpoint the Steps tab's own grid row bounds the rail: the
    // edit screen takes the viewport's height rather than its content's, so
    // the row stretches to what is left and `overflow-y: auto` above scrolls
    // the rows inside it. Below it the rail stands over the step page instead
    // of beside it, where no row bounds anything, so it caps itself.
    maxHeight: { default: "none", [NARROW]: "20rem" },
    // Room for the focus ring: a scroll box clips at its padding edge, and
    // the first row's ring would otherwise lose its top (`studio-focus-ring-
    // clipping`, RAIL-3). The scroll padding keeps that room when a focus
    // scroll stops mid-list, which would otherwise align a row flush with
    // the edge.
    padding: focus.reach,
    scrollPadding: focus.reach,
  },
  list: {
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
  // One rail row holds two controls: the step itself and its drag grip.
  // The wrapper carries the ledger hairline the single button carried in
  // the register, so the two still read as one row.
  row: {
    display: "flex",
    alignItems: "stretch",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
  },
  // The row's identity, and the whole of what a press selects.
  rowMain: {
    display: "flex",
    alignItems: "baseline",
    gap: space.s2,
    flex: "1 1 auto",
    minWidth: 0,
    backgroundColor: { default: "transparent", ":hover": colors.surfaceMuted },
    color: "inherit",
    borderWidth: 0,
    paddingBlock: space.s2,
    paddingInline: space.s3,
    font: "inherit",
    textAlign: "left",
    cursor: "pointer",
  },
  // Reads the same `aria-current` the button already carries, per
  // `design-language.md`'s rule against a hand-written state selector.
  rowMainCurrent: {
    backgroundColor: colors.surfaceMuted,
    boxShadow: `inset 3px 0 0 ${colors.accent}`,
  },
  // The step's place in the draft's own order. A number that aligns down a
  // column, so mono with tabular figures.
  number: {
    flex: "none",
    fontFamily: fonts.mono,
    fontVariantNumeric: "tabular-nums",
    color: colors.textMuted,
  },
  name: {
    flex: "1 1 auto",
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  nameCurrent: {
    fontWeight: 800,
  },
  badge: {
    flex: "none",
    alignSelf: "center",
    fontFamily: fonts.mono,
    fontVariantNumeric: "tabular-nums",
    fontSize: 11,
    fontWeight: 600,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: "currentcolor",
    paddingBlock: 0,
    paddingInline: space.s1,
  },
  badgeBlocker: {
    color: colors.refusal,
  },
  badgeAdvisory: {
    color: colors.textMuted,
  },
  // The drag handle, at the row's trailing edge. Padding gives it a 24x24
  // CSS pixel hit area independent of the 18px icon inside it
  // (`spa-accessibility`'s pointer-target minimum).
  grip: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flex: "none",
    minWidth: 24,
    minHeight: 24,
    backgroundColor: { default: "transparent", ":hover": colors.surfaceMuted },
    color: { default: colors.textMuted, ":disabled": colors.textMuted },
    borderWidth: 0,
    paddingBlock: space.s1,
    paddingInline: space.s1,
    font: "inherit",
    opacity: { default: 1, ":disabled": 0.45 },
    cursor: { default: "grab", ":disabled": "not-allowed" },
  },
  // The dragged row: "this row is momentarily not where it belongs"
  // (design.md), the same 45% opacity a disabled control already uses. No
  // shadow, no radius, no lift.
  rowDragging: {
    opacity: 0.45,
  },
  // The drop-position indicator: the same `boxShadow` mechanism
  // `rowMainCurrent` uses for its own 3px mark, turned horizontal. It marks
  // the gap immediately before this row.
  rowDropBefore: {
    boxShadow: `inset 0 3px 0 0 ${colors.accent}`,
  },
  // The same mark, on this row's trailing edge, for the one gap after the
  // last row.
  rowDropAfter: {
    boxShadow: `inset 0 -3px 0 0 ${colors.accent}`,
  },
  // The keyboard move's live region. Off screen, never `display: none`: a
  // hidden region is announced by no engine. `EntityTabs.tsx`'s own
  // move-announcer style is the precedent for this exact pattern.
  visuallyHidden: {
    position: "absolute",
    width: 1,
    height: 1,
    margin: -1,
    padding: 0,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
    borderWidth: 0,
  },
  // The foot: the three add controls. The 2px divider is the structural rule
  // between the steps above and the controls below.
  foot: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: space.s2,
    borderTopWidth: 2,
    borderTopStyle: "solid",
    borderTopColor: colors.divider,
    paddingBlock: space.s3,
    paddingInline: space.s3,
  },
  footHeading: {
    margin: 0,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    color: colors.textMuted,
  },
  pending: {
    display: "flex",
    flexDirection: "column",
    gap: space.s1,
  },
  pendingLabel: {
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    color: colors.textMuted,
  },
  pendingInput: {
    font: "inherit",
    color: "inherit",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    paddingBlock: space.s2,
    paddingInline: space.s3,
  },
  pendingHint: {
    margin: 0,
    fontSize: 12,
    color: colors.textMuted,
  },
  empty: {
    color: colors.textMuted,
    paddingBlock: space.s3,
    paddingInline: space.s3,
    marginBlock: 0,
  },
});

/** The three add controls in the rail's foot, in the palette's own order. */
const ADD_CONTROLS: { kind: StepKind; label: "stepsRail.addStep" | "stepsRail.addSubprocess" | "stepsRail.addEnd" }[] = [
  { kind: "task", label: "stepsRail.addStep" },
  { kind: "subprocess", label: "stepsRail.addSubprocess" },
  { kind: "end", label: "stepsRail.addEnd" },
];

interface Props {
  /** The step the step page holds. `ProcessSurface` owns it, so the canvas
   * and this rail cannot disagree about which step is current. */
  currentStepId: string | undefined;
  onSelectStep: (stepId: string) => void;
  /** Moves one step to a target index in the draft's own `workflow.steps` order. The rail
   * hands the row's step id and the target index. */
  onMove: (stepId: string, toIndex: number) => void;
  /** Opens the foot's name input for a kind. It writes nothing to the draft. */
  onAddStep: (kind: StepKind) => void;
  /** The pending step. The rail draws an input for a `rail` origin only. */
  pendingStep?: PendingStep | undefined;
  /** Commits a `rail` pending step. Returns the new step's id, or undefined when nothing was written. */
  onPendingCommit?: (name: string, by: "enter" | "blur") => string | undefined;
  /** Drops the pending step: Esc or an empty input. */
  onPendingClear?: () => void;
}

/** The foot's name input for one pending step (`studio-step-page`). Enter
 * commits, Esc cancels and refocuses the pressed control, a blur follows
 * `settleOnBlur`. `settled` keeps one gesture from settling twice, since
 * unmounting a focused input can fire a blur of its own. */
function PendingStepInput({
  kind,
  onCommit,
  onClear,
}: {
  kind: StepKind;
  onCommit: (name: string, by: "enter" | "blur") => string | undefined;
  onClear: () => void;
}) {
  const [text, setText] = useState("");
  const settled = useRef(false);
  const ref = useRef<HTMLInputElement>(null);
  const inputId = "studio-steps-rail-pending";
  const hintId = `${inputId}-hint`;
  useEffect(() => {
    ref.current?.focus();
  }, []);
  const cancel = () => {
    settled.current = true;
    onClear();
  };
  return (
    <div {...stylex.props(styles.pending)}>
      <label {...stylex.props(styles.pendingLabel)} htmlFor={inputId}>
        {t(pendingLabelKey(kind))}
      </label>
      <input
        ref={ref}
        id={inputId}
        type="text"
        {...stylex.props(styles.pendingInput)}
        value={text}
        aria-describedby={hintId}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (settled.current) return;
            const name = pendingName(text);
            if (name === undefined) return;
            settled.current = true;
            onCommit(name, "enter");
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            if (settled.current) return;
            cancel();
            document.getElementById(STEPS_RAIL_ADD_IDS[kind])?.focus();
          }
        }}
        onBlur={() => {
          if (settled.current) return;
          const verdict = settleOnBlur(text, document.hasFocus());
          if (verdict === "wait") return;
          settled.current = true;
          const name = pendingName(text);
          if (verdict === "commit" && name !== undefined) onCommit(name, "blur");
          else onClear();
        }}
      />
      <p {...stylex.props(styles.pendingHint)} id={hintId}>
        {t("pendingStep.hint")}
      </p>
    </div>
  );
}

/**
 * The Steps tab's leading column (`studio-step-page`: "The steps rail lists
 * each step in the draft's own order"). One ruled row per step, numbered,
 * each carrying its label and its open issue count.
 *
 * The rail lists the draft's own `workflow.steps` order. No walk over the
 * paths decides where a row stands, and a move control writes that same
 * `workflow.steps` order back, which is what the canvas's Up/Down traversal
 * and the serialized definition both read.
 */
export function StepsRail({ currentStepId, onSelectStep, onMove, onAddStep, pendingStep, onPendingCommit, onPendingClear }: Props) {
  const { draft, validation, contentLocale } = useDraft();
  const baseLocale = draft.baseLocale ?? "en";
  const ordered = draft.workflow?.steps ?? [];
  const footHeadingId = "studio-steps-rail-add";
  // The row index currently picked up, and the nearest drop gap (0..ordered.length,
  // a gap index counted in the array's own numbering: gap `i` sits immediately
  // before row `i`, and gap `ordered.length` sits after the last row).
  const [dragIndex, setDragIndex] = useState<number | undefined>(undefined);
  const [dropGap, setDropGap] = useState<number | undefined>(undefined);
  const dragging = dragIndex !== undefined;
  // The keyboard move's own announcement. The mouse-drag path never touches
  // this: the delta spec's live-region assertion covers the keyboard
  // scenario alone.
  const [announcement, setAnnouncement] = useState("");

  // A step that moves under a Fix, the walk or the canvas may stand past the
  // rail's capped height below 64rem.
  useEffect(() => {
    scrollCurrentRowIntoView(document);
  }, [currentStepId]);

  const endDrag = () => {
    setDragIndex(undefined);
    setDropGap(undefined);
  };

  return (
    <nav {...stylex.props(styles.rail)} aria-label={t("stepsRail.label")}>
      {ordered.length === 0 ? (
        <p {...stylex.props(styles.empty)}>{t("stepsRail.empty")}</p>
      ) : (
        <ol {...stylex.props(styles.list)}>
          {ordered.map((step, i) => {
            const issues = railRowIssues(validation.issues, step);
            const current = step.id !== undefined && step.id === currentStepId;
            const label = stepText(step, contentLocale, baseLocale);
            const gripDisabled = step.id === undefined || ordered.length <= 1;
            const dropBefore = dragging && dropGap === i;
            const dropAfter = dragging && dropGap === ordered.length && i === ordered.length - 1;
            return (
              <li
                key={step.id ?? `unsaved-${i}`}
                {...stylex.props(
                  styles.row,
                  i === dragIndex && styles.rowDragging,
                  dropBefore && styles.rowDropBefore,
                  dropAfter && styles.rowDropAfter,
                )}
                onDragOver={(e) => {
                  if (!dragging) return;
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const midpoint = rect.top + rect.height / 2;
                  setDropGap(e.clientY < midpoint ? i : i + 1);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIndex === undefined || dropGap === undefined) {
                    endDrag();
                    return;
                  }
                  const moved = ordered[dragIndex];
                  if (moved?.id !== undefined) {
                    const target = dropGap > dragIndex ? dropGap - 1 : dropGap;
                    onMove(moved.id, target);
                  }
                  endDrag();
                }}
              >
                <button
                  id={current ? STEPS_RAIL_CURRENT_ID : undefined}
                  type="button"
                  {...stylex.props(styles.rowMain, current && styles.rowMainCurrent)}
                  aria-current={current ? "true" : undefined}
                  disabled={step.id === undefined}
                  onClick={() => step.id !== undefined && onSelectStep(step.id)}
                >
                  <span {...stylex.props(styles.number)}>{i + 1}</span>
                  <span {...stylex.props(styles.name, current && styles.nameCurrent)}>{label}</span>
                  {issues.count > 0 && (
                    <span
                      {...stylex.props(styles.badge, issues.blocker ? styles.badgeBlocker : styles.badgeAdvisory)}
                      aria-label={`${issues.count} ${t(issues.count === 1 ? "stepsRail.issueMarkOne" : "stepsRail.issueMark")}`}
                    >
                      {issues.count}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  {...stylex.props(styles.grip)}
                  aria-label={t("stepsRail.dragHandle").replace("{step label}", label)}
                  draggable={!gripDisabled}
                  disabled={gripDisabled}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    // Firefox refuses to fire `drop` on the target at all
                    // when `dragstart` sets no payload. The move itself
                    // reads only React state, so the payload's content
                    // carries nothing.
                    e.dataTransfer.setData("text/plain", "");
                    setDragIndex(i);
                  }}
                  onDragEnd={endDrag}
                  onKeyDown={(e) => {
                    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                    e.preventDefault();
                    if (step.id === undefined) return;
                    const target = Math.max(0, Math.min(i + (e.key === "ArrowUp" ? -1 : 1), ordered.length - 1));
                    if (target === i) return;
                    setAnnouncement(t("stepsRail.movedAnnouncement").replace("{step label}", label).replace("{position}", String(target + 1)));
                    onMove(step.id, target);
                  }}
                >
                  <GripVertical size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {/* The keyboard move's announcement. Polite, and mounted always: a live
        * region added to the DOM at the same moment its text arrives is
        * announced by no engine reliably. */}
      <p {...stylex.props(styles.visuallyHidden)} role="status" aria-live="polite">
        {announcement}
      </p>
      <section {...stylex.props(styles.foot)} aria-labelledby={footHeadingId}>
        <h2 {...stylex.props(styles.footHeading)} id={footHeadingId}>
          {t("stepsRail.addLegend")}
        </h2>
        {ADD_CONTROLS.map(({ kind, label }) => (
          <button
            key={kind}
            id={STEPS_RAIL_ADD_IDS[kind]}
            type="button"
            className="btn btn-secondary"
            onClick={() => onAddStep(kind)}
          >
            {t(label)}
          </button>
        ))}
        {pendingStep?.origin === "rail" && onPendingCommit && onPendingClear && (
          <PendingStepInput
            key={pendingStep.kind}
            kind={pendingStep.kind}
            onCommit={onPendingCommit}
            onClear={onPendingClear}
          />
        )}
      </section>
    </nav>
  );
}
