# Proposal

## Why

Commit `efe641eb` (2026-12-20) changed the Studio Steps tab directly on
`main`, with no OpenSpec change. It turned 44 tests red and put three English
literals outside the studio catalog. It also left the code at odds with the
`studio-step-page` spec and `DESIGN.md`. The owner keeps the new layout. This
change writes it into the specs and fixes what the commit broke.

## What Changes

- **Steps rail:**
  - A rail filter stands at the rail's top once the draft holds more than
    five steps. It matches the visible step name only, never the key. A polite
    status region counts its matches.
  - Above 64rem only the row list scrolls, between the rail filter and the
    foot. Below 64rem the foot follows the last row. A focused row stands
    clear of every fixed part, with its whole ring.
  - A typed query starts at its first match.
  - An icon marks the first step, a call to another process and an end step.
    Each icon carries its word as a tooltip and as hidden text from the
    catalog, so a screen reader reads the same fact.
  - While a query applies, the grips stay disabled.
  - A press on an add control clears the query. So does a change of the
    current step to a step the query hides.
  - Below six steps no query applies, even one typed earlier.
  - While the foot's name input is open, the grips stand disabled. A press on a
    grip leaves the name open. A press on a row or an add control takes effect
    at release.
- **Step page:**
  - Each section header leads with a chevron that shows its open state. The
    open header also takes the ledger wash.
  - The masthead puts the Name line beside the step-kind picker. Description
    follows as a two-row text area, with its resize rule compiled.
  - The set-first control moves into the kicker row.
  - The reading column caps at the `--layout-cap-narrow` token (61rem).
- **Field card:** it caps at the same token, so it keeps following the step
  page's reading column.
- **Plugin envelope:** field captions take the Label style, and its legend
  takes the Legend style.
- **Catalog:** the rail filter's label, placeholder, no-match text and status
  move into the studio catalog, with the three kind words. The literal-text
  scan passes again.
- **Tests:** they read the new markup. The section-name parsers skip the
  chevron. The description check counts a text area. The legend match allows
  a class. The rail's row text drops the kind words.
- **Records:** `DESIGN.md`, `.claude/rules/ui-glossary.md`,
  `docs/browser-checks.md` and `docs/decisions.md` follow the new layout.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-step-page`: the rail filters by name and marks step kinds in words
  and icons. It keeps its foot in view and disables grips while filtering. The
  masthead layout changes. A section header shows its open state. An open
  name holds the rail's order, and a rail press takes effect at release. The
  reading column takes the narrow layout cap.
- `studio-app`: the Fields view card caps at the narrow layout cap instead
  of 52rem.

The `studio-canvas` spec says the rail "carries every step of the draft". That
line has no SHALL and defers to `studio-step-page`, so it stays as it is.

## Impact

- Code changed: `packages/web/src/areas/studio/panels/StepsRail.tsx`, a new
  pure filter module beside it, `StepPage.tsx`, `FieldCatalogPanel.tsx`,
  `shared/PluginEnvelopeEditor.tsx`, `shared/LocalizedTextInput.tsx` and
  `packages/web/src/i18n/catalogs/studio.ts`.
- Code kept from the commit: the `textarea` field rule in
  `packages/web/src/shell/global.css`.
- Tests: `packages/web/test/studio-stepPage.test.tsx`,
  `studio-stepsRail.test.tsx`, `studio-dataSourcesPanel.test.tsx`,
  `studio-guidedSurfaceStyle.test.ts` and the literal-text scan.
- Docs: `DESIGN.md`, `.claude/rules/ui-glossary.md`, `docs/browser-checks.md`
  and `docs/decisions.md`.
- No engine, API or definition contract change.
