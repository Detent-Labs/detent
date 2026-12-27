# Tasks

## 1. The steps rail

- [x] 1.1 Add seven keys to `packages/web/src/i18n/catalogs/studio.ts`. Design D2, D12 and the fourth cause under Context hold their English text. They are `stepsRail.filterLabel`, `stepsRail.filterPlaceholder`, `stepsRail.filterNoMatch`, `stepsRail.filterStatus`, `stepsRail.kindInitial`, `stepsRail.kindSubprocess` and `stepsRail.kindEnd`. Print them through `t()` in `StepsRail.tsx`. Verify that the literal-text scan in `studio-panels-literal-text.test.ts` passes.
- [x] 1.2 Put the rail filter's logic in a pure module beside `StepsRail.tsx`. It matches the printed label only (design D3). Its one "applies" answer holds only above five steps, and it drives rows and grips alike (D4). It also answers whether a current-step move clears the query (D5). Cover each rule with a `bun:test` case, including five steps with a held query and enabled grips. Each case must fail once its rule goes.
- [x] 1.3 Split the row list into a presentational component that takes the query as a prop. A test can then render a held query. Keep `StepsRail` as the owner of the query state.
- [x] 1.4 Wire the module into `StepsRail.tsx` by design D5. A press on an add control empties the query and keeps the current row in view. A current-step move to a hidden step empties it during render. Keep the grips disabled while a query applies (D6). Set the input to 14px (D7). Add the polite status region of D12.
- [x] 1.5 Rebuild the rail's frame by design D10 and D11. Above 64rem, only the rows box scrolls, between the rail filter and the foot. Below 64rem, the rail scrolls and the foot follows the list. There the rail filter stays sticky, with a fixed block size its scroll padding matches. Rewrite the two rail assertions in `studio-guidedSurfaceStyle.test.ts` to read the new boxes.
- [x] 1.6 Give each kind icon an `aria-hidden` wrapper with the catalog word as its `title` (D2). Beside it, add a visually hidden span with the same word and a `data-kind-mark` attribute. Draw all three icons in slate.
- [x] 1.7 Repair `rowTexts()` in `studio-stepsRail.test.tsx` by design D9. It strips every `data-kind-mark` span with its text. Keep the five exact-match tests of the row text unchanged. Three sit under "A steps-rail row carries only its number and label". The other two check the order-draft numbering and the unnamed draft's row.
- [x] 1.8 Extend `studio-stepsRail.test.tsx` through the split component. Five steps draw no input, and six draw one. A matchless query prints the no-match words and no row; a partial one disables its grips. The status region counts the shown rows. The first, call and end rows each carry their word and tooltip; a plain task row carries none. Each new assertion must fail once its behavior goes.

## 2. The step page

- [x] 2.1 Cap the step page column at `layout.capNarrow` from `form-ui/tokens.stylex`, in place of `"64rem"` (D1). Rewrite the style's comment to match.
- [x] 2.2 Repair the section parser in `packages/web/test/studio-stepPage.test.tsx` by design D9. It reads the name span's text with any `<svg>` stripped. Repair the Form section's `summary` helper the same way. Prove once, on a copy of the tree, that a renamed section still fails a parser-based test.
- [x] 2.3 Repair the test "stands a description check directly under Description" by design D9. It counts one `<input` or `<textarea` between the caption and the sentence. It bounds the sentence by the first `<section` after the caption.
- [x] 2.4 Add three step page tests. The open header's chevron points down, and each closed one points right. The kicker row carries the set-first control on any step but the first. The description is a two-row text area.
- [x] 2.5 Move the text area's `resize: "vertical"` in `shared/LocalizedTextInput.tsx` into a `stylex.create` entry. Keep the caller's `style` pass-through.

## 3. The Fields card and the plugin envelope

- [x] 3.1 Cap the Fields view card in `FieldCatalogPanel.tsx` at `layout.capNarrow`, in place of `"52rem"` (D1). Fix its comment to match.
- [x] 3.2 Set the plugin envelope legend's tracking in `shared/PluginEnvelopeEditor.tsx` to 0.06em, the Legend style (D7). Keep the field captions at 0.1em.
- [x] 3.3 Repair the legend match in `packages/web/test/studio-dataSourcesPanel.test.tsx` to `<legend[^>]*>What kind of source</legend>` (D9).
- [x] 3.4 Rename the card test in `studio-guidedSurfaceStyle.test.ts` to "caps the card at the step page's narrow layout cap, flush left". Assert `maxWidth: layout.capNarrow` in the card block and in the step page's column block. Prove once, on a copy of the tree, that `"64rem"` in either block fails it.

## 4. Records

- [x] 4.1 Bring `DESIGN.md` in line with this change. The step page column and the Field Card cap at the narrow layout cap. The steps rail gains the rail filter, its frame and the kind marks. An open section header leads with a chevron and takes the ledger wash. Say "rail filter", since "Filter bar" names other furniture there. Keep the file's antislop count at or below its base.
- [x] 4.2 In `.claude/rules/ui-glossary.md`, add two rows: "rail filter" and "kind mark". The first is the input at the steps rail's top. The second is a rail row's icon plus its hidden words. Add the kind picker and the set-first control to the masthead row, and the chevron to the section header row. Keep the file's antislop count at or below its base.
- [x] 4.3 Add a `docs/browser-checks.md` entry for this change, with a pass line per step. It covers the rail filter on a 25-step draft; the smoke suite holds the two clearing events of D5. It covers the kind marks and their tooltips, and the chevrons. It covers each width scenario of the delta specs at 1600px, 1280px and 420px. It ends with the first and last rows' focus rings. Keep the file's antislop count at or below its base.
- [x] 4.4 In the `studio-field-card` entry of `docs/browser-checks.md`, step 1, change "at most 52rem" to "at most 61rem".
- [x] 4.5 In `docs/decisions.md`, close ACCORDION-10 with a pointer to this change. Narrow ACCORDION-8 to the plugin strategy's schema-key labels and its JSON switch. Widen ACCORDION-7 to the open header's ledger wash. Keep the file's antislop count at or below its base.

## 5. Browser check

- [x] 5.1 On the production build, run the entry of task 4.3 at 1600px, 1280px and 420px. Open one participant form with a text area, too. Run `/impeccable critique` and `/impeccable audit` on the Steps tab and the Fields view, in one context. Record the results in the PR description.

## 6. Verification

- [x] 6.1 Run `bun run typecheck`, `bun run lint` and `bun run build` in the devcontainer. Verify each exits 0.
- [x] 6.2 Run the full `bun test` suite with `DATABASE_URL` set, in the foreground, and verify 0 fail with no gate breach.
- [x] 6.3 Run `bun run e2e` in the devcontainer, never beside `dev-up`. Verify 0 failed.
- [x] 6.4 Run the prose, whitespace and machine-paths gates on the host over `origin/main..HEAD`. Verify each exits 0.
- [x] 6.5 Run `OPENSPEC_TELEMETRY=0 openspec validate adopt-studio-steps-layout --strict` on the host. Verify it reports the change valid.

## 7. Review fixes

- [x] 7.1 Move the clear from the name's commit to the add press (design D5).
- [x] 7.2 Raise a focused row button and grip over their neighbours, under the rail filter. Position the rail so its status regions stay in its clip. Extend the source-level style tests.
- [x] 7.3 Put the scrolling box back at its top when the author changes the query.
- [x] 7.4 Align a section name's baseline with its summary's, and level the kind picker with the name line.
- [x] 7.5 Draw the rail filter's placeholder in the muted text role. Say "rail filter" in the code comment.
- [x] 7.6 Add two flows to `e2e/pending-step-view.e2e.ts`, one for each event that empties the query. Prove each on a copy.
- [x] 7.7 Bring the delta spec, the design, `docs/browser-checks.md` and `docs/decisions.md` in line with the two owner decisions.
- [x] 7.8 While a name is open, commit it at a rail row's release, then select the row (design D5).
- [x] 7.9 Add smoke flows for that press: at the scroll end, across the sixth step, released outside, and by touch. Prove them on a copy.
- [x] 7.10 Add a smoke flow and a spec scenario for the scroll to the top on a changed query. Prove the flow on a copy.
- [x] 7.11 Correct the flow header comment, the design's risk line and decision count, task 4.3 and the focus ring check.
- [x] 7.12 While a name is open, hold the grips disabled and keep the name on a grip press (design D6).
- [x] 7.13 Give the foot's add controls the rows' press guard, with a fresh input for each press (design D5).
- [x] 7.14 Add smoke flows for the grip, the add controls and a blank name, and prove them on a copy. Record both rules in the delta spec.

## Workflow follow-up

- Verify, sync and archive the change. Push, open the PR, and merge on green CI.
