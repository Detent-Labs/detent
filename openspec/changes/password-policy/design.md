# Design: password-policy

## Context

See proposal.md, Why. The design brief from the brainstorming session of
2026-12-17 covers both changes. It lives untracked in the main checkout, at
`tmp/briefs/password-policy.md`. This document holds the part this change
covers, the first of two changes.

Today:

- `createUser`, `setPassword` and `setPasswordById` in `src/auth/users.ts`
  hash any string. `POST /admin/users` and `POST /admin/users/:id/password`
  check only that it is non-blank (`requireNonBlank`). The CLI checks nothing.
- `verifyLogin` verifies the raw submitted string.
- Tenancy is database-per-tenant. `initSchema` creates missing tables and
  indexes. It does not add a column to an existing table. For a missing
  column, the runbook names a dump, drop and restore.
- The Users screen (`packages/web/src/areas/admin/screens/UsersScreen.tsx`)
  creates accounts and resets passwords in a table row. The admin area nav
  holds eight entries and overflows a narrow window (UISTR-1).
- The studio's sub-row (`areas/studio/panels/SubRow.tsx`) takes its types
  from the studio's own tab and view names. An area must not read another area's
  styles.
- About 200 test calls create users with passwords like `"pw"` and
  `"correct-horse"`. Both fail the NIST defaults.

## Goals / Non-Goals

**Goals:**

- One check function decides every password write, and no write path skips
  it.
- The defaults live in one constant.
- Upgrading an existing tenant database needs only the schema step.

**Non-Goals:**

- Anything at login beyond NFKC: the forced change, expiry enforcement and the
  exemption belong to `password-change-at-login`.
- Ending sessions on a password write. The same change owns it, and this
  change keeps the "A token issued before the reset keeps authenticating"
  scenario.
- A guard on the admin area nav and on a browser Back. UISTR-2 covers every
  admin editor at once.

## Decisions

### D1. The check lives in the write functions, and the routes inherit it

`createUser`, `setPassword` and `setPasswordById` read the policy from the
`db` they write to and call the check before they hash. The routes and the CLI
inherit it.

Alternative: check in the two routes and the CLI, and leave the functions raw.
Rejected. The seed, the tests and any later caller would write unchecked
passwords. The proposal's "nothing bypasses the check" would then rest on each
caller remembering.

Consequence: every test that creates an account passes a password the defaults
admit. One exported test constant replaces `"pw"` and `"correct-horse"` in a
mechanical sweep. Tests that need a second distinct password get a second
constant.

### D2. One module owns the rules

A new `src/auth/password-policy.ts` holds:

- `DEFAULT_PASSWORD_POLICY` and the bounds;
- `readPasswordPolicy(db)`, which returns the stored row or the defaults;
- `writePasswordPolicy(db, policy, actorId)`, which validates the bounds with
  Zod and upserts the one row;
- `normalizePassword(s)`, NFKC;
- `checkPassword(candidate, policy, account)`, pure and synchronous for every
  rule except same-as-current and history;
- the async part that verifies against the current hash and the history rows.

The pure part is unit-testable without a database. `PasswordPolicyError`
carries `issues: PasswordIssue[]` and joins `errors.ts`'s issue-bearing list
at 422 with type `password-policy`. 422 matches the other issue-bearing
validation refusals, so the admin area reads one shape. The brainstorming brief said
400; 422 replaces it for that reason.

An issue is `{ rule, ...params }`. The rules are `min-length` (`min`),
`max-length` (`max`), `classes` (`required`, `found`), `common`,
`contains-name`, `same-as-current` and `history` (`count`).

### D3. One row, typed columns

The table `password_policy` holds a fixed key column. A check constraint on it
admits one value, so a second row cannot exist. The other columns are
`min_length`, `required_classes`, `history_count`, `block_common`,
`block_name`, `expiry_days` (nullable), `updated_at` and `updated_by`. Check
constraints repeat the bounds, so hand-written SQL cannot store an
out-of-bounds value.

Alternative: a generic key-value settings table. Rejected: nothing else asks
for one, and typed columns let Postgres hold the bounds.

### D4. History in its own table

The table is `auth_password_history (user_id REFERENCES auth_users ON DELETE CASCADE, password_hash, set_at)`,
with an index on `(user_id, set_at DESC)`. A password write inserts the
replaced hash and deletes the account's rows past the newest 24. Both run in
the same transaction as the `auth_users` write.

The history check verifies sequentially against the newest N hashes. Argon2id
is memory-hard, and 24 parallel verifies would each claim its memory at once.

### D5. NFKC everywhere, no fallback

The function `normalizePassword` runs before every check, every hash and
every verify. The function `verifyLogin` normalizes before its one verify, on
the dummy-hash path too. The timing rule therefore holds.

No fallback verifies the raw string. No deployment exists, and the demo
passwords are ASCII, which NFKC leaves unchanged. A non-ASCII password set
before this change that NFKC alters stops verifying. The operator resets it.

### D6. The common-password list

A static text file in `src/auth/` holds one lowercase entry per line. The
engine loads it once into a `Set` on first use. The source is a published list
under a licence compatible with AGPL-3.0-or-later. The task picks it and
records the source and licence in `THIRDPARTY.md`. The task drops entries
shorter than 8 code points when it creates the file, since the minimum length
never admits them. The file stays under 1 MB.

### D7. The name rule

The rule compares the lowercased candidate against the lowercased whole email
local part when it holds three or more characters. It also checks each word of
the stored display name with three or more characters. Words split on any
character that is neither a letter nor a digit (`\P{L}` and `\P{N}`). An
account with no stored display name checks the local part alone. The seed's
`seed-demo-password` therefore passes for `demo-admin@example.test`.

On account creation the account does not exist yet. The function `createUser`
passes the email and the display name it is about to store.

### D8. The shared sub-row moves into `shell/`

The file `SubRow.tsx` moves to `packages/web/src/shell/SubRow.tsx`. It becomes
generic over the view key and takes its two id builders as props. The studio's
two callers pass the same ids as today. The studio's DOM ids, keyboard model and
styles therefore stay the same. The studio's tests for it move or re-point with it.

This is the pattern's second appearance, which `CLAUDE.md` names as the point
to extract. Copying it into the admin area was the alternative, rejected
because two copies of one keyboard model drift.

### D9. Admin routing

The admin route type gains a view on `users`:
`{ name: "users", view: "accounts" | "passwordPolicy" }`. The path `/users`
maps to accounts, and `/users/password-policy` to the policy view. Every
existing `navigate({ name: "users" })` keeps working with `view` defaulting to
accounts.

### D10. The Password policy view (impeccable shape)

- **Job and audience.** An operator holding `system:admin` sets the tenant's
  rules once and rarely again. They often read their own company's IT policy
  while they do. Mode: Operate.
- **Outcome.** The six settings read like a short form, top to bottom, in
  the order of the rules table. Each setting prints its NIST default beside it,
  so the operator sees at once where they depart from it.
- **Structure.** One column capped at 34rem, under the sub-row. Each setting
  is a label above its control (`DESIGN.md`, Inputs / Fields). Length, classes
  and history are number inputs with their range in the hint. The classes hint
  names the four classes in words.
- **Checkboxes.** The blocklist and the name rule are checkboxes. Expiry is a
  checkbox "Passwords expire" with a days input beside it, disabled while
  unchecked. A note in slate under expiry says the
  next change enforces it at login, until that change ships.
- **Actions.** Save is the screen's one filled primary. Restore defaults is a
  secondary button. Both stand in a row under a 1px hairline at the end of
  the form. The Accounts view keeps its own primary, the `users.new` button. The two views
  never appear together, so each screen still has one primary.
- **Status line.** Above the form, one line in slate states "Defaults apply
  (NIST SP 800-63B)". Otherwise it states "Saved by <email> on <date>", in the
  locale's own format.
- **States.** Loading prints one waiting line. A failed read puts the
  failed-request banner where the form would stand. A refused save lists each
  issue under the control it names, in the refusal tone. That list stands as a
  sibling of the label. Success prints in ink and moves focus to the status line.
- **Password inputs on the Accounts view.** The create and reset rows carry a
  hint under the password input. The effective policy supplies the hint's
  text, for example "At least 15 characters." A refusal lists each issue under the
  input. The input carries `aria-describedby` for the hint and the list.
- **Localization.** Every word comes from the admin catalog, EN and DE. Each
  issue has one catalog sentence with its value filled in, never a sentence
  assembled from fragments.
- **Anti-goals.** No toggle switches; the native checkbox stays. No sliders.
  No machine keys on screen: `min-length` never prints. No toast.

## Risks / Trade-offs

- [The test sweep touches about 200 call sites in some 15 files] → A shared
  constant replaces them mechanically. Its own task does it, and a full suite
  run checks it before any rule logic lands.
- [A history check with N = 24 costs up to 25 argon2id verifies, about one to
  two seconds] → Accepted for a rare action. Sequential verifies bound the
  memory.
- [The blocklist file depends on an outside list's licence] →
  Choose one with a stated licence and record it in `THIRDPARTY.md`. The
  engine reads no network.
- [NFKC changes a stored password's meaning for compatibility characters] →
  Nothing deployed. The runbook does not need a step.
- [Restore defaults overwrites typed input] → It changes only the controls,
  and the unsaved-input question protects a view switch.

## Migration Plan

- The schema step creates `password_policy` and `auth_password_history` on
  each tenant database, the documented re-run per tenant. No existing table
  changes.
- A tenant keeps working with no stored policy: the defaults apply.
- Existing passwords keep verifying. This change checks only new writes.
- Rollback: revert the commit. The two new tables stay unused and harmless.

## Open Questions

None that change the specs or the tasks. The blocklist's source is a task-time
pick within D6.
