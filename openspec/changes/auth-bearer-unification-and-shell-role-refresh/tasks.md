# Tasks

## 1. Unified Bearer parsing (`PWCHANGE-1`)

- [ ] 1.1 Unify `hasBearer`, `tenantKeyOf`, `bearerTokenOf`, and `jwtResolver` in `src/auth/jwt.ts` through one shared `Bearer ` prefix helper while preserving empty-Bearer and error semantics.
- [ ] 1.2 Extend `test/auth-jwt.test.ts` to verify all four helpers agree on absent, non-Bearer, empty `"Bearer "`, whitespace-only, and trimmed headers.

## 2. Guarded session writes and role refresh (`PWCHANGE-2`, `HARDEN-2`)

- [ ] 2.1 Add `persistIfHeld` and `sameRoles` to `packages/web/src/shell/session.ts` and extend `hydrateSession` to merge changed `roles` while keeping the original reference when nothing differs.
- [ ] 2.2 Add `onForbidden` and `clearForbiddenListeners` to `packages/web/src/api/client.ts`, firing on authenticated `403` responses inside `request()`.
- [ ] 2.3 Add `packages/web/src/shell/accountRefresh.ts` and wire `packages/web/src/shell/App.tsx` to use `persistIfHeld` and trigger coalesced account refresh on route changes and `onForbidden`.
- [ ] 2.4 Add unit tests in `packages/web/test/session.test.ts`, `packages/web/test/tokenRotation.test.ts`, and `packages/web/test/accountRefresh.test.ts`.

## 3. Decision records

- [ ] 3.1 Remove `PWCHANGE-1`, `PWCHANGE-2`, and `HARDEN-2` from `docs/decisions.md`.
- [ ] 3.2 Record `auth-bearer-unification-and-shell-role-refresh` in `docs/decisions-archive.md`.

## 4. Verification

- [ ] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer.
- [ ] 4.2 Run the full gated `bun test` suite with `DATABASE_URL` set and `bun run serve` stopped, plus `bun run test:tz`.
- [ ] 4.3 Run `bun run e2e` in the devcontainer.
- [ ] 4.4 Verify in headless Chromium that removing a role refreshes permitted areas and route guards on route change or `403`.
- [ ] 4.5 Run host gates `whitespace.sh`, `prose.sh`, and `machine-paths.sh` over `origin/main..HEAD`.
- [ ] 4.6 Record the plain-language checklist note in this file.
