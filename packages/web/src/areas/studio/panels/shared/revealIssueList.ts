/** The vertical extent of a box, in viewport coordinates. */
export interface Span {
  top: number;
  bottom: number;
}

/**
 * True when a refusal must scroll the issue list to the top of the view: its head
 * stands above the view, or the Apply button that holds the focus ends below it.
 * Both are rects in viewport coordinates; `view` is the visible box.
 */
export function listNeedsReveal(list: Span, apply: Span, view: Span): boolean {
  return list.top < view.top || apply.bottom > view.bottom;
}

/** The visible box of `element`: the window, narrowed by each scrolling ancestor. */
function visibleSpan(element: HTMLElement): Span {
  const view: Span = { top: 0, bottom: window.innerHeight };
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "visible" || node.scrollHeight <= node.clientHeight) continue;
    const box = node.getBoundingClientRect();
    view.top = Math.max(view.top, box.top);
    view.bottom = Math.min(view.bottom, box.bottom);
  }
  return view;
}

/**
 * After a refused Apply, scrolls the issue list head to the top of the view when
 * the head or the focused Apply button stands out of it. Focus stays on Apply.
 */
export function revealIssueList(list: HTMLElement | null, apply: HTMLElement | null): void {
  if (list === null || apply === null) return;
  const view = visibleSpan(list);
  if (listNeedsReveal(list.getBoundingClientRect(), apply.getBoundingClientRect(), view)) {
    list.scrollIntoView({ block: "start" });
  }
}
