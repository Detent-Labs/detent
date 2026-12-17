/**
 * Maps a thrown value from the Runtime API Layer to a plain
 * `{status, body}` shape. `routes.ts` (and its `admin-routes.ts`/
 * `studio-routes.ts` siblings) hand this whatever they catch, plus the
 * request's method and path, and turn the result into a real `Response`.
 * Every typed error below gets a specific status. Anything else — a
 * `Bun.sql` error, a plugin handler's throw, a programming fault — falls
 * back to 500 with a message-free body (`{ error: { type: "internal" } }`,
 * the shape `ConcurrencyConflict` already uses) and is logged server-side
 * with its message, its stack, and the request's method and path: the
 * client learns the request failed, the operator learns why. The Runtime API
 * Layer's not-found conditions are the one exception carved out of that
 * fallback — typed as `NotFoundError` and kept message-bearing at 500 (not
 * 404; see design.md's "Keep not-found at 500" and the recorded open
 * question), so that spec-pinned scenario survives the fallback going
 * message-free.
 */
import {
  SubmissionValidationError,
  GuardRefused,
  ConcurrencyConflict,
  PinMismatch,
  NotAssignedError,
  NotACandidateError,
  AlreadyClaimedError,
  NotClaimedError,
  NotClaimantError,
  UnknownDelegateError,
  ReportOwnerInvariantError,
  CollaborationDisabledError,
} from "../runtime/api.js";
import { ActorResolutionError } from "../auth/resolve.js";
import { AuthorizationError } from "../auth/authorize.js";
import {
  CrossProcessValidationError,
  CelValidationError,
  RegistryValidationError,
  AssignmentRegistryValidationError,
  DataSourceRegistryValidationError,
  GroupScopeValidationError,
} from "../engine/definitions.js";
import { DurationValidationError, CompileValidationError } from "../schema/compile.js";
import { DraftConflictError } from "../engine/drafts.js";
import { MigrationPlanError } from "../engine/migration.js";
import { PasswordPolicyError } from "../auth/password-policy.js";
import { CurrentPasswordError, PasswordStateConflictError } from "../auth/users.js";
import { ZodError } from "zod";
import { RequestShapeError, NotFoundError, InstanceNotRunningError, InstanceRunningError, UnknownActorError } from "../errors.js";
import { log } from "../log.js";

export type HttpResult = { status: number; body: unknown };

/** The shared 404 shape every not-found route response uses. Status is always 404 — every existing call site needs no other. */
export function notFound(message: string): HttpResult {
  return { status: 404, body: { error: { type: "not-found", message } } };
}

/**
 * The one route whose success response is not JSON: an attachment download.
 * `handleGetAttachment` alone returns this, on success; its own errors still
 * map to a plain `HttpResult` through `mapError` like every other route. See
 * `add-instance-attachments`'s design.md, "The download route breaks the
 * JSON-only response envelope".
 *
 * `filename` is optional because `handleMetrics` returns this shape too. A
 * result carrying one gets `Content-Disposition: attachment`; a scrape, which
 * carries none, does not.
 */
export type HttpBinaryResult = { status: number; contentType: string; data: Uint8Array; filename?: string };

/** Method and path of the request being mapped, threaded in so the fallback's log entry is actionable — a stack with no request is not. */
export type ErrorContext = { method: string; path: string };

export { RequestShapeError, NotFoundError, InstanceNotRunningError, InstanceRunningError };

type IssuesMapping = { ctor: new (...args: any[]) => Error & { issues: unknown }; status: number; type: string };
type MessageMapping = { ctor: new (...args: any[]) => Error; status: number; type: string };

const ISSUES_ERRORS: IssuesMapping[] = [
  { ctor: SubmissionValidationError, status: 422, type: "validation" },
  { ctor: RegistryValidationError, status: 422, type: "registry-validation" },
  { ctor: AssignmentRegistryValidationError, status: 422, type: "registry-validation" },
  { ctor: DataSourceRegistryValidationError, status: 422, type: "registry-validation" },
  { ctor: GroupScopeValidationError, status: 422, type: "group-scope-validation" },
  { ctor: CelValidationError, status: 422, type: "cel-validation" },
  { ctor: DurationValidationError, status: 422, type: "duration-validation" },
  { ctor: CompileValidationError, status: 422, type: "compile-validation" },
  { ctor: PasswordPolicyError, status: 422, type: "password-policy" },
  { ctor: ZodError, status: 422, type: "schema-validation" },
];

const MESSAGE_ERRORS: MessageMapping[] = [
  { ctor: RequestShapeError, status: 400, type: "request-shape" },
  { ctor: CrossProcessValidationError, status: 422, type: "cross-process-validation" },
  { ctor: GuardRefused, status: 409, type: "guard-refused" },
  { ctor: InstanceNotRunningError, status: 409, type: "instance-not-running" },
  { ctor: InstanceRunningError, status: 409, type: "instance-running" },
  { ctor: CollaborationDisabledError, status: 409, type: "collaboration-disabled" },
  { ctor: PinMismatch, status: 500, type: "internal" },
  { ctor: NotFoundError, status: 500, type: "internal" },
  { ctor: ActorResolutionError, status: 401, type: "actor-resolution" },
  { ctor: CurrentPasswordError, status: 422, type: "current-password" },
  { ctor: PasswordStateConflictError, status: 400, type: "password-state-conflict" },
  { ctor: AuthorizationError, status: 403, type: "authorization" },
  { ctor: NotAssignedError, status: 403, type: "not-assigned" },
  { ctor: NotACandidateError, status: 403, type: "not-a-candidate" },
  { ctor: AlreadyClaimedError, status: 403, type: "already-claimed" },
  { ctor: NotClaimedError, status: 403, type: "not-claimed" },
  { ctor: NotClaimantError, status: 403, type: "not-claimant" },
  // 422 rather than 404: the request's shape is right and the instance exists.
  // What the engine refuses is the content of one field. The message names the
  // target, so an operator who mistyped an id sees which one.
  { ctor: UnknownDelegateError, status: 422, type: "unknown-delegate" },
  // Same reasoning for a visibility revoke or grant naming an account the
  // directory does not hold. A restore never raises it.
  { ctor: UnknownActorError, status: 422, type: "unknown-actor" },
  { ctor: DraftConflictError, status: 409, type: "draft-conflict" },
  { ctor: MigrationPlanError, status: 409, type: "migration-plan" },
  { ctor: ReportOwnerInvariantError, status: 409, type: "report-owner-invariant" },
];

export function mapError(err: unknown, ctx?: ErrorContext): HttpResult {
  const issues = ISSUES_ERRORS.find((e) => err instanceof e.ctor);
  if (issues) {
    return { status: issues.status, body: { error: { type: issues.type, issues: (err as { issues: unknown }).issues } } };
  }
  if (err instanceof ConcurrencyConflict) {
    return { status: 409, body: { error: { type: "concurrency-conflict" } } };
  }
  const message = MESSAGE_ERRORS.find((e) => err instanceof e.ctor);
  if (message) {
    return { status: message.status, body: { error: { type: message.type, message: (err as Error).message } } };
  }
  // Unrecognized: a Bun.sql error naming relations/columns/constraints, a
  // plugin handler's throw, a programming fault. Logged in full server-side
  // — the operator's only trace of it — and disclosed to the client as
  // nothing but the fact that something failed.
  log.error("unhandled error", {
    method: ctx?.method,
    path: ctx?.path,
    name: err instanceof Error ? err.name : undefined,
    message: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  return { status: 500, body: { error: { type: "internal" } } };
}
