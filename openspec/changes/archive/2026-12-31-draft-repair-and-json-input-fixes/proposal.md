# Proposal

## Why

Eight review findings remain open in `docs/decisions.md`. Three come from `guard-draft-shape-on-every-load` (`KEPT-1`, `WALK-1`, `WALK-2`). Five come from `readable-draft-shape-refusals` (`READ-1` to `READ-5`). A repaired draft can strand a kept copy on an old revision. The test schema walk can skip new Zod node kinds or union member children. The JSON refusal list can omit an empty-key button or select nothing at EOF. It can also hide under sticky headers or push focused Apply off screen.

## What Changes

- Advance any kept copy's revision in tab storage when `DraftRepairScreen` saves a repaired body (`KEPT-1`).
- Fail `zodContainerPaths` on unhandled Zod types and walk every union member's container children (`WALK-1`, `WALK-2`).
- Format an empty key segment as `""` and treat any non-empty `segments` list as a clickable path (`READ-1`).
- Clamp EOF `json` syntax issue selections in `issueRange` to the last character of non-empty text (`READ-2`).
- Subtract sticky headers and `scrollPaddingTop` in `revealIssueList`, and keep focused Apply reachable (`READ-3`, `READ-4`).
- Add a mid-draft scroll placement check in `e2e/json-surface-refusal.e2e.ts` for unclamped `scrollTop` (`READ-5`).
- Add unit tests under `packages/web/test/` and move the eight closed items to `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-app`: advance a kept copy's revision when draft repair saves.
- `studio-json-view`: show an empty top-level key button, clamp EOF selections, clear sticky headers, and keep Apply reachable.

## Impact

- `src/schema/draft-shape.ts`
- `packages/web/src/areas/studio/draft/draftStash.ts`
- `packages/web/src/areas/studio/screens/EditScreen.tsx`
- `packages/web/src/areas/studio/panels/shared/DraftShapeIssueList.tsx`
- `packages/web/src/areas/studio/panels/shared/DraftTextInput.tsx`
- `packages/web/src/areas/studio/panels/shared/revealIssueList.ts`
- `packages/web/test/zodContainerPaths.ts` and studio unit tests
- `e2e/json-surface-refusal.e2e.ts`
- `docs/decisions.md` and `docs/decisions-archive.md`
