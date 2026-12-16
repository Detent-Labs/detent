# Proposal

## Why

Twelve builtin catalog keys in `packages/web` have no screen that reads them. Five lost their last reader in an earlier refactor: commits 316b5706, dbbbbd6f, 9322a183 and 34fe308f. Seven more sit in the app catalog as copies of shell keys, and no app screen reads them. The UI-strings screen still offers all twelve as overridable, so an operator can store an override that no screen shows. Four refactors left a dead key behind. The suite noticed none of them, so the class will recur.

## What Changes

- Remove twelve dead keys from the builtin catalogs:
  - The admin catalog loses `common.failed`, in `en` and in `de`.
  - The studio catalog loses `app.title`, `app.processLegend`, `stepSections.pathsEmptyTerminal` and `stepSections.noIssues`.
  - The app catalog loses `login.title`, `login.email`, `login.password`, `login.submit`, `login.failed`, `error.retry` and `error.failed`, in `en` and in `de`.
- Point two tests at live keys. The override test in `i18n-overrides.test.ts` uses `app.title` as its studio example. The vocabulary test in `studio-vocabulary.test.ts` asserts the text of `stepSections.pathsEmptyTerminal`.
- Add a guard test. It fails when a builtin catalog key has no reader in the production source of `packages/web`. A key of an area other than the shell needs its reader in that area's own folder. A string literal equal to the key counts as a reader. A template literal that opens with fixed text and matches the key counts as one too, for example `` `fieldKind.${kind}.name` ``.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-string-overrides`: adds the rule that every builtin catalog key has a reader in the production source. The suite enforces it.

## Impact

- Code: `admin.ts`, `app.ts` and `studio.ts` under `packages/web/src/i18n/catalogs/`.
- Tests: two edited test files and one new test file under `packages/web/test/`.
- Docs: `docs/decisions.md` cites two studio and two admin catalog lines that the deletion moves.
- UI: the UI-strings screen lists twelve fewer keys. No screen renders different text, because no screen read these keys.
- No engine code, HTTP route, definition contract or dependency changes.
