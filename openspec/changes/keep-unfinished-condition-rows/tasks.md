# Tasks

All builder paths below stand under `packages/web/src/areas/studio/panels/shared/`. All unit tests stand under `packages/web/test/`.

## 1. The shared rules

- [x] 1.1 In `conditionLogic.ts`, add the optional `last` key to `Leaf`. Add the two helpers of design D1. Verify with a test per table line in `studio-conditionLogic.test.ts`.
- [x] 1.2 Make `toCel` write the form each row stands on. Test the six comparisons of "An unfinished row keeps its last finished form", the group included. Verify that a row never finished stays out.
- [x] 1.3 Read the same form in the sentence's clauses. Print them behind `condition.sentence.held` while a row stands on `last`. Drop the second parse of the stored source. Rewrite the two `conditionSentence` tests that pass a stored source beside an incomplete row. Verify that the sentence matches the delta spec.
- [x] 1.4 In `readLeaf`, apply the table of design D5. Test `data.note != ""`, an empty text in a list, `data.count > 1.5` on a whole number and `data.amount > "abc"`. Verify that each comparison survives a new value in the row beside it. Verify that a new value on the wrong-type rows replaces the stored text.
- [x] 1.5 Test that `guardPhrase` and `readerSentence` name the raw row beside a readable one. Verify with `data.note != "" && data.amount > 5.0`.
- [x] 1.6 Test the sentences of a wrong-type row beside a readable one, in all three readers. Test that a sentence with a raw row ahead of a list row opens with a capital letter. Verify against the scenario "A literal of the wrong type does not hide its comparison".

## 2. The condition builder

- [x] 2.1 Add `e2e/condition-rows.e2e.ts` with one test over the draft "E2E writes", per the steps below. Name the HOLD-1 entry in the file header. Verify that the test fails before task 2.3. Run `bun run build` before each `bun run e2e`, because the suite serves the last build.
  1. Type `data.asset_tag == 'A' && data.serial == "B"` into a way out's CEL input. The single quotes prove that a held step rewrites nothing.
  2. Press "Compare with a field instead" on the first row. Assert the held sentence, also after a visit to another tab.
  3. Give the second row a new value, then remove that row.
  4. After each action, assert the value of the CEL input in the site's Developer view. It shows the draft's text at once. After the removal, wait for "Saved just now", reload the page and assert the input again.
  5. Empty the guard at the end.
- [x] 2.2 Give `commitDecision` the previously written text, per design D3. Pass it from `ConditionInput.tsx` and `RuleInput.tsx`. Extend the table in `studio-commitDecision.test.ts` with an equal text over a stored source and over none. Verify that a removal still clears, also over a blank stored source.
- [x] 2.3 In `ConditionBuilder.tsx`, run `keepLast` in `updateRow` and in the inner-row `onChange` of `GroupRow`. Verify the group's site in `studio-conditionBuilder-groups.test.tsx`: empty one value and read `last` from the emitted row.
- [x] 2.4 Rewrite the comments that say the writer leaves an incomplete row out. They stand in `conditionLogic.ts`, `ConditionBuilder.tsx` and `ConditionInput.tsx`. Verify with `rg -n "leaves it out|deliberately omits|is skipped rather"` over the three files.
- [x] 2.5 Run `bun run build`, then `bun run e2e`, in the devcontainer. Verify that the test from 2.1 passes.
- [x] 2.6 Give `commitDecision` the two tallies of design D3. Let the action that finishes a row write. Test each table line with the tallies a real caller passes. Test the two new scenarios of the changed requirement from the stored source to the decision.

## 3. The rule builder

- [x] 3.1 Add a second test to `e2e/condition-rows.e2e.ts`. It types `data.serial != 'A' && data.serial != "B"` into the CEL input of the rule on "Serial Number". It switches the first row's value to another field, then removes the second row. It asserts the CEL input and the sentence the way 2.1 does. At the end it empties the rule. Verify that this test fails before task 3.3, on a fresh build.
- [x] 3.2 In `ruleLogic.ts`, apply 1.1 to 1.4 to `RuleRow`, `readRuleRow`, `toRuleCel` and `ruleSentence`. Import the helpers. Move the rule's tally from `RuleInput.tsx` into this file. Test each scenario of the delta spec in `studio-ruleLogic.test.ts`. Verify by rewriting the test "holds the stored rule while the author finishes a row". Test that the removal of `data.note != ""` or `data.count > 1.5` beside a finished row writes.
- [x] 3.3 In `RuleBuilder.tsx`, run `keepLast` in `updateRow`. In `studio-conditionBuilder-groups.test.tsx`, call `RuleBuilder` as a function, press "another field" and read `last` from the emitted row. Verify that both tests of the flow pass after a fresh build.
- [x] 3.4 Rewrite the comments in `ruleLogic.ts` and `RuleInput.tsx` that say the writer omits the row. Verify with `rg -n "deliberately omits|row is skipped"` over both files.
- [x] 3.5 In `docs/browser-checks.md`, remove the second of the two E2-6 entries. The flow now covers its steps. Verify that the entries "Rule-row builder" and "Unfinished group" still name the dashed row.

## 4. The recorded finding

- [x] 4.1 Move the HOLD-1 entry word for word from `docs/decisions.md` to the end of `docs/decisions-archive.md`. Put it under a heading that names this change, with a short intro. The intro says that option B replaced the entry's suggestion. Remove the emptied section. Verify with `rg -n "HOLD-1" docs`.
- [x] 4.2 In `docs/decisions.md`, narrow the entry "A literal of the wrong type" to a literal the builder can convert. Verify that its example `data.d > 5` still reads as the entry says.
- [x] 4.3 In `docs/decisions.md`, record that `serializeAst` prints a double of 1e21 or more as `1e+21.0`, which does not parse. Verify the output with a short script.
- [x] 4.4 In `docs/decisions.md`, record the dashed row over `data.count > 1.5` on a whole number, which the publish check accepts. Correct the statement on `data.d > "5"`: the check accepts that text and rejects `data.d > 5`. Verify each statement with `checkAgainstFields`.

## 5. Verification

- [x] 5.1 Run `bun run typecheck`, then `bun run build`, in the devcontainer. Both exit 0.
- [x] 5.2 Run the full `bun test` with `DATABASE_URL` set, through `scripts/test-gated.sh`, with `bun run serve` stopped. The gate exits 0.
- [x] 5.3 Run `bun run lint` and `bun run test:tz` in the devcontainer. Both exit 0.
- [x] 5.4 Run the prose, whitespace and machine-path gates on the host over the push range. Each exits 0.
- [x] 5.5 Open the production build in a real browser. Look at a dashed row beside a complete one in both builders, in light and dark, at 1280px and 420px. The held sentence stands under the rows, and no text clips.
- [x] 5.6 Run `/impeccable critique` and `/impeccable audit` on the step page's Ways out section and the Fields tab. Fix what this change caused, and record the rest in `docs/decisions.md`. After a fix, run 5.1 to 5.5 and the smoke suite again.
- [x] 5.7 Answer the plain-language checklist for the archive intro. Note any question it still fails here.

Notes from the run on 2026-12-28:

- 5.6: the critique scored 25/40 and the audit 15/20. `docs/decisions.md` holds the findings as UNFINISHED-1 to UNFINISHED-11. The owner approved the held-row flags (`condition.incompleteHeld` and `condition.incompleteFieldHeld`) for both builders; `UNFINISHED-1` narrows to the wrong-type literal wording.
- 5.7: the archive intro fails no question. An agent read it for question 10 and stopped at two points. Both now have an explanation.
- Plain-language UI copy check (`.claude/rules/plain-language.md`, questions 1, 2, 6, 8 and 9) for `condition.incompleteHeld` and `condition.incompleteFieldHeld`: fails no question.

## Workflow follow-up

- Verify, sync the delta specs, archive, then push and open a PR after the owner's approval.
- At the sync, place the added condition requirements after the one about an incomplete row.
