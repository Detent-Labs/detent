# Tasks

## 1. The comparison walk and the literal rewrite

- [ ] 1.1 Add `draft/choice-comparisons.ts` under `packages/web/src/areas/studio/`. It finds the comparisons of `data.<key>` with string literals in one source. The four shapes are design D1's. Reuse `nodesIn` and `memberPath` (export them from `draft/key-readers.ts` if needed).
- [ ] 1.2 In the same module, add a source rewrite from an old value to a new one (design D2). It keeps the quote, skips a literal with an escape and leaves unparseable source. Add a draft-wide rewrite that answers its count, and a count-only twin.
- [ ] 1.3 Cover 1.1 and 1.2 in `packages/web/test/studio-choiceComparisons.test.ts`: each shape, both sides of `==` and `!=`, the quote kept, an escaped literal kept. Also cover a look-alike string, another field's comparison and unparseable source, all left as written.
- [ ] 1.4 Give `applyChoiceName` and `applyChoiceValue` in `draft/choiceValue.ts` the draft as well, and move the comparisons with a moved value in the same recipe. Rewrite their doc comments. Extend `packages/web/test/studio-choiceValue.test.ts`, including a locked choice that moves nothing.
- [ ] 1.5 In `panels/FieldCatalogPanel.tsx`, count the comparison rewrites from the draft before the write in `nameChoice` and `updateChoiceValue`. Feed the count to the rewrite line. Cover it in `packages/web/test/studio-fieldCatalogPanel.test.tsx` with "Updated 2 conditions."

## 2. The check for a value no choice stores

- [ ] 2.1 Add the check of design D3 beside `checkUnwrittenTechnicalFields` in `draft/view-flags.ts`, or in a sibling. Push it from `draft/validation.ts::runValidation` under the same guard as the view-flag checks.
- [ ] 2.2 Add its `LITERAL_RULES` entry in `draft/checkSentence.ts` with a captured value slot, aimed at the field. Add the catalog key `checks.field.choiceValueMissing` to `packages/web/src/i18n/catalogs/studio.ts` with design D3's sentence verbatim.
- [ ] 2.3 Test the check: one row per field and value. A stored value, a data-source field and an empty string raise none. Add the sentence row to `packages/web/test/studio-checkSentence.test.ts` and the wiring to `packages/web/test/studio-draftValidationLogic.test.ts`. Verify that `panels/fieldCheckZone.ts` places the loc in the Choices zone.

## 3. The inherit sentence on a hand key commit

- [ ] 3.1 Make `commitKeyInput` in `panels/FieldCatalogPanel.tsx` answer the inherited reader count, counted from the draft before the write (design D4). Carry it to the rewrite line beside the rewrite count.
- [ ] 3.2 The rewrite line's state and `fieldCatalogLogic.ts::rewriteLineFor` (or a sibling) print the inherit sentence. It follows any rewrite sentence. Add the two catalog keys with design D4's sentences verbatim. Keep the region polite, replaced per write and cleared when another field opens.
- [ ] 3.3 Test the sentence logic in `packages/web/test/studio-fieldCatalogLogic.test.ts` and the commit flow in `packages/web/test/studio-fieldCatalogPanel.test.tsx`. Cover the "2 conditions already read this key" case and a free key with no inherit sentence.

## 4. The Read by warning for a field nothing writes

- [ ] 4.1 Add a helper beside `structuralWriterIds` in `draft/view-flags.ts` that answers whether a field has a writer, by design D5's rule. A `default` is no writer. Test it in `packages/web/test/studio-viewFlags.test.ts`.
- [ ] 4.2 Render design D5's warning sentence first inside the Read by section of `panels/FieldCatalogPanel.tsx`, as a warning callout. It shows when the section lists a row and the field has no writer. Add its catalog key verbatim.
- [ ] 4.3 Test the three Read by scenarios of the `studio-app` delta in `packages/web/test/studio-fieldCatalogPanel.test.tsx`.

## 5. Records and the glossary

- [ ] 5.1 Move FIELDS-18, FIELDS-26, FIELDCARD-1 and KEYFOLLOW-10 from `docs/decisions.md` to `docs/decisions-archive.md` word for word. Put them under a new section "Closed by `keep-readers-on-renamed-values`", with a line naming this change. KEYFOLLOW-3 stays open.
- [ ] 5.2 Widen the rewrite line's row in `.claude/rules/ui-glossary.md`: it counts a key change's and a choice rename's rewrites, and names inherited readers. Keep the file's antislop count at or below its base.
- [ ] 5.3 Add a `docs/browser-checks.md` entry for the field card covering the four behaviours. Keep its antislop count at or below its base.

## 6. Browser check

- [ ] 6.1 On the production build, run the browser-checks entry of 5.3 on a seeded process in the Catalog view. Run `/impeccable critique` and `/impeccable audit` on the field card, in one context. Record the results in the PR description.

## 7. Verification

- [ ] 7.1 Run `bun run typecheck`, `bun run lint` and `bun run build` in the devcontainer. Verify each exits 0.
- [ ] 7.2 Run the full `bun test` suite with `DATABASE_URL` set, in the foreground, and verify 0 fail with no gate breach.
- [ ] 7.3 Run the prose, whitespace and machine-paths gates on the host over `origin/main..HEAD`, and verify each exits 0.
- [ ] 7.4 Run `OPENSPEC_TELEMETRY=0 openspec validate keep-readers-on-renamed-values --strict` on the host. Verify its only warning is the inherited length of the MODIFIED studio-app block.

## Workflow follow-up

- Verify, sync and archive the change. Push, open the PR, merge on green CI, then clean up the worktree and the pod.
