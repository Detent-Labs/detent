/**
 * The shared half of the HTTP client: the API base, the error type every area
 * throws, error-body parsing, and the one authenticated `request`. An area
 * keeps its own route functions and its own domain types on top of this.
 *
 * Login lives here rather than in an area, because the shell owns the login
 * screen and must not import downward from an area.
 */
import type { AccountView, ClientError, InstanceRecordPage, LoginAnswer, LoginResponse, PasswordChangeRequired, PasswordIssue, PasswordRulesView, PublishIssue, SubmissionIssue } from "./types.js";

/** Same-origin by default (the engine serves this bundle); override for local dev via VITE_API_URL. */
export const API_BASE = import.meta.env.VITE_API_URL ?? "";

/** Thrown by every request below; `.error` is the typed, display-ready shape. `.status` is the HTTP status (undefined on a network failure). */
export class AppClientError extends Error {
  constructor(
    readonly error: ClientError,
    readonly status?: number,
  ) {
    super(error.type);
    this.name = "AppClientError";
  }
}

/** The server's publish rejections carry either `loc` or a `path` array; both become `loc`. */
function toPublishIssues(raw: unknown): PublishIssue[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((i) => {
    const issue = i as { loc?: unknown; path?: unknown; message?: unknown };
    const loc = typeof issue.loc === "string" ? issue.loc : Array.isArray(issue.path) ? issue.path.join(".") : "";
    return { loc, message: typeof issue.message === "string" ? issue.message : JSON.stringify(i) };
  });
}

/** The numeric values each rule's sentence prints; an issue without them cannot be stated. */
const PASSWORD_RULES: Record<string, readonly string[]> = {
  "min-length": ["min"],
  "max-length": ["max"],
  classes: ["required", "found"],
  common: [],
  "contains-name": [],
  "same-as-current": [],
  history: ["count"],
};

/** Keeps the issues this client can state; an unknown rule or a missing value drops rather than printing a machine key or "undefined". */
function toPasswordIssues(raw: unknown): PasswordIssue[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((i): i is PasswordIssue => {
    if (typeof i !== "object" || i === null) return false;
    const values = PASSWORD_RULES[(i as { rule?: string }).rule ?? ""];
    return values !== undefined && values.every((k) => typeof (i as Record<string, unknown>)[k] === "number");
  });
}

/**
 * Every one of these kinds returns the byte-identical `{type, message}`
 * shape below — the type itself IS the payload, so a membership check
 * replaces one `case` label per kind that would otherwise carry no per-type
 * information over the `Set` lookup.
 */
const PASSTHROUGH = new Set<ClientError["type"]>([
  "already-claimed",
  "not-a-candidate",
  "not-claimed",
  "not-claimant",
  "unknown-delegate",
  "not-assigned",
  "guard-refused",
  "collaboration-disabled",
  "authorization",
  "actor-resolution",
  "request-shape",
  "not-found",
  "conflict",
  "draft-conflict",
  "migration-plan",
  "self-role-strip",
  "self-manager",
  "unknown-manager",
  "email-in-use",
  "cross-process-validation",
  "current-password",
  "password-state-conflict",
  "rate-limited",
]);

/** The server's seven publish-time error classes collapse to one `ClientError` shape; six of the seven (all but `cross-process-validation`, folded into `PASSTHROUGH` above) land here. */
const PUBLISH_VALIDATION = new Set(["registry-validation", "cel-validation", "duration-validation", "compile-validation", "schema-validation", "group-scope-validation"]);

export async function parseErrorBody(res: Response): Promise<ClientError> {
  let parsed: { error?: { type?: string; message?: string; issues?: unknown[]; processIds?: unknown[] } } | undefined;
  try {
    parsed = (await res.json()) as typeof parsed;
  } catch {
    // response body wasn't JSON — fall through to the generic mapping below
  }
  const err = parsed?.error;
  const message = err?.message ?? `HTTP ${res.status}`;
  const type = err?.type;
  // The group-delete 409 reuses the generic "conflict" wire type with a
  // `processIds` array added, rather than minting a fresh discriminant
  // (design.md's "The group-delete 409's wire error.type stays the generic
  // conflict"). Detected by body shape, before PASSTHROUGH would otherwise
  // consume it and drop `processIds`. Any other `"conflict"` 409 — including
  // one this same route answers with no structured ids — carries no
  // `processIds` array and falls through unchanged below.
  if (type === "conflict" && Array.isArray(err?.processIds)) {
    return {
      type: "group-referenced",
      message,
      blockingProcessIds: err.processIds.filter((x): x is string => typeof x === "string"),
    };
  }
  if (type !== undefined && PASSTHROUGH.has(type as ClientError["type"])) {
    return { type, message } as ClientError;
  }
  if (type !== undefined && PUBLISH_VALIDATION.has(type)) {
    return { type: "publish-validation", kind: type, issues: toPublishIssues(err?.issues) };
  }
  if (type === "validation") {
    return { type: "validation", issues: (err?.issues ?? []) as SubmissionIssue[] };
  }
  if (type === "password-policy") {
    return { type: "password-policy", issues: toPasswordIssues(err?.issues) };
  }
  if (type === "concurrency-conflict") {
    return { type: "concurrency-conflict" };
  }
  return { type: "internal", message };
}

/**
 * Tokens a password change replaced, `old -> next`. A screen keeps passing the
 * token it was built with; `request` sends the newest one in its place. The map
 * lives for the life of the page, so a reload starts with none.
 */
const rotations = new Map<string, string>();

/** Records that `from` has been replaced by `to`. */
export function rotateToken(from: string, to: string): void {
  if (from !== to) rotations.set(from, to);
}

/** The newest token that replaced `token`, or `token` itself when none did. */
export function newestToken(token: string): string {
  const seen = new Set<string>();
  let current = token;
  for (let next = rotations.get(current); next !== undefined && !seen.has(current); next = rotations.get(current)) {
    seen.add(current);
    current = next;
  }
  return current;
}

/** Forgets every rotation. Tests only; a page never needs it. */
export function clearRotations(): void {
  rotations.clear();
}

/**
 * Listeners notified whenever an authenticated `request()` answers 403. The
 * shell subscribes here so role removals clear stale UI without wiring every
 * area's error path to session state.
 */
const forbiddenListeners = new Set<() => void>();

/** Subscribes `listener` to authenticated 403 answers. Returns an unsubscribe callback. */
export function onForbidden(listener: () => void): () => void {
  forbiddenListeners.add(listener);
  return () => {
    forbiddenListeners.delete(listener);
  };
}

/** Drops every 403 listener. Tests only; a page unsubscribes through `onForbidden`'s return value. */
export function clearForbiddenListeners(): void {
  forbiddenListeners.clear();
}

async function send(path: string, token: string | undefined, init: RequestInit | undefined): Promise<Response> {
  try {
    return await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { ...init?.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  } catch (err) {
    throw new AppClientError({ type: "network", message: err instanceof Error ? err.message : String(err) });
  }
}

export async function request(path: string, token: string | undefined, init?: RequestInit): Promise<Response> {
  const sent = token === undefined ? undefined : newestToken(token);
  let res = await send(path, sent, init);
  // A password change elsewhere in this page rotated the token while this request
  // was in flight, so the old token answered 401. The newest one is tried once;
  // a 401 on that stays a 401.
  if (res.status === 401 && token !== undefined && sent !== undefined) {
    const latest = newestToken(token);
    if (latest !== sent) res = await send(path, latest, init);
  }
  if (res.status === 403 && token !== undefined) {
    for (const listener of forbiddenListeners) listener();
  }
  if (!res.ok) throw new AppClientError(await parseErrorBody(res), res.status);
  return res;
}

/** Every GET route that returns JSON as-is fits this one line; the four area clients call it instead of repeating it. */
export async function getJson<T>(path: string, token: string): Promise<T> {
  const res = await request(path, token);
  return (await res.json()) as T;
}

/** Two areas declared this byte-for-byte (admin, studio); it moved up rather than staying duplicated. */
export function getInstanceRecord(instanceId: string, token: string, opts: { limit?: number; cursor?: string } = {}): Promise<InstanceRecordPage> {
  const params = new URLSearchParams();
  if (opts.limit !== undefined) params.set("limit", String(opts.limit));
  if (opts.cursor !== undefined) params.set("cursor", opts.cursor);
  const qs = params.toString();
  return getJson(`/instances/${encodeURIComponent(instanceId)}/record${qs ? `?${qs}` : ""}`, token);
}

/** Two areas declared this identically (app, studio); it moved up rather than staying duplicated. */
export async function createInstance(processId: string, token: string): Promise<{ instanceId: string }> {
  const res = await request(`/processes/${encodeURIComponent(processId)}/instances`, token, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  return (await res.json()) as { instanceId: string };
}

/** Two areas declared this identically (app, studio); it moved up rather than staying duplicated. */
export async function submitPath(instanceId: string, pathId: string, data: Record<string, unknown>, token: string): Promise<void> {
  await request(`/instances/${encodeURIComponent(instanceId)}/submit`, token, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pathId, data }),
  });
}

/** Whether a login answered with the change step instead of a session. */
export function isChangeRequired(answer: LoginAnswer): answer is PasswordChangeRequired {
  return "passwordChangeRequired" in answer && answer.passwordChangeRequired === true;
}

export async function login(email: string, password: string): Promise<LoginAnswer> {
  const res = await request("/auth/login", undefined, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return (await res.json()) as LoginAnswer;
}

/**
 * The actor's own account. Sits beside `login` for the same reason: the shell
 * owns the session these two fill, and must not import downward from an area.
 * The route takes no id — it reads the caller's own from the token.
 */
export async function fetchAccount(token: string): Promise<AccountView> {
  const res = await request("/account/me", token);
  return (await res.json()) as AccountView;
}

/**
 * The two fields the actor owns. The route answers with the whole account, so
 * the caller refreshes its view from the response rather than assuming its own
 * change landed verbatim. `displayName: null` clears the stored name.
 */
export async function patchAccount(token: string, changes: { displayName?: string | null; locale?: string }): Promise<AccountView> {
  const res = await request("/account/me", token, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  return (await res.json()) as AccountView;
}

/**
 * `POST /account/password`. With a change token (`{ newPassword }`) it finishes a
 * login that asked for a new password; with a session token (`{ currentPassword,
 * newPassword }`) it changes the signed-in account's own. Both answer a new session.
 */
export async function changePassword(
  token: string,
  body: { newPassword: string } | { currentPassword: string; newPassword: string },
): Promise<LoginResponse> {
  const res = await request("/account/password", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await res.json()) as LoginResponse;
}

/** The effective rules a new password must meet, for the hint under the field. */
export async function fetchPasswordRules(token: string): Promise<PasswordRulesView> {
  return getJson("/account/password-policy", token);
}

/**
 * Display text for any variant, including the three that carry no `message`.
 * An area with its own copy for a variant it renders specially still uses that;
 * this is the fallback that makes `ClientError` printable everywhere.
 */
export function errorText(error: ClientError): string {
  switch (error.type) {
    case "validation":
      return `${error.issues.length} field(s) were rejected.`;
    case "publish-validation":
      return `${error.issues.length} issue(s) in ${error.kind}.`;
    case "password-policy":
      return `${error.issues.length} password rule(s) refused the password.`;
    case "concurrency-conflict":
      return "This moved on while you were working on it.";
    default:
      return error.message;
  }
}
