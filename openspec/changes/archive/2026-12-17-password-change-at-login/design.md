# Design: password change at login

## Context

See proposal.md for the motivation. The design brief of 2026-12-17
(`tmp/briefs/password-policy.md`, untracked) holds the owner's decisions:

- the separate step with a change-only token
- the must-change mark as a flag, as in Active Directory
- the per-account exemption
- sessions that end on a password write

This document records how the engine and the web put them into effect.

The state today, after `password-policy` (PR #143):

- `src/auth/password-policy.ts` holds the six settings and the pure rule check
  `checkPassword`. It also holds the async same-as-current and history check.
  `PasswordPolicyError` carries the broken rules and answers `422` with type
  `password-policy`.
- `src/auth/users.ts::replacePassword` is the one replacement behind
  `setPassword` and `setPasswordById`. It checks, then hashes outside the
  transaction. Then it locks the account row. It writes the hash and the
  history row in one transaction. `createUser` checks, then runs one `INSERT`.
- `src/auth/login.ts::handleLogin` rate-limits, calls `verifyLogin`, clears
  the email window and signs an 8-hour HS256 token. That token carries `iss:
  "bps"`, `sub`, `roles` and `tenant` in SaaS mode.
- `src/auth/jwt.ts::jwtResolver` verifies a local token and asks
  `isActiveAccount(userId, db)` on every request. `src/http/server.ts` wires
  that to `isActiveUser`, one primary-key read.
- `tenantKeyOf` reads a local token's `tenant` claim before verification and
  picks the database. A change token carries the claim, so it reaches its own
  tenant the same way.
- The server registers `POST /auth/login` only when the operator sets
  `AUTH_JWT_SECRET`.
- The web stores one session in `localStorage` (`shell/session.ts`). A
  `storage` event carrying another token ends the session in every other tab.
- The admin Users screen opens one editor row per account for a password
  reset. The rule hint and the refusal list come from
  `areas/admin/screens/PasswordRules.tsx` and the admin catalog.

## Goals / Non-Goals

**Goals:**

- Every route but `POST /account/password` refuses a change token.
- A password write ends the account's other sessions with one indexed read per
  request, the read the resolver already makes.
- No path writes a password without the full policy check, the change route
  included.

**Non-Goals:**

- A warning before a password expires.
- A reset by email, MFA, a session store or a revocation list.
- An exemption from the policy on a write. The exemption reaches the login
  check alone.
- Setting the exemption at account creation. It is a deliberate act on an
  existing account.
- A client-side timer for the change token. A `401` from the change route is
  the signal, as a `401` is for a session (`end-user-app`).

## Decisions

### D1. One state table, written by every password write

`initSchema` creates `auth_password_state`:

| Column | Type | Meaning |
|---|---|---|
| `user_id` | `TEXT PRIMARY KEY REFERENCES auth_users ON DELETE CASCADE` | the account |
| `changed_at` | `TIMESTAMPTZ NOT NULL` | the clock expiry counts from |
| `sessions_after` | `TIMESTAMPTZ NULL` | the resolver refuses a local token issued before it; `NULL` refuses none |
| `must_change` | `BOOLEAN NOT NULL DEFAULT false` | the mark |
| `exempt` | `BOOLEAN NOT NULL DEFAULT false` | the exemption |

A check constraint `auth_password_state_mark_or_exempt` refuses
`must_change AND exempt`. Every route checks the conflict first and answers
`400`. The constraint is the backstop for a race between two operators.

The state lives in a new table instead of new columns on `auth_users`. The
schema step creates a missing table and does not add a column
(`docs/runbooks/deployment.md`).

The table keeps two timestamps. A missing row means the engine never saw a password
write for that account. That holds for every account created before this
change. The first successful login writes the row with `changed_at` set and
`sessions_after` left `NULL`. Expiry then counts from that login.

The row ends no session, because that login wrote no password. With one column, an
account's first login after the upgrade would end the account's other open
sessions.

Writers:

- `createUser` inserts the account and its state row in one transaction.
  `changed_at` gets the write time, `sessions_after` stays `NULL`, and
  `must_change` gets the caller's `mustChange`.
- `replacePassword` upserts the row inside its existing transaction. It sets
  `changed_at` and `sessions_after` to the write time and `must_change` to the
  caller's `mustChange`, `false` when absent. It leaves `exempt` alone. It
  reads the write time after it holds the row lock. That keeps the
  same-second window of D2 as narrow as the lock allows.
- The login writes a missing row with `ON CONFLICT DO NOTHING`.
- `setPasswordState` (D7) writes `must_change` and `exempt` alone. A row it
  creates gets the write time as `changed_at`.

### D2. The engine clock, truncated to the second

A token's `iat` is whole seconds from the engine's clock. The write time in D1
is the engine's clock too, truncated to the second. The engine passes it in and
never reads the database's `now()`. Both sides of the comparison then come from one clock
with one precision. The resolver refuses a session token when `iat <
sessions_after`. The session the change route issues in the same second keeps
working.

A stolen token issued in the same second as the write survives it. The brief
accepts that window as negligible.

A test that checks a session end must put the write a second or more after
the login. It moves the clock with `setSystemTime` from `bun:test` and restores
it in `afterEach`. The server runs in the test's own process, so `jose`'s
`iat` and the engine's write time read the same mocked clock.

### D3. The login branch

For the name rule, `verifyLogin` also returns the account's email and stored
display name. The suite in `test/auth-users.test.ts` pins its return with
`toEqual` and changes with it.

After a correct password and the cleared email window, `handleLogin`
reads the policy and the state row. It writes a missing state row (D1). An
exempt account gets the session answer at once. Every other account needs a
change when one of three reasons holds. The answer lists them in this order:

1. `must-change`: the account holds the mark.
2. `expired`: `expiryDays` has a value, and `changed_at` plus that many days lies at
   or before now.
3. `policy`: `checkPassword` refuses the submitted password. The check reads
   the normalized password against the account's email and display name. The
   same-as-current and history rules do not run, since the login password is
   the current one.

The change answer is `200` with:

```
{ passwordChangeRequired: true, changeToken, expiresAt, reasons, issues, rules }
```

The list `issues` holds what the `policy` reason found, and stays empty
otherwise. The list `rules` holds the six effective settings. The step names
them without a second request.
The answer has no `token` and no `actor`.

One helper signs every session token and builds the session body:
`issueSession(userId, roles, displayName, secret, tenant)` in
`src/auth/login.ts`. The login and both paths of D5 call it. The 8-hour
lifetime therefore stays one constant
and every session token carries the tenant claim.

A correct password on an enabled account is the only way to this answer. It
discloses nothing that the non-disclosure rule guards.

### D4. The change token

The change token is an HS256 JWT under the local key. Its claims:

| Claim | Value |
|---|---|
| `iss` | `"bps"` |
| `sub` | the account id |
| `tenant` | the tenant, as the login token carries it |
| `purpose` | `"password-change"` |
| `iat` | the signing time |
| `exp` | 10 minutes later |

It has no `roles`. `jwtResolver`'s local branch refuses any token that
carries a `purpose` claim, whatever its value. `src/auth/jwt.ts` exports
`verifyChangeToken(token, secret)` for the change route.

The function verifies the
signature, the issuer and the algorithm. It requires the claims `sub`, `iat`
and `exp`. The `purpose` must equal `"password-change"`. The token's age must
stay within 10 minutes (`maxTokenAge`). It returns `{ userId, issuedAt, tenant }`.
The change route refuses a token that names another tenant.

The change route refuses a change token when `iat <= sessions_after`. The
comparison is stricter than the session cutoff. Each successful write sets
`sessions_after`, so a change token works for one successful change.

The route checks this twice. A first read refuses a spent token before any
argon2 work. Then `replacePassword` receives the token's `iat`. It checks the
cutoff again inside its locked transaction, on every retry. Two concurrent
requests with one token therefore cannot both write. The losing request
throws `ActorResolutionError` and answers `401`.

If an operator writes the password in the same second as the login, the route
refuses the token too. The step then asks the person to sign in again.

The browser holds the change token in component state alone. It never reaches
`localStorage`.

### D5. `POST /account/password`

The server registers the route only when the operator sets `AUTH_JWT_SECRET`,
like `POST /auth/login`. It cannot create the session it answers with
otherwise. The route table hands it `tenantOf`, as it hands the login, so the
session token names the tenant (D3's `issueSession`). In SaaS mode a token
with no tenant claim gets `401` on its next request.

The route reads the bearer token without verifying it. A local token with a
`purpose` claim takes the change path. Every other token takes the session
path.

The change path:

- Verify with `verifyChangeToken`. A token it refuses answers `401`.
- The body is exactly `{ newPassword }`.
- The account must be live, and the token must pass D4's cutoff. Either
  refusal answers `401`.
- Write through `replacePassword` with `mustChange: false`.

The session path:

- `resolveActor` as every route does.
- The body is exactly `{ currentPassword, newPassword }`.
- An actor with no `auth_users` row answers `403`, as `PATCH /account/me`
  does.
- Count one try in the login's email window (`checkAndRecordAttempt`). A
  limited try answers `429` with type `rate-limited`, before any verify.
- Verify the NFKC-normalized `currentPassword` against the stored hash, as
  `verifyLogin` does. A mismatch throws `CurrentPasswordError`, which
  `src/http/errors.ts` answers with `422`, type `current-password`.
- Clear the email window, then write as the change path does.

A stolen session cannot guess the current password faster than the login
allows. Both paths share one window. A wrong current password must not answer
`401`. The web app reads a `401` as "the session has ended".

Both paths answer a policy refusal with the existing `422` type
`password-policy`. A refused change token stays usable until it expires. A
success answers `200` with the login's session body, `{ token, expiresAt,
actor }`. The roles come from the account row, as at login. The write has
ended every older session (D2), the caller's own included, so the caller needs
this new token.

A malformed body answers `400`. That covers a missing or empty `newPassword`, an
extra key, or a `currentPassword` sent under a change token.

### D6. `GET /account/password-policy`

The route takes any resolvable session and answers the six settings alone,
without `isDefault` or `updatedBy`. A change token gets `401`, as on every
route but D5's. The login step reads the `rules` its answer carries instead.

### D7. Admin routes and the account summary

- `POST /admin/users` and `POST /admin/users/:id/password` take an optional
  boolean `mustChange`, `false` when absent. A non-boolean answers `400`. The
  seed and existing callers keep their behavior.
- `POST /admin/users/:id/password` with `mustChange: true` on an exempt
  account answers `400` with type `password-state-conflict`. The check runs
  before the policy check, so it costs no argon2 work.
- The new route `PATCH /admin/users/:id/password-state` takes a body of
  `mustChange`, `exempt` or both, as booleans with no other key. An unknown
  account answers `404`. A resulting state with both set answers `400` with
  type `password-state-conflict`. The route writes the two flags alone. It
  ends no session and touches no `changed_at`.
- A missing state row reads as `must_change = false`, `exempt = false`,
  `changed_at = null`. The state route creates the row when it writes. It
  then sets `changed_at` to the write time: expiry has to count from
  somewhere.
- `UserSummary` gains `mustChangePassword: boolean`, `passwordExempt: boolean`
  and `passwordChangedAt: string | null`. Every query that returns a summary
  joins the state row with a `LEFT JOIN`. An `UPDATE ... RETURNING` becomes a
  CTE that joins. So `GET /admin/users` and every `/admin/users/:id/*` answer
  carry the state, and the screen updates the row from the answer.
- A conflict throws `PasswordStateConflictError` from `src/auth/users.ts`,
  which `src/http/errors.ts` answers with `400`, type
  `password-state-conflict`. The write paths catch the `23514` violation of
  `auth_password_state_mark_or_exempt` and rethrow it as that error.
- `createUser` returns the new account's summary, state included. The `201`
  body of `POST /admin/users` is that summary, so the screen updates the row
  from it.
- `AccountRecord` extends `Omit<UserSummary, "mustChangePassword" |
  "passwordExempt" | "passwordChangedAt">`. The two self-service queries keep
  their columns, and `GET /account/me` keeps its body.
- Tests in `test/auth-users.test.ts` that pin a whole summary with `toEqual`
  gain the three fields.

### D8. The resolver's cutoff

`JwtResolverConfig.isActiveAccount` becomes `(userId, issuedAt, db) =>
Promise<boolean>`. `src/http/server.ts` wires it to `isLiveSession` in
`src/auth/users.ts`. That function makes one read, joining the state row
with a `LEFT JOIN`:

```
WHERE u.user_id = $1 AND NOT u.disabled
  AND (s.sessions_after IS NULL OR s.sessions_after <= to_timestamp($2))
```

A local token without an `iat` passes `0`, which any set cutoff refuses. A
disabled account, a deleted one and a token issued before the cutoff all raise
the same `ActorResolutionError`. The wrapper answers `401`. The read stays
one indexed lookup with no cache, as `jwt-authentication` requires.

`isActiveUser` has no caller after the rewiring. The change deletes it and
moves its tests to `isLiveSession`.

`test/auth-server.test.ts` holds a test that logs in, sets the password, then
expects the old token to answer `200`. It asserts the reversed rule. It would
pass by chance whenever the login and the write land in one second. The test
moves to the new rule: the write a second later through `setSystemTime`, and a
`401`.

### D9. The CLI

- `add-user` and `set-password` accept `--must-change` anywhere among their
  arguments. The parser removes the flag before the positional parse.
- `must-change <email> on|off` and `exempt <email> on|off` call
  `setPasswordStateByEmail`.
- A conflict, an unknown email or a bad `on|off` prints one line and exits
  non-zero.
- `set-password` ends the account's sessions through the shared write.

### D10. Web: the login step

`LoginScreen` holds one of two states. One is the credentials form. The other
is the change step, with the token, reasons, issues and rules from D3. The
change step replaces the form in the same column and keeps the same heading
level.

The impeccable shape for the step. The mode is Operate: a person who just
typed a correct password and now has to pick a new one.

- The heading reads "Choose a new password". The step moves focus to it
  (`tabIndex={-1}`), so a screen reader announces the new step.
- One sentence per reason, in D3's order, in ink beside the advisory rule.
  This is the notice style the login screen already uses for "Your session
  ended in another tab".
  - must-change: "Your administrator asks you to choose a new password."
  - expired: "Your password has expired."
  - policy: "Your password no longer meets the password rules."
- Under the policy sentence, the refusal list names each rule the current
  password breaks.
- The account's email stands as plain text. A read-only `autocomplete="username"`
  input sits beside it, visually hidden. A password manager then files the new
  password under the right account.
- Two fields: "New password" and "Repeat new password", both `type="password"`
  with `autocomplete="new-password"`. The rule hint stands under
  the first, from the shared `PasswordRules`.
- A repeat mismatch shows "The two passwords differ." under the second field
  and sends no request. That line is the input's `aria-describedby` and sets
  `aria-invalid`.
- The primary action reads "Change password and sign in". A plain "Back to
  sign in" drops the token and shows the credentials form, emptied.
- Answers:
  - A `422` `password-policy` shows the refusal list under the first field.
    The fields keep their values.
  - A `401` returns to the credentials form with the notice "The time to choose
    a new password ran out. Sign in again."
  - Any other answer shows the generic message line.
  - A `200` calls `onLoggedIn` with the new session.
- The web app decodes three new error types: `current-password`,
  `password-state-conflict` and `rate-limited`. They join `PASSTHROUGH` in
  `api/client.ts`.

### D11. Web: the profile page

The page gains a "Password" section below the existing form, as its own
`<form>` under an `h2`. A federated account (`editable: false`) gets no
section. The impeccable shape:

- Three fields: "Current password" (`autocomplete="current-password"`), "New
  password" and "Repeat new password" (`new-password`). The rule hint comes
  from `GET /account/password-policy`. While that read is open or failed, the
  page shows no hint, and the server still checks.
- The button "Change password" is secondary. The page's one primary action
  stays Save.
- Answers:
  - A `422` `current-password` shows "The current password is wrong." under
    the first field.
  - A `422` `password-policy` shows the refusal list under the second field.
  - A `429` shows "Too many attempts. Try again later."
  - A `200` replaces the session through a new `onSessionReplaced` prop, the
    way a login stores one. It empties the three fields, and the status line
    reads "Password changed. Your other sessions have ended."

### D12. Web: a rotated token keeps every tab signed in

A password change hands the account a new token and ends the old one. Every
open tab of that person then needs the new token. Swapping `session.token` in
React state does not work. Every area screen reloads when its `token` prop
changes. The studio's `EditScreen` would unmount and refetch its draft, and
lose work the autosave has not stored yet. The profile page would re-seed its
edits.

The shell therefore keeps the token a tab signed in with as its React
`session.token`, for the life of the tab. A rotation never changes it.

- `api/client.ts` keeps a rotation map, `rotateToken(from, to)`. Its
  `request` resolves the token a caller passes to the newest one before it
  sends. A `401` answered to a token the map has since rotated retries the
  request once, with the newest token. A request in flight during the
  rotation therefore never reaches `logout`.
- `App.tsx`'s `heldSession` ref holds the newest session, as storage holds it.
  `logout`'s `clearIfHeld` and the storage handler compare against that ref.
- Same tab: the profile page's `onSessionReplaced(next)` calls `rotateToken`,
  persists `next` and moves `heldSession` to it. React state stays as it was.
- Other tabs: `planSessionChange` in `shell/session.ts` ends the session only
  when the stored session is gone or names another actor. A new token for the same `actorId`
  goes through `rotateToken`, and `heldSession` moves to it.
- The hydration effect compares the newest token of each side through the
  map.
- On a `401` the shell asks `planUnauthorized` first. When storage holds a newer
  token of the same account, the shell adopts it and does not end the session.
- A reload reads the newest token from storage and starts with an empty map.

A unit test shows that a rotation leaves `session.token` alone and that
`request` sends the newest token. A second shows the one retry after a `401`
on a rotated token. A third shows that a `401` on the newest token still
reaches `logout`. The browser check covers two tabs and a change in one.

### D13. Web: the Users screen's password editor

The owner chose the single editor over two more row buttons on 2026-12-17.

- The row button "Reset password" becomes "Password". It opens the existing
  editor row, which now holds two groups:
  1. "Set a new password": the existing input, rule hint and caveat, plus the
     checkbox "Must change the password at next login", ticked by default. The
     action is the existing "Set password", primary.
  2. "Without a new password", a `<fieldset>` with that `<legend>`. Two
     checkboxes, seeded from the account summary: "Must change the password at
     next login" and "Exempt from the password check at login". A hint stands
     under the exemption: "For integrations that sign in without a browser.
     Every new password still has to meet the policy." The action "Save" is
     secondary and enabled only after a change.
- On an exempt account, the first group's must-change box starts unticked and
  disabled, and a set password sends `mustChange: false`.
- Ticking one of the two flags disables the other. The disabled box carries a line saying why, for example "An exempt account
  cannot carry this mark." A screen reader reaches that line through
  `aria-describedby`. The first group's box locks on the stored exemption
  alone. The cross-lock between the two flags applies inside the second
  group, on its draft.
- On the operator's own row, the editor adds "Setting your own password here
  ends your session too. The profile page changes it and keeps you signed
  in." The first group's must-change box starts unticked there.
- The new-account form gains the same must-change checkbox, ticked by default.
- The status column keeps its one stamp. A plain line in muted text under the
  stamp names the password state. A marked account reads "Must change
  password", whether or not its expiry has passed. An exempt account reads
  "Exempt from the password check". Any other account whose expiry has passed
  since `passwordChangedAt` reads "Password expired". With no state to name,
  no line shows.
- The disable confirmation and its catalog text `users.disableConfirm` still
  say that a disable leaves the session running. That has been false since
  the resolver began re-reading the account on every request. Both now say
  that the account's open sessions end at their next request.
- Each write updates the row from the route's answer. That covers a password
  set, a state save and a creation. The screen does not need a list reload and keeps
  no stale state.

### D14. The rule list moves to the shell, its words stay per area

`admin-app` requires every admin string to come from the admin catalog. A
stored UI-string override reaches a key in its own catalog alone. The
sentences therefore stay in each catalog that prints them. The component and
the sentence logic move.

- `PasswordRules.tsx` moves to `packages/web/src/shell/`. It takes the hint
  sentences and the refusal sentences as props and has no catalog.
- `hintSentences` and `issueSentence` move to `shell/passwordSentences.ts`.
  Each takes a translate function, so the admin area passes its own `tFill`
  and the shell passes the shell's.
- The admin catalog keeps its `hint.*` and `refusal.*` keys. The shell
  catalog gains the same keys with the same EN and DE text. The login step and
  the profile page read them there.
- `PasswordPolicySettings` moves to `packages/web/src/api/types.ts` as
  `PasswordRulesView`, and the admin record type extends it.

### D15. Specs: REMOVED plus ADDED where a scenario reverses

Two base requirements state rules this change reverses:

<!-- antislop: allow synonym-rotation - the bullet quotes a live requirement title verbatim -->
- Capability `admin-user-management` has the requirement "An operator can
  reset a user's password over HTTP". Its scenario "A token issued before the
  reset keeps authenticating" is the reversed rule.
- Capability `password-policy` has the requirement "The policy stores the
  expiry setting, and no login reads it yet". Its scenario "An expiry setting
  does not block a login" is the reversed rule.

OpenSpec refuses a MODIFIED that drops a base scenario, and a kept name over
reversed content would mislead. Both therefore go as REMOVED, and ADDED
requirements under new names take their place. At sync, each ADDED block moves
to its predecessor's position.

Additive rules land as ADDED requirements instead of longer MODIFIED texts.
The command `openspec validate --strict` warns on a MODIFIED text over 500
characters that grows. The three MODIFIED blocks of `unified-shell` and
`admin-app` keep their text no longer than the live one for that reason.

`http-api-documentation` states that no documented route but the login lists
`429`. Its route-list test reads one requirement's list. The delta changes
that scenario. It adds the two account routes in a requirement of their own.
`test/openapi-exclusions.test.ts` keeps its own list of the two routes. A
red run names the missing route.

Two Purpose sections go stale: `local-user-accounts` names no self-service
password change, and `account-self-service` names display name and locale
alone. A delta cannot carry a Purpose, so the sync edits both by hand.

## Risks / Trade-offs

- [A local-account integration stalls on the change answer once the policy
  tightens.] → The exemption covers it. The
  deployment runbook and the exemption's hint name the case. The answer is a
  `200` with a distinct shape, so the integration fails on its first missing
  `token` rather than silently.
- [Two engine processes whose clocks differ by a second or more. A login on
  the lagging process right after a change on the other gets an `iat` before
  `sessions_after`. The engine refuses that token on its first request.] → NTP keeps the skew
  under a second. The person signs in again. The runbook names the clock
  requirement.
- [An operator who sets their own password through the admin route ends their
  own session.] The editor says so on that row. It points to the profile page.
- [A new login answer breaks a caller that reads `token` unchecked.] The web
  app and `docs/openapi.yaml` follow the new answer in this change. No outside
  caller exists before 1.0.
- [The first login after the upgrade writes a state row for every account
  that has none.] Each first login runs one `INSERT ... ON CONFLICT DO NOTHING`.
  It is cheap and idempotent.

## Migration Plan

1. A single-tenant engine creates `auth_password_state` at its next start.
   No backfill runs, and existing sessions keep working.
2. In SaaS mode the engine runs no schema step at start. The operator runs it
   by hand on every tenant database before the new engine serves that tenant.
   `docs/runbooks/deployment.md` describes the command. Until then the
   resolver's read fails there. Every local token answers `401`, and every
   login answers `500`.
3. The demo server picks the table up on its next deploy.
4. Rollback: an older engine ignores the table. Dropping it loses the
   must-change marks and exemptions. No other data depends on it.

## Open Questions

None. PWPOLICY-1 and PWPOLICY-2 in `docs/decisions.md` stay open and are not
part of this change.
