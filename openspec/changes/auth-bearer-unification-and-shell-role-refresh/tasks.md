# Tasks

## 1. Unified Bearer parsing (`PWCHANGE-1`)

- [x] 1.1 Unify `hasBearer`, `tenantKeyOf`, `bearerTokenOf`, and `jwtResolver` in `src/auth/jwt.ts` through one shared `Bearer ` prefix helper while preserving empty-Bearer and error semantics.
- [x] 1.2 Extend `test/auth-jwt.test.ts` to verify all four helpers agree on absent, non-Bearer, empty `"Bearer "`, whitespace-only, and trimmed headers.

## 2. Guarded session writes and role refresh (`PWCHANGE-2`, `HARDEN-2`)

- [x] 2.1 Add `persistIfHeld` and `sameRoles` to `packages/web/src/shell/session.ts` and extend `hydrateSession` to merge changed `roles` while keeping the original reference when nothing differs.
- [x] 2.2 Add `onForbidden` and `clearForbiddenListeners` to `packages/web/src/api/client.ts`, firing on authenticated `403` responses inside `request()`.
- [x] 2.3 Add `packages/web/src/shell/accountRefresh.ts` and wire `packages/web/src/shell/App.tsx` to use `persistIfHeld` and trigger coalesced account refresh on route changes and `onForbidden`.
- [x] 2.4 Add unit tests in `packages/web/test/session.test.ts`, `packages/web/test/tokenRotation.test.ts`, and `packages/web/test/accountRefresh.test.ts`.

## 3. Decision records

- [x] 3.1 Remove `PWCHANGE-1`, `PWCHANGE-2`, and `HARDEN-2` from `docs/decisions.md`.
- [x] 3.2 Record `auth-bearer-unification-and-shell-role-refresh` in `docs/decisions-archive.md`.

## 4. Verification

- [x] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer.
- [x] 4.2 Run the full gated `bun test` suite with `DATABASE_URL` set and `bun run serve` stopped, plus `bun run test:tz`.
- [x] 4.3 Run `bun run e2e` in the devcontainer.
- [x] 4.4 Verify in headless Chromium that removing a role refreshes permitted areas and route guards on route change or `403`.
- [x] 4.5 Run host gates `whitespace.sh`, `prose.sh`, and `machine-paths.sh` over `origin/main..HEAD`.
- [x] 4.6 Record the plain-language checklist note in this file.

Notes from the run on 2026-12-31:

- 4.1: `bun run lint` reported 0 warnings and 0 errors across 855 files. `bun run typecheck` and `bun run build` exited 0 (`assert-compiled-styles-linked` passed).
- 4.2: Gated `bun test` passed 9735 tests (1 skip, 0 fail, 9736 total across 417 files). `bun run test:tz` passed 73 tests (0 fail across 2 files).
- 4.3: `bun run e2e` passed all 108 Playwright tests (0 failed).
- 4.4: Headless Chromium confirmed both role-removal triggers without reload or re-login. After removing `system:admin`, a route change dropped `Operations` from the account menu and kept `["system:developer", "employee"]`. After removing `system:developer`, an authenticated `403` refreshed roles to `["employee"]`, rendered the forbidden-area guard, and dropped `Studio` and `Operations` (0 page errors).
- 4.6: Plain-language checklist (`.claude/rules/plain-language.md`): this change touches no UI copy or reader-facing guide. The `docs/decisions-archive.md` summary passes every applicable question (question 10: tried by nobody outside the writer).
