import type { UserSummary } from "../api/types.js";

const DAY_MS = 86_400_000;

/** What the password editor's checkboxes hold. The two `state*` flags seed from the account; `setMustChange` is the first group's box. */
export interface PasswordEditorDraft {
  setMustChange: boolean;
  stateMustChange: boolean;
  stateExempt: boolean;
}

/**
 * The editor's seed: the set-password box ticked unless the account is exempt
 * or the row is the operator's own, the state boxes as stored. The own row
 * starts unticked, since a mark would sign the operator out and then show the
 * change step.
 */
export function seedPasswordEditor(user: Pick<UserSummary, "mustChangePassword" | "passwordExempt">, ownRow = false): PasswordEditorDraft {
  return { setMustChange: !user.passwordExempt && !ownRow, stateMustChange: user.mustChangePassword, stateExempt: user.passwordExempt };
}

/**
 * The draft the editor keeps after a password set, or `undefined` to close it.
 * An unsaved edit in the second group (it differs from the account before the
 * set) stays, so the set does not discard it.
 */
export function draftAfterPasswordSet(
  user: Pick<UserSummary, "mustChangePassword" | "passwordExempt">,
  draft: PasswordEditorDraft,
): PasswordEditorDraft | undefined {
  return stateChanges(user, draft) ? draft : undefined;
}

/** The `mustChange` a new account's form starts with. */
export const NEW_ACCOUNT_MUST_CHANGE = true;

/**
 * Which boxes the editor disables. The first group's box locks on the stored
 * exemption alone, since a password set carries no unsaved state of the
 * second group. Inside the second group a ticked exemption locks the mark box
 * and a ticked mark locks the exemption box. The first group's box never
 * locks the exemption: it starts ticked, and a lock there would disable the
 * exemption of every ordinary account.
 */
export function editorLocks(
  user: Pick<UserSummary, "passwordExempt">,
  draft: PasswordEditorDraft,
): { setMustChange: boolean; stateMustChange: boolean; stateExempt: boolean } {
  return { setMustChange: user.passwordExempt, stateMustChange: draft.stateExempt, stateExempt: draft.stateMustChange };
}

/** The `mustChange` a password set sends: a locked box reads unticked. */
export function mustChangeToSend(user: Pick<UserSummary, "passwordExempt">, draft: PasswordEditorDraft): boolean {
  return editorLocks(user, draft).setMustChange ? false : draft.setMustChange;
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
