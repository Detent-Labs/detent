/**
 * The steps rail filter's rules (`studio-step-page`: "The steps rail filters
 * its rows by name"). Pure, so one answer drives the rows, the grips, the
 * status count and the clearing.
 */

/** A draft with more steps than this shows the filter input. */
const RAIL_FILTER_AFTER = 5;

/** Whether the filter input shows for a draft of this size. */
export function railFilterShows(stepCount: number): boolean {
  return stepCount > RAIL_FILTER_AFTER;
}

/** The query as compared: outer spaces off, case folded. */
function normalizeQuery(query: string): string {
  return query.trim().toLowerCase();
}

/** Whether the query applies: its input shows and it holds text. A query that
 * outlives its input hides no row and disables no grip. */
export function queryApplies(stepCount: number, query: string): boolean {
  return railFilterShows(stepCount) && normalizeQuery(query).length > 0;
}

/** Whether a row's printed label keeps the query. Never reads a step key. */
export function labelMatches(label: string, query: string): boolean {
  return label.toLowerCase().includes(normalizeQuery(query));
}

/** The rows the query keeps, each with its index in the whole draft. */
export function filterRows<T>(rows: readonly T[], labelOf: (row: T) => string, query: string): { row: T; index: number }[] {
  const all = rows.map((row, index) => ({ row, index }));
  if (!queryApplies(rows.length, query)) return all;
  return all.filter(({ row }) => labelMatches(labelOf(row), query));
}

/** Whether a change of the current step empties the query: the query applies
 * and hides the new current step's row. A step that stands nowhere in the
 * draft hides nothing. */
export function currentMoveClears(stepCount: number, query: string, currentLabel: string | undefined): boolean {
  if (currentLabel === undefined) return false;
  return queryApplies(stepCount, query) && !labelMatches(currentLabel, query);
}

/** Puts each scrolling box back at its top, so no match hides above it. */
export function rewindBoxes(boxes: readonly ({ scrollTop: number } | null)[]): void {
  for (const box of boxes) if (box !== null) box.scrollTop = 0;
}
