# Proposal

## Why

Four open review items remain from `studio-first-steps-stay-calm` (`FIRSTSTEP-1` to `FIRSTSTEP-4` in `docs/decisions.md`). A base-locale step name with no Latin letter mints `_2` beside a sibling with an empty key. Unmounting an unsettled pending step input can drop a typed name on browser Back or Forward. Inside the header bar, the inline publish reason pushes `Publish` onto another line at narrow and mid-range widths. Its `whiteSpace: "nowrap"` rule also overflows a 375px viewport.

## What Changes

- Update `nextStepKey` in `packages/web/src/areas/studio/draft/deriveKey.ts` to return `""` without deduping when `newDerived === ""` (`FIRSTSTEP-1`).
- Update `usePendingInput` in `packages/web/src/areas/studio/panels/shared/usePendingInput.ts` to track `text` and `onCommit` in refs and commit an unsettled non-empty name on unmount (`FIRSTSTEP-2`).
- Move `PublishReasonLine` in `packages/web/src/areas/studio/panels/ProcessHeaderBar.tsx` onto its own wrapping sub-row below the buttons row inside `<header>`, right-aligned and spanning full width below `30rem` (`FIRSTSTEP-3` and `FIRSTSTEP-4`).
- Add unit tests under `packages/web/test/` covering all four fixes and update the header bar placement assertions.
- Move `FIRSTSTEP-1` through `FIRSTSTEP-4` from `docs/decisions.md` to `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-app`: keep non-Latin base-locale step keys empty without dedupe suffixes, and commit unsettled pending step names on unmount.
- `studio-publish`: place `PublishReasonLine` on its own wrapping sub-row inside the header bar so `Publish` stays still and narrow viewports never scroll sideways.

## Impact

- `packages/web/src/areas/studio/draft/deriveKey.ts`
- `packages/web/src/areas/studio/panels/shared/usePendingInput.ts`
- `packages/web/src/areas/studio/panels/ProcessHeaderBar.tsx`
- `packages/web/test/studio-stepsPanelLogic.test.ts`
- `packages/web/test/studio-pendingStep.test.ts`
- `packages/web/test/studio-processHeaderBar-publishGate.test.tsx`
- `docs/decisions.md` and `docs/decisions-archive.md`
