/** The vertical extent of a box, in viewport coordinates. */
export interface Span {
  top: number;
  bottom: number;
}

/** A scrolling container's vertical box, scroll padding, and pinned top sticky headers. */
export interface ScrollContainerBox {
  top: number;
  bottom: number;
  scrollPaddingTop?: number;
  scrollPaddingBottom?: number;
  stickyHeaders?: readonly Span[];
}

/** How a refusal adjusts scroll: align the list head to the top, keep focused Apply at the bottom, or do nothing. */
export type RevealMode = "none" | "list-start" | "apply-end";

/**
 * Narrows `viewport` by each scrolling container's box, scroll padding, and pinned
 * top sticky headers. Sticky elements pinned at or above the container's current
 * visible top (excluding sticky footers and full-height wrappers) advance `top`.
 */
export function computeVisibleSpan(viewport: Span, containers: readonly ScrollContainerBox[]): Span {
  const view: Span = { top: viewport.top, bottom: viewport.bottom };
  for (const container of containers) {
    let top = container.top + Math.max(0, container.scrollPaddingTop ?? 0);
    const bottom = container.bottom - Math.max(0, container.scrollPaddingBottom ?? 0);
    const headers = [...(container.stickyHeaders ?? [])].sort((a, b) => a.top - b.top);
    for (const header of headers) {
      if (header.bottom <= header.top) continue;
      if (header.top <= Math.max(container.top, top) + 1 && header.bottom < container.bottom) {
        top = Math.max(top, header.bottom);
      }
    }
    view.top = Math.max(view.top, top);
    view.bottom = Math.min(view.bottom, bottom);
  }
  return view;
}

/**
 * Decides how a refusal should scroll. When the list, input, and Apply fit in
 * `view`, scrolls the list head to `view.top` whenever either end stands outside.
 * When they exceed `view`, aligns Apply to `view.bottom` so focused Apply stays
 * reachable while showing as much of the issue list as fits above it.
 */
export function revealMode(list: Span, apply: Span, view: Span): RevealMode {
  const viewHeight = view.bottom - view.top;
  const spanHeight = apply.bottom - list.top;
  if (spanHeight <= viewHeight) {
    return list.top < view.top || apply.bottom > view.bottom ? "list-start" : "none";
  }
  if (Math.abs(apply.bottom - view.bottom) <= 1) return "none";
  return "apply-end";
}

/**
 * True when a refusal must scroll to reveal the issue list or keep focused Apply
 * in view. Both are rects in viewport coordinates; `view` is the visible box.
 */
export function listNeedsReveal(list: Span, apply: Span, view: Span): boolean {
  return revealMode(list, apply, view) !== "none";
}

function pixels(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Collects `position: sticky` sibling elements along the ancestor chain from `element` up to `boundary`. */
function stickyHeadersInside(element: HTMLElement, boundary: HTMLElement): Span[] {
  const headers: Span[] = [];
  for (let branch: HTMLElement | null = element; branch !== null && branch !== boundary; branch = branch.parentElement) {
    const parent: HTMLElement | null = branch.parentElement;
    if (parent === null) break;
    for (const sibling of Array.from(parent.children)) {
      if (sibling === branch || !(sibling instanceof HTMLElement)) continue;
      if (getComputedStyle(sibling).position !== "sticky") continue;
      const box = sibling.getBoundingClientRect();
      headers.push({ top: box.top, bottom: box.bottom });
    }
  }
  return headers;
}

/** The visible box of `element`: the window, narrowed by each scrolling ancestor, scroll padding, and sticky headers. */
function visibleSpan(element: HTMLElement): Span {
  const docEl = element.ownerDocument.documentElement;
  const docStyle = getComputedStyle(docEl);
  const viewport: Span = { top: 0, bottom: window.innerHeight };
  const containers: ScrollContainerBox[] = [
    {
      top: 0,
      bottom: window.innerHeight,
      scrollPaddingTop: pixels(docStyle.scrollPaddingTop),
      scrollPaddingBottom: pixels(docStyle.scrollPaddingBottom),
      stickyHeaders: stickyHeadersInside(element, docEl),
    },
  ];
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.overflowY === "visible" || node.scrollHeight <= node.clientHeight) continue;
    const box = node.getBoundingClientRect();
    containers.push({
      top: box.top,
      bottom: box.bottom,
      scrollPaddingTop: pixels(style.scrollPaddingTop),
      scrollPaddingBottom: pixels(style.scrollPaddingBottom),
      stickyHeaders: stickyHeadersInside(element, node),
    });
  }
  return computeVisibleSpan(viewport, containers);
}

/** Scrolls the nearest vertically scrollable ancestor (or the window) by `deltaY` pixels. */
function scrollAncestorBy(element: HTMLElement, deltaY: number): void {
  for (let node = element.parentElement; node !== null; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "visible" || node.scrollHeight <= node.clientHeight) continue;
    node.scrollTop += deltaY;
    return;
  }
  window.scrollBy(0, deltaY);
}

/**
 * After a refused Apply, reveals the issue list head when the list, input, and Apply
 * fit in view, or aligns focused Apply to the bottom of the view when they exceed it.
 * Clears sticky headers overlapping the scroll container's top. Focus stays on Apply.
 */
export function revealIssueList(list: HTMLElement | null, apply: HTMLElement | null): void {
  if (list === null || apply === null) return;
  const view = visibleSpan(list);
  const mode = revealMode(list.getBoundingClientRect(), apply.getBoundingClientRect(), view);
  if (mode === "none") return;
  if (mode === "list-start") {
    list.scrollIntoView({ block: "start" });
    const after = list.getBoundingClientRect();
    const nextView = visibleSpan(list);
    if (after.top < nextView.top - 1) scrollAncestorBy(list, after.top - nextView.top);
    return;
  }
  apply.scrollIntoView({ block: "end" });
  const after = apply.getBoundingClientRect();
  const nextView = visibleSpan(apply);
  if (after.bottom > nextView.bottom + 1) scrollAncestorBy(apply, after.bottom - nextView.bottom);
}
