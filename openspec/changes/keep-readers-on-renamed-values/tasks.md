# Tasks

## 1. The comparison walk, the literal rewrite and the Stored value commit

- [x] 1.1 Add `draft/choice-comparisons.ts` under `packages/web/src/areas/studio/`. It finds the comparisons of `data.<key>` with string literals in one source. The four shapes are design D1's. Reuse `memberPath` and `isCelNode` from `panels/shared/conditionLogic.ts`, and export `nodesIn` from `draft/key-readers.ts`.
- [x] 1.2 In the same module, add a rewrite plan from an old value to a new one (design D2). It takes the field id and the option index. It refuses while a sibling choice stores `from` or `to`, and while another field carries the field's key. The rewrite keeps the quote and skips an escaped, raw, triple-quoted or bytes literal. It leaves unparseable source. Add a draft-wide rewrite that answers its count, and a count-only twin.
- [x] 1.3 In the same module, add a read of a field's orphaned values (design D3, D7). Each is a value a comparison of the field reads that no choice stores. The read answers each value's expression count.
- [x] 1.4 Cover 1.1 to 1.3 in `packages/web/test/studio-choiceComparisons.test.ts`: each shape, both sides of `==` and `!=`, the quote kept, plus an escaped and an `r"open"` literal kept. Also cover a look-alike string, another field's comparison and unparseable source, all left as written. Cover both refusals: a sibling that stores `from`, a sibling that stores `to`, and a shared key.
- [x] 1.5 Give `applyChoiceName` and `applyChoiceValue` in `draft/choiceValue.ts` the draft as well, and move the comparisons with a moved value in the same recipe. Add the orphaned values to the `taken` set of `applyChoiceName` (design D7). Rewrite their doc comments. Move both recipe call sites in `panels/FieldCatalogPanel.tsx` to the new signatures in the same task.
- [x] 1.6 Extend `packages/web/test/studio-choiceValue.test.ts`. Cover a locked choice a rename leaves alone, and a hand commit of a locked value that moves its comparisons. Cover a name "Held" that lands on `held_2` beside an orphaned `held`, and a name typed through `held` that leaves its guard.
- [x] 1.7 Extract `writeChoiceName(draft, mutate, field, index, label, baseLocale, locked): number` from `panels/FieldCatalogPanel.tsx`. Export it beside `writeLabelFromCatalog`, with `writeChoiceValue(draft, mutate, field, index, value): number` as its twin. Each answers the rewrite count from the draft before the write. Feed both counts to the rewrite line. Test them with `applyingMutate` in `packages/web/test/studio-fieldCatalogPanel.test.tsx`, including "Updated 2 conditions."
- [x] 1.8 Make the Developer view's "Stored value" input hold the typed text (design D6). It commits on blur or Enter through `keyInputStep`, and Escape drops the text. Its commit calls `writeChoiceValue`, and a commit of the stored value writes nothing. Test the commit flow with `applyingMutate`, including typed text that writes nothing before the commit. Test Escape too: it writes nothing and shows the stored value again.

## 2. The check for a value no choice stores

- [x] 2.1 Add the check of design D3 beside `checkUnwrittenTechnicalFields` in `draft/view-flags.ts`, or in a sibling. It reads 1.3's orphaned values in one pass that parses each expression once. Give it a `ponytail:` comment naming `cut-studio-render-cost`. Push it from `draft/validation.ts::runValidation` under the same guard as the view-flag checks.
- [x] 2.2 Add its `LITERAL_RULES` entry in `draft/checkSentence.ts` with a captured value slot, aimed at the field. Add the catalog key `checks.field.choiceValueMissing` to `packages/web/src/i18n/catalogs/studio.ts` with design D3's sentence verbatim.
- [x] 2.3 Test the check: one row per field and value. A stored value, a data-source field and an empty string raise none. Add the sentence row to `packages/web/test/studio-checkSentence.test.ts` and the wiring to `packages/web/test/studio-draftValidationLogic.test.ts`. Add a row to `packages/web/test/studio-fieldCheckZone.test.ts` that places the loc in the Choices zone.

## 3. The inherit and adopt sentences

- [x] 3.1 Make `commitKeyInput` in `panels/FieldCatalogPanel.tsx` answer the inherited reader count, counted from the draft before the write (design D4). Leave out an expression the same commit rewrites, and answer 0 for a group. Rewrite the six `toEqual` assertions on `commitKeyInput` in `packages/web/test/studio-fieldCatalogPanel.test.tsx` in the same task.
- [x] 3.2 Make `writeChoiceValue` answer the adopted comparison count beside the rewrite count, by design D7's rules. Keep the panel's Stored value commit compiling in the same task. Until 3.3 feeds the adopt count, pass the rewrite count to `noteRewrites`. Extend its tests from 1.7 and 1.8 in the same task.
- [x] 3.3 Grow `RewriteLineState` in `panels/fieldCatalogLogic.ts` to hold the rewrite count, the second count, its sentence pair and the write number (design D4). Give `nextRewriteLine` both counts and the pair as parameters, and move its callers in the same task. Rewrite the source-text assertion at `packages/web/test/studio-fieldCatalogPanel.test.tsx:895`, which pins `noteRewrites`. Rewrite the state literals at :893 and :901 and the two `toEqual` assertions at :904-905 in the same task.
- [x] 3.4 Make `rewriteLineFor` (or a sibling) print the second sentence after any rewrite sentence. Add the four catalog keys with the sentences of design D4 and D7 verbatim. Keep the region polite and cleared when another field opens. Rewrite the source-text assertion at `studio-fieldCatalogPanel.test.tsx:906` in the same task if the render moves.
- [x] 3.5 Test the sentence logic beside the existing `rewriteLineFor` tests in `packages/web/test/studio-fieldCatalogPanel.test.tsx`. Cover "2 conditions already read this key", a free key with no inherit sentence, and an inherit-only commit after "Updated 3 conditions." Cover two adopted comparisons, and a free value with no adopt sentence. Cover an expression the commit both rewrites and inherits or adopts. It counts once, in the rewrite sentence. Cover a shared key that adopts 0.

## 4. The Read by warning for a field nothing writes

- [x] 4.1 Add a helper beside `structuralWriterIds` in `draft/view-flags.ts` that answers whether a field has a writer, by design D5's rule. A `default` counts as a writer. Test it in `packages/web/test/studio-viewFlags.test.ts`. Cover both exclusions: a technical field's entry, and an entry on a non-initial step with no manual path. An editable entry on the initial step counts.
- [x] 4.2 Render design D5's warning sentence first inside the Read by section of `panels/FieldCatalogPanel.tsx`, as a warning callout. It shows when the section lists a row and the field has no writer. Add its catalog key verbatim.
- [x] 4.3 Test the Read by and writer scenarios of the `studio-app` delta in `packages/web/test/studio-fieldCatalogPanel.test.tsx`.

## 5. Records and the glossary

- [x] 5.1 Move FIELDS-18, FIELDS-26, FIELDCARD-1 and KEYFOLLOW-10 from `docs/decisions.md` to `docs/decisions-archive.md` word for word. Put them under a new section "Closed by `keep-readers-on-renamed-values`", with a line naming this change. KEYFOLLOW-3 stays open.
- [x] 5.2 Add a section "Open from keep-readers-on-renamed-values" to `docs/decisions.md`. Record one entry there, unfixed. The live studio-checks-rail requirement "The rail reports an unwritten technical field" and `checkUnwrittenTechnicalFields` read a stale premise. They say the engine applies no `default`, but `applyFieldDefaults` seeds it at instance start.
- [x] 5.3 Add a second entry beside KEYFOLLOW-3 in `docs/decisions.md`. A caller's `child.data.<key> == "v"` keeps the old value after a contracted child renames that choice.
- [x] 5.4 Widen the rewrite line's row in `.claude/rules/ui-glossary.md`. It counts a key change's and a choice rename's rewrites, and names inherited readers and adopted comparisons. Keep the file's antislop count at or below its base.
- [x] 5.5 Add a `docs/browser-checks.md` entry for the field card covering the behaviours of design D2 to D7. Include the Checks tab row, whose Fix lands on the field card's Choices zone. Keep its antislop count at or below its base.

## 6. Browser check

- [x] 6.1 On the production build, run the browser-checks entry of 5.5 on a seeded process. Run it in the Catalog view and on the Checks tab. Run `/impeccable critique` and `/impeccable audit` on the field card and on the Checks tab, in one context. Record the results in the PR description.

## 7. Verification

- [x] 7.1 Run `bun run typecheck`, `bun run lint` and `bun run build` in the devcontainer. Verify each exits 0.
- [x] 7.2 Run the full `bun test` suite with `DATABASE_URL` set, in the foreground, and verify 0 fail with no gate breach.
- [x] 7.3 Run the prose, whitespace and machine-paths gates on the host over `origin/main..HEAD`, and verify each exits 0.
- [x] 7.4 Run `OPENSPEC_TELEMETRY=0 openspec validate keep-readers-on-renamed-values --strict` on the host. Verify its only warning is the inherited length of the MODIFIED studio-app block.

## Workflow follow-up

- Verify, sync and archive the change. Push, open the PR, merge on green CI, then clean up the worktree and the pod.
