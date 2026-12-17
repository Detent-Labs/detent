# Proposal: password change at login

## Why

The change `password-policy` lets each tenant's operator set the password
rules. Those rules reach a password only when somebody writes one. Three
things stay inert until the account changes its password. They are a
tightened policy, an expiry setting and an operator's "change it at next
login" request.

No account holder can do that alone (SEC-3 in `docs/decisions.md`). This change
closes the gap. It is change 2 of the design brief the owner approved on
2026-12-17, and it closes SEC-3.

## What Changes

- A new per-account table `auth_password_state` records when the password last
  changed, the "must change at next login" mark and the exemption.
- **BREAKING** for a caller of `POST /auth/login`. A login whose account must
  change its password answers `200` with `passwordChangeRequired: true`, a
  10-minute change token, the reasons and the effective rules. That answer
  has no session token. Three reasons exist: the must-change mark, an
  expired password, and a password the current policy refuses. An exempt
  account never gets this answer.
- New route `POST /account/password`. Under a change token it takes the new
  password alone. Under a session token it takes the current and the new
  password. A success answers like a login, with a fresh session token.
- New route `GET /account/password-policy`: the effective rules, for any
  session.
- The resolver refuses a change token everywhere. Only the change route reads
  it.
- **BREAKING** for a holder of an open session. A password write ends every
  session the account holds. That covers its own change, an operator's
  set-password and the CLI's `set-password`. The resolver refuses a token
  issued before the account's last password write. This reverses the
  `admin-user-management` rule that a reset leaves an issued token valid.
- The admin create and set-password routes take an optional `mustChange`. A
  new route `PATCH /admin/users/:id/password-state` sets or clears the mark
  and the exemption without a new password. Every account summary carries
  the password state.
- The CLI gains a `--must-change` flag on `add-user` and `set-password`. It
  also gains two commands, `must-change` and `exempt`.
- Expiry, stored since `password-policy`, takes effect at login.
- Web:
  - The login screen gains a change step.
  - The profile page gains a change-password section.
  - The Users screen's reset editor becomes a password editor. It holds the
    must-change mark and the exemption, and the status column names the
    password state.
  - The rule list moves from the admin area to the shell, so the login step
    and the profile page share it.

## Capabilities

### New Capabilities

- `password-lifecycle`: the per-account password state and the must-change
  mark. It also covers the exemption, expiry and the check at login. The
  change token and the end of sessions on a password write belong to it too.

### Modified Capabilities

- `local-user-accounts`: the login may answer "change required" instead of a
  token. It also gains a ninth account route and the CLI's new flag and
  commands.
- `jwt-authentication`: the resolver refuses a change token and a token issued
  before the account's last password write.
- `account-self-service`: the holder's own password change. It also gains the
  read of the effective rules.
- `admin-user-management`: a set-password ends the account's sessions. Create
  and set-password take `mustChange`. The change adds the password-state route
  and the password state on every summary.
- `password-policy`: expiry stops being stored-only and acts at login.
- `unified-shell`: the login screen's change step and the profile page's
  change section. A rotated token keeps every tab of the account signed in.
  A session answer can come from the change route too.
- `admin-app`: the Users screen's password editor and status line, and a
  disable confirmation that says the sessions end.
- `http-api-documentation`: `POST /account/password` lists `429` too, and the
  two account password routes join the documented set.

## Impact

- Engine:
  - `src/engine/store.ts`: one new table.
  - `src/auth/users.ts`: the write paths, the state reads and the login read.
  - `src/auth/login.ts`: the branch and the change token.
  - `src/auth/jwt.ts`: the purpose claim and the cutoff.
  - `src/http/server.ts`: the liveness callback and the route table.
  - `src/http/account-routes.ts`: two routes.
  - `src/http/admin-routes.ts`: `mustChange` and the state route.
  - `src/http/errors.ts`: the current-password and state-conflict refusals.
  - `src/auth/cli.ts`: the flag and the two commands.
- Web:
  - `packages/web/src/shell/`: `LoginScreen.tsx`, `ProfilePage.tsx`,
    `session.ts` and `App.tsx`. `PasswordRules.tsx` and its sentences move in
    from the admin area.
  - `packages/web/src/api/`: the login union type, the account calls, the
    token rotation map and three error types.
  - The admin Users screen, its API types, and the admin files that read the
    moved rule list: `PasswordRules.tsx` and `passwordPolicyLogic.ts`.
  - New shell and admin logic files: `shell/passwordFlow.ts` and
    `areas/admin/screens/passwordEditorLogic.ts`.
  - `shell/catalog.ts` gains `tFill`. `areas/admin/errors.ts` and
    `areas/admin/root.tsx` take the new errors and an `actorId` prop.
  - The shell and admin catalogs, EN and DE.
- Docs: `docs/openapi.yaml` (login, the two account routes),
  `docs/runbooks/deployment.md` (the new table), `docs/decisions.md` and
  `docs/decisions-archive.md` (SEC-3 closes), `docs/browser-checks.md`,
  `docs/current-state.md`.
- Tests:
  - Every `TRUNCATE` naming `auth_users` adds `auth_password_state`. The
    schema bootstrap test's `DROP` lists grow too.
  - `test/auth-server.test.ts` moves its reset test to the reversed rule.
  - `test/auth-users.test.ts` pins `verifyLogin` and the summaries.
  - `test/http-route-auth.test.ts` builds its server with a secret.
  - `test/openapi-exclusions.test.ts` names the two account password routes.
  - New engine tests: `account-password`, `admin-password-state`,
    `auth-login-change`, `password-state-store` and `session-cutoff`.
  - Extended engine tests: `auth-cli` and `auth-jwt`. The test for the
    removed rule leaves `http-admin-password-policy`.
  - Web tests: `admin-passwordEditorLogic`, `login-changeStep`, `passwordFlow`,
    `passwordSentences`, `tokenRotation`, `session`, `passwordRules` (renamed),
    `admin-passwordPolicyLogic`, `admin-groupsLogic` and `admin-passwordCaveats`.
  - A new e2e flow under `e2e/`.
- An integration that logs in with a local account needs the exemption. Else
  it can stall on the change answer once the policy tightens.
