import type { UserSummary } from "../api/types.js";

const DAY_MS = 86_400_000;

/** What the password editor's checkboxes hold. The two `state*` flags seed from the account; `setMustChange` is the first group's box. */
export interface PasswordEditorDraft {
  setMustChange: boolean;
  stateMustChange: boolean;
  stateExempt: boolean;
}

/** The editor's seed: the set-password box ticked unless the account is exempt, the state boxes as stored. */
export function seedPasswordEditor(user: Pick<UserSummary, "mustChangePassword" | "passwordExempt">): PasswordEditorDraft {
  return { setMustChange: !user.passwordExempt, stateMustChange: user.mustChangePassword, stateExempt: user.passwordExempt };
}

/**
 * Which boxes the editor disables. A ticked exemption locks both must-change
 * boxes; a ticked mark locks the exemption box. The first group's box has no
 * lock on the exemption: it starts ticked, and a lock there would disable the
 * exemption of every ordinary account.
 */
export function editorLocks(draft: PasswordEditorDraft): { setMustChange: boolean; stateMustChange: boolean; stateExempt: boolean } {
  return { setMustChange: draft.stateExempt, stateMustChange: draft.stateExempt, stateExempt: draft.stateMustChange };
}

/** The `mustChange` a password set sends: a locked box reads unticked. */
export function mustChangeToSend(draft: PasswordEditorDraft): boolean {
  return editorLocks(draft).setMustChange ? false : draft.setMustChange;
}

/** The body for `PATCH /admin/users/:id/password-state`: only the flags that differ from the account. Undefined when nothing changed. */
export function stateChanges(
  user: Pick<UserSummary, "mustChangePassword" | "passwordExempt">,
  draft: PasswordEditorDraft,
): { mustChange?: boolean; exempt?: boolean } | undefined {
  const body: { mustChange?: boolean; exempt?: boolean } = {};
  if (draft.stateMustChange !== user.mustChangePassword) body.mustChange = draft.stateMustChange;
  if (draft.stateExempt !== user.passwordExempt) body.exempt = draft.stateExempt;
  return Object.keys(body).length === 0 ? undefined : body;
}

/** True on the signed-in operator's own row, where a set password ends their session. */
export function isOwnRow(user: Pick<UserSummary, "userId">, actorId: string | undefined): boolean {
  return actorId !== undefined && user.userId === actorId;
}

export type PasswordStateLine = "marked" | "exempt" | "expired";

/** The one plain line under the stamp. Order: marked, exempt, expired, none. */
export function passwordStateLine(
  user: Pick<UserSummary, "mustChangePassword" | "passwordExempt" | "passwordChangedAt">,
  expiryDays: number | null | undefined,
  now: number,
): PasswordStateLine | undefined {
  if (user.mustChangePassword) return "marked";
  if (user.passwordExempt) return "exempt";
  if (expiryDays && user.passwordChangedAt) {
    const changed = Date.parse(user.passwordChangedAt);
    if (!Number.isNaN(changed) && changed + expiryDays * DAY_MS <= now) return "expired";
  }
  return undefined;
}

/** Replaces the row the route answered for. A row the list no longer holds is added at the end. */
export function applyRowAnswer(items: UserSummary[], answer: UserSummary): UserSummary[] {
  return items.some((u) => u.userId === answer.userId) ? items.map((u) => (u.userId === answer.userId ? answer : u)) : [...items, answer];
}
