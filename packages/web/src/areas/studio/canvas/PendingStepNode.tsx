import { useId } from "react";
import * as stylex from "@stylexjs/stylex";
import { colors, space } from "form-ui/tokens.stylex";
import { t } from "../catalog.js";
import type { StepKind } from "../draft/createStep.js";
import { pendingLabelKey } from "../draft/pendingStep.js";
import { usePendingInput } from "../panels/shared/usePendingInput.js";
import { NODE_HEIGHT, NODE_WIDTH, type Point } from "./geometry";

/** The selector `CanvasView` finds the pending node by: its reveal, its focus
 * and its press handler read it. */
export const PENDING_STEP_SELECTOR = "[data-pending-step]";

const styles = stylex.create({
  // A dashed border means "not there yet" (`DESIGN.md`). Slate, never the
  // accent: a 2px dashed accent ring already marks a focused step.
  box: {
    fill: colors.surface,
    stroke: colors.textMuted,
    strokeWidth: 1.5,
    strokeDasharray: "6 4",
    pointerEvents: "none",
  },
  // At a small zoom the input reaches past the node, so nothing clips it.
  host: {
    overflow: "visible",
  },
  body: {
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: space.s1,
    // The host's box, the node's own 180 by 60.
    width: "100%",
    height: "100%",
    paddingInline: space.s2,
  },
  label: {
    fontSize: 11,
    lineHeight: 1.2,
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    color: colors.textMuted,
  },
  // The global field rule draws the border and the ground, and turns the
  // border accent on focus (`DESIGN.md`, Inputs / Fields). A compiled border
  // color here would beat that focus rule.
  input: {
    boxSizing: "border-box",
    width: "100%",
    margin: 0,
    fontFamily: "inherit",
    fontSize: 14,
    color: colors.text,
    paddingBlock: space.s1,
    paddingInline: space.s1,
  },
  visuallyHidden: {
    position: "absolute",
    width: 1,
    height: 1,
    margin: -1,
    padding: 0,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
  },
});

interface Props {
  kind: StepKind;
  /** The node's top-left corner, in canvas units. */
  at: Point;
  /** The canvas's current scale. The input's box scales by its inverse, so its
   * text reads at 14px at any zoom (design D18). */
  zoom: number;
  onCommit: (name: string, by: "enter" | "blur") => unknown;
  onClear: () => void;
  /** Returns focus to where the gesture began: Esc, or Enter on a blank input. */
  onEscape: () => void;
}

/**
 * A step waiting for its name on the Map tab (`studio-canvas`): a dashed node
 * at the gesture's spot, holding the name input. It carries no `canvas-node`
 * class and no `data-step-id`, so nothing that counts steps counts it. The
 * shared hook owns Enter, Esc and blur.
 */
export function PendingStepNode({ kind, at, zoom, onCommit, onClear, onEscape }: Props) {
  const { ref, inputProps } = usePendingInput({ onCommit, onClear, onEscape });
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const scale = zoom > 0 ? 1 / zoom : 1;
  return (
    <g data-pending-step="" transform={`translate(${at.x}, ${at.y})`}>
      <rect width={NODE_WIDTH} height={NODE_HEIGHT} rx={0} {...stylex.props(styles.box)} />
      {/* The scale undoes the canvas zoom for the input's box alone; the
          dashed box above keeps the canvas scale. */}
      <g transform={`scale(${scale})`}>
        <foreignObject
          x={0}
          y={0}
          width={NODE_WIDTH}
          height={NODE_HEIGHT}
          className={`panzoom-exclude ${stylex.props(styles.host).className ?? ""}`.trim()}
        >
          <div
            {...stylex.props(styles.body)}
            // A press beside the input keeps the focus in it: the default would
            // move focus to the canvas `<svg>` and settle the step.
            onMouseDown={(e) => {
              if (e.target !== ref.current) e.preventDefault();
            }}
          >
            <label htmlFor={inputId} {...stylex.props(styles.label)}>
              {t(pendingLabelKey(kind))}
            </label>
            <input ref={ref} id={inputId} type="text" {...stylex.props(styles.input)} {...inputProps} aria-describedby={hintId} />
            <p id={hintId} {...stylex.props(styles.visuallyHidden)}>
              {t("pendingStep.hint")}
            </p>
          </div>
        </foreignObject>
      </g>
    </g>
  );
}
