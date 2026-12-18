# Proposal

## Why

`packages/web/index.html` fixes `<html lang="en">`, and no code ever changes it. A
screen reader therefore voices a German interface with an English voice (WCAG 3.1.1,
Level A). The defect reaches every screen of every area. It is UISTR-4 in
`docs/decisions.md`, the only open finding there rated High.

## What Changes

- The shell sets `document.documentElement.lang` to the interface language before
  the first screen paints, and again on each change of it. That covers the account
  menu's picker, the profile page and an account locale adopted at hydration.
- The studio area marks its own text as English. Its catalog always resolves in
  English (`areas/studio/catalog.ts`). Under a German interface, its screens and
  its area nav therefore carry `lang="en"`. The shell's own header parts keep the
  interface language.
- The change moves UISTR-4 from `docs/decisions.md` into the archive. It also
  records what stays open. Authored text in a locale other than the interface
  language has no `lang` of its own yet.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- The capability `unified-shell` gains two requirements. One reads "The page
  states the interface language". The other reads "An area marks the region whose
  text reads in another language".
- `studio-app`: one new requirement, "The studio's own text states that it reads
  in English".

## Impact

- `packages/web/src/shell/App.tsx` (the layout effect over `locale`).
- `packages/web/src/shell/Chrome.tsx` and `packages/web/src/shell/global.css`, for
  a slot that can carry its own `lang`.
- `packages/web/src/areas/studio/root.tsx` (the area nav and the slot).
- `packages/web/index.html` (a comment).
- Tests under `packages/web/test/`, an e2e flow, `docs/browser-checks.md`,
  `docs/decisions.md` and `docs/decisions-archive.md`.
- No engine, API or definition contract change.
