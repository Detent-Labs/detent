import * as stylex from "@stylexjs/stylex";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { GripVertical, Flag, Workflow, CircleCheck } from "lucide-react";
import { colors, focus, fonts, space } from "form-ui/tokens.stylex";
import { t } from "../catalog.js";
import type { EditorIssue } from "../draft/issues.js";
import { useDraft } from "../draft/store.js";
import type { DraftStep, StepKind } from "../draft/createStep.js";
import { usePendingInput } from "./shared/usePendingInput.js";
import { fill, stepText } from "./shared/optionText.js";
import { currentMoveClears, filterRows, queryApplies, railFilterShows, rewindBoxes } from "./stepsRailFilter.js";
import { pendingLabelKey, type PendingStep } from "../draft/pendingStep.js";
import { railRowIssues, scrollCurrentRowIntoView, STEPS_RAIL_ADD_IDS, STEPS_RAIL_CURRENT_ID } from "./stepRailRow.js";

/** The width below which the Steps tab stands one column, so the rail gives
 * up its own and caps its height instead of pushing the step page a screen
 * down. `EntityTabs` turns its own rail at this same width. */
const NARROW = "@media (max-width: 64rem)";

/** The rail filter's fixed block size, and the rail's top scroll padding below
 * 64rem: that size plus the focus ring's reach. One value for both. */
const FILTER_BLOCK = `calc(${space.s8} + ${space.s6})`;
const FILTER_SCROLL_CLEARANCE = `calc(${FILTER_BLOCK} + ${focus.reach})`;

const styles = stylex.create({
  // Above the breakpoint the rail is a frame: the filter stands over the rows
  // box and the foot under it, and only the rows box scrolls. Below it the rail
  // stands over the step page, where no grid bounds it, so the rail itself
  // scrolls, capped, and the foot follows the last row. The filter then sticks
  // at the rail's top, and the scroll padding clears it so a scrolled or
  // focused row never lands under it.
  // Positioned, so the visually hidden status regions stay inside its clip.
  rail: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    minHeight: 0,
    overflowY: { default: "hidden", [NARROW]: "auto" },
    overscrollBehavior: "contain",
    borderRightWidth: { default: 2, [NARROW]: 0 },
    borderRightStyle: "solid",
    borderRightColor: colors.divider,
    maxHeight: { default: "none", [NARROW]: "20rem" },
    scrollPaddingTop: { default: 0, [NARROW]: FILTER_SCROLL_CLEARANCE },
    scrollPaddingBottom: { default: 0, [NARROW]: focus.reach },
  },
  // The rows box: the one scroll box above the breakpoint. A scroll box clips
  // at its padding edge, so the padding gives the first row's focus ring its
  // top (`studio-focus-ring-clipping`, RAIL-3), and the scroll padding keeps
  // that room when a focus scroll stops mid-list.
  rows: {
    flex: { default: "1 1 auto", [NARROW]: "0 0 auto" },
    minHeight: 0,
    overflowY: { default: "auto", [NARROW]: "visible" },
    overscrollBehavior: "contain",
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
  // The row's identity, and the whole of what a press selects. A focused
  // control rises over its neighbours, so no row's wash paints over its ring.
  rowMain: {
    position: "relative",
    zIndex: { default: "auto", ":focus-visible": 1 },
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
    position: "relative",
    zIndex: { default: "auto", ":focus-visible": 1 },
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
  // A disabled button gets no mouse event. A press on a held grip goes to its
  // row, whose guard keeps the name open.
  gripHeld: {
    pointerEvents: "none",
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
  // The foot: the three add controls. A flex item under the rows box, so it
  // never covers a row. The 2px divider is the structural rule between the
  // steps above and the controls below.
  foot: {
    flex: "none",
    backgroundColor: colors.surface,
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: space.s1,
    borderTopWidth: 2,
    borderTopStyle: "solid",
    borderTopColor: colors.divider,
    paddingBlock: space.s2,
    paddingInline: space.s3,
  },
  filterBar: {
    flex: "none",
    position: { default: "static", [NARROW]: "sticky" },
    top: 0,
    // Over a focused row, which stands at 1.
    zIndex: 2,
    boxSizing: "border-box",
    blockSize: FILTER_BLOCK,
    display: "flex",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
    paddingInline: space.s3,
  },
  filterInput: {
    width: "100%",
    fontSize: 14,
    // The browser's own grey reads under 4.5:1.
    "::placeholder": { color: colors.textMuted, opacity: 1 },
  },
  kindIcon: {
    flex: "none",
    alignSelf: "center",
    display: "flex",
    color: colors.textMuted,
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
  // The global field rule draws the border, the ground and the padding, and
  // turns the border accent on focus (`DESIGN.md`, Inputs / Fields). A
  // compiled border color here would beat that focus rule.
  pendingInput: {
    fontFamily: "inherit",
    fontSize: 14,
    color: "inherit",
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

/** The foot's name input for one pending step (`studio-step-page`). The
 * shared hook owns Enter, Esc and blur. Esc refocuses the pressed control. */
function PendingStepInput({
  kind,
  onCommit,
  onClear,
}: {
  kind: StepKind;
  onCommit: (name: string, by: "enter" | "blur") => string | undefined;
  onClear: () => void;
}) {
  const { ref, inputProps } = usePendingInput({
    onCommit,
    onClear,
    onEscape: () => document.getElementById(STEPS_RAIL_ADD_IDS[kind])?.focus(),
  });
  const inputId = "studio-steps-rail-pending";
  const hintId = `${inputId}-hint`;
  // The input takes focus with `preventScroll`, and the block sits under the
  // add controls, where a capped rail can hold it out of sight. The label, the
  // input and the hint scroll into view together, inside the rail's own
  // scroll box and the page alike.
  const groupRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    groupRef.current?.scrollIntoView?.({ block: "nearest" });
  }, []);
  return (
    <div ref={groupRef} {...stylex.props(styles.pending)}>
      <label {...stylex.props(styles.pendingLabel)} htmlFor={inputId}>
        {t(pendingLabelKey(kind))}
      </label>
      <input ref={ref} id={inputId} type="text" {...stylex.props(styles.pendingInput)} {...inputProps} aria-describedby={hintId} />
      <p {...stylex.props(styles.pendingHint)} id={hintId}>
        {t("pendingStep.hint")}
      </p>
    </div>
  );
}

/**
 * The Steps tab's leading column (`studio-step-page`: "The steps rail lists
 * each step in the draft's own order"). It owns the filter's query and the two
 * events that empty it, and hands the rest to `StepsRailView`.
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
  const [query, setQuery] = useState("");
  const [seenCurrentId, setSeenCurrentId] = useState(currentStepId);

  // A move of the current step to a row the query hides empties the query in
  // this same render, so the scroll effect below and the edit screen's focus
  // effect find the row. React re-renders at once on a state set in render.
  let activeQuery = query;
  if (seenCurrentId !== currentStepId) {
    setSeenCurrentId(currentStepId);
    const current = ordered.find((step) => step.id !== undefined && step.id === currentStepId);
    const label = current === undefined ? undefined : stepText(current, contentLocale, baseLocale);
    if (currentMoveClears(ordered.length, query, label)) {
      setQuery("");
      activeQuery = "";
    }
  }

  // A step that moves under a Fix, the walk or the canvas may stand past the
  // rail's capped height below 64rem.
  useEffect(() => {
    scrollCurrentRowIntoView(document);
  }, [currentStepId]);

  // A press on an add control empties the query, so the full list stands
  // before the name is typed. The current row then comes back into view. A
  // layout effect runs before the foot's input scrolls itself into view, which
  // therefore wins where the rail is capped.
  const currentRowDue = useRef(false);
  useLayoutEffect(() => {
    if (!currentRowDue.current) return;
    currentRowDue.current = false;
    scrollCurrentRowIntoView(document);
  });
  const addStep = (kind: StepKind) => {
    currentRowDue.current = queryApplies(ordered.length, query);
    setQuery("");
    onAddStep(kind);
  };

  return (
    <StepsRailView
      steps={ordered}
      issues={validation.issues}
      initialStepId={draft.workflow?.initialStep}
      contentLocale={contentLocale}
      baseLocale={baseLocale}
      currentStepId={currentStepId}
      query={activeQuery}
      onQueryChange={setQuery}
      onSelectStep={onSelectStep}
      onMove={onMove}
      onAddStep={addStep}
      pendingStep={pendingStep}
      onPendingCommit={onPendingCommit}
      onPendingClear={onPendingClear}
    />
  );
}

interface ViewProps extends Props {
  steps: readonly DraftStep[];
  issues: readonly EditorIssue[];
  initialStepId: string | undefined;
  contentLocale: string;
  baseLocale: string;
  /** The filter's query as held. It applies only while its input shows. */
  query: string;
  onQueryChange: (query: string) => void;
}

/** One kind icon: an `aria-hidden` wrapper whose title is the catalog word,
 * and the same word out of view so it joins the row's accessible name. */
function KindMark({ word, children }: { word: string; children: ReactNode }) {
  return (
    <>
      <span aria-hidden="true" title={word} {...stylex.props(styles.kindIcon)}>
        {children}
      </span>
      <span data-kind-mark="" {...stylex.props(styles.visuallyHidden)}>
        {word}
      </span>
    </>
  );
}

/**
 * The rail's frame, rows, status regions and foot, drawn from the query it is
 * given. Presentational: a test renders a held query through it.
 */
export function StepsRailView({
  steps: ordered,
  issues: allIssues,
  initialStepId,
  contentLocale,
  baseLocale,
  currentStepId,
  query,
  onQueryChange,
  onSelectStep,
  onMove,
  onAddStep,
  pendingStep,
  onPendingCommit,
  onPendingClear,
}: ViewProps) {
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
  // The two boxes that scroll: the rows box above the breakpoint, the rail below.
  const railRef = useRef<HTMLElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  // The foot's name input is open.
  const naming = pendingStep?.origin === "rail";
  // Each add press opens a fresh input, even for the kind already open.
  const [addPresses, setAddPresses] = useState(0);
  // A blur at mouse down would commit the name and move the pressed control
  // before the release, and the click would miss. The input keeps focus, and
  // the click moves it to the control: the blur commits, then the control acts.
  const holdName = naming ? (e: MouseEvent) => e.preventDefault() : undefined;
  const applies = queryApplies(ordered.length, query);
  const labelOf = (step: DraftStep) => stepText(step, contentLocale, baseLocale);
  const visibleSteps = filterRows(ordered, labelOf, query);
  const filterStatus = applies ? fill(t("stepsRail.filterStatus"), { shown: String(visibleSteps.length), total: String(ordered.length) }) : "";

  const endDrag = () => {
    setDragIndex(undefined);
    setDropGap(undefined);
  };

  return (
    <nav ref={railRef} {...stylex.props(styles.rail)} aria-label={t("stepsRail.label")}>
      {railFilterShows(ordered.length) && (
        <div {...stylex.props(styles.filterBar)}>
          <input
            type="search"
            aria-label={t("stepsRail.filterLabel")}
            placeholder={t("stepsRail.filterPlaceholder")}
            value={query}
            onChange={(e) => {
              onQueryChange(e.target.value);
              // A typed query starts at its first match.
              rewindBoxes([rowsRef.current, railRef.current]);
            }}
            {...stylex.props(styles.filterInput)}
          />
        </div>
      )}
      <div ref={rowsRef} {...stylex.props(styles.rows)}>
        {ordered.length === 0 ? (
          <p {...stylex.props(styles.empty)}>{t("stepsRail.empty")}</p>
        ) : visibleSteps.length === 0 ? (
          <p {...stylex.props(styles.empty)}>{t("stepsRail.filterNoMatch")}</p>
        ) : (
          <ol {...stylex.props(styles.list)}>
            {visibleSteps.map(({ row: step, index: i }) => {
              const issues = railRowIssues(allIssues, step);
              const current = step.id !== undefined && step.id === currentStepId;
              const isInitial = step.id !== undefined && step.id === initialStepId;
              const isEnd = step.terminal === true;
              const isSubprocess = step.type === "subprocess" && !isEnd;
              const label = labelOf(step);
              const gripDisabled = step.id === undefined || ordered.length <= 1 || applies || naming;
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
                  // The row and its disabled grip alike. A grip press that committed
                  // the name would enable the grips again and start a drag on the row
                  // the commit moved under the pointer.
                  onMouseDown={holdName}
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
                    onClick={(e) => {
                      if (step.id === undefined) return;
                      if (naming) e.currentTarget.focus();
                      onSelectStep(step.id);
                    }}
                  >
                    <span {...stylex.props(styles.number)}>{i + 1}</span>
                    <span {...stylex.props(styles.name, current && styles.nameCurrent)}>{label}</span>
                    {isInitial && (
                      <KindMark word={t("stepsRail.kindInitial")}>
                        <Flag size={18} strokeWidth={1.75} />
                      </KindMark>
                    )}
                    {isSubprocess && (
                      <KindMark word={t("stepsRail.kindSubprocess")}>
                        <Workflow size={18} strokeWidth={1.75} />
                      </KindMark>
                    )}
                    {isEnd && (
                      <KindMark word={t("stepsRail.kindEnd")}>
                        <CircleCheck size={18} strokeWidth={1.75} />
                      </KindMark>
                    )}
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
                    {...stylex.props(styles.grip, naming && styles.gripHeld)}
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
      </div>
      {/* The filter's result count. Polite, and mounted always, like the move
        * region below; empty while no query applies. */}
      <p {...stylex.props(styles.visuallyHidden)} role="status" aria-live="polite">
        {filterStatus}
      </p>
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
            onMouseDown={holdName}
            onClick={(e) => {
              if (naming) e.currentTarget.focus();
              setAddPresses((n) => n + 1);
              onAddStep(kind);
            }}
          >
            {t(label)}
          </button>
        ))}
        {naming && onPendingCommit && onPendingClear && (
          <PendingStepInput
            key={addPresses}
            kind={pendingStep.kind}
            onCommit={onPendingCommit}
            onClear={onPendingClear}
          />
        )}
      </section>
    </nav>
  );
}
