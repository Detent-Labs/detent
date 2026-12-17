# Tasks

## 1. Password state store

- [ ] 1.1 Add `auth_password_state` to `initSchema`, per design.md D1, with its check constraint. Add it to every `TRUNCATE` under `test/` that names `auth_users`. Run `rg -l 'TRUNCATE[^`]*auth_users' test` to find them. Extend the `DROP` lists of `test/schema-bootstrap.test.ts`. Verify: a test runs `initSchema` on an empty database and finds the table. A second test shows the constraint refusing a row with both flags. A third shows the cascade on account deletion.
- [ ] 1.2 In `src/auth/users.ts`, add the state read, `setPasswordState` and `setPasswordStateByEmail`, per design.md D1 and D7. A missing row reads as unmarked, without the exemption and with no change time. Verify: unit tests cover the `password-lifecycle` scenarios of "Each local account carries a password state".
- [ ] 1.3 Make `createUser` and `replacePassword` write the state row in their transactions, per design.md D1 and D2. The write time is the engine clock, truncated to the second. Both take an optional `mustChange`. `replacePassword` refuses `mustChange: true` on an exempt account before any argon2 work. Verify: tests cover every scenario of "A password write records the change". A further test shows that refusal leaves the hash unchanged.

## 2. Resolver and change token

- [ ] 2.1 In `src/auth/jwt.ts`, refuse a local token that carries a `purpose` claim. Export `verifyChangeToken`, per design.md D4. Verify: tests cover both scenarios of "The resolver refuses a locally signed token that names a purpose". Two more cover a wrong `purpose` value and an expired change token.
- [ ] 2.2 Pass the token's `iat` to `isActiveAccount`, and wire it in `src/http/server.ts` to `isLiveSession` with the cutoff, per design.md D8. Verify: tests cover every scenario of "The resolver refuses a token issued before the account's session cutoff". The existing disabled-account and deleted-account tests stay green.

## 3. Login branch

- [ ] 3.1 Return the email and the stored display name from `verifyLogin`. Add the branch to `handleLogin`, per design.md D3: write a missing state row, and skip an exempt account. Check the three reasons in their order. Verify: tests cover every scenario of "A login records a missing password state". The same holds for "A login requires a password change for three reasons".
- [ ] 3.2 Sign the change token and send the change answer, per design.md D3 and D4. Verify: tests cover every scenario of "The change answer carries a change token and no session". Tests also cover both scenarios of the `password-policy` expiry requirement.
- [ ] 3.3 Rewrite the comments in `src/auth/login.ts` and `src/auth/users.ts` that the branch and the cutoff make false. That covers `setPasswordById`'s sentence on outstanding tokens and `isActiveUser`'s doc comment. Verify: `rg -n "keeps authenticating|does not reach a JWT" src` finds nothing.

## 4. Account routes

- [ ] 4.1 Add the session path of `POST /account/password` to `src/http/account-routes.ts`, per design.md D5. The server registers the route only when the deployment sets `AUTH_JWT_SECRET`. Add `CurrentPasswordError` to `src/http/errors.ts` at `422`, type `current-password`. Verify: tests cover every scenario of "An account holder can change their own password". The same holds for "A wrong current password answers a refusal and keeps the session".
- [ ] 4.2 Add the change-token path to the same route, per design.md D4 and D5. Verify: tests cover every scenario of "A change token opens the change route alone". They also cover "A password write ends every older session of the account".
- [ ] 4.3 Add `GET /account/password-policy`, per design.md D6. Verify: a test covers "A participant reads the rules", and another shows a change token gets `401`.
- [ ] 4.4 Change `docs/openapi.yaml`. Give `POST /auth/login` both answers, and add `POST /account/password` and `GET /account/password-policy` with their error bodies. Verify: the OpenAPI tests pass in the full suite, and the antislop linter reports no new finding in the file.

## 5. Admin routes and CLI

- [ ] 5.1 Add `mustChange` to `POST /admin/users` and `POST /admin/users/:id/password`. Add `PATCH /admin/users/:id/password-state`, and map the constraint violation to `password-state-conflict`, per design.md D7. Verify: tests cover every scenario of the four ADDED `admin-user-management` requirements that name the mark, the routes and the sessions. That covers the role-check scenarios too.
- [ ] 5.2 Make every account summary carry the password state through a `LEFT JOIN`, per design.md D7. Verify: tests cover both scenarios of "Every account summary carries its password state". The existing `/admin/users*` tests pass with the three new fields.
- [ ] 5.3 Add the flag `--must-change` and the commands `must-change` and `exempt` to `src/auth/cli.ts`, per design.md D9. Rewrite its header to list them. Verify: tests cover the three scenarios of "The CLI sets the must-change mark and the exemption".
- [ ] 5.4 Add the table to the schema-step paragraph of `docs/runbooks/deployment.md`. Name the exemption for an integration that logs in with a local account. Name the clock skew limit from design.md's risks too. Verify: the antislop linter reports no new finding in that file.

## 6. Web: shared pieces

- [ ] 6.1 Move `PasswordRules.tsx`, `hintSentences`, `issueSentence` and their catalog keys to `packages/web/src/shell/` and the shell catalog. Move `PasswordPolicySettings` to `api/types.ts` as `PasswordRulesView`, per design.md D14. Re-point the admin callers. Verify: typecheck passes, the moved logic tests pass in the full suite, and `rg -n "admin/screens/PasswordRules" packages` finds nothing.
- [ ] 6.2 Make the login client return the union of the two login answers. Add `changePassword` and `fetchPasswordRules` to `packages/web/src/api/client.ts`. Decode `current-password` into `ClientError`. Verify: a `bun:test` case decodes each new answer and each new error body.
- [ ] 6.3 Make `endedByStorageChange` keep the session when only the stored token changed. The actor must stay the same. `App.tsx` adopts that session, per design.md D12. Verify: tests cover every scenario of "A session change in another tab ends this tab's session".

## 7. Web: login step and profile page

- [ ] 7.1 Add the change step to `LoginScreen.tsx`, per design.md D10. Verify: logic tests cover the reason sentences, the mismatch check and the return to the sign-in form on a `401`. Typecheck passes.
- [ ] 7.2 Add the password section to `ProfilePage.tsx` and the `onSessionReplaced` prop, per design.md D11. Verify: logic tests cover the three refusal lines and the emptied fields after a success. Typecheck passes.
- [ ] 7.3 Add every new shell string in EN and DE, one sentence per key. Verify: the catalog parity tests pass in the full suite.

## 8. Web: Users screen

- [ ] 8.1 Turn the reset editor into the password editor of design.md D13. Add the checkbox to the creation form and the state line to the status column. Rewrite `users.resetCaveat` to say that the reset ends every session the account holds. Verify: logic tests cover the mutual disabling, the own-row line and the expired line. A further test updates a row from a route's answer.
- [ ] 8.2 Add the admin API calls and types for the state route and the three summary fields. Add every new admin string in EN and DE. Verify: typecheck passes, and the catalog parity tests pass in the full suite.

## 9. Browser flows and records

- [ ] 9.1 Add an e2e flow. It creates an account with `mustChange: true` through the admin API, then signs in as it in the browser. It chooses a new password in the change step and reaches its area. It also signs in with the new password a second time and reaches the area directly. Verify: `bun run e2e` passes the new flow.
- [ ] 9.2 Add one entry to `docs/browser-checks.md` for what the e2e flow cannot see. That covers the step's wording in German, the focus on the step's heading and the layout at 390px. It covers the profile section and the password editor's disabled checkbox too. Verify: the antislop linter reports no new finding in that file.
- [ ] 9.3 Close SEC-3 in `docs/decisions.md`: move it word for word to `docs/decisions-archive.md` with a closing line naming this change. Add `password-lifecycle` to the Authentication specs list in `docs/current-state.md`. Verify: `antislop check` reports no more findings in either file than before the task.

## 10. Verification

- [ ] 10.1 Run `bun run lint`, then `bun run typecheck`, then `bun run build`. Verify: all three exit 0.
- [ ] 10.2 Run the full `bun test` with `DATABASE_URL` set, through `scripts/test-gated.sh`. Verify: no test fails, and the gate accepts the run.
- [ ] 10.3 Run `bun run e2e` once, with the whole smoke suite. Verify: every flow passes.
- [ ] 10.4 After the last commit, run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/prose.sh` on the host. Verify: it exits 0.
- [ ] 10.5 Run the same range through `sh scripts/gates/whitespace.sh` on the host. Verify: it exits 0.
- [ ] 10.6 Build the web package and restart the server with `bash scripts/dev-up.sh`. Then walk the new `docs/browser-checks.md` entry in a real browser, in English and German. Verify: each step passes.
- [ ] 10.7 Run `/impeccable critique` and `/impeccable audit` on the login screen's change step, `/profile` and `/admin/users`. Verify: no finding from this change remains open.

## Workflow follow-up

- Run `openspec-verify-change`, then sync the delta specs and archive the change.
- Ask the owner before the push, the pull request and the merge.
