/**
 * Project-local BPS user accounts, backed by the `auth_users` table
 * (`src/engine/store.ts::initSchema`). Passwords are hashed with
 * `Bun.password` (argon2id, built into Bun — no dependency). Every account
 * write is reachable over HTTP through the `system:admin`-gated
 * `/admin/users*` routes (`src/http/admin-routes.ts`): listing, creating,
 * toggling `disabled`, assigning roles, setting a manager, setting a display
 * name, and setting a password. `src/auth/cli.ts`'s header names the routes
 * one by one, and it keeps its own email-keyed commands beside them, as the
 * recovery path for a deployment where no account holds `system:admin`.
 */
import { SQL } from "bun";
import { z } from "zod";
import { sql, withTransaction } from "../engine/store.js";
import { checkAgainstStoredHashes, checkPassword, normalizePassword, PASSWORD_POLICY_BOUNDS, PasswordPolicyError, readPasswordPolicy } from "./password-policy.js";
import { ActorResolutionError } from "./resolve.js";
import { encodeCursor, decodeCursor } from "../pagination.js";
import { MAX_LIST_LIMIT, type Page } from "../engine/admin-queries.js";

/**
 * The one resolution of a user's displayable name: `COALESCE(display_name,
 * email)`. Every function here that hands a name to a caller goes through it,
 * so the login response and the admin listing cannot disagree about the same
 * account. The result is never null and never empty — `email` is `NOT NULL`,
 * and `normalizeDisplayName` keeps `""` out of the column.
 */
function resolveDisplayName(displayName: string | null, email: string): string {
  return displayName ?? email;
}

/** The bound every write path enforces: generous for a human name, still short of pathological input. */
export const DISPLAY_NAME_MAX_LENGTH = 200;

/**
 * Trim, store `NULL` rather than `""` for an empty result, and refuse a value
 * past `DISPLAY_NAME_MAX_LENGTH`. Applied on every write path (`createUser`,
 * `setDisplayName`, `setDisplayNameByEmail`, `updateAccount`), so a name the
 * HTTP routes would reject cannot enter the column through the CLI either.
 *
 * The bound throws a plain `Error` rather than an HTTP error type: this layer
 * carries no dependency on `src/http`. Both routes run `validateDisplayName`
 * before the write, so they answer 400 and never reach this throw.
 */
function normalizeDisplayName(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) throw new Error(`display name is at most ${DISPLAY_NAME_MAX_LENGTH} characters`);
  return trimmed;
}

/**
 * The trim-then-bound check a route applies before writing, so an over-long or
 * empty submission answers 400 rather than reaching `normalizeDisplayName`'s
 * throw. `null` passes through as the clear. Exported so both routes enforce
 * one bound instead of re-deriving it — two validators drift the way two
 * resolvers would.
 */
export type DisplayNameValidation = { ok: true; displayName: string | null } | { ok: false; reason: "empty" | "too-long" };

export function validateDisplayName(value: string | null): DisplayNameValidation {
  if (value === null) return { ok: true, displayName: null };
  const trimmed = value.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) return { ok: false, reason: "too-long" };
  return { ok: true, displayName: trimmed };
}

/**
 * The one rule for an address that reaches an SMTP command or a header: the
 * account writer here and the `notification.email` handler's `to` entries both
 * parse with it, so the write check and the send check cannot drift. It
 * refuses CR, LF, a space, `<`, `>` and an address with no domain dot.
 */
export const emailAddressSchema = z.string().email();

/** The password state of one account (`auth_password_state`); a missing row reads as the defaults below. */
export interface PasswordState {
  mustChange: boolean;
  exempt: boolean;
  changedAt: Date | null;
  sessionsAfter: Date | null;
}

/** Thrown when a write would leave one account both marked for a change and exempt from it. */
export class PasswordStateConflictError extends Error {
  constructor() {
    super("an account cannot both need a password change and be exempt from it");
    this.name = "PasswordStateConflictError";
  }
}

/** The engine clock truncated to whole seconds, the precision of a token's `iat`. Never the database's `now()`. */
function writeTime(): Date {
  return new Date(Math.floor(Date.now() / 1000) * 1000);
}

/** Rethrows the database's refusal of a marked exempt row as `PasswordStateConflictError`; any other error passes through. */
function rethrowStateConflict(e: unknown): never {
  if (typeof e === "object" && e !== null) {
    const err = e as { errno?: unknown; constraint?: unknown };
    if (err.errno === "23514" && err.constraint === "auth_password_state_mark_or_exempt") throw new PasswordStateConflictError();
  }
  throw e;
}

/** Thrown when a signed-in account sends a current password that does not match its stored hash. */
export class CurrentPasswordError extends Error {
  constructor() {
    super("the current password is incorrect");
    this.name = "CurrentPasswordError";
  }
}

/**
 * What a password write may carry beyond the password. `mustChange` is the mark
 * to store. `changeTokenIssuedAt` (seconds) is the `iat` of the change token
 * the write answers: the write re-checks it against the account's session
 * cutoff inside its lock and raises `ActorResolutionError` when the token is
 * spent, so one token cannot write twice.
 */
export interface PasswordWriteOptions {
  mustChange?: boolean;
  changeTokenIssuedAt?: number;
}

/**
 * The password state of `userId`. An account with no row, or no account, reads
 * as unmarked, not exempt, never changed and with no session cutoff.
 */
export async function readPasswordState(userId: string, db: SQL = sql): Promise<PasswordState> {
  const rows = (await db`SELECT must_change, exempt, changed_at, sessions_after FROM auth_password_state WHERE user_id = ${userId}`) as {
    must_change: boolean;
    exempt: boolean;
    changed_at: Date;
    sessions_after: Date | null;
  }[];
  const r = rows[0];
  if (!r) return { mustChange: false, exempt: false, changedAt: null, sessionsAfter: null };
  return { mustChange: r.must_change, exempt: r.exempt, changedAt: new Date(r.changed_at), sessionsAfter: r.sessions_after ? new Date(r.sessions_after) : null };
}

/**
 * Writes the must-change mark and the exemption, each only when given, and
 * nothing else: it ends no session and leaves an existing `changed_at` alone.
 * A row it creates takes the write time as `changed_at`. Returns the new state,
 * or `undefined` for an unknown account. A resulting state with both flags
 * raises `PasswordStateConflictError`.
 */
export async function setPasswordState(
  userId: string,
  changes: { mustChange?: boolean; exempt?: boolean },
  db: SQL = sql,
): Promise<PasswordState | undefined> {
  if (changes.mustChange === undefined && changes.exempt === undefined) {
    return (await accountExists(userId, db)) ? await readPasswordState(userId, db) : undefined;
  }
  try {
    return await withTransaction(db, async (tx) => {
      const locked = (await tx`SELECT user_id FROM auth_users WHERE user_id = ${userId} FOR UPDATE`) as unknown[];
      if (locked.length === 0) return undefined;
      const current = await readPasswordState(userId, tx);
      const mustChange = changes.mustChange ?? current.mustChange;
      const exempt = changes.exempt ?? current.exempt;
      if (mustChange && exempt) throw new PasswordStateConflictError();
      await tx`INSERT INTO auth_password_state (user_id, changed_at, must_change, exempt) VALUES (${userId}, ${writeTime()}, ${mustChange}, ${exempt})
        ON CONFLICT (user_id) DO UPDATE SET must_change = EXCLUDED.must_change, exempt = EXCLUDED.exempt`;
      return await readPasswordState(userId, tx);
    });
  } catch (e) {
    return rethrowStateConflict(e);
  }
}

/** The email-keyed sibling of `setPasswordState`, for `src/auth/cli.ts`. Throws when the email names no account. */
export async function setPasswordStateByEmail(
  email: string,
  changes: { mustChange?: boolean; exempt?: boolean },
  db: SQL = sql,
): Promise<PasswordState> {
  const userId = await userIdForEmail(email, db);
  if (!userId) throw new Error(`no such user: ${email}`);
  const state = await setPasswordState(userId, changes, db);
  if (!state) throw new Error(`no such user: ${email}`);
  return state;
}

export async function createUser(
  email: string,
  password: string,
  roles: string[] = [],
  displayName?: string | null,
  db: SQL = sql,
  options: PasswordWriteOptions = {},
): Promise<UserSummary> {
  // Checked before the hash so a refused address costs no argon2 work. A plain
  // `Error`, for the reason `normalizeDisplayName` states; the HTTP route checks first.
  if (!emailAddressSchema.safeParse(email).success) throw new Error("email is not a valid address");
  const userId = `user_${crypto.randomUUID()}`;
  // The account does not exist yet, so the name rule reads the email and display name about to be stored.
  const storedName = normalizeDisplayName(displayName);
  const candidate = normalizePassword(password);
  const { policy } = await readPasswordPolicy(db);
  const issues = checkPassword(candidate, policy, { email, displayName: storedName });
  if (issues.length > 0) throw new PasswordPolicyError(issues);
  const passwordHash = await Bun.password.hash(candidate);
  const at = writeTime();
  const row = await withTransaction(db, async (tx) => {
    await tx`INSERT INTO auth_users (user_id, email, password_hash, roles, display_name) VALUES (${userId}, ${email}, ${passwordHash}, ${db.array(roles, "TEXT")}, ${storedName})`;
    await tx`INSERT INTO auth_password_state (user_id, changed_at, must_change) VALUES (${userId}, ${at}, ${options.mustChange ?? false})`;
    return (await selectSummaryRow(userId, tx))!;
  });
  return toSummary(row);
}

/**
 * A process-lifetime dummy hash, verified against on the no-such-row path so
 * that path costs the same argon2id work as a real one. A promise, not
 * `await`ed at module scope, so importing this module (e.g. from
 * `src/auth/cli.ts`) stays synchronous — the promise settles long before any
 * real login reaches it. Generated from a random UUID so no attacker-known
 * plaintext maps to it.
 */
const DUMMY_HASH = Bun.password.hash(crypto.randomUUID());

/**
 * Unknown email, wrong password and a disabled user all return `undefined` —
 * the same generic failure, so a caller cannot learn from this function's
 * result, or from its timing, which email addresses exist or which accounts
 * are disabled. Exactly one `Bun.password.verify` runs on every path: a
 * `return` before verifying (the no-such-row shape) would make the unknown-
 * email path roughly two orders of magnitude faster than a known one.
 */
export async function verifyLogin(
  email: string,
  password: string,
  db: SQL = sql,
): Promise<{ userId: string; roles: string[]; displayName: string; email: string; storedDisplayName: string | null } | undefined> {
  const rows = (await db`SELECT user_id, email, password_hash, roles, disabled, display_name FROM auth_users WHERE email = ${email}`) as {
    user_id: string;
    email: string;
    password_hash: string;
    roles: string[];
    disabled: boolean;
    display_name: string | null;
  }[];
  const row = rows[0];
  const valid = await Bun.password.verify(normalizePassword(password), row?.password_hash ?? (await DUMMY_HASH));
  if (!row || !valid || row.disabled) return undefined;
  return { userId: row.user_id, roles: row.roles, displayName: resolveDisplayName(row.display_name, row.email), email: row.email, storedDisplayName: row.display_name };
}

/**
 * Checks a signed-in account's current password. Returns `undefined` when
 * `userId` names no account, otherwise whether the password matches. Exactly
 * one `Bun.password.verify` runs on both paths, as in `verifyLogin`.
 */
export async function verifyCurrentPassword(userId: string, password: string, db: SQL = sql): Promise<boolean | undefined> {
  const rows = (await db`SELECT password_hash FROM auth_users WHERE user_id = ${userId}`) as { password_hash: string }[];
  const hash = rows[0]?.password_hash;
  const valid = await Bun.password.verify(normalizePassword(password), hash ?? (await DUMMY_HASH));
  return hash === undefined ? undefined : valid;
}

/**
 * Writes the state row of an account that has none: the login time as
 * `changed_at`, no session cutoff, no mark. An existing row stays as it is.
 * Ends no session.
 */
export async function recordFirstLogin(userId: string, db: SQL = sql): Promise<void> {
  await db`INSERT INTO auth_password_state (user_id, changed_at) VALUES (${userId}, ${writeTime()}) ON CONFLICT (user_id) DO NOTHING`;
}

/**
 * The stored roles of `userId` when it names an enabled account and a token
 * issued at `issuedAt` (seconds, `0` when the token carries no `iat`) is not
 * older than the account's session cutoff (`auth_password_state.sessions_after`).
 * A deleted account, a disabled one and a token issued before the cutoff all
 * answer `undefined`. An account with no state row or no cutoff accepts every
 * token.
 *
 * Read by the JWT resolver behind every locally issued token, which takes its
 * actor's roles from the answer: one indexed
 * lookup, no cache, since a cached answer would hold open the gap the
 * per-request read exists to close. The cutoff is whole seconds, so a token
 * issued in the cutoff's own second passes.
 */
export async function liveSessionRoles(userId: string, issuedAt: number, db: SQL = sql): Promise<string[] | undefined> {
  const rows = (await db`SELECT u.roles FROM auth_users u LEFT JOIN auth_password_state s ON s.user_id = u.user_id
    WHERE u.user_id = ${userId} AND NOT u.disabled
      AND (s.sessions_after IS NULL OR s.sessions_after <= to_timestamp(${issuedAt}))`) as unknown[];
  const row = rows[0] as { roles: string[] } | undefined;
  return row ? [...row.roles] : undefined;
}

/**
 * The subset of `userIds` this directory holds, disabled or not. One query for
 * a caller that must ask about two ids at once — `delegateClaim` asks whether
 * the delegator resolves here and whether the target does, and a single answer
 * keeps those two facts from disagreeing.
 *
 * `disabled` is deliberately not filtered: an account taken out of service is
 * still a known identity, and delegating to it is an operator's decision, not
 * a typo. The resolver, not this function, stops that account from acting.
 */
export async function knownUserIds(userIds: string[], db: SQL = sql): Promise<Set<string>> {
  const rows = (await db`SELECT user_id FROM auth_users WHERE user_id = ANY(${db.array(userIds, "TEXT")})`) as { user_id: string }[];
  return new Set(rows.map((r) => r.user_id));
}

export async function setRoles(email: string, roles: string[], db: SQL = sql): Promise<void> {
  await db`UPDATE auth_users SET roles = ${db.array(roles, "TEXT")} WHERE email = ${email}`;
}

/**
 * Sets the password of the account holding `email`. An unknown email changes
 * nothing and raises nothing, as it always has. A password the tenant's policy
 * refuses raises `PasswordPolicyError` and leaves the stored hash as it was.
 */
export async function setPassword(email: string, password: string, db: SQL = sql, options: PasswordWriteOptions = {}): Promise<void> {
  const rows = (await db`SELECT user_id FROM auth_users WHERE email = ${email}`) as { user_id: string }[];
  const row = rows[0];
  if (!row) return;
  await replacePassword(row.user_id, password, db, options);
}

/** The most re-checks a write makes when concurrent writes keep replacing the hash it checked against. */
const MAX_PASSWORD_WRITE_ATTEMPTS = 3;

/**
 * The one password replacement behind `setPassword` and `setPasswordById`:
 * normalize, check every rule, hash, then replace under a row lock. Returns the
 * updated row, or `undefined` when the account does not exist.
 *
 * The argon2 work (same-as-current, history, the new hash) runs before the
 * transaction opens, so no verify holds the lock. The transaction locks the
 * account row and re-reads its hash. If another write replaced it since the
 * checks, they run again against the new hash, so two concurrent resets cannot
 * both pass on a stale read. A third replacement in a row raises a plain
 * `Error`, which the HTTP layer maps to a 500: sustained contention on one
 * account's password is not a state a caller can act on.
 *
 * The transaction also upserts the account's `auth_password_state` row:
 * `changed_at` and `sessions_after` take the write time, `must_change` takes
 * `options.mustChange`, and `exempt` stays. `mustChange: true` on an exempt
 * account raises `PasswordStateConflictError` before any policy or argon2 work.
 */
async function replacePassword(userId: string, password: string, db: SQL, options: PasswordWriteOptions = {}): Promise<UserRow | undefined> {
  const mustChange = options.mustChange ?? false;
  const candidate = normalizePassword(password);
  const { policy } = await readPasswordPolicy(db);
  let newHash: string | undefined;
  for (let attempt = 0; attempt < MAX_PASSWORD_WRITE_ATTEMPTS; attempt++) {
    const found = (await db`SELECT email, display_name, password_hash FROM auth_users WHERE user_id = ${userId}`) as {
      email: string;
      display_name: string | null;
      password_hash: string;
    }[];
    const account = found[0];
    if (!account) return undefined;
    if (mustChange && (await readPasswordState(userId, db)).exempt) throw new PasswordStateConflictError();
    const issues = [
      ...checkPassword(candidate, policy, { email: account.email, displayName: account.display_name }),
      ...(await checkAgainstStoredHashes(db, candidate, account.password_hash, userId, policy)),
    ];
    if (issues.length > 0) throw new PasswordPolicyError(issues);
    newHash ??= await Bun.password.hash(candidate);
    const hash = newHash;
    let result;
    try {
      result = await withTransaction(db, async (tx) => {
        const locked = (await tx`SELECT password_hash FROM auth_users WHERE user_id = ${userId} FOR UPDATE`) as { password_hash: string }[];
        const current = locked[0];
        if (!current) return { kind: "gone" as const };
        if (options.changeTokenIssuedAt !== undefined) {
          const cutoff = (await readPasswordState(userId, tx)).sessionsAfter;
          if (cutoff !== null && options.changeTokenIssuedAt <= Math.floor(cutoff.getTime() / 1000)) {
            throw new ActorResolutionError("change token already used");
          }
        }
        if (current.password_hash !== account.password_hash) return { kind: "changed" as const };
        await tx`INSERT INTO auth_password_history (user_id, password_hash) VALUES (${userId}, ${current.password_hash})`;
        await tx`DELETE FROM auth_password_history WHERE user_id = ${userId} AND ctid NOT IN (SELECT ctid FROM auth_password_history WHERE user_id = ${userId} ORDER BY set_at DESC LIMIT ${PASSWORD_POLICY_BOUNDS.historyCount.max})`;
        await tx`UPDATE auth_users SET password_hash = ${hash} WHERE user_id = ${userId}`;
        const at = writeTime();
        await tx`INSERT INTO auth_password_state (user_id, changed_at, sessions_after, must_change) VALUES (${userId}, ${at}, ${at}, ${mustChange})
          ON CONFLICT (user_id) DO UPDATE SET changed_at = EXCLUDED.changed_at, sessions_after = EXCLUDED.sessions_after, must_change = EXCLUDED.must_change`;
        return { kind: "written" as const, row: (await selectSummaryRow(userId, tx))! };
      });
    } catch (e) {
      rethrowStateConflict(e);
    }
    if (result.kind === "gone") return undefined;
    if (result.kind === "written") return result.row;
  }
  throw new Error("password changed concurrently; retry");
}

export interface UserSummary {
  userId: string;
  email: string;
  roles: string[];
  disabled: boolean;
  /** The account's manager, or `undefined` for no manager on record. One pointer to one other account, never a tree. */
  managerUserId: string | undefined;
  /** The resolved display name (`resolveDisplayName`), never null and never empty. The stored `display_name`, or the email when that column is `NULL`. */
  displayName: string;
  /** The account must change its password at its next login. `false` for an account with no state row. */
  mustChangePassword: boolean;
  /** The account is exempt from the whole login check: the must-change mark, the expiry and the policy. `false` for an account with no state row. */
  passwordExempt: boolean;
  /** When the password was last written (ISO 8601), or `null` for an account with no state row. */
  passwordChangedAt: string | null;
}

/** The column list every user-returning query below selects, so one mapper serves them all. */
interface UserRow {
  user_id: string;
  email: string;
  roles: string[];
  disabled: boolean;
  manager_user_id: string | null;
  display_name: string | null;
  /**
   * The account's own UI locale, `NULL` where it never set one. Selected by the
   * two self-scoped queries alone (`getAccountById`, `updateAccount`): the four
   * admin queries leave it out of their `SELECT`/`RETURNING` lists, and
   * `toSummary` never reads it, so `GET /admin/users` and the four
   * `/admin/users/:id/*` routes keep the body `admin-user-management` pins.
   */
  locale: string | null;
  /** The `auth_password_state` columns, `NULL` through the `LEFT JOIN` where the account has no row. */
  must_change: boolean | null;
  exempt: boolean | null;
  changed_at: Date | null;
}

const toBase = (r: UserRow): Omit<UserSummary, "mustChangePassword" | "passwordExempt" | "passwordChangedAt"> => ({
  userId: r.user_id,
  email: r.email,
  roles: r.roles,
  disabled: r.disabled,
  managerUserId: r.manager_user_id ?? undefined,
  displayName: resolveDisplayName(r.display_name, r.email),
});

const toSummary = (r: UserRow): UserSummary => ({
  ...toBase(r),
  mustChangePassword: r.must_change ?? false,
  passwordExempt: r.exempt ?? false,
  passwordChangedAt: r.changed_at ? new Date(r.changed_at).toISOString() : null,
});

/** One account's summary columns joined with its password state; `undefined` for an unknown account. */
async function selectSummaryRow(userId: string, db: SQL): Promise<UserRow | undefined> {
  const rows = (await db`SELECT u.user_id, u.email, u.roles, u.disabled, u.manager_user_id, u.display_name, s.must_change, s.exempt, s.changed_at
    FROM auth_users u LEFT JOIN auth_password_state s ON s.user_id = u.user_id WHERE u.user_id = ${userId}`) as UserRow[];
  return rows[0];
}

/** The summary of one account, or `undefined` for an unknown account. */
export async function getUserSummary(userId: string, db: SQL = sql): Promise<UserSummary | undefined> {
  const row = await selectSummaryRow(userId, db);
  return row ? toSummary(row) : undefined;
}

/**
 * Its own copy of the constant `admin-queries.ts` keeps private, for the same
 * reason `listOutbox` and `listPendingTimers` each apply one: `parseLimit`
 * returns `undefined` for an absent `limit`, and an unbounded user list is the
 * gap this default closes.
 */
const DEFAULT_LIST_LIMIT = 50;

/**
 * Accounts by email ascending, keyset-paged on `(email, user_id)` — `email` is
 * unique, but the tiebreaker keeps the tuple comparison total and matches the
 * shape `listOutbox` pages with. Never selects `password_hash`.
 */
export async function listUsers(page: { limit?: number; cursor?: string } = {}, db: SQL = sql): Promise<Page<UserSummary>> {
  const limit = Math.min(page.limit ?? DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT);
  const [cursorEmail, cursorUserId] = page.cursor ? decodeCursor(page.cursor, ["text", "text"]) : [undefined, undefined];
  const rows = (await db`
    SELECT u.user_id, u.email, u.roles, u.disabled, u.manager_user_id, u.display_name, s.must_change, s.exempt, s.changed_at
    FROM auth_users u LEFT JOIN auth_password_state s ON s.user_id = u.user_id
    WHERE (
      ${cursorEmail ?? null}::text IS NULL
      OR (u.email, u.user_id) > (${cursorEmail ?? null}::text, ${cursorUserId ?? null}::text)
    )
    ORDER BY u.email, u.user_id
    LIMIT ${limit + 1}
  `) as UserRow[];

  const hasMore = rows.length > limit;
  const pageRows = rows.slice(0, limit);
  const last = pageRows[pageRows.length - 1];
  const cursor = hasMore && last ? encodeCursor([last.email, last.user_id]) : undefined;
  return { items: pageRows.map(toSummary), cursor };
}

/**
 * Keyed by `userId`, unlike `setRoles` — the browser holds ids, never emails.
 * Replaces the whole role set: an omitted role is a removed role. Returns the
 * updated row, or `undefined` if no such `userId` exists.
 */
export async function setRolesById(userId: string, roles: string[], db: SQL = sql): Promise<UserSummary | undefined> {
  const rows = (await db`WITH u AS (UPDATE auth_users SET roles = ${db.array(roles, "TEXT")} WHERE user_id = ${userId} RETURNING user_id, email, roles, disabled, manager_user_id, display_name)
    SELECT u.user_id, u.email, u.roles, u.disabled, u.manager_user_id, u.display_name, s.must_change, s.exempt, s.changed_at
    FROM u LEFT JOIN auth_password_state s ON s.user_id = u.user_id`) as UserRow[];
  const row = rows[0];
  return row ? toSummary(row) : undefined;
}

/**
 * Keyed by `userId`, unlike `setPassword` — the browser holds ids, never
 * emails. Returns the updated row, or `undefined` if no such `userId` exists.
 * An unknown id answers `undefined` before any rule runs. A password the
 * tenant's policy refuses raises `PasswordPolicyError` and leaves the hash as
 * it was.
 *
 * Writes `password_hash`, files the replaced hash in `auth_password_history`
 * and writes the account's `auth_password_state` row (`changed_at`,
 * `sessions_after` and `must_change`). Raises `PasswordStateConflictError` for
 * `mustChange: true` on an exempt account. A reset does not touch `disabled`. It ends every session
 * token issued before the write, through the `sessions_after` cutoff
 * (`liveSessionRoles`).
 */
export async function setPasswordById(userId: string, password: string, db: SQL = sql, options: PasswordWriteOptions = {}): Promise<UserSummary | undefined> {
  const row = await replacePassword(userId, password, db, options);
  return row ? toSummary(row) : undefined;
}

/** Keyed by `userId`, unlike `setRoles`/`setPassword` — see design.md. Returns the updated row, or `undefined` if no such `userId` exists. */
export async function setDisabled(userId: string, disabled: boolean, db: SQL = sql): Promise<UserSummary | undefined> {
  const rows = (await db`WITH u AS (UPDATE auth_users SET disabled = ${disabled} WHERE user_id = ${userId} RETURNING user_id, email, roles, disabled, manager_user_id, display_name)
    SELECT u.user_id, u.email, u.roles, u.disabled, u.manager_user_id, u.display_name, s.must_change, s.exempt, s.changed_at
    FROM u LEFT JOIN auth_password_state s ON s.user_id = u.user_id`) as UserRow[];
  const row = rows[0];
  return row ? toSummary(row) : undefined;
}

/**
 * Set (or, with `null`, clear) the account's manager. Keyed by `userId` like
 * `setRolesById`. Returns the updated row, or `undefined` if no such `userId`
 * exists.
 *
 * A self-pointer is rejected here rather than by a constraint: it would name an
 * instance's starter as their own approver, which is an operator mistake rather
 * than an organizational fact. A cycle between two accounts is NOT rejected —
 * `org.manager-of-starter` reads one hop and never walks, so a cycle has no
 * effect. A `managerUserId` naming no account is refused by the column's own
 * foreign key.
 */
export async function setManagerById(userId: string, managerUserId: string | null, db: SQL = sql): Promise<UserSummary | undefined> {
  if (managerUserId !== null && managerUserId === userId) throw new SelfManagerError(userId);
  const rows = (await db`WITH u AS (UPDATE auth_users SET manager_user_id = ${managerUserId} WHERE user_id = ${userId} RETURNING user_id, email, roles, disabled, manager_user_id, display_name)
    SELECT u.user_id, u.email, u.roles, u.disabled, u.manager_user_id, u.display_name, s.must_change, s.exempt, s.changed_at
    FROM u LEFT JOIN auth_password_state s ON s.user_id = u.user_id`) as UserRow[];
  const row = rows[0];
  return row ? toSummary(row) : undefined;
}

/** Thrown by `setManagerById` when an account is pointed at itself. */
export class SelfManagerError extends Error {
  constructor(readonly userId: string) {
    super(`a user cannot be their own manager: ${userId}`);
    this.name = "SelfManagerError";
  }
}

/**
 * The email-keyed sibling of `setManagerById`, for `src/auth/cli.ts` — a human
 * types an email, never a `user_id`. `managerEmail` `null` clears the pointer.
 * Throws when either email names no account, so the CLI reports which one.
 */
export async function setManagerByEmail(email: string, managerEmail: string | null, db: SQL = sql): Promise<void> {
  const userId = await userIdForEmail(email, db);
  if (!userId) throw new Error(`no such user: ${email}`);
  let managerUserId: string | null = null;
  if (managerEmail !== null) {
    managerUserId = (await userIdForEmail(managerEmail, db)) ?? null;
    if (!managerUserId) throw new Error(`no such user: ${managerEmail}`);
  }
  await setManagerById(userId, managerUserId, db);
}

/**
 * Set (or, with `null`, clear) the account's display name. Keyed by `userId`
 * like `setRolesById`. An empty-after-trim value is normalized rather than
 * rejected: it stores as `NULL`, never `""`, so the resolution invariant holds
 * on this path as it does on `createUser`'s. A value past
 * `DISPLAY_NAME_MAX_LENGTH` throws (`normalizeDisplayName`). Turning an empty
 * submission into a 400 rather than a `NULL` is the HTTP route's job
 * (`validateDisplayName`). Returns the updated row, or `undefined` if no such
 * `userId` exists.
 */
export async function setDisplayName(userId: string, displayName: string | null, db: SQL = sql): Promise<UserSummary | undefined> {
  const value = normalizeDisplayName(displayName);
  const rows = (await db`WITH u AS (UPDATE auth_users SET display_name = ${value} WHERE user_id = ${userId} RETURNING user_id, email, roles, disabled, manager_user_id, display_name)
    SELECT u.user_id, u.email, u.roles, u.disabled, u.manager_user_id, u.display_name, s.must_change, s.exempt, s.changed_at
    FROM u LEFT JOIN auth_password_state s ON s.user_id = u.user_id`) as UserRow[];
  const row = rows[0];
  return row ? toSummary(row) : undefined;
}

/**
 * The email-keyed sibling of `setDisplayName`, for `src/auth/cli.ts` — a human
 * types an email, never a `user_id`. Throws when the email names no account, so
 * the CLI reports which one. Delegates the write, so the trim and the `NULL`
 * normalization stay in one place.
 */
export async function setDisplayNameByEmail(email: string, displayName: string | null, db: SQL = sql): Promise<void> {
  const userId = await userIdForEmail(email, db);
  if (!userId) throw new Error(`no such user: ${email}`);
  await setDisplayName(userId, displayName, db);
}

/**
 * What `GET`/`PATCH /account/me` read: a `UserSummary` plus the account's own
 * UI locale. The admin listing carries no locale (see `UserRow`), so the extra
 * field lives on its own type rather than widening `UserSummary`.
 */
export interface AccountRecord extends Omit<UserSummary, "mustChangePassword" | "passwordExempt" | "passwordChangedAt"> {
  /** The stored UI locale, or `undefined` where the account never set one. `account-self-service` bounds the accepted value set; this column stores whatever the route accepted. */
  locale: string | undefined;
  /**
   * The raw `display_name` column, `null` where the account never set one —
   * beside the inherited `displayName`, which is the resolved value and never
   * null. The profile page's editable name box seeds from this one: seeding it
   * from the resolved value pre-fills the email, and any save then stores that
   * email as the account's name.
   */
  storedDisplayName: string | null;
}

const toAccount = (r: UserRow): AccountRecord => ({ ...toBase(r), locale: r.locale ?? undefined, storedDisplayName: r.display_name });

/**
 * One account by `user_id`, for the self-scoped read. Deliberately not a filter
 * added to `listUsers`: that function returns every account, which is the admin
 * list view's job. Returns `undefined` when no row carries that id — the signal
 * `GET /account/me` reads as a federated actor.
 */
export async function getAccountById(userId: string, db: SQL = sql): Promise<AccountRecord | undefined> {
  const rows = (await db`SELECT user_id, email, roles, disabled, manager_user_id, display_name, locale FROM auth_users WHERE user_id = ${userId}`) as UserRow[];
  const row = rows[0];
  return row ? toAccount(row) : undefined;
}

/**
 * The self-service write behind `PATCH /account/me`. A key absent from `changes`
 * leaves its column untouched, which is what lets one statement serve a request
 * carrying either field or both — and what keeps a locale change from clearing a
 * display name. `display_name` is normalized the way `setDisplayName` normalizes
 * it, so `""` never reaches the column on any write path. `locale` is stored
 * verbatim; bounding its value set is the route's job.
 *
 * Returns the updated record, or `undefined` if no such `userId` exists.
 */
export async function updateAccount(
  userId: string,
  changes: { displayName?: string | null; locale?: string },
  db: SQL = sql,
): Promise<AccountRecord | undefined> {
  // `undefined` means "leave it"; `null` is the explicit clear, so the check is
  // against `undefined` rather than a `in` test.
  const setsDisplayName = changes.displayName !== undefined;
  const setsLocale = changes.locale !== undefined;
  const rows = (await db`
    UPDATE auth_users
    SET display_name = CASE WHEN ${setsDisplayName}::boolean THEN ${normalizeDisplayName(changes.displayName)}::text ELSE display_name END,
        locale       = CASE WHEN ${setsLocale}::boolean THEN ${changes.locale ?? null}::text ELSE locale END
    WHERE user_id = ${userId}
    RETURNING user_id, email, roles, disabled, manager_user_id, display_name, locale`) as UserRow[];
  const row = rows[0];
  return row ? toAccount(row) : undefined;
}

/**
 * The email address each of `userIds` holds, keyed by `user_id`. One round trip
 * whatever the size of the set: the caller holds a candidate list it did not
 * choose the length of, and a per-id lookup would issue one query per candidate.
 *
 * A disabled account is left out, as is an id matching no row. A disabled
 * account is one nobody may act under, so a message to it reaches nobody who can
 * answer — worse than no address, since it looks delivered and is not.
 *
 * The empty set short-circuits without touching the database. Read by the
 * `notification.email` handler's `toActors` resolution.
 */
export async function emailsForUserIds(userIds: string[], db: SQL = sql): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const rows = (await db`SELECT user_id, email FROM auth_users
    WHERE user_id = ANY(${db.array(userIds, "TEXT")}) AND disabled = false`) as { user_id: string; email: string }[];
  return new Map(rows.map((r) => [r.user_id, r.email]));
}

/**
 * The displayable name each of `userIds` holds, keyed by `user_id`. One round
 * trip whatever the size of the set, for the reason `emailsForUserIds` above
 * takes one, and applying the same `resolveDisplayName` every other read path
 * does — so a `NULL` `display_name` falls back to the email exactly as
 * `listUsers` resolves it.
 *
 * It differs from `emailsForUserIds` in one way: it does NOT filter
 * `disabled`. Its caller labels a person a process instance already holds, and
 * an account taken out of service still needs a name beside the value it left
 * behind. An id matching no row is absent from the map, which is how the
 * caller detects one.
 *
 * The empty set short-circuits without touching the database. Read by
 * `resolveFields`' person-field option resolution (`src/runtime/fields.ts`)
 * and by `handleListDrafts` (`src/http/studio-routes.ts`), which names the
 * account that last saved each draft.
 */
export async function displayNamesForUserIds(userIds: string[], db: SQL = sql): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const rows = (await db`SELECT user_id, email, display_name FROM auth_users
    WHERE user_id = ANY(${db.array(userIds, "TEXT")})`) as { user_id: string; email: string; display_name: string | null }[];
  return new Map(rows.map((r) => [r.user_id, resolveDisplayName(r.display_name, r.email)]));
}

async function accountExists(userId: string, db: SQL): Promise<boolean> {
  return ((await db`SELECT 1 FROM auth_users WHERE user_id = ${userId}`) as unknown[]).length > 0;
}

async function userIdForEmail(email: string, db: SQL): Promise<string | undefined> {
  const rows = (await db`SELECT user_id FROM auth_users WHERE email = ${email}`) as { user_id: string }[];
  return rows[0]?.user_id;
}

/**
 * The `user_id` of `userId`'s manager, or `undefined` when that account has no
 * manager on record or does not exist. One hop: this never walks a chain.
 * Read by the `org.manager-of-starter` assignment strategy.
 */
export async function getManagerOf(userId: string, db: SQL = sql): Promise<string | undefined> {
  const rows = (await db`SELECT manager_user_id FROM auth_users WHERE user_id = ${userId}`) as { manager_user_id: string | null }[];
  return rows[0]?.manager_user_id ?? undefined;
}
