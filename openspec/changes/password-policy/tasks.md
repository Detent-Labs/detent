# Tasks

## 1. Test passwords that pass the defaults

- [ ] 1.1 Add `TEST_PASSWORD` and `TEST_PASSWORD_2` to a shared test helper under `test/`. Each holds 15 or more characters, appears on no common list, and contains no test email's local part. Verify: typecheck passes.
- [ ] 1.2 Replace every literal password in `createUser`, `setPassword` and `setPasswordById` calls under `test/` with those constants, per design.md D1. That includes the login bodies that submit those passwords. Keep each test's own meaning, for example a wrong-password test still submits a wrong one. Verify: `rg` finds no `"pw"` and no `"correct-horse"` passed as a password under `test/`. The full `bun test` run with `DATABASE_URL` set passes with the same count of passing tests as before.

## 2. Policy store and rules

- [ ] 2.1 Add `password_policy` and `auth_password_history` to `initSchema`, per design.md D3 and D4, with the check constraints and the index. Verify: a test runs `initSchema` on an empty database and finds both tables. Another test shows the constraint refuses a second row and a `min_length` of 7.
- [ ] 2.2 Write `src/auth/password-policy.ts` with the defaults, the bounds, `readPasswordPolicy`, `writePasswordPolicy`, `normalizePassword` and the pure rule check, per design.md D2 and D7. Verify: unit tests cover each scenario of the `password-policy` spec's rule requirements. That includes the length, class, name, normalization and "refusal names every broken rule" scenarios.
- [ ] 2.3 Pick the common-password list, per design.md D6. Commit it as a lowercase file with entries shorter than 8 code points removed, and add its source and licence to `THIRDPARTY.md`. Verify: the file is under 1 MB, and a test shows `Password123` refused and `password123` admitted with the blocklist off.
- [ ] 2.4 Add the async part: same-as-current against the stored hash, and history against the newest N rows. It verifies the rows one at a time. Verify: tests cover the same-as-current and history scenarios, and a history row holds an argon2id hash.

## 3. Write paths and login

- [ ] 3.1 Route `createUser`, `setPassword` and `setPasswordById` through the check, then hash the normalized password. Write the replaced hash to history and trim it to 24 rows in one transaction, per design.md D1 and D4. Verify: tests cover the two `local-user-accounts` refusal scenarios, the 24-row trim, and the cascade on account deletion.
- [ ] 3.2 Normalize in `verifyLogin` before its one verify, on the dummy path too, per design.md D5. Verify: a test logs in with a decomposed umlaut against a composed one, and the existing timing tests still pass.
- [ ] 3.3 Add `PasswordPolicyError` to `src/http/errors.ts`'s issue-bearing list at 422, type `password-policy`. Verify: the `admin-user-management` scenarios "The route refuses a password the policy rejects" pass, for both routes.
- [ ] 3.4 Make the CLI print one line per broken rule and exit non-zero on a refusal. Verify: tests cover both scenarios of "The CLI refuses a password the policy rejects".
- [ ] 3.5 Check `scripts/seed.ts`, `scripts/e2e.ts` and `deploy/demo/` against the defaults. Verify: `seed-demo-password` passes for every demo email, and the seed runs to completion on a fresh database.

## 4. Policy routes

- [ ] 4.1 Add `GET` and `PUT /admin/password-policy` to `src/http/admin-routes.ts` and dispatch them from `src/http/server.ts`, behind `system:admin`. Verify: tests cover every scenario of "An operator reads and writes the policy over HTTP". They also cover every scenario of "Each policy setting stays within its bounds".
- [ ] 4.2 Add both routes and the `password-policy` refusal shape to `docs/openapi.yaml`. Verify: the OpenAPI coverage tests pass in the full suite.
- [ ] 4.3 Add the two new tables to the schema-step paragraph of `docs/runbooks/deployment.md`. Verify: the antislop linter reports no new finding in that file.

## 5. Shared sub-row

- [ ] 5.1 Move `areas/studio/panels/SubRow.tsx` to `packages/web/src/shell/SubRow.tsx`, generic over the view key with the id builders as props, per design.md D8. Re-point the two studio callers and the tests. Verify: typecheck passes, the studio's sub-row tests pass in the full suite, and its DOM ids stay as they were.

## 6. Admin area

- [ ] 6.1 Add the `users` view to the admin routing, per design.md D9. Verify: routing tests map `/users` to accounts and `/users/password-policy` to the policy view, and back.
- [ ] 6.2 Add the admin API calls for the two policy routes. Teach the admin area to read the 422 issue shape. Verify: typecheck passes.
- [ ] 6.3 Add the sub-row and the Password policy view to the Users screen, per design.md D10. It asks before a view switch drops unsaved input. Verify: typecheck passes, and a `bun:test` logic test covers the unsaved-input decision and Restore defaults.
- [ ] 6.4 Add the policy hint and the per-rule refusal list to the new-account and reset password inputs, per design.md D10. Verify: a logic test turns each issue kind into its catalog sentence.
- [ ] 6.5 Add every new string to the admin catalog in EN and DE, one sentence per key. Verify: the catalog parity tests pass in the full suite.
- [ ] 6.6 Add an e2e flow. It opens the policy view and saves a minimum length of 20. Then it adds an account with a 16-character password and reads the refusal. Verify: `bun run e2e` passes the new flow.
- [ ] 6.7 Add one entry to `docs/browser-checks.md` for what the e2e flow cannot see. That is the hint wording in German, the layout at 390px, and the focus after a save. Verify: the antislop linter reports no new finding in that file.

## 7. Decision record

- [ ] 7.1 Move the SEC-2 entry from `docs/decisions.md` to `docs/decisions-archive.md` word for word, with a line naming this change. Adjust SEC-3's "shares SEC-2's validator" sentence to name `password-policy`. Verify: `antislop check docs/decisions.md` reports no more findings than before the task.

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
