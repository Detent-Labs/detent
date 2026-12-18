import type { ProcessTab, TabView } from "../routing.js";

/** A sub-row entry's own element id, and the id of the view body it controls.
 * Both are exported so the tab body can stamp the matching `aria-labelledby`
 * on each view body without repeating the format: `tabDomId`'s pattern, one
 * level down. */
export const subTabDomId = (tab: ProcessTab, view: TabView) => `studio-subtab-${tab}-${view}`;
export const subTabPanelDomId = (tab: ProcessTab, view: TabView) => `studio-subtabpanel-${tab}-${view}`;
