# Proposal

## Why

Commit `78002bc7` (2026-12-20) changed the Studio Steps tab directly on
`main`, with no OpenSpec change. It turned 44 tests red and put three English
literals outside the studio catalog. It also left the code at odds with the
`studio-step-page` spec and `DESIGN.md`. The owner keeps the new layout. This
change writes it into the specs and fixes what the commit broke.

## What Changes

- **Steps rail:**
  - A filter bar stands at the rail's top once the draft holds more than five
    steps. It matches the visible step name only, never the key.
  - The foot stays in view at the rail's bottom.
  - An icon marks the first step, a call to another process and an end step.
    Each icon carries hidden text from the catalog, so a screen reader reads
    the same fact.
  - While the filter holds a query, the grips stay disabled.
  - Adding a step clears the filter. So does a change of the current step to
    a step the filter hides.
  - Below six steps no filter applies, even one typed earlier.
- **Step page:**
  - Each section header leads with a chevron that shows its open state. The
    open header also takes the ledger wash.
  - The masthead puts the Name line beside the step-kind picker. Description
    follows as a two-row text area.
  - The set-first control moves into the kicker row.
  - The reading column caps at the `--layout-cap-narrow` token (61rem).
- **Field card:** it caps at the same token, so it keeps following the step
  page's reading column.
- **Plugin envelope:** field captions take the Label style, and its legend
  takes the Legend style.
- **Catalog:** the filter's label, placeholder and no-match text, plus the
  three icon texts, move into the studio catalog. The literal-text scan
  passes again.
- **Tests:** they read the new markup. The section-name parser skips the
  chevron, the description check counts a text area, and the legend match
  allows a class.
- **Records:** `DESIGN.md`, `.claude/rules/ui-glossary.md` and
  `docs/browser-checks.md` follow the new layout.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-step-page`: the rail filters by name and marks step kinds in words
  and icons. It keeps its foot in view and disables grips while filtering. The
  masthead layout changes. A section header shows its open state. The
  reading column takes the narrow layout cap.
- `studio-app`: the Fields view card caps at the narrow layout cap instead
  of 52rem.

## Impact

- Code: `packages/web/src/areas/studio/panels/StepsRail.tsx`, `StepPage.tsx`,
  `FieldCatalogPanel.tsx`, `shared/PluginEnvelopeEditor.tsx`, and
  `packages/web/src/i18n/catalogs/studio.ts`.
- Tests: `packages/web/test/studio-stepPage.test.tsx`,
  `studio-stepsRail.test.tsx`, the data sources panel test and the
  literal-text scan.
- Docs: `DESIGN.md`, `.claude/rules/ui-glossary.md`, `docs/browser-checks.md`.
- No engine, API or definition contract change.
