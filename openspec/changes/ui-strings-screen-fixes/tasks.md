# Tasks

## 1. Row logic

- [ ] 1.1 Add `filterRows(rows, drafts, query, onlyChanged)` to `uiStringsLogic.ts`, per design.md D2. Verify: new cases in `admin-uiStringsLogic.test.ts` cover a key match, a builtin match, a stored match and a draft match.
- [ ] 1.2 Cover the rest of D2 in the same test file. Cases: a case-blind match and an empty query. The checkbox keeps a stored row, a typed row and a typed row cleared back to empty. It drops an untouched row.
- [ ] 1.3 Add `initialLocale(area, uiLocale)` to `uiStringsLogic.ts`, per design.md D6. Verify: cases cover `shell` with `en`, `shell` with `de`, and `studio` with `de`, which falls back to `en`.

## 2. Switch guard

- [ ] 2.1 Add `uiStrings.switchConfirm` to both locale maps of `admin.ts`, per design.md D9. In the same task, guard both pickers with `window.confirm`, per design.md D1. Verify: typecheck passes, and the full suite passes the guard test.
- [ ] 2.2 Seed the locale state from `initialLocale(OVERRIDABLE_AREAS[0], uiLocale)`. Verify: typecheck passes.
- [ ] 2.3 Add the switch flow to `e2e/admin-edits.e2e.ts`, with the three steps of design.md D10. It cites `UiStringsScreen.tsx:142-152` in its header comment. Verify: typecheck passes, and `bun run e2e` passes the new flow.

## 3. Filter

- [ ] 3.1 Add `uiStrings.search`, `uiStrings.onlyChanged` and `uiStrings.matchCount` to both locale maps, per design.md D9. In the same task, add the search field, the checkbox and the count line, per design.md D3. Verify: typecheck passes, and the full suite passes the guard test.
- [ ] 3.2 List `filterRows`'s result, and keep `writes` over the whole slice, per design.md D2. Verify: typecheck passes.
- [ ] 3.3 Add `uiStrings.noMatch` to both locale maps. In the same task, show it in place of the table when the filter lists no row. Keep `uiStrings.emptyCatalog` for a slice with no catalog. Verify: the full suite passes the guard test.
- [ ] 3.4 Put `lang={locale}` on a span around the shipped wording and on the override input, per design.md D7. Verify: typecheck passes.

## 4. Footer

- [ ] 4.1 Split `error` into `loadError` and `saveError`, with two `useFail` instances routed as design.md D4 says. A save and a switch clear `saveError`. Verify: typecheck passes.
- [ ] 4.2 Move the save button and the status text into a sticky `<footer>` that closes `main`, per design.md D4. A failed save shows its `ErrorBanner` inside the footer, with no retry control. Verify: typecheck passes.
- [ ] 4.3 Give each override input and the checkbox `scrollMarginBlockEnd: "5rem"`, per design.md D4. Verify: typecheck passes.
- [ ] 4.4 Move `uiStrings.note` to the line under the heading. Verify: the page's last element is the footer.

## 5. Narrow layout and type

- [ ] 5.1 Stack each row below 40rem, per design.md D5. Hide the header row with the copied style, keyed on the media query. Give the table `position: relative`, and move the hairline to the `tr`. Verify: typecheck passes.
- [ ] 5.2 Set the explicit roles `table`, `rowgroup`, `row`, `columnheader` and `cell`, per design.md D5. Add the two `aria-hidden` captions, shown only below 40rem. Verify: typecheck passes.
- [ ] 5.3 Set the key cell to `fonts.mono` with `overflow-wrap: anywhere`. The override input fills its cell. Move the label text into a span with the Label style, and give `controlsField` 14px, per design.md D8. Verify: typecheck passes.
- [ ] 5.4 Add the width flow to `e2e/admin-edits.e2e.ts`, per design.md D10. It asserts on `main` through a string expression and cites `UiStringsScreen.tsx:57-61`. Verify: typecheck passes, and `bun run e2e` passes the new flow.
- [ ] 5.5 Add one entry to `docs/browser-checks.md` with the checklist steps of design.md D10. Verify: the antislop linter reports no new finding in that file.

## 6. Follow-ups

- [ ] 6.1 Add the section `## Open from ui-strings-screen-fixes (needs its own OpenSpec change)` to `docs/decisions.md`, directly above `## Refused simplifications`. It holds two entries. One is the admin area nav's overflow at 390px, with the measured 906px. The other is a guard for leaving any admin editor with unsaved input. Verify: `antislop check docs/decisions.md` reports no more findings than before the task.

## 7. Mid-width layout and polish

- [ ] 7.1 Fix the wide table's columns and break keys at their dots, per design.md D11. Verify: typecheck passes.
- [ ] 7.2 Align the filter bar, drop the last row's hairline and the stacked inset, per design.md D11. Verify: typecheck passes.
- [ ] 7.3 Add `uiStrings.clearFilter` to both locale maps, with its ghost button in the no-match state, per design.md D11. Verify: the full suite passes the guard test.
- [ ] 7.4 Extend the hidden-draft e2e flow: after the no-match assertion, press the clear control and assert the search is empty. Verify: `bun run e2e` passes.
- [ ] 7.5 Add UISTR-3 to UISTR-7 to `docs/decisions.md`, and the German nav width to UISTR-1, per design.md D11. Verify: `antislop check docs/decisions.md` reports no more findings than before the task.
- [ ] 7.6 Add a step to the `docs/browser-checks.md` entry for 768px and 960px. The override column holds its 36%, and keys break only at dots. Verify: the file's antislop count does not rise.

## 8. Verification

- [ ] 8.1 Run `bun run lint`, then `bun run typecheck`, then `bun run build`. Verify: all three exit 0.
- [ ] 8.2 Run the full `bun test` with `DATABASE_URL` set, through `scripts/test-gated.sh`. Verify: no failure, and the gate accepts the run.
- [ ] 8.3 Run `bun run e2e` once, with the whole smoke suite. Verify: every flow passes.
- [ ] 8.4 After the last commit, run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/prose.sh` on the host. Verify: it exits 0.
- [ ] 8.5 Run the same range through `sh scripts/gates/whitespace.sh` on the host. Verify: it exits 0.
- [ ] 8.6 Build the web package, restart the server with `bash scripts/dev-up.sh`, and walk the new `docs/browser-checks.md` entry in a real browser. Verify: each step passes, in English and in German.
- [ ] 8.7 Run `/impeccable critique` and `/impeccable audit` on `/admin/ui-strings`. Verify: no finding of the proposal's list remains, and no new finding comes from this change.

## Workflow follow-up

- Run `openspec-verify-change`, then sync the delta spec and archive the change.
- Push, open a pull request and merge once CI is green.
