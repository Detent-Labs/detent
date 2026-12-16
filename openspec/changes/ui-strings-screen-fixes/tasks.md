# Tasks

## 1. Row logic

- [ ] 1.1 Add `filterRows(rows, drafts, query, onlyChanged)` to `uiStringsLogic.ts`, per design.md D2. Verify: new cases in `admin-uiStringsLogic.test.ts` cover a key match, a builtin match, a stored match and a draft match.
- [ ] 1.2 Cover the rest of D2 in the same test file. Cases: a case-blind match and an empty query. The checkbox meets a stored row, a typed row, a cleared stored row and an untouched row.
- [ ] 1.3 Add `initialLocale(area, uiLocale)` to `uiStringsLogic.ts`, per design.md D6. Verify: cases cover `shell` with `en`, `shell` with `de`, and `studio` with `de`, which falls back to `en`.

## 2. Switch guard

- [ ] 2.1 Add `uiStrings.switchConfirm` to both locale maps of `admin.ts`, with the text from design.md D9. Verify: the catalog parity test passes in the full-suite run.
- [ ] 2.2 Guard both pickers with `window.confirm`, counted by `writes.length`, per design.md D1. A cancel sets no state. Verify: typecheck passes.
- [ ] 2.3 Seed the locale state from `initialLocale(OVERRIDABLE_AREAS[0], uiLocale)`. Verify: typecheck passes.
- [ ] 2.4 Add the switch-guard flow to `e2e/admin-edits.e2e.ts`, per design.md D10. It cites `UiStringsScreen.tsx:142-152` in its header comment. Verify: `bun run e2e` passes the new flow.

## 3. Filter

- [ ] 3.1 Add `uiStrings.search`, `uiStrings.onlyOverridden`, `uiStrings.matchCount` and `uiStrings.noMatch` to both locale maps of `admin.ts`, with the text from design.md D9.
- [ ] 3.2 Add the search field, the checkbox and the count line to the filter bar, per design.md D3. List `filterRows`'s result, and keep `writes` over the whole slice. Verify: typecheck passes, and the guard test `i18n-catalog-readers.test.ts` passes in the full-suite run.
- [ ] 3.3 Show `uiStrings.noMatch` in place of the table when the filter lists no row. Keep `uiStrings.emptyCatalog` for a slice with no catalog. Verify: typecheck passes.
- [ ] 3.4 Put `lang={locale}` on the shipped-wording cell and the override input, per design.md D7. Verify: typecheck passes.

## 4. Footer

- [ ] 4.1 Split `error` into `loadError` and `saveError`, per design.md D4. A save and a switch clear `saveError`. Verify: typecheck passes.
- [ ] 4.2 Move the save button and the status text into a sticky `<footer>` that closes `main`, per design.md D4. A failed save renders its `ErrorBanner` inside the footer, with no retry control. Verify: typecheck passes.
- [ ] 4.3 Move `uiStrings.note` to the line under the heading. Verify: the page's last element is the footer.

## 5. Narrow layout and type

- [ ] 5.1 Stack each row below 40rem, per design.md D5. Hide the header row with a copied visually-hidden style, and give the table `position: relative`. Verify: typecheck passes.
- [ ] 5.2 Set the explicit roles `table`, `rowgroup`, `row`, `columnheader` and `cell`, per design.md D5. Add the `aria-hidden` shipped caption, shown only below 40rem.
- [ ] 5.3 Set the key cell to `fonts.mono` with `overflow-wrap: anywhere`. The override input fills its cell. Move the `field` label to the Label style, per design.md D8. Verify: typecheck passes.
- [ ] 5.4 Add the 390px flow to `e2e/admin-edits.e2e.ts`, per design.md D10. It cites `UiStringsScreen.tsx:57-61` in its header comment. Verify: `bun run e2e` passes the new flow.
- [ ] 5.5 Add one entry to `docs/browser-checks.md` for the three checks design.md D10 assigns to it. Verify: the antislop linter reports no new finding in that file.

## 6. Verification

- [ ] 6.1 Run `bun run typecheck`, then `bun run build`. Verify: both exit 0.
- [ ] 6.2 Run the full `bun test` with `DATABASE_URL` set, through `scripts/test-gated.sh`. Verify: no failure, and the gate accepts the run.
- [ ] 6.3 Run `bun run e2e` once, with the whole smoke suite. Verify: every flow passes.
- [ ] 6.4 After the last commit, run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/prose.sh` on the host. Verify: it exits 0.
- [ ] 6.5 Run the same range through `sh scripts/gates/whitespace.sh` on the host. Verify: it exits 0.
- [ ] 6.6 Build the web package, restart `bun run serve`, and walk the new `docs/browser-checks.md` entry in a real browser. Verify: each step passes, in English and in German.
- [ ] 6.7 Run `/impeccable critique` and `/impeccable audit` on `/admin/ui-strings`. Verify: no finding of the proposal's list remains, and no new finding comes from this change.

## Workflow follow-up

- Run `openspec-verify-change`, then sync the delta spec and archive the change.
- Push, open a pull request and merge once CI is green.
