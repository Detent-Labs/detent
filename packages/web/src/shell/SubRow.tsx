import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { nextTabIndex } from "form-ui";
import { colors, focus, space } from "form-ui/tokens.stylex";

const styles = stylex.create({
  // One line at every width, scrolling sideways in its own container rather
  // than wrapping, as the form tab strip does. `overflowX` resolves
  // `overflow-y` to `auto` as well, so `focus.reach` pads both axes and the
  // scroll padding keeps that room when a focus scroll stops short of either
  // end (`studio-focus-ring-clipping`). The 2px divider under it is the rule
  // between the sub-row and the view body.
  row: {
    display: "flex",
    alignItems: "stretch",
    flexWrap: "nowrap",
    flex: "none",
    gap: space.s1,
    paddingBlock: focus.reach,
    paddingInline: focus.reach,
    scrollPaddingInline: focus.reach,
    overflowX: "auto",
    overscrollBehavior: "contain",
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: colors.divider,
  },
  // `FormTabStrip.tsx`'s own tab: 14px pinned text with an explicit 1.5, so
  // the entry does not depend on an ambient size.
  tab: {
    display: "flex",
    alignItems: "baseline",
    gap: space.s2,
    flex: "none",
    whiteSpace: "nowrap",
    backgroundColor: { default: "transparent", ":hover": colors.surfaceMuted },
    color: "inherit",
    borderWidth: 0,
    paddingBlock: space.s2,
    paddingInline: space.s3,
    fontFamily: "inherit",
    fontSize: 14,
    lineHeight: 1.5,
    textAlign: "left",
    cursor: "pointer",
  },
  // The open entry: the accent rule under it plus weight 800, the written
  // face's own second weight and no third.
  tabSelected: {
    fontWeight: 800,
    boxShadow: `inset 0 -2px 0 ${colors.accent}`,
  },
});

interface Props<V extends string> {
  /** The views, in sub-row order, each with its catalog label. */
  views: readonly { id: V; label: string }[];
  open: V;
  onOpen: (view: V) => void;
  /** An entry's own element id. */
  tabDomId: (view: V) => string;
  /** The id of the view body an entry controls. */
  panelDomId: (view: V) => string;
  /** The tablist's accessible name. */
  label: string;
}

/**
 * The strip of a tab's own views, under the tab row (`studio-process-tabs`:
 * "A sub-row holds a tab's views"). The studio's Fields and Settings tabs and
 * the admin Users screen carry one.
 *
 * The keyboard model is the plain-button pattern `spa-accessibility` gives an
 * ordinary tab set: each entry is its own stop in the tab order, and a
 * `<button>`'s own Enter and Space handling opens the focused one. No entry
 * carries a `tabindex`. The arrow keys, `Home` and `End` also move focus,
 * through `form-ui`'s `nextTabIndex`, as on the form tab strip. The entry
 * prints no count.
 */
export function SubRow<V extends string>({ views, open, onOpen, tabDomId, panelDomId, label }: Props<V>) {
  const tabRefs = useRef(new Map<V, HTMLButtonElement>());

  // The open entry rests in view on mount and on every view switch: at a
  // narrow width the row scrolls sideways, and a deep link can name an entry
  // past its right edge. `ProcessTabRow.tsx`'s `scrollTabIntoRow` makes the
  // same call.
  useLayoutEffect(() => {
    tabRefs.current.get(open)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }, [open]);

  // Arrow keys, `Home` and `End` move focus alone; they open no view.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const from = buttons.findIndex((b) => b === e.target);
    const next = nextTabIndex(e.key, from, buttons.length);
    if (next === undefined) return;
    e.preventDefault();
    buttons[next]?.focus();
  };

  return (
    <div {...stylex.props(styles.row)} role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {views.map((view) => {
        const selected = view.id === open;
        return (
          <button
            key={view.id}
            ref={(el) => {
              if (el === null) tabRefs.current.delete(view.id);
              else tabRefs.current.set(view.id, el);
            }}
            id={tabDomId(view.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelDomId(view.id)}
            {...stylex.props(styles.tab, selected && styles.tabSelected)}
            onClick={() => onOpen(view.id)}
          >
            {view.label}
          </button>
        );
      })}
    </div>
  );
}
