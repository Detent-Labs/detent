# Tasks

All builder paths below stand under `packages/web/src/areas/studio/panels/shared/`. All unit tests stand under `packages/web/test/`.

## 1. The shared rules

- [ ] 1.1 In `conditionLogic.ts`, add the optional `last` key to `Leaf`. Add the two helpers of design D1. Verify with a test per table line in `studio-conditionLogic.test.ts`.
- [ ] 1.2 Make `toCel` write the form each row stands on. Test the six comparisons of "An unfinished row keeps its last finished form", the group included. Verify that a row never finished stays out.
- [ ] 1.3 Read the same form in the sentence's clauses. Print them behind `condition.sentence.held` while a row stands on `last`. Drop the second parse of the stored source. Rewrite the two `conditionSentence` tests that pass a stored source beside an incomplete row. Verify that the sentence matches the delta spec.
- [ ] 1.4 In `readLeaf`, return a raw row for an incomplete comparison. Test an empty text, a decimal on an integer field and a text on a number field. Verify that each fragment survives a new value in the row beside it.
- [ ] 1.5 Test that `guardPhrase` and `readerSentence` name the raw row beside a readable one. Verify with `data.note != "" && data.amount > 5.0`.

## 2. The condition builder

- [ ] 2.1 Add `e2e/condition-rows.e2e.ts` with one test over the draft "E2E writes", per the steps below. Name the HOLD-1 entry in the file header. Verify that `bun run e2e` fails on this test before task 2.3.
  1. Type a guard of two comparisons, one per text field, into a way out's CEL input.
  2. Press "Compare with a field instead" on the first row. Assert the held sentence, also after a visit to another tab.
  3. Give the second row a new value, then remove that row.
  4. After each action, assert the guard that `GET /drafts/:processId` returns.
  5. Empty the guard at the end.
- [ ] 2.2 Give `commitDecision` the previously written text, per design D3. Pass it from `ConditionInput.tsx` and `RuleInput.tsx`. Extend the table in `studio-commitDecision.test.ts` with an equal text over a stored source and over none. Verify that a removal still clears.
- [ ] 2.3 In `ConditionBuilder.tsx`, run `keepLast` in `updateRow` and in the inner-row `onChange` of `GroupRow`. Verify the group's site in `studio-conditionBuilder-groups.test.tsx`: empty one value and read `last` from the emitted row.
- [ ] 2.4 Rewrite the comments that say the writer leaves an incomplete row out. They stand in `conditionLogic.ts`, `ConditionBuilder.tsx` and `ConditionInput.tsx`. Verify with `rg -n "leaves it out|deliberately omits|is skipped rather"` over the three files.
- [ ] 2.5 Run `bun run e2e` in the devcontainer. Verify that the test from 2.1 passes.

## 3. The rule builder

- [ ] 3.1 Add a second test to `e2e/condition-rows.e2e.ts`. It types a rule of two comparisons for "Serial Number" into the rule's CEL input. It switches the first row's value to another field, then removes the second row. After each action it asserts the stored `rule` and the held sentence. At the end it empties the rule. Verify that this test fails before task 3.3.
- [ ] 3.2 In `ruleLogic.ts`, apply 1.1 to 1.4 to `RuleRow`, `readRuleRow`, `toRuleCel` and `ruleSentence`. Import the helpers. Test each scenario of the delta spec in `studio-ruleLogic.test.ts`. Verify by rewriting the test "holds the stored rule while the author finishes a row".
- [ ] 3.3 In `RuleBuilder.tsx`, run `keepLast` in `updateRow`. Rewrite the comments in `ruleLogic.ts` and `RuleInput.tsx` that say the writer omits the row. Verify that both tests of the flow pass under `bun run e2e`.
- [ ] 3.4 In `docs/browser-checks.md`, remove the second of the two E2-6 entries. The flow now covers its steps. Verify that the entries "Rule-row builder" and "Unfinished group" still name the dashed row.

## 4. The recorded finding

- [ ] 4.1 Move the HOLD-1 entry word for word from `docs/decisions.md` to the end of `docs/decisions-archive.md`. Put it under a heading that names this change, with a short intro. The intro says that option B replaced the entry's suggestion. Remove the emptied section. Verify with `rg -n "HOLD-1" docs`.

## 5. Verification

- [ ] 5.1 Run `bun run typecheck`, then `bun run build`, in the devcontainer. Both exit 0.
- [ ] 5.2 Run the full `bun test` with `DATABASE_URL` set, through `scripts/test-gated.sh`, with `bun run serve` stopped. The gate exits 0.
- [ ] 5.3 Run `bun run lint` and `bun run test:tz` in the devcontainer. Both exit 0.
- [ ] 5.4 Run the prose, whitespace and machine-path gates on the host over the push range. Each exits 0.
- [ ] 5.5 Open the production build in a real browser. Look at a dashed row beside a complete one in both builders, in light and dark, at 1280px and 420px. The held sentence stands under the rows, and no text clips.
- [ ] 5.6 Run `/impeccable critique` and `/impeccable audit` on the step page's Ways out section and the Fields tab. Fix what this change caused, and record the rest in `docs/decisions.md`.
- [ ] 5.7 Answer the plain-language checklist for the archive intro. Note any question it still fails here.

## Workflow follow-up

- Verify, sync the delta specs, archive, then push and open a PR after the owner's approval.
- At the sync, place the added condition requirements after the one about an incomplete row.
