## Why

A draft body with a broken shape crashes the studio. Two open findings in
`docs/decisions.md` describe how, under "Open from harden-studio-json-surface".

- **LEAF-1.** The shape check `checkDraftShape` checks containers only. An
  object where a string belongs passes the JSON surface's Apply. The studio
  then unmounts. A `contract.outcomes` element and a `LocalizedText`
  entry fail this way.
- **LOAD-1.** The check runs at Apply alone. The first load of a draft, the
  reload after a conflict and the restore of a kept copy skip it. The server
  stores any JSON object as a draft body. A draft saved over HTTP with
  `"steps": {}` crashes the studio when an author opens it.

The owner ruled on 2026-12-18. The server refuses such a body on save, and the
studio runs the same check on every load path. A stored body that fails the
check opens a repair screen. That screen lists the issues and holds the
stored body as raw JSON.

## What Changes

- The shape check moves from `packages/web` into `src/schema/draft-shape.ts`.
  The root `package.json` exports it, and the studio imports it from there.
- The check also reads leaves. Every string the definition contract declares
  outside a union must be a string wherever it appears. Every `LocalizedText` value must
  hold strings only. An issue's message no longer repeats its path.
- `saveDraft` runs the check inside its envelope check. A failing body raises
  `RequestShapeError`, so `PUT /drafts/:processId` answers 400 and stores
  nothing.
- The studio checks the stored body on the first load. A failing body opens a
  repair screen in place of the process surface. It lists the issues, holds
  the body as JSON and offers Apply, Discard draft and Back to processes. Apply
  checks the text, saves it and opens the process surface.
- A reload and a save point restore check the fetched body too. A failing body
  opens the same repair screen.
- A kept copy of unsaved work that fails the check offers only its discard.
- `docs/decisions.md` moves LEAF-1 and LOAD-1 to `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `process-drafts`: the save refuses a body that fails the shared shape check.
  One shape check serves the server and the studio.
- `studio-json-view`: Apply refuses a malformed leaf as it refuses a malformed
  container.
- `studio-app`: every load path checks the stored body, and a failing body
  opens a repair screen.

## Impact

- `src/schema/draft-shape.ts` (new), `package.json` (exports map),
  `src/engine/drafts.ts`.
- `packages/web/src/areas/studio/draft/load-guard.ts` (removed),
  `panels/draftJsonLogic.ts`, `panels/JsonView.tsx`, `screens/EditScreen.tsx`,
  `panels/DraftToolbar.tsx`, `panels/RestoreNotice.tsx`, `draft/draftStash.ts`,
  new `screens/DraftRepairScreen.tsx` and `screens/draftRepairLogic.ts`, and
  `packages/web/src/i18n/catalogs/studio.ts`.
- Tests: `packages/web/test/studio-load-guard.test.ts` (re-pointed and
  extended), `zodContainerPaths.ts`, `studio-draftStash.test.ts`,
  `studio-stash-wiring.test.ts`, `test/drafts.test.ts`,
  `test/http-studio.test.ts` and new web unit tests. One new e2e flow, seeded
  in `scripts/e2e.ts` and `e2e/fixtures.ts`.
- Docs: `CLAUDE.md` (the mirror list names the new path),
  `docs/decisions.md`, `docs/decisions-archive.md`, `docs/browser-checks.md`,
  `docs/current-state.md`.
- No definition contract change. The files `definition.ts`, `compile.ts` and
  `validate.ts` stay as they are. No `definitionHash` moves.
