import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { PanzoomObject } from "@panzoom/panzoom";
import { namedStepFor, type DraftStep } from "../draft/createStep";
import type { PendingStep } from "../draft/pendingStep";
import type { Point } from "./geometry";
import type { PathDockingEnds } from "./layout";
import type { Focus } from "./traversal";
import { PENDING_STEP_SELECTOR } from "./PendingStepNode";

type MapPendingStep = Exclude<PendingStep, { origin: "rail" }>;

interface Options {
  /** The one pending step. A `rail` origin belongs to the steps rail. */
  pendingStep: PendingStep | undefined;
  steps: readonly DraftStep[];
  contentLocale: string;
  baseLocale: string;
  svgRef: RefObject<SVGSVGElement | null>;
  panzoomRef: RefObject<PanzoomObject | null>;
  /** The canvas's own focus model: the element a focus names, and the move. */
  elementFor: (f: Focus) => Element | null;
  moveFocus: (f: Focus) => void;
  /** Hands focus and the roving stop to the canvas `<svg>` itself. */
  focusCanvas: () => void;
  /** Pans the least distance that shows a client rect whole. */
  revealRect: (rect: DOMRect) => void;
  /** The connect drop's and the way-out menu's one writer. */
  addWayOut: (
    sourceIndex: number,
    target: { at: Point; step: DraftStep },
    ends?: PathDockingEnds,
  ) => { pathId: string; targetId: string } | undefined;
  /** Focuses and announces a way out the menu added, once it draws. */
  onWayOutAdded: (added: { pathId: string; sourceId: string; targetId: string }) => void;
  onSelectStep: (stepId: string) => void;
  onPendingCommit?: ((name: string, by: "enter" | "blur") => string | undefined) | undefined;
  onPendingClear?: (() => void) | undefined;
}

/**
 * The Map tab's pending step (`studio-canvas`): what the canvas draws, the
 * scale its input undoes, the commit, Esc's return focus, and the reveal and
 * focus before the input takes a name. `CanvasView` draws `PendingStepNode`
 * from what this returns.
 */
export function usePendingNode({
  pendingStep,
  steps,
  contentLocale,
  baseLocale,
  svgRef,
  panzoomRef,
  elementFor,
  moveFocus,
  focusCanvas,
  revealRect,
  addWayOut,
  onWayOutAdded,
  onSelectStep,
  onPendingCommit,
  onPendingClear,
}: Options) {
  const pending: MapPendingStep | undefined = pendingStep !== undefined && pendingStep.origin !== "rail" ? pendingStep : undefined;

  // The canvas scale the pending node's input undoes (design D18). Panzoom
  // holds the scale outside React, so this copy follows `panzoomchange` only
  // while a pending node stands; at rest a pan or a zoom re-renders nothing.
  const [zoom, setZoom] = useState(1);
  const standsRef = useRef(false);
  /** Reads one `panzoomchange` scale. Stable, so the mount-time listener can hold it. */
  const noteScale = useCallback((scale: number) => {
    if (standsRef.current) setZoom(scale);
  }, []);
  // The scale is read again in the render that opens a pending step, so its
  // first commit draws the input at its final size. The reveal effect below
  // then pans and focuses in that same commit, before the input's own mount
  // focus (design D2). A stale copy would cost one render, and the mount focus
  // would land before the pan.
  const [openedFor, setOpenedFor] = useState<MapPendingStep | undefined>(undefined);
  if (pending !== openedFor) {
    setOpenedFor(pending);
    if (pending) setZoom(panzoomRef.current?.getScale() ?? 1);
  }

  // A step an Enter commit added from the bar or a connect drop, waiting for
  // its node to draw (design D14). The input that held focus leaves the DOM on
  // commit, so without this move focus drops to the page body.
  const [nodeFocus, setNodeFocus] = useState<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (nodeFocus === undefined || !elementFor({ kind: "step", stepId: nodeFocus })) return;
    setNodeFocus(undefined);
    moveFocus({ kind: "step", stepId: nodeFocus });
  }, [nodeFocus, steps]);

  /** Commits the pending node's name (design D15). A `bar` origin commits on
   * the screen, which returns the new step's id and selects it. A `connect` or
   * `menu` origin commits here, through `addWayOut`, after reading its source
   * step again by id: a source the draft no longer holds writes nothing. Every
   * Map commit selects the new step, after Enter and after a blur alike
   * (design D3). Only Enter moves focus. An Enter that writes nothing takes
   * Esc's focus, or the canvas when the source step is gone, since the input
   * that held focus leaves the DOM. */
  const commit = (name: string, by: "enter" | "blur") => {
    if (!pending) return;
    if (pending.origin === "bar") {
      const id = onPendingCommit?.(name, by);
      if (by !== "enter") return;
      if (id !== undefined) setNodeFocus(id);
      else escape();
      return;
    }
    onPendingClear?.();
    const sourceIndex = steps.findIndex((s) => s.id === pending.sourceStepId);
    if (sourceIndex < 0) {
      if (by === "enter") focusCanvas();
      return;
    }
    const step = namedStepFor(steps, "task", name, contentLocale, baseLocale);
    const added = addWayOut(sourceIndex, { at: pending.at, step }, pending.origin === "connect" ? pending.ends : undefined);
    if (!added) {
      if (by === "enter") escape();
      return;
    }
    onSelectStep(added.targetId);
    if (by !== "enter") return;
    if (pending.origin === "menu") onWayOutAdded({ ...added, sourceId: pending.sourceStepId });
    else setNodeFocus(added.targetId);
  };

  /** Esc's return focus (design D2): the bar control that opened the pending
   * step, the canvas after a bar drag, or the source step. */
  const escape = () => {
    if (!pending) return;
    if (pending.origin !== "bar") moveFocus({ kind: "step", stepId: pending.sourceStepId });
    else if (pending.returnFocus.kind === "element") document.getElementById(pending.returnFocus.id)?.focus();
    else focusCanvas();
  };

  // Before the pending input takes focus, the canvas pans by the least
  // distance that shows the pending node whole (design D2). Layout, not
  // passive, as the `pendingPath` effect is: a passive effect loses a race
  // with the way-out menu's own focus return, and the input would blur empty.
  // The scale check stays as a guard: a scale that still differs costs one
  // render, so the reveal measures the input at its final size.
  const revealed = useRef<MapPendingStep | undefined>(undefined);
  useLayoutEffect(() => {
    standsRef.current = pending !== undefined;
    if (!pending) {
      revealed.current = undefined;
      return;
    }
    if (revealed.current === pending) return;
    const scale = panzoomRef.current?.getScale() ?? 1;
    if (scale !== zoom) {
      setZoom(scale);
      return;
    }
    revealed.current = pending;
    const host = svgRef.current?.querySelector<SVGGElement>(PENDING_STEP_SELECTOR);
    if (!host) return;
    revealRect(host.getBoundingClientRect());
    host.querySelector("input")?.focus({ preventScroll: true });
    // The pan shows the node inside the frame. On a phone the frame runs past
    // the Map tab's own scroll box, which can still hold the node out of
    // sight, so that box scrolls the least distance after the pan. The frame
    // clips and never scrolls, so the canvas transform stays as the pan left it.
    host.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [pending, zoom]);

  return { pending, zoom, noteScale, commit, escape };
}
