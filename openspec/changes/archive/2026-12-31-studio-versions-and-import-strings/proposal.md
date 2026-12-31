# Proposal

## Why

Two open items in `docs/decisions.md` leave gaps on the process list and the Versions screen. The process list prints bare English literals for import errors and the import result line. The Versions screen leaves its heading unnamed and points its back control to `/edit` even without a draft. It also prints bare literals across its table and controls.

## What Changes

- Add six `processList.import*` keys to `packages/web/src/i18n/catalogs/studio.ts`. Read them in `ProcessesScreen.tsx` and `promotionImportLogic.ts`.
- Add `versionsScreen.*` keys to `packages/web/src/i18n/catalogs/studio.ts`. Route every author-facing string on `VersionsScreen.tsx` through `t()`.
- Fetch `listProcesses(token)` alongside `listVersions` and `getDraft` on `VersionsScreen.tsx`. Extract pure helpers in `versionDiffLogic.ts` for the Versions heading and draft-aware back navigation.
- Render `Versions — {name}` after a clean load using the draft label, else the published label, else `processList.untitled`.
- Target `{ name: "edit", processId }` with `← Back to process` when a draft exists. Target `{ name: "processes" }` with `← Back to processes` when no draft exists.
- Extend `packages/web/test/studio-panels-literal-text.test.ts` to scan `ProcessesScreen.tsx` and `VersionsScreen.tsx`. Add unit tests for catalog overrides and Versions header state.
- Move both settled entries from `docs/decisions.md` to `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-app`: read process-list import error and result strings from the studio catalog.
- `process-version-inspection`: name the process on Versions, adapt back navigation to draft state, and catalog all Versions copy.
- `ui-string-overrides`: cover `ProcessesScreen.tsx` and `VersionsScreen.tsx` in the literal-text scan.

## Impact

- `packages/web/src/i18n/catalogs/studio.ts`
- `packages/web/src/areas/studio/screens/ProcessesScreen.tsx`
- `packages/web/src/areas/studio/screens/promotionImportLogic.ts`
- `packages/web/src/areas/studio/screens/VersionsScreen.tsx`
- `packages/web/src/areas/studio/screens/versionDiffLogic.ts`
- `packages/web/test/studio-panels-literal-text.test.ts`, `packages/web/test/studio-promotionImportLogic.test.ts`, and `packages/web/test/studio-versionDiffLogic.test.ts`
- `docs/decisions.md` and `docs/decisions-archive.md`
