# Proposal

## Why

Two accessibility audit findings remain open in `docs/decisions.md`. First, `Chrome.tsx` renders no skip link past the header (`PAGELANG-3`, WCAG 2.4.1). Keyboard users tab through eight to ten header controls on every screen. Second, the four text filter inputs on `/admin/instances` rely on `placeholder` alone (`PAGELANG-2`, WCAG 3.3.2). Once an operator types a filter value, the visible hint disappears.

## What Changes

- Add `"shell.skipToContent"` to `en` (`"Skip to content"`) and `de` (`"Zum Inhalt springen"`) in `packages/web/src/i18n/catalogs/shell.ts`.
- Render a focus-visible skip link as the first child inside `.shell` in `packages/web/src/shell/Chrome.tsx`. Activating it focuses the open screen's `<main>` landmark.
- Wrap the four text filter inputs (`processId`, `currentStepId`, `startedBy`, `claimedBy`) in `packages/web/src/areas/admin/screens/InstancesScreen.tsx` in visible `<label>` elements using the existing admin catalog keys. Remove the redundant `placeholder` attributes.
- Add unit tests under `packages/web/test/` for the skip link and the instance filter labels.
- Move `PAGELANG-2` and `PAGELANG-3` from `docs/decisions.md` to `docs/decisions-archive.md`. Keep `PAGELANG-1` open in `docs/decisions.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `unified-shell`: render a localized skip link before the header that moves focus to `<main>`.
- `admin-app`: label the four text filter inputs on `/admin/instances` with visible `<label>` captions above each input.

## Impact

- `packages/web/src/i18n/catalogs/shell.ts`
- `packages/web/src/shell/Chrome.tsx`
- `packages/web/src/areas/admin/screens/InstancesScreen.tsx`
- `packages/web/test/chrome-header.test.tsx` and `packages/web/test/admin-instancesFilterLabels.test.tsx`
- `docs/decisions.md`, `docs/decisions-archive.md`, and `docs/browser-checks.md`
