# Proposal: password-policy

## Why

No write path checks a local password today. The functions `createUser`,
`setPassword` and `setPasswordById` hash any non-blank string. A one-character
password can therefore reach an account that holds `system:admin` (SEC-2 in
`docs/decisions.md`).
The decision of 2026-09-23 fixed a 15-character floor in code. On
2026-12-17 the owner replaced it: each tenant's operator sets the rules,
because customers run different IT policies. A tenant that sets nothing gets
defaults that follow NIST SP 800-63B.

This is the first of two changes. The second, `password-change-at-login`,
applies a tightened policy at the next login. It also adds the forced change,
the per-account exemption, expiry and the account holder's own change
(SEC-3).

## What Changes

- A password policy per tenant, stored in a new `password_policy` table in the
  tenant's database. It holds six rules: minimum length, required character
  classes and password history. It also holds a common-password blocklist, a
  ban on the email and the name, and expiry. A tenant with no stored row gets
  the NIST defaults. This change stores the expiry value, and the second change
  enforces it.
- One check function in `src/auth/` tests a candidate password against the
  policy and the account. It returns every broken rule with its value.
  The maximum length stays at 128 code points, and no setting changes it.
- Every password write runs that check before it hashes:
  `POST /admin/users`, `POST /admin/users/:id/password` and the CLI's
  `add-user` and `set-password`. A refusal answers `422` with the error type
  `password-policy` and the list of broken rules. The CLI prints the rules and
  exits non-zero. Nothing bypasses the check.
- Every check and every hash reads the password after NFKC normalization.
  `verifyLogin` normalizes the same way.
- A new password always differs from the current one. A new
  `auth_password_history` table keeps earlier hashes for the history rule.
- A common-password list ships with the engine as a static asset.
- `GET /admin/password-policy` and `PUT /admin/password-policy`, behind
  `system:admin`, read and write the policy.
- The admin area's Users screen gains two views, Accounts and Password policy.
  The second view edits the policy. The admin area nav keeps its eight entries.
  The studio's sub-row moves into `shell/` so both areas draw one component.
- **BREAKING** (pre-1.0, nothing deployed): the admin routes and the CLI
  refuse a password they accept today. The demo seed's password passes the
  defaults.

## Capabilities

### New Capabilities

- `password-policy`: the stored policy, its defaults and bounds. It also
  covers the check function and its rules, the blocklist and the history
  store. It covers NFKC normalization, the refusal shape, and the two admin
  routes.

### Modified Capabilities

- `local-user-accounts`: every password write checks the policy before it
  hashes. Hashing and verification read the normalized password. The CLI
  refuses a password the policy rejects.
- `admin-user-management`: account creation and password reset drop "no
  minimum length or character-set rule" and refuse a password the policy
  rejects.
- `admin-app`: the Users screen gains the Accounts and Password policy views.
  The second view edits the policy.
- `admin-operations-api`: a new error type may join the shared mapping. The
  rule against a new envelope or CORS mechanism stays.

## Impact

- Code: `src/auth/users.ts`, `src/auth/cli.ts`, a new
  `src/auth/password-policy.ts`, `src/http/admin-routes.ts`,
  `src/http/server.ts`, `src/http/errors.ts`, `src/engine/store.ts`
  (`initSchema`), the blocklist asset and `scripts/seed.ts`. The e2e harness
  (`scripts/e2e.ts`) draws its password from a new `scripts/e2e-password.ts`.
- Web: the admin area (`packages/web/src/areas/admin/`, Users screen, routing
  and API module) and its catalog (`packages/web/src/i18n/catalogs/admin.ts`,
  EN and DE). The shared web module (`packages/web/src/api/client.ts`,
  `packages/web/src/api/types.ts`) learns the new refusal. The shared sub-row
  moves to `packages/web/src/shell/`, and its two studio callers re-point.
- Docs: `THIRDPARTY.md` (the blocklist's source and licence) and
  `docs/runbooks/deployment.md` (two new tables for an existing tenant
  database). Also `docs/decisions.md` (SEC-2 moves to the archive, SEC-3 and
  FIELDCARD-21 re-point), `docs/decisions-archive.md`,
  `docs/current-state.md`, `.claude/rules/ui-glossary.md` and
  `docs/browser-checks.md`. The two policy routes fall under the existing
  `admin/*` exclusion of `docs/openapi.yaml`, as every `/admin/users` route
  does.
- Data: two new tables per tenant database. No column changes on an existing
  table, so the schema step upgrades an existing tenant database in place.
- Tests: about 200 calls write passwords the defaults refuse, and sixteen
  files truncate `auth_users` alone. Both need a sweep. New tests cover the
  e2e password (`test/e2e-password.test.ts`) and the view's flow
  (`e2e/password-policy.e2e.ts`). The studio keeps its sub-row ids in a new
  `packages/web/src/areas/studio/panels/subTabIds.ts`.
