# Tasks

## 1. The guard test

- [x] 1.1 Add `packages/web/test/i18n-catalog-readers.test.ts` with the detection and corpus functions from design.md D1 to D4. Export both.
- [x] 1.2 Add the inline cases and the corpus case from design.md D5. Verify: each case passes in the full-suite run.
- [x] 1.3 Add the real-tree case over `BUILTIN_CATALOGS`. For now it asserts the dead list equals the five `area/key` names from proposal.md. Verify: the full suite passes.

## 2. Delete the dead keys

- [x] 2.1 Delete `common.failed` from both locale maps in `packages/web/src/i18n/catalogs/admin.ts`. Verify: the parity test passes in the full-suite run.
- [x] 2.2 Delete the four studio keys from `packages/web/src/i18n/catalogs/studio.ts`. Verify: a grep for each key in `packages/web/src` finds nothing.
- [x] 2.3 In `i18n-overrides.test.ts`, swap the `app.title` example for `stepSections.paths`, per design.md D6. Verify: the file still asserts an override.
- [x] 2.4 In `studio-vocabulary.test.ts`, delete the `stepSections.pathsEmptyTerminal` row, per design.md D6. Verify: the `stepSections.terminalNoPathsOrTimers` row stays.
- [x] 2.5 Change the real-tree case to assert an empty dead list. Its failure message names each dead key as `area/key`. Verify: the full suite passes.
- [x] 2.6 In `docs/decisions.md`, re-point the `studio.ts:534` citation to `:727`, and `studio.ts:537` to `:730`. Verify: each cited line holds its named key.

## 3. Scope the readers per area

- [x] 3.1 Scope the readers per area with the signature from design.md D2. The real-tree case asserts the seven app `area/key` names from proposal.md for now. Verify: the full suite passes.
- [x] 3.2 Skip the TypeScript type positions that design.md D3 lists. Verify: the real-tree result stays the same.
- [x] 3.3 Add the five new inline cases from design.md D5. Verify: each case passes in the full-suite run.
- [x] 3.4 Delete the seven app keys from both locale maps in `app.ts`. The real-tree case asserts an empty dead list again. Verify: typecheck and the full suite pass.
- [x] 3.5 In `docs/decisions.md`, re-point the `admin.ts:120` citation to `:119`, and `:393` to `:391`. Verify: both lines hold `users.colEmail`.
- [x] 3.6 Rewrite the guard's header comment. It cites the capability `ui-string-overrides` and describes the per-area scope. Verify: it names no change folder and no design.md.

## 4. Verification

- [x] 4.1 Run `bun run typecheck`, then `bun run build`. Verify: both exit 0.
- [x] 4.2 Run the full `bun test` with `DATABASE_URL` set, through `scripts/test-gated.sh`. Verify: no failure, and the gate accepts the run.
- [x] 4.3 After the last commit, run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/prose.sh` on the host. Verify: it exits 0.
- [x] 4.4 Run the same range through `sh scripts/gates/whitespace.sh` on the host. Verify: it exits 0.
- [x] 4.5 Build the web package and restart `bun run serve`. Then open the admin UI-strings screen in a real browser.
- [x] 4.6 On that screen, verify: the studio area lists `app.draftIncomplete` and no `app.title`. The admin area lists `common.loading` and no `common.failed`. The app area lists `tasks.title` and no `login.title`.
- [x] 4.7 Run `/impeccable critique` and `/impeccable audit` on the UI-strings screen. Verify: neither reports a finding this change caused.

## Workflow follow-up

- Run `openspec-verify-change`, then sync the delta spec and archive the change.
- Push, open a pull request and merge only after the owner approves this change.
