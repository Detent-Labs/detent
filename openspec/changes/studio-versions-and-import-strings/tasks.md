# Tasks

## 1. Studio catalog and process-list import strings

- [ ] 1.1 Add the six `processList.import*` keys and the 22 `versionsScreen.*` keys to `packages/web/src/i18n/catalogs/studio.ts`.
- [ ] 1.2 Replace the bare literals in `packages/web/src/areas/studio/screens/promotionImportLogic.ts` with `t("processList.import*")` calls.
- [ ] 1.3 Replace the bare literals in `packages/web/src/areas/studio/screens/ProcessesScreen.tsx` with `t("processList.importReadFailed")` and `t("processList.importPublished")`.

## 2. Versions screen header, back navigation, and catalog strings

- [ ] 2.1 Add `resolveVersionsProcessName` and `describeVersionsHeader` to `packages/web/src/areas/studio/screens/versionDiffLogic.ts`.
- [ ] 2.2 Update `packages/web/src/areas/studio/screens/VersionsScreen.tsx` to load `listProcesses(token)` alongside `listVersions` and `getDraft`, render the resolved heading and draft-aware back control, and route every author-facing string through `t("versionsScreen.*")`.

## 3. Tests and decision records

- [ ] 3.1 Extend `packages/web/test/studio-panels-literal-text.test.ts` so `findLiterals` asserts zero findings on `ProcessesScreen.tsx` and `VersionsScreen.tsx`.
- [ ] 3.2 Add studio catalog override tests for `parsePromotionFile` in `packages/web/test/studio-promotionImportLogic.test.ts`.
- [ ] 3.3 Add unit tests for `resolveVersionsProcessName` and `describeVersionsHeader` in `packages/web/test/studio-versionDiffLogic.test.ts`.
- [ ] 3.4 Move both settled entries from `docs/decisions.md` to `docs/decisions-archive.md` under `## Closed by \`studio-versions-and-import-strings\``.

## 4. Verification

- [ ] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. All exit 0.
- [ ] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`. Both exit 0.
- [ ] 4.3 Run `bun run e2e` in the devcontainer over the fresh bundle. All smoke tests pass.
- [ ] 4.4 Run the host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD`. All exit 0.
- [ ] 4.5 Verify in real headless Chromium (1280px and 420px, light and dark) on Versions. Confirm a published-only process names itself and returns to `/studio/processes`. Confirm a drafted process returns to its editor.
- [ ] 4.6 Answer the plain-language checklist (`.claude/rules/plain-language.md`) including the 5 UI-copy questions for the new studio catalog keys, and record the note here.
