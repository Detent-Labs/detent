/**
 * The types every area shares, of two different kinds.
 *
 * Most of what follows are domain types split per area on purpose: each
 * declares only the fields it reads, off different endpoints with different
 * projections, so pairs that look identical today will drift.
 *
 * `VersionSummary`, `InstanceRecordElement` and `InstanceRecordPage` are the
 * exception: each is a whole mirror of an engine type
 * (`src/engine/definitions.ts::VersionSummary`,
 * `src/runtime/api.ts::InstanceRecordElement`), not a projection of one. They
 * move when the engine type moves, and at no other time.
 */
import type { SubmissionIssue } from "form-ui";
import type { HistoryEntry, InstanceEvent } from "workflow-engine/schema";

export type { SubmissionIssue };

/** Mirrors src/engine/definitions.ts::VersionSummary. */
export interface VersionSummary {
  version: number;
  definitionHash: string;
  status: string;
  publishedAt: string;
  contractSignature?: string;
}

/** Mirrors src/runtime/api.ts::InstanceRecordElement. */
export type InstanceRecordElement = { kind: "transition"; entry: HistoryEntry } | { kind: "event"; event: InstanceEvent };

export interface InstanceRecordPage {
  items: InstanceRecordElement[];
  cursor?: string;
}

export interface Actor {
  id: string;
  roles: string[];
}

/** A session answer: `POST /auth/login` and `POST /account/password` both send one. */
export interface LoginResponse {
  token: string;
  expiresAt: string;
  actor: Actor;
}

/** Why a login asks for a new password. */
export type PasswordChangeReason = "must-change" | "expired" | "policy";

/**
 * `POST /auth/login` when the account must choose a new password first. The
 * `changeToken` signs `POST /account/password` and nothing else.
 */
export interface PasswordChangeRequired {
  passwordChangeRequired: true;
  changeToken: string;
  expiresAt: string;
  reasons: PasswordChangeReason[];
  issues: PasswordIssue[];
  rules: PasswordRulesView;
}

/** The two answers `POST /auth/login` can send. */
export type LoginAnswer = LoginResponse | PasswordChangeRequired;

/**
 * `GET`/`PATCH /account/me`, the actor's own account. A federated actor holds no
 * local account row and gets `editable: false` with `id` and `roles` alone, which
 * is why every other field is optional here rather than in two split types.
 */
export interface AccountView {
  id: string;
  roles: string[];
  editable: boolean;
  /** What to print: the stored name, or the email where the account set none. */
  displayName?: string;
  /** What the account actually set, `null` where it set nothing. The editable name box seeds from this, never from `displayName`. */
  storedDisplayName?: string | null;
  email?: string;
  managerUserId?: string;
  locale?: string;
}

/** The six settings `PUT /admin/password-policy` takes and `GET /account/password-policy` returns. `expiryDays: null` means no expiry. */
export interface PasswordRulesView {
  minLength: number;
  requiredClasses: number;
  historyCount: number;
  blockCommon: boolean;
  blockName: boolean;
  expiryDays: number | null;
}

/** One broken password rule, as `PasswordPolicyError` sends it: `{ rule, ...values }`. */
export type PasswordIssue =
  | { rule: "min-length"; min: number }
  | { rule: "max-length"; max: number }
  | { rule: "classes"; required: number; found: number }
  | { rule: "common" }
  | { rule: "contains-name" }
  | { rule: "same-as-current" }
  | { rule: "history"; count: number };

/** One located publish rejection. `loc` is a JSON path into the submitted body. */
export interface PublishIssue {
  loc: string;
  message: string;
}

/**
 * Every error type the engine can answer with, in one union.
 *
 * Not a lowest common denominator: the four packages this replaces each mapped
 * only the subset their own screens could provoke and collapsed the rest into
 * `internal`, which is why they looked like the same type wearing four names.
 * The wire carries all of these, and the engine can answer any area with any of
 * them, so an area that does not render one specially falls to its describer's
 * default branch rather than pretending the variant cannot arrive.
 */
export type ClientError =
  | { type: "validation"; issues: SubmissionIssue[] }
  | { type: "already-claimed"; message: string }
  | { type: "not-a-candidate"; message: string }
  | { type: "not-claimed"; message: string }
  | { type: "not-claimant"; message: string }
  // `POST /instances/:id/delegate` naming a target the local account directory
  // does not hold. The repair is to pick another account, so it reads as its
  // own type rather than falling to `internal` with no message at all.
  | { type: "unknown-delegate"; message: string }
  | { type: "not-assigned"; message: string }
  | { type: "guard-refused"; message: string }
  | { type: "concurrency-conflict" }
  // `POST /instances/:id/comments` or `.../attachments` refused because the
  // current step's resolved `collaboration` setting disables that field. A
  // 409: a fact about the instance's current state, not about who the actor
  // is (`CollaborationDisabledError`, `src/runtime/api.ts`).
  | { type: "collaboration-disabled"; message: string }
  | { type: "authorization"; message: string }
  | { type: "actor-resolution"; message: string }
  | { type: "request-shape"; message: string }
  | { type: "not-found"; message: string }
  | { type: "conflict"; message: string }
  | { type: "draft-conflict"; message: string }
  | { type: "migration-plan"; message: string }
  // `PATCH /admin/users/:id/roles` refusing to strip `system:admin` from the
  // account making the request. A 409, but not a concurrency one: retrying
  // changes nothing, so it reads as its own type rather than "conflict".
  | { type: "self-role-strip"; message: string }
  // `PATCH /admin/users/:id/manager` refusing a pointer. Two 400s, distinct
  // because the repair differs: pick another account, or refresh first.
  | { type: "self-manager"; message: string }
  | { type: "unknown-manager"; message: string }
  // `POST /admin/users` hitting `auth_users.email`'s UNIQUE constraint. A 409,
  // and not a concurrency one: the repair is a different address, so retrying
  // the same body changes nothing.
  | { type: "email-in-use"; message: string }
  // `DELETE /admin/groups/:groupId` refused because a published process's
  // `allowedGroups` still names the group. The wire reuses the generic
  // `"conflict"` type with a `processIds` array added; `parseErrorBody`
  // detects that shape and maps it here so the screen can resolve and name
  // the blocking processes, which the generic `{ type, message }` shape has
  // no field for.
  | { type: "group-referenced"; message: string; blockingProcessIds?: string[] }
  // Publish-time rejections. The server maps six distinct error classes here
  // (registry, CEL, duration, compile, schema, cross-process); five carry
  // located `issues`, cross-process carries a message. All six reach a
  // developer publishing or importing a definition.
  | { type: "publish-validation"; kind: string; issues: PublishIssue[] }
  // A password write the tenant's policy refuses (422). Each issue is a rule
  // name plus the values that rule reports; the area words it from its catalog.
  | { type: "password-policy"; issues: PasswordIssue[] }
  | { type: "cross-process-validation"; message: string }
  // `POST /account/password` refusing the current password sent with it (422).
  | { type: "current-password"; message: string }
  // An admin password-state write the account's state refuses (400), such as a
  // must-change mark and the exemption set on one account.
  | { type: "password-state-conflict"; message: string }
  // A route throttled by its attempt limit (429).
  | { type: "rate-limited"; message: string }
  // A fetch that never reached the server. Distinct from `internal`, which is
  // the server answering with a failure.
  | { type: "network"; message: string }
  | { type: "internal"; message: string };
