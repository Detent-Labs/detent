/**
 * The one session for the whole frontend. One storage key, one login: an actor
 * holding two roles reaches both areas without signing in twice.
 *
 * The `end-user-app` capability requires that the frontend run no client-side
 * expiry check and treat a `401` as the sole signal that a session has ended.
 * `POST /auth/login`'s response still carries an expiry field
 * (`api/types.ts`'s `LoginResponse`); the session this module stores never
 * keeps it, since nothing here reads it.
 *
 * The four per-package keys this replaces (`app.session`, `admin.session`,
 * `studio.session`, `reporting.session`) are not read and not migrated.
 */
import { asUiLocale, type UiLocale } from "../i18n/locale.js";

export const SESSION_STORAGE_KEY = "web.session";

export interface Session {
  token: string;
  actorId: string;
  roles: string[];
  /**
   * Hydrated from `GET /account/me`, not from the login response. Absent until
   * that call resolves, and absent for good on a federated actor, who holds no
   * local account row. A session carrying neither field stays valid.
   */
  displayName?: string;
  locale?: UiLocale;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Exported for `App.tsx`, which reads the same storage for the locale. */
export function browserStorage(): StorageLike | undefined {
  return typeof localStorage === "undefined" ? undefined : localStorage;
}

/** Pure (storage injectable) — round-trips directly in tests without mounting a Provider. */
export function loadSession(storage: StorageLike | undefined = browserStorage()): Session | undefined {
  const raw = storage?.getItem(SESSION_STORAGE_KEY);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (!parsed.token || !parsed.actorId || !Array.isArray(parsed.roles)) return undefined;
    // Rebuilt field by field, so every field the session carries is listed here
    // or dropped on reload. A session stored before hydration existed carries
    // neither of the last two, which is a session to hydrate, not a malformed one.
    return {
      token: parsed.token,
      actorId: parsed.actorId,
      roles: parsed.roles,
      displayName: typeof parsed.displayName === "string" ? parsed.displayName : undefined,
      locale: asUiLocale(parsed.locale),
    };
  } catch {
    return undefined;
  }
}

export function persistSession(session: Session, storage: StorageLike | undefined = browserStorage()): void {
  storage?.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(storage: StorageLike | undefined = browserStorage()): void {
  storage?.removeItem(SESSION_STORAGE_KEY);
}

/** A session missing either hydrated field, whether fresh from login or restored from storage. */
export function needsHydration(session: Session): boolean {
  return session.displayName === undefined || session.locale === undefined;
}

/** Whether two role lists hold the same roles, regardless of order. */
export function sameRoles(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  if (a.every((role, i) => role === b[i])) return true;
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((role, i) => role === right[i]);
}

/**
 * A `GET /account/me` response merged into the session. A field the account does
 * not carry leaves the session's own value alone: a federated actor's response
 * carries neither name nor locale, and an account that never chose a locale
 * carries no `locale`. Returns the original `session` reference unchanged when
 * none of `roles`, `displayName` or `locale` changed so React skips re-renders.
 */
export function hydrateSession(
  session: Session,
  account: { roles?: string[]; displayName?: string; locale?: string },
): Session {
  const rolesChanged = account.roles !== undefined && !sameRoles(session.roles, account.roles);
  const displayName = account.displayName ?? session.displayName;
  const locale = asUiLocale(account.locale) ?? session.locale;
  if (!rolesChanged && displayName === session.displayName && locale === session.locale) {
    return session;
  }
  return {
    ...session,
    roles: rolesChanged ? [...account.roles!] : session.roles,
    displayName,
    locale,
  };
}

/**
 * What a `storage` event from another tab does to the session this tab holds
 * (`held` is the newest session, as storage holds it). `end`: the stored session
 * is gone or names another actor. `rotate`: the same actor stored a new token
 * (a password change), so this tab keeps its screen and sends the new token.
 * `keep`: the same token with other hydrated fields, or no session held.
 */
export function storageChangeFor(held: Session | undefined, stored: Session | undefined): "end" | "rotate" | "keep" {
  if (held === undefined) return "keep";
  if (stored === undefined || stored.actorId !== held.actorId) return "end";
  return stored.token === held.token ? "keep" : "rotate";
}

/** What a tab does on a session change it sees. Never carries a new React session: a rotation keeps the screen. */
export type SessionChangePlan = { action: "keep" } | { action: "end" } | { action: "rotate"; held: Session; rotate: readonly [from: string, to: string] };

/** `storageChangeFor` as an instruction: for `rotate`, the session to hold and the token pair to record. */
export function planSessionChange(held: Session | undefined, stored: Session | undefined): SessionChangePlan {
  const change = storageChangeFor(held, stored);
  if (change !== "rotate" || !held || !stored) return { action: change === "end" ? "end" : "keep" };
  return { action: "rotate", held: { ...held, token: stored.token }, rotate: [held.token, stored.token] };
}

/** A password change in this tab stored `next`: the session to hold and the token pair to record. */
export function planReplacement(held: Session, next: Session): { held: Session; rotate: readonly [from: string, to: string] } {
  const replaced = replacedSession(held, next);
  return { held: replaced, rotate: [held.token, replaced.token] };
}

/**
 * What a `401` reaching `logout` does. Storage already holding the same actor's
 * newer token means the request raced a rotation: rotate and keep the session.
 * Any other case ends it.
 */
export function planUnauthorized(held: Session, stored: Session | undefined): SessionChangePlan {
  const plan = planSessionChange(held, stored);
  return plan.action === "rotate" ? plan : { action: "end" };
}

/**
 * The session this tab holds after a rotation: the newest session's token and
 * roles, with the hydrated fields it already had when the new one carries none.
 */
export function replacedSession(held: Session, next: Session): Session {
  return { ...next, displayName: next.displayName ?? held.displayName, locale: next.locale ?? held.locale };
}

/**
 * `session` with its token resolved to the newest one. React state keeps the
 * token a tab signed in with; storage and `heldSession` hold the newest.
 */
export function withNewestToken(session: Session, newest: (token: string) => string): Session {
  const token = newest(session.token);
  return token === session.token ? session : { ...session, token };
}

/**
 * Persists `next` only when storage still holds the session `held` names. A
 * stale tab that missed another tab's logout or token rotation must not write
 * its older token back over storage. Returns whether it wrote.
 */
export function persistIfHeld(held: Session, next: Session, storage: StorageLike | undefined = browserStorage()): boolean {
  const stored = loadSession(storage);
  if (!stored || stored.actorId !== held.actorId || stored.token !== held.token) return false;
  persistSession(next, storage);
  return true;
}

/**
 * Removes the stored session only when it still is the one `held` names. A
 * stale tab's late 401 must not wipe the newer session another tab stored.
 * Returns whether it cleared.
 */
export function clearIfHeld(held: Session, storage: StorageLike | undefined = browserStorage()): boolean {
  if (loadSession(storage)?.token !== held.token) return false;
  clearSession(storage);
  return true;
}
