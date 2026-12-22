# Tasks

## 1. The steps rail

- [ ] 1.1 Add six keys to `packages/web/src/i18n/catalogs/studio.ts`. Design D2 and the fourth cause under Context hold their English text. They are `stepsRail.filterLabel`, `stepsRail.filterPlaceholder`, `stepsRail.filterNoMatch`, `stepsRail.kindInitial`, `stepsRail.kindSubprocess` and `stepsRail.kindEnd`. Print them through `t()` in `StepsRail.tsx`. Verify that the literal-text scan in `studio-panels-literal-text.test.ts` passes.
- [ ] 1.2 Put the filter logic in a pure module beside `StepsRail.tsx`. It matches the printed label only (design D3). It applies only above five steps (D4). It also answers whether a current-step change clears the query (D5). Cover each rule with a `bun:test` case. Each case must fail once its rule goes.
- [ ] 1.3 Wire the module into `StepsRail.tsx`. Clear the query when the foot adds a step. Clear it when the current step moves to a hidden step. Keep the grips disabled while the filter holds a query (D6). Drop the filter input's `fontSize: 13` (D7).
- [ ] 1.4 Give each kind icon a visually hidden span with its catalog text, inside the row button (D2). Reuse the rail's `visuallyHidden` style. Extend `studio-stepsRail.test.tsx` for three rows. The first step's row names "First step", and an end row names "End". A plain task row names no kind.
- [ ] 1.5 Extend `studio-stepsRail.test.tsx` for the filter. Five steps draw no input, and six draw one. A query with no match prints the no-match words. Every grip stands disabled while the filter holds a query. Each new assertion must fail once its behavior goes.

## 2. The step page

- [ ] 2.1 Cap the step page column at `layout.capNarrow` from `form-ui/tokens.stylex`, in place of `"64rem"` (D1). Rewrite the style's comment to match.
- [ ] 2.2 Repair the section parser in `packages/web/test/studio-stepPage.test.tsx` by design D9. It reads the name span's text with any `<svg>` stripped. Prove once, on a copy of the tree, that a renamed section still fails a parser-based test.
- [ ] 2.3 Repair the test "stands a description check directly under Description" by design D9. It counts one `<input` or `<textarea` between the caption and the sentence.
- [ ] 2.4 Add three step page tests. The open header's chevron points down, and each closed one points right. The kicker row carries the set-first control on any step but the first. The description is a two-row text area.

## 3. The Fields card and the plugin envelope

- [ ] 3.1 Cap the Fields view card in `FieldCatalogPanel.tsx` at `layout.capNarrow`, in place of `"52rem"` (D1). Fix its comment to match.
- [ ] 3.2 Set the plugin envelope legend's tracking in `shared/PluginEnvelopeEditor.tsx` to 0.06em, the Legend style (D7). Keep the field captions at 0.1em.
- [ ] 3.3 Repair the legend match in `packages/web/test/studio-dataSourcesPanel.test.tsx` to `<legend[^>]*>What kind of source</legend>` (D9).

## 4. Records

- [ ] 4.1 Bring `DESIGN.md` in line with this change. The step page column and the Field Card cap at the narrow layout cap. The steps rail gains the filter bar, the sticky foot and the kind marks. An open section header leads with a chevron and takes the ledger wash. Keep the file's antislop count at or below its base.
- [ ] 4.2 In `.claude/rules/ui-glossary.md`, add two rows: "rail filter" and "kind mark". The first is the input at the steps rail's top. The second is a rail row's icon plus its hidden words. Keep the file's antislop count at or below its base.
- [ ] 4.3 Add a `docs/browser-checks.md` entry for this change. It covers the filter on a 25-step draft and the two clearing events of design D5. It also covers the kind marks under a screen reader and the chevrons. It ends with the first row's focus ring under the sticky filter bar. Keep its antislop count at or below its base.

## 5. Browser check

- [ ] 5.1 On the production build, run the entry of task 4.3 at 1600px, 1280px and 420px. Run `/impeccable critique` and `/impeccable audit` on the Steps tab and the Fields view, in one context. Record the results in the PR description.

## 6. Verification

- [ ] 6.1 Run `bun run typecheck`, `bun run lint` and `bun run build` in the devcontainer. Verify each exits 0.
- [ ] 6.2 Run the full `bun test` suite with `DATABASE_URL` set, in the foreground, and verify 0 fail with no gate breach.
- [ ] 6.3 Run the prose, whitespace and machine-paths gates on the host over `origin/main..HEAD`. Verify each exits 0.
- [ ] 6.4 Run `OPENSPEC_TELEMETRY=0 openspec validate adopt-studio-steps-layout --strict` on the host. Verify it reports the change valid.

## Workflow follow-up

- Verify, sync and archive the change. Push, open the PR, and merge on green CI.
