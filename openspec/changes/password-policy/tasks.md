# Tasks

## 1. Test passwords that pass the defaults

- [ ] 1.1 Add `TEST_PASSWORD` and `TEST_PASSWORD_2` to a shared test helper under `test/`. Each holds 15 or more characters and appears on no common list. Neither contains a test email's local part or a word of a test display name. Verify: typecheck passes.
- [ ] 1.2 Replace every password literal under `test/` with those constants, per design.md D1. That covers function arguments, HTTP request bodies and CLI arguments. Keep each test's own meaning, for example a wrong-password test still submits a wrong one. A test that checks a refusal keeps its value and gets a comment. Verify: an `rg` over the literals design.md Context lists finds only commented refusal tests. The full `bun test` run with `DATABASE_URL` set passes.

## 2. Policy store and rules

- [ ] 2.1 Add `password_policy` and `auth_password_history` to `initSchema`, per design.md D3 and D4, with the check constraints and the index. Verify: a test runs `initSchema` on an empty database and finds both tables. Another test shows the constraint refuses a second row and a `min_length` of 7.
- [ ] 2.2 Add both new tables to every `TRUNCATE` under `test/` that names `auth_users`, per design.md D4. Run `rg 'TRUNCATE[^`]*auth_users' test` to find them. Verify: the full `bun test` run with `DATABASE_URL` set passes, with no foreign-key refusal on a truncate.
- [ ] 2.3 Write `src/auth/password-policy.ts` with the defaults, the bounds, `readPasswordPolicy`, `writePasswordPolicy`, `normalizePassword` and the pure rule check, per design.md D2 and D7. Verify: unit tests cover each scenario of the `password-policy` spec's rule requirements. That includes the length, class, name, normalization and "refusal names every broken rule" scenarios.
- [ ] 2.4 Pick the common-password list, per design.md D6. Commit it as a lowercase file with entries shorter than 8 code points removed, and add its source and licence to `THIRDPARTY.md`. Verify: the file is under 1 MB, and a test shows `Password123` refused and `password123` admitted with the blocklist off.
- [ ] 2.5 Add the async part: same-as-current against the stored hash, and history against the newest N rows. It verifies the rows one at a time. Verify: tests cover the same-as-current and history scenarios, and a history row holds an argon2id hash.

## 3. Write paths and login

- [ ] 3.1 Route `createUser`, `setPassword` and `setPasswordById` through the check, then hash the normalized password. Write the replaced hash to history and trim it to 24 rows in one transaction, per design.md D1 and D4. Lock the account row as D4 says. Verify: tests cover the two `local-user-accounts` refusal scenarios, the 24-row trim, and the cascade on account deletion. A test shows an unknown id still answers 404 with a refused password.
- [ ] 3.2 Normalize in `verifyLogin` before its one verify, on the dummy path too, per design.md D5. Verify: a test logs in with a decomposed umlaut against a composed one, and the existing timing tests still pass.
- [ ] 3.3 Add `PasswordPolicyError` to `src/http/errors.ts`'s issue-bearing list at 422, type `password-policy`. Rewrite the comments of `handleAdminCreateUser`, `handleAdminSetUserPassword` and `setPasswordById`, which the policy check makes false. Verify: both routes pass the `admin-user-management` scenario "The route refuses a password the policy rejects". The `admin-operations-api` policy-refusal scenario passes too.
- [ ] 3.4 Make the CLI print one line per broken rule and exit non-zero on a refusal. Verify: tests cover both scenarios of "The CLI refuses a password the policy rejects".
- [ ] 3.5 Make the seed skip `setPassword` on an existing demo account whose hash already verifies the demo password, per design.md D1. Check `scripts/e2e.ts` and `deploy/demo/` against the defaults. Verify: the seed runs twice in a row on one database, and both runs exit 0. Then `bash scripts/dev-up.sh` runs twice with no error.

## 4. Policy routes

- [ ] 4.1 Add `GET` and `PUT /admin/password-policy` to `src/http/admin-routes.ts` and dispatch them from `src/http/server.ts`, behind `system:admin`. Verify: tests cover every scenario of "Two admin routes read and write the policy". They cover every scenario of "Each policy setting stays within its bounds" as well. They also cover "Two tenants keep separate policies" with two tenant databases. The file `test/auth-login.test.ts` shows how to build them. They cover "A second write replaces the row" and "An expiry setting does not block a login" too.
- [ ] 4.2 Add the two new tables to the schema-step paragraph of `docs/runbooks/deployment.md`. Verify: the antislop linter reports no new finding in that file.

## 5. Shared sub-row

- [ ] 5.1 Move `areas/studio/panels/SubRow.tsx` to `packages/web/src/shell/SubRow.tsx`, generic over the view key with the id builders as props, per design.md D8. Re-point the two studio callers and the tests. Verify: typecheck passes, the studio's sub-row tests pass in the full suite, and its DOM ids stay as they were.
- [ ] 5.2 Re-point `.claude/rules/ui-glossary.md`'s sub-row row to `shell/SubRow.tsx` and name the Users screen as a second user. Re-point FIELDCARD-21's path in `docs/decisions.md`. Add `password-policy` to the Authentication specs list in `docs/current-state.md`. Verify: `rg -n 'panels/SubRow' . .claude` finds nothing outside the archive, and the antislop count of each file does not rise.

## 6. Admin area

- [ ] 6.1 Add the `users` view to the admin routing, per design.md D9. Verify: routing tests map `/users` to accounts and `/users/password-policy` to the policy view, and back.
- [ ] 6.2 Add the `password-policy` variant to `ClientError` and its branch in `parseErrorBody`, per design.md D2. Then add the admin API calls for the two policy routes. Verify: typecheck passes, and a `bun:test` case decodes a 422 `password-policy` body with its issues.
- [ ] 6.3 Add the sub-row and the Password policy view to the Users screen, per design.md D10. It asks before a view switch drops unsaved input. Follow D10's Refresh bullet for the shared policy state. Verify: typecheck passes. Logic tests cover the unsaved-input decision, Restore defaults and a refused save that keeps the input. A further logic test shows a save updating the hint the Accounts view reads.
- [ ] 6.4 Add the policy hint and the per-rule refusal list to the new-account and reset password inputs, per design.md D10. Verify: a logic test turns each broken-rule kind into its catalog sentence.
- [ ] 6.5 Add every new string to `packages/web/src/i18n/catalogs/admin.ts` in EN and DE, one sentence per key. Verify: the catalog parity tests pass in the full suite.
- [ ] 6.6 Add an e2e flow. It opens the policy view and saves a minimum length of 20. Then it adds an account with a 16-character password and reads the refusal. Verify: `bun run e2e` passes the new flow.
- [ ] 6.7 Add one entry to `docs/browser-checks.md` for what the e2e flow cannot see. That is the hint wording in German, the layout at 390px, and the focus after a save. Verify: the antislop linter reports no new finding in that file.

## 7. Decision record

- [ ] 7.1 Move the SEC-2 entry from `docs/decisions.md` to `docs/decisions-archive.md` word for word. Close it with a line saying that 2026-12-17 replaced the fixed floor with the per-tenant policy of this change. In SEC-3, name `password-policy` in place of SEC-2's validator. Name `password-change-at-login` and `POST /account/password` as its follow-up. Verify: `antislop check docs/decisions.md` reports no more findings than before the task.

## 8. Verification

- [ ] 8.1 Run `bun run lint`, then `bun run typecheck`, then `bun run build`. Verify: all three exit 0.
- [ ] 8.2 Run the full `bun test` with `DATABASE_URL` set, through `scripts/test-gated.sh`. Verify: no test fails, and the gate accepts the run.
- [ ] 8.3 Run `bun run e2e` once, with the whole smoke suite. Verify: every flow passes.
- [ ] 8.4 After the last commit, run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/prose.sh` on the host. Verify: it exits 0.
- [ ] 8.5 Run the same range through `sh scripts/gates/whitespace.sh` on the host. Verify: it exits 0.
- [ ] 8.6 Build the web package and restart the server with `bash scripts/dev-up.sh`. Then walk the new `docs/browser-checks.md` entry in a real browser, in English and German. Verify: each step passes.
- [ ] 8.7 Run `/impeccable critique` and `/impeccable audit` on `/admin/users/password-policy`. Verify: no finding from this change remains open.

## Workflow follow-up

- Run `openspec-verify-change`, then sync the delta specs and archive the change.
- Push, open a pull request and merge once CI is green.
- Then propose `password-change-at-login` from the same brief.
