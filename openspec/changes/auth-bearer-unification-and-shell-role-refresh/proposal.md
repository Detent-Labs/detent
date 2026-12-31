# Proposal

## Why

Three small authentication and shell gaps remain open in `docs/decisions.md`.

- `PWCHANGE-1`: `hasBearer`, `tenantKeyOf`, `bearerTokenOf`, and `jwtResolver` in `src/auth/jwt.ts` each parse the `Authorization` header separately. One copy can drift from the others.
- `PWCHANGE-2`: `App.tsx` persists session updates in `changeLocale`, account hydration, and profile saves with `persistSession`. A tab that missed another tab's token rotation can write its old token back.
- `HARDEN-2`: the shell keeps login-time roles until reload or sign-in. After an operator changes roles, the account menu, route guards, studio nav, and process controls stay stale until a reload.

## What Changes

- Unify `Authorization: Bearer ` parsing in `src/auth/jwt.ts` through one shared prefix helper and `bearerTokenOf`.
- Add `persistIfHeld` and `sameRoles` to `packages/web/src/shell/session.ts` and update `hydrateSession` to merge changed `roles` while preserving reference identity when nothing changed.
- Add `onForbidden` and `clearForbiddenListeners` to `packages/web/src/api/client.ts` so `request()` notifies listeners on authenticated `403` responses.
- Add `packages/web/src/shell/accountRefresh.ts` and wire `packages/web/src/shell/App.tsx` to refresh account fields on route changes and `403` responses while guarding all session writes with `persistIfHeld`.
- Add unit tests in `test/auth-jwt.test.ts` and `packages/web/test/` covering all three items.
- Move `PWCHANGE-1`, `PWCHANGE-2`, and `HARDEN-2` from `docs/decisions.md` to `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `unified-shell`: guard session persistence against stale token overwrites and refresh roles from `GET /account/me` on route change or HTTP `403`.

## Impact

- `src/auth/jwt.ts`
- `packages/web/src/shell/session.ts`
- `packages/web/src/shell/accountRefresh.ts`
- `packages/web/src/shell/App.tsx`
- `packages/web/src/api/client.ts`
- `test/auth-jwt.test.ts`
- `packages/web/test/session.test.ts`, `packages/web/test/tokenRotation.test.ts`, and `packages/web/test/accountRefresh.test.ts`
- `docs/decisions.md` and `docs/decisions-archive.md`
