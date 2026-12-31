# Design

## Context

`src/auth/jwt.ts` currently inspects `Authorization` headers in four functions: `tenantKeyOf`, `bearerTokenOf`, `hasBearer`, and `jwtResolver`. Each repeats the `Bearer ` prefix check and trimming logic.

In `packages/web/src/shell/`, `clearIfHeld` already protects logout from clearing another tab's newer session. Session writes during hydration, locale selection, and profile saves still call `persistSession` unconditionally. A stale tab can overwrite a rotated token before its `storage` event runs.

The server resolves local account roles from `auth_users` on every request (`HARDEN-2` context). The web shell still holds login-time `roles` in `Session` and never merges `roles` from `GET /account/me`.

## Goals / Non-Goals

**Goals:**

- Route `hasBearer`, `tenantKeyOf`, `bearerTokenOf`, and `jwtResolver` through one shared `Bearer ` parser without changing error wording or empty-Bearer behavior.
- Guard stale session writes with `persistIfHeld` across locale changes, account refresh, and profile saves.
- Refresh `roles`, `displayName`, and `locale` from `GET /account/me` on route changes and authenticated `403` responses without render loops.

**Non-Goals:**

- Changing HTTP routes, response shapes, or server authorization behavior.
- Polling `GET /account/me` on a timer.
- Replacing `persistSession` on explicit login or same-tab password replacement.

## Decisions

### D1: Single `Bearer ` header parser in `src/auth/jwt.ts`

Add a private helper `rawBearerOf(credential: unknown): string | undefined` that reads `(credential as Headers | undefined)?.get?.("Authorization")`, checks `BEARER_PREFIX`, and returns the slice after `"Bearer "`.

- `hasBearer(credential)` returns `rawBearerOf(credential) !== undefined`. Empty `"Bearer "` still returns `true` so a malformed Bearer header never falls back to host tenancy.
- `bearerTokenOf(headers)` returns `rawBearerOf(headers)?.trim() || undefined`.
- `tenantKeyOf(credential, byIssuer)` reads `bearerTokenOf(credential as Headers)`.
- `jwtResolver` checks `hasBearer(credential)` for `"missing or malformed Authorization header"` and `bearerTokenOf(credential as Headers)` for `"missing bearer token"`.

### D2: Compare-and-write session persistence (`persistIfHeld`)

Add `persistIfHeld(held, next, storage)` in `packages/web/src/shell/session.ts` as the mirror of `clearIfHeld`. It loads the stored session and skips writing if storage is empty, names another actor, or carries another token.

`App.tsx` uses `persistIfHeld` in `changeLocale`, account refresh, and `ProfilePage.onSaved`. Explicit logins (`onLoggedIn`) and same-tab password replacements (`replaceSession`) keep `persistSession`.

### D3: Role-aware `hydrateSession` and `sameRoles`

Add `sameRoles(a, b)` in `packages/web/src/shell/session.ts` comparing length and sorted entries so role permutations stay equal.

Extend `hydrateSession(session, account)` to accept optional `roles`. When `roles`, `displayName`, and `locale` match the current session, return the original `session` reference so React skips redundant renders.

### D4: Authenticated `403` subscription and coalesced account refresh

Add `onForbidden(listener)` and `clearForbiddenListeners()` in `packages/web/src/api/client.ts`. Inside `request()`, notify registered listeners whenever `res.status === 403` and `token !== undefined`, before throwing `AppClientError`.

Extract `createAccountRefresher` into `packages/web/src/shell/accountRefresh.ts` so its coalescing and guard logic stay pure and unit-testable without a DOM. It tracks one in-flight token and checks that `heldSession.current` still matches `newestToken(startedToken)` on resolution. It merges via `hydrateSession`, writes React state and storage only when the session differs, and adopts an unset browser locale.

`App.tsx` invokes the refresher in a `useEffect` keyed on `[actorId, pathname]` and subscribes it to `onForbidden` while signed in.

## Risks / Trade-offs

- **Extra `GET /account/me` requests on navigation.** Each route change issues one lightweight account lookup while signed in. Unchanged answers return the same `Session` reference and trigger no re-render or storage write.
- **Coalesced refresh drops an overlapping trigger.** An in-flight lookup for the same token absorbs concurrent route and `403` triggers. A later navigation or `403` runs a fresh lookup.

## Migration Plan

No database schema, wire format, or definition contract changes occur. Rollback restores the previous server and web build.

## Open Questions

None.
