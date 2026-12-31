# Proposal

## Why

Six open entries in `docs/decisions.md` record retired UI vocabulary left behind after earlier studio redesigns. Live specs (`studio-app` and `studio-canvas`), `docs/browser-checks.md`, and a source comment in `createStep.ts` still name retired surfaces and controls. Examples include `edit rail`, `panels screen`, `ribbon bar`, `steps register`, `configuration pane`, `definition half`, `Canvas tab`, `Paths tab`, and `Field matrix tab`.

## What Changes

- Replace `"the canvas palette"` with `"the canvas bar's add controls"` in `packages/web/src/areas/studio/draft/createStep.ts`.
- Sweep retired UI terms from `docs/browser-checks.md` using canonical terms from `.claude/rules/ui-glossary.md`.
- Sweep retired UI terms from `openspec/specs/studio-app/spec.md` and `openspec/specs/studio-canvas/spec.md` without changing behavioral rules.
- Update the stale way-out `key` prose in `openspec/specs/studio-canvas/spec.md` so it matches the row's Developer view.
- Add `packages/web/test/studio-retired-vocabulary.test.ts` to reject retired UI names in `studio-app/spec.md`, `studio-canvas/spec.md`, `docs/browser-checks.md`, and `createStep.ts`.
- Move all six settled entries from `docs/decisions.md` to `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-app`: keep live studio specs and browser checks on canonical glossary vocabulary and omit retired UI names.

## Impact

- `packages/web/src/areas/studio/draft/createStep.ts`
- `docs/browser-checks.md`
- `openspec/specs/studio-app/spec.md`
- `openspec/specs/studio-canvas/spec.md`
- `packages/web/test/studio-retired-vocabulary.test.ts`
- `docs/decisions.md` and `docs/decisions-archive.md`
