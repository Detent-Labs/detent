## ADDED Requirements

### Requirement: Studio specs and browser checks use canonical glossary vocabulary

Live `studio-app` and `studio-canvas` specs and `docs/browser-checks.md` SHALL use canonical terms from `.claude/rules/ui-glossary.md`. Active requirements, scenarios, and manual checklists SHALL omit retired UI names.

#### Scenario: Live studio specs contain no retired UI vocabulary

- **WHEN** the test suite scans `openspec/specs/studio-app/spec.md` and `openspec/specs/studio-canvas/spec.md`
- **THEN** zero retired UI names (`edit rail`, `panels screen`, `ribbon bar`, `steps register`, `configuration pane`, `definition half`, `canvas/EditRail.tsx`) appear in either file

#### Scenario: Browser checks and step creation comments use canonical terms

- **WHEN** the test suite scans `docs/browser-checks.md` and `packages/web/src/areas/studio/draft/createStep.ts`
- **THEN** zero retired UI names appear in `docs/browser-checks.md`
- **AND** `packages/web/src/areas/studio/draft/createStep.ts` omits the retired `palette` label for canvas add controls
