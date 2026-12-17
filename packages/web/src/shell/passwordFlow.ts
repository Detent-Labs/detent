/**
 * The pure decisions of the two password screens, kept out of the components so
 * they assert without a DOM: the login change step (`LoginScreen.tsx`) and the
 * profile page's password section (`ProfilePage.tsx`).
 */
import { AppClientError } from "../api/client.js";
import type { LoginResponse, PasswordChangeReason, PasswordChangeRequired, PasswordIssue, PasswordRulesView } from "../api/types.js";
import type { CatalogKey } from "./catalog.js";
import type { Session } from "./session.js";

/** The sentence for each reason a login asks for a new password. */
const REASON_KEYS: Record<PasswordChangeReason, CatalogKey> = {
  "must-change": "login.change.mustChange",
  expired: "login.change.expired",
  policy: "login.change.policy",
};

/** Catalog keys for the reasons, in the order the server listed them. */
export function reasonKeys(reasons: readonly PasswordChangeReason[]): CatalogKey[] {
  return reasons.map((reason) => REASON_KEYS[reason]);
}

/** Whether the repeat field disagrees with the new password; the step then sends nothing. */
export function repeatMismatch(newPassword: string, repeat: string): boolean {
  return newPassword !== repeat;
}

/** What the login screen holds while a person chooses a new password. The token lives in memory alone. */
export interface ChangeStep {
  token: string;
  /** The change answer carries no email; this is what the person typed in the credentials form. */
  email: string;
  reasons: PasswordChangeReason[];
  /** The rules the current password breaks. */
  issues: PasswordIssue[];
  rules: PasswordRulesView;
}

/** The step a change answer opens. */
export function stepFromAnswer(answer: PasswordChangeRequired, email: string): ChangeStep {
  return { token: answer.changeToken, email, reasons: answer.reasons, issues: answer.issues, rules: answer.rules };
}

/** How the login change step answers a failed change request. */
export type ChangeFailure = { kind: "refused"; issues: PasswordIssue[] } | { kind: "expired" } | { kind: "generic" };

export function changeFailure(err: unknown): ChangeFailure {
  if (err instanceof AppClientError) {
    if (err.status === 401) return { kind: "expired" };
    if (err.error.type === "password-policy") return { kind: "refused", issues: err.error.issues };
  }
  return { kind: "generic" };
}

/** How the profile page's password section answers a failed change request. */
export type ProfileFailure =
  | { kind: "current-password" }
  | { kind: "refused"; issues: PasswordIssue[] }
  | { kind: "rate-limited" }
  | { kind: "unauthorized" }
  | { kind: "generic" };

export function profileFailure(err: unknown): ProfileFailure {
  if (err instanceof AppClientError) {
    if (err.status === 401) return { kind: "unauthorized" };
    switch (err.error.type) {
      case "current-password":
        return { kind: "current-password" };
      case "password-policy":
        return { kind: "refused", issues: err.error.issues };
      case "rate-limited":
        return { kind: "rate-limited" };
    }
  }
  return { kind: "generic" };
}

/** The session a change answer stores. */
export function sessionFromChange(res: LoginResponse): Session {
  return { token: res.token, actorId: res.actor.id, roles: res.actor.roles };
}

/** The three profile password fields. */
export interface PasswordFields {
  current: string;
  next: string;
  repeat: string;
}

/** Emptied after a success. */
export const EMPTY_PASSWORD_FIELDS: PasswordFields = { current: "", next: "", repeat: "" };

/** The fields after a change request: a success empties all three, every failure keeps what was typed. */
export function afterPasswordChange(fields: PasswordFields, outcome: { kind: "changed" } | ProfileFailure): PasswordFields {
  return outcome.kind === "changed" ? EMPTY_PASSWORD_FIELDS : fields;
}
