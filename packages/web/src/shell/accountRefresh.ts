/**
 * The shell's account-refresh runner, kept out of `App.tsx` so coalescing,
 * stale-session guards, role updates and locale adoption can be asserted
 * without a DOM.
 */
import { adoptHydratedLocale, type UiLocale } from "../i18n/locale.js";
import { hydrateSession, persistIfHeld, withNewestToken, type Session } from "./session.js";

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AccountRefreshDeps {
  getHeld: () => Session | undefined;
  getSession: () => Session | undefined;
  isMounted?: () => boolean;
  newestToken: (token: string) => string;
  fetchAccount: (token: string) => Promise<{ roles?: string[]; displayName?: string; locale?: string }>;
  setSession: (session: Session) => void;
  setLocale: (locale: UiLocale) => void;
  storage: StorageLike | undefined;
}

/**
 * Returns a trigger that fetches `GET /account/me` for the held session and
 * merges changed `roles`, `displayName` and `locale` back into React state and
 * storage. Overlapping triggers for the same token coalesce into one request.
 */
export function createAccountRefresher(deps: AccountRefreshDeps): () => Promise<void> {
  let inFlightToken: string | undefined;

  return () => {
    const held = deps.getHeld();
    if (!held) return Promise.resolve();
    const startedToken = deps.newestToken(held.token);
    if (inFlightToken === startedToken) return Promise.resolve();
    inFlightToken = startedToken;

    return deps
      .fetchAccount(startedToken)
      .then((account) => {
        if (deps.isMounted && !deps.isMounted()) return;
        const currentHeld = deps.getHeld();
        const currentSession = deps.getSession();
        if (!currentHeld || !currentSession || currentHeld.token !== deps.newestToken(startedToken)) return;
        const next = hydrateSession(currentSession, account);
        if (next !== currentSession) {
          deps.setSession(next);
          persistIfHeld(currentHeld, withNewestToken(next, deps.newestToken), deps.storage);
        }
        const adopted = adoptHydratedLocale(account.locale, deps.storage);
        if (adopted) deps.setLocale(adopted);
      })
      .catch(() => {
        // Best-effort. Stale roles stay refused by the server with 403, and a dead token surfaces as 401.
      })
      .finally(() => {
        if (inFlightToken === startedToken) inFlightToken = undefined;
      });
  };
}
