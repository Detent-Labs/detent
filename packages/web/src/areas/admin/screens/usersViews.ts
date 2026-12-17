/** The Users screen's two views, in sub-row order. The route's absent view means Accounts. */
export type UsersView = "accounts" | "passwordPolicy";

export const USERS_VIEWS: readonly UsersView[] = ["accounts", "passwordPolicy"];

/** An entry's own element id, and the id of the view body it controls. The `admin-` stem keeps them apart from the studio's `studio-subtab-*` ids. */
export const usersViewDomId = (view: UsersView) => `admin-users-tab-${view}`;
export const usersViewPanelDomId = (view: UsersView) => `admin-users-panel-${view}`;
