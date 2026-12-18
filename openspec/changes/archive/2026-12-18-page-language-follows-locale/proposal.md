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
  its area nav therefore read as English. The shell's own header parts keep the
  interface language.
- The change moves UISTR-4 from `docs/decisions.md` into the archive. It also
  records what stays open. Authored and template text in another locale than the
  interface language has no `lang` of its own yet.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- The capability `unified-shell` gains two requirements. One reads "The page
  states the interface language". The other reads "The header keeps the interface
  language inside an area in another language".
- The capability `spa-accessibility` gains one requirement. It reads "Text in
  another language than the page sits in a region marked with it".
- The capability `studio-app` gains one requirement. It reads "The studio's own
  text states that it reads in English".

## Impact

- `packages/web/src/shell/App.tsx` (the layout effect over `locale`).
- `packages/web/src/shell/Chrome.tsx` (the optional `contentLang` prop).
- `packages/web/src/areas/studio/catalog.ts` (`STUDIO_LOCALE`) and
  `packages/web/src/areas/studio/root.tsx` (the area nav and the prop).
- `packages/web/index.html` (a comment).
- `packages/web/test/chrome-header.test.tsx`, a studio test, an e2e flow,
  `docs/browser-checks.md`, `docs/decisions.md` and `docs/decisions-archive.md`.
- No engine, API or definition contract change.
