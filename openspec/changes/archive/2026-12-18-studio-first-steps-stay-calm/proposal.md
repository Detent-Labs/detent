# Proposal

## Why

A new draft opens calm, and the first step ends the calm. Measured on main on
2026-12-17, the first step from the canvas bar or from the steps rail adds three
check rows. The structural banner returns, and the name sentence wraps the header
bar at 1024 px. Publish keeps the accent fill while three checks block it, so the
primary action invites a press that cannot succeed.

`studio-fresh-draft-starts-clean` left this open on purpose. Its design says the
calm start lasts until the first "Add step". The decisions file holds the rest as
START-1, START-2, START-3, CHECKS-11 and CHECKS-20.

The owner chose 1A, 2A and 3A from rendered mockups on 2026-12-17.

## What Changes

- A step takes its name where the process author creates it. The steps rail's
  foot opens one name input. On the Map tab, every gesture that adds a step draws
  a dashed node that holds a name input. Enter adds the step and the rest of the
  gesture in one write. Esc, or an empty input, adds nothing.
- A way out that such a gesture adds names the new step. Its label reads
  "Review → Approve", in place of the "unnamed step" placeholder.
- The structural banner stands only for a check with no place of its own. A
  check whose sentence prints at its step, field or name no longer raises it.
- Publish takes the accent fill only when a press would publish. A draft with
  no step, or with a blocking check row, shows an outlined Publish with no dimming.
  A press there opens the Checks tab. The reason counts the blocking rows: "3
  checks block publishing". A caller without the permission still sees the
  unavailable control, now outlined.
- The header bar's sentences stand on their own line under the name. They add
  no row to the controls, which wrap only where they wrap today. The name input carries `aria-invalid`
  and points at its sentence through `aria-describedby`.
- A name sentence names the base language: "The process needs a name in
  English." A step's name sentence does the same.
- The definition contract stays untouched. No change reaches
  `src/schema/definition.ts`, `src/schema/compile.ts` or `src/validate.ts`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-canvas`: every canvas gesture that adds a step asks the name first. A
  way out from such a gesture takes its name from the named step. The header bar's
  name sentence stands under the name, tied to the input.
- `studio-step-page`: the steps rail's foot asks the new step's name before it
  adds the step.
- `studio-process-tabs`: the structural banner stands only for a check with no
  place of its own.
- `studio-checks-rail`: the process name sentence stands under the name, and both
  name sentences name the base language.
- `studio-publish`: Publish takes three looks. A press on a blocked draft, or on a
  draft with no step, opens the Checks tab. The reason counts the blocking rows.
- `studio-app`: the process label's missing-translation warning no longer claims
  that the bar keeps one row. A process check now adds a row inside the bar.

`spa-accessibility` keeps its requirements: the canvas keeps one tab stop at rest.
The pending name input is a plain text input, so `studio-app`'s
`LocalizedTextInput` site count stays.

## Impact

Paths under `studio/` sit in `packages/web/src/areas/studio/`.

- Step creation: `studio/draft/createStep.ts`, `studio/draft/deriveKey.ts`, a new
  `studio/draft/pendingStep.ts`, `studio/screens/EditScreen.tsx`,
  `studio/panels/StepsRail.tsx`, `studio/panels/stepRailRow.ts`,
  `studio/panels/StepPage.tsx`, `studio/panels/stepsPanelLogic.ts` and
  `studio/panels/fieldCatalogLogic.ts`.
- The pending input: a new `studio/panels/shared/usePendingInput.ts`, a new
  `studio/canvas/PendingStepNode.tsx` and a new `studio/canvas/usePendingNode.ts`.
- The canvas: `studio/canvas/CanvasView.tsx`, `studio/canvas/CanvasBar.tsx` and
  `studio/canvas/fit.ts`.
- Checks and the banner: `studio/draft/issues.ts`, `studio/draft/validation.ts`,
  `studio/draft/startGaps.ts`, `studio/draft/checkSentence.ts`,
  `studio/draft/checksRail.ts` and `studio/draft/localized-text.ts`.
- Publish: `studio/screens/draftToolbarState.ts`, `studio/panels/DraftToolbar.tsx`
  and `studio/panels/ProcessHeaderBar.tsx`.
- The header bar's name: `studio/panels/ProcessHeaderBar.tsx`,
  `studio/panels/shared/LocalizedTextInput.tsx`,
  `studio/panels/shared/ContentLocaleSwitcher.tsx` and `studio/draft/process-tabs.ts`.
- Catalog: `packages/web/src/i18n/catalogs/studio.ts`.
- Tests under `packages/web/test/`: `studio-autosave-wiring.test.ts`,
  `studio-canvas-fit.test.ts`, `studio-canvas-node-a11y.test.tsx`,
  `studio-canvasBar.test.tsx`, `studio-checkSentence.test.ts`,
  `studio-checksRail.test.ts`, `studio-confirmation-wiring.test.ts`,
  `studio-createStep.test.ts`, `studio-discardDraftDialog.test.tsx`,
  `studio-draftToolbarState.test.ts`, `studio-jsonView-unapplied.test.ts`,
  `studio-pendingStep.test.ts` (new),
  `studio-processHeaderBar-findingFallback.test.tsx`,
  `studio-processHeaderBar-publishGate.test.tsx`,
  `studio-processHeaderLogic.test.ts`, `studio-processSurface.test.ts`,
  `studio-startGaps.test.ts`, `studio-stepsPanelLogic.test.ts` and
  `studio-stepsRail.test.tsx`.
- e2e: `e2e/canvas-keyboard.e2e.ts` and a new `e2e/pending-step-view.e2e.ts`.
- Docs: `docs/authoring-guide.md`, `docs/browser-checks.md`, `docs/decisions.md`,
  `docs/decisions-archive.md`, `DESIGN.md`, `.claude/rules/design-language.md` and
  `.claude/rules/ui-glossary.md`.
- `VERSION`, which the post-commit hook rewrites, and this change's own folder.
- `ROADMAP.md` stays as it is. Stage 64 closed, and its row lists only the
  changes that built the stage.
- No API, schema, engine, dependency or stored-data change.
