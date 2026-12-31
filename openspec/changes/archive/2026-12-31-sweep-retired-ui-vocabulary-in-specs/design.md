# Design

## Context

Prior studio changes replaced earlier layouts with the six-tab process surface, the canvas bar, and the steps rail. They also introduced the step page and the unified field card. Those changes updated only the requirements in their own deltas. Untouched requirements, scenarios, `docs/browser-checks.md`, and a comment in `createStep.ts` kept the retired names.

## Goals / Non-Goals

### Goals

- Align `openspec/specs/studio-app/spec.md`, `openspec/specs/studio-canvas/spec.md`, `docs/browser-checks.md`, and `createStep.ts` with `.claude/rules/ui-glossary.md`.
- Preserve every behavioral requirement and check intact.
- Add a unit test guarding against reintroduction of the retired terms.
- Keep antislop finding counts at or below base on every touched Markdown file.

### Non-Goals

- Changing runtime UI behavior, styles, or definition contracts.
- Rewriting historical archive files under `openspec/changes/archive/`.
- Renaming code identifiers or browser DevTools references (such as "browser's own inspector").

## Decisions

### D1. Direct term substitution with glossary terms

Map each retired term to its canonical replacement from `.claude/rules/ui-glossary.md`:

- `edit rail` / `edit-rail` -> `canvas bar` / `canvas-bar`
- `canvas/EditRail.tsx` -> `canvas/CanvasBar.tsx`
- `panels screen` -> `process surface`
- `ribbon` / `ribbon bar` -> `header bar` / `tab row` / `canvas bar` (matching context)
- `steps register` -> `steps rail`
- `configuration pane` / `inspector` (UI column) -> `step page`
- `bench` (retired studio layout) -> `steps rail and step page`
- `Path to` section -> `Ways out` section
- `Canvas tab` -> `Map tab`
- `Paths tab` -> `Ways out` section
- `Field matrix tab` -> `Where fields appear` view on the `Fields` tab
- `definition half` / `effect half` -> `field card` / `Asked on section`

### D2. Update requirement headings with no external references

A repository-wide search confirmed zero tests, scripts, or external specs cite the requirement headings that carry retired words. Updating those headings removes the last stale titles while keeping behavioral scope identical.

### D3. Automated regression guard

Add `packages/web/test/studio-retired-vocabulary.test.ts` to read the two live spec files, `docs/browser-checks.md`, and `createStep.ts` directly and assert zero matches for the retired terms.

## Risks / Trade-offs

- **Antislop prose ratchet.** Replacing short words with longer glossary phrases can push sentences past 20 words or introduce synonym findings. Mitigation: run `scripts/gates/prose.sh` after editing and split long sentences cleanly.
- **Over-broad word matches.** Words like `bench` (`benchmark`) or `inspector` (browser DevTools inspector) carry valid technical meanings. Mitigation: replace only studio-UI occurrences and scope the regression test to unambiguous retired phrases.

## Migration Plan

No runtime or database migration applies. Re-sweep live specs after rebasing onto `origin/main` so terms added by earlier parallel changes also stay clean.

## Open Questions

None.
