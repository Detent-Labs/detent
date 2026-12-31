# Design

## Context

The process list already routes its table and toolbar through the studio catalog. Six strings on its import path stay as bare literals in `ProcessesScreen.tsx` and `promotionImportLogic.ts`.

A published-only row on the process list opens `VersionsScreen.tsx` directly. That screen always prints a bare `Versions` heading and always navigates back to `{ name: "edit", processId }`. Opening that route without a draft fails with a missing-draft error. Every visible label on `VersionsScreen.tsx` outside `versionsScreen.waiting` also stands as a bare literal.

## Goals / Non-Goals

**Goals:**

- Route every import refusal and import result message on the process list through the studio catalog.
- Show the process name in the Versions screen heading once data loads cleanly.
- Point the Versions back control to the draft editor when a draft exists, and to the process list otherwise.
- Route every author-facing string on `VersionsScreen.tsx` through `versionsScreen.*` keys.
- Guard both `ProcessesScreen.tsx` and `VersionsScreen.tsx` with `findLiterals`.

**Non-Goals:**

- Backend, database, HTTP route, or definition contract changes.
- Adding a Create draft button to the Versions screen.
- Translating the studio catalog into German (studio stays English only).

## Shape Brief

Mode: Author, inside Detent's register layout (`DESIGN.md`).

- The Versions back control keeps the existing ghost button style (`studioBack`) flush left above `<h1>`.
- While loading or on a load error, `<h1>` prints `Versions`. After a clean load, `<h1>` prints `Versions — {name}` in the written face.
- Table columns, radio controls, export buttons, and diff controls keep their current register geometry and semantic roles.

## Decisions

### D1: Catalog keys for process-list import feedback

Add six keys under `processList.*` in `packages/web/src/i18n/catalogs/studio.ts`: `importReadFailed`, `importPublished`, `importInvalidJson`, `importNotObject`, `importMissingProcessId`, and `importMissingBody`. `parsePromotionFile` calls `t()` directly, matching `processListLogic.ts`. `ProcessesScreen.tsx` fills `{version}` and `{hash}` with callback replacements so `$` sequences print verbatim.

### D2: Pure Versions header helpers in `versionDiffLogic.ts`

Add `resolveVersionsProcessName` and `describeVersionsHeader` to `packages/web/src/areas/studio/screens/versionDiffLogic.ts`. `VersionsScreen.tsx` loads `listVersions`, `getDraft`, and `listProcesses` in one `Promise.all`.

`resolveVersionsProcessName` reads `draft.body.label` in `draft.body.baseLocale` through `localizedText`. It falls back to the published summary's `baseLocale`, then `"en"`. A missing draft or empty draft label falls back to the matching `ProcessSummary` from `listProcesses`.

`describeVersionsHeader` inspects `hasDraft = draft !== undefined`. A true `hasDraft` returns `t("versionsScreen.backToProcess")` and `{ name: "edit", processId }`. A false `hasDraft` returns `t("versionsScreen.backToProcesses")` and `{ name: "processes" }`. That default also applies while the initial load runs. While `loading` holds or `loadError` exists, the heading stays `t("versionsScreen.heading")`. A clean load fills `t("versionsScreen.headingNamed")` with the resolved name or `t("processList.untitled")`.

### D3: Complete `versionsScreen.*` catalog coverage and literal-text guard

Add 22 `versionsScreen.*` keys beside `versionsScreen.waiting` in `studio.ts`. Every key has a direct literal reader under `packages/web/src/areas/studio/` so `i18n-catalog-readers.test.ts` stays green. Extend `studio-panels-literal-text.test.ts` so `findLiterals` asserts empty findings on `ProcessesScreen.tsx` and `VersionsScreen.tsx`.

### D4: Verification split

`bun:test` covers `findLiterals` on both screens and `parsePromotionFile` under active studio overrides. It also covers `resolveVersionsProcessName` and `describeVersionsHeader` across drafted, published-only, untitled, loading, and error states. Real Chromium verification inspects a published-only process and a drafted process at 1280px and 420px in light and dark mode.

## Risks / Trade-offs

- **One extra `GET /processes` request on Versions mount.** It runs in parallel inside `Promise.all` with `listVersions` and `getDraft`. That adds minimal latency and does not need a new endpoint.
- **Process switch during load.** Resetting `hasDraft` and `processName` at the start of `load` prevents stale header text across processes.

## Migration Plan

Web-only UI change with no database, API, or `definitionHash` impact. Rollback restores the prior web bundle.

## Open Questions

None.
