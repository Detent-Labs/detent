# Tasks

## 1. The contract signature in the engine

- [ ] 1.1 Replace `contractHash` in `src/schema/hash.ts` with `contractSignature(body)`, by design D1 to D7. Build the canonical object of D1 and sort and deduplicate as D2 states. Write a plugin type as D3 states, and resolve ids through `collectFieldsDeep` as D4 states. Its doc comment states the rule.
- [ ] 1.2 Make `resolveLatestByContract` in `src/engine/definitions.ts` compare `contractSignature(body)` with `contractRef`. Name the new function in its ponytail comment and in the comment above `resolveLatest`.
- [ ] 1.3 Move the four test call sites to `contractSignature(<body>)` in the same task. They are `test/subprocess.test.ts` (the reference near line 1493), `test/subprocess-cancel-child.test.ts` near line 808, and `test/cross-process.test.ts` near lines 161 and 230. Rewrite the unit test "contractHash is stable and changes when the contract changes" in `test/subprocess.test.ts` against bodies. Reword the `contractRef` comment in `packages/web/test/studio-promotionRoundTrip.test.ts` to name the signature.
- [ ] 1.4 Add `test/contract-signature.test.ts` with one test per scenario of the three `subprocess-execution` requirements in this change. Use in-memory bodies, with no database. Cover an unresolved id, which signs `{ "id": "<id>" }` alone (D1).
- [ ] 1.5 Add a DB test to `test/subprocess.test.ts` for the scenario "A latest-at-spawn caller keeps the older child after a key rename". Publish child version 1, a parent bound to its signature, then a child version 2 that renames an output key. Verify the spawn runs version 1.

## 2. The version list carries the signature

- [ ] 2.1 Give `VersionSummary` in `src/engine/definitions.ts` an optional `contractSignature`. Make `listVersions` select `body` and fill the key per row with `contractSignature` (design D8). Give it a `ponytail:` comment naming the per-version hash, its ceiling and the stored-column upgrade.
- [ ] 2.2 Test both scenarios of the `definition-store` requirement "A listed version carries its contract signature" in `test/definitions.test.ts`. Assert in `test/http.test.ts` that `GET /processes/:processId/versions` carries `contractSignature` for a contracted version.
- [ ] 2.3 Add the optional `contractSignature` string to the `VersionSummary` schema in `docs/openapi.yaml`. Add it to the mirror `VersionSummary` in `packages/web/src/api/types.ts`.

## 3. The readers take a root

- [ ] 3.1 Give `draft/key-readers.ts` under `packages/web/src/areas/studio/` the root parameter of design D12. Add `rewriteReads(src, root, renames)`, which moves every mapped read in one pass. Add `childKeyReads(src)`. Make `rewriteFieldRead` delegate with root `"data"`. Keep `keyReader`, `readKeys` and the key rewrite as they behave today.
- [ ] 3.2 Extend `packages/web/test/studio-keyReaders.test.ts`. Cover a `child.data.<key>` read that the `data` root leaves alone, and a swap of two keys in one pass. Cover the text fallback on unparseable source for the `child.data` root, and `childKeyReads`.
- [ ] 3.3 Give `comparisonsIn` and `choiceComparisons` in `draft/choice-comparisons.ts` a root parameter that defaults to `"data"` (design D12). Extend `packages/web/test/studio-choiceComparisons.test.ts` with the four shapes on `child.data.<key>`. Add one case where the `data` root ignores a `child.data` comparison.

## 4. The studio resolves a call the way the engine does

- [ ] 4.1 Add `draft/callVersions.ts` with `collectCallSites`, `boundVersion` and `bindingStatus` (design D9). Test each in a new `packages/web/test/studio-callVersions.test.ts`: pinned, a matching older version, the newest, none and an empty list.
- [ ] 4.2 Add `draft/callFetch.ts`, mirroring `draft/chainingFetch.ts` (design D9). It reads one version list per process and one body per `processId@version`. It reads the newest body only while the status reads older or none. A failed read clears its entry. Give it the same `ponytail:` comment on the missing backoff. Test it with fake reads in a new `packages/web/test/studio-draftProvider-callFetch.test.ts`, as the chaining fetch's test does.
- [ ] 4.3 Give `DraftContextValue` in `draft/store.tsx` the optional `calls` field of design D9, filled by `DraftProvider` through 4.2. Derive `boundChildren` from it in a memo.
- [ ] 4.4 Make `childVersionFor` in `draft/subprocessSpec.ts` take the version list and delegate to `boundVersion`. Make `panels/StepPage.tsx` pass the bound version to `useChildInputFields`. Rewrite the `childVersionFor` tests in `packages/web/test/studio-subprocessSpec.test.ts` in the same task. Cover the three scenarios of the `studio-step-page` requirement "The inputMapping editor reads the version the binding resolves".

## 5. The adoption plan

- [ ] 5.1 Add `draft/adoptContract.ts`: a plan and an apply by design D11. The plan reads the rename map, the step's own guards and `outputMapping` values, and the `moved` and `stale` counts. The apply writes the moved sources and `contractRef` in one recipe.
- [ ] 5.2 Test it in a new `packages/web/test/studio-adoptContract.test.ts`. Cover a renamed key, a swap, a choice literal kept, and a stale read. Cover an adoption from no version, and another step's guard left alone. Cover a group field left out of the map, and counts taken before the write.

## 6. The check for a value no called choice stores

- [ ] 6.1 Add `checkCalledChoiceValues` beside `checkChoiceValuesMissing` in `draft/view-flags.ts`, by design D13, with a `ponytail:` comment naming `cut-studio-render-cost`. Give `runValidation` in `draft/validation.ts` the optional fifth parameter `boundChildren`. Push the check there under the view-flag guard. Pass `boundChildren` from `DraftProvider`.
- [ ] 6.2 Give `Aim` in `draft/checkSentence.ts` the optional `label` and `settle` the `{childField}` slot. Add the `LITERAL_RULES` entry of design D13. Add the catalog key `checks.call.choiceValueMissing` to `packages/web/src/i18n/catalogs/studio.ts` with D13's sentence verbatim.
- [ ] 6.3 Test the check in `packages/web/test/studio-viewFlags.test.ts`: one row per step, field and value, and a pinned binding. Cover the location order of D13. A data-source field, a field with no choices, an empty literal and an unloaded child raise none. Add the sentence rows to `packages/web/test/studio-checkSentence.test.ts`, one per section. Add the wiring and the Worth a look severity to `packages/web/test/studio-draftValidationLogic.test.ts`.

## 7. The subprocess section

- [ ] 7.1 Add the catalog keys of design D15's table to `packages/web/src/i18n/catalogs/studio.ts` verbatim, and reword the two keys it marks.
- [ ] 7.2 In `panels/SubprocessSpecEditor.tsx`, add the status line, the command, the result region and the Developer view in D15's order. The `none` line takes the warning callout. The command is a secondary button. The result region keeps `role="status"` in the DOM. Move the `contractRef` input into the Developer view (design D14). Make the binding select write D10's values.
- [ ] 7.3 In `panels/StepPage.tsx`, feed the editor the binding status and the called process's label from `calls`. Run the command through `draft/adoptContract.ts` inside one `mutate`, with the counts taken before the write.
- [ ] 7.4 Test the editor in `packages/web/test/studio-subprocessSpecEditor.test.tsx`. Cover each line of the `studio-step-page` requirement "A latest-at-spawn call says which version it calls". Cover the command's presence, absence and disabled state, and each result sentence. Cover the hash in the Developer view alone, and both binding switches.
- [ ] 7.5 Test the command end to end in `packages/web/test/studio-stepPage.test.tsx`. Use a synthetic `DraftContextValue` that carries `calls`. Assert the guard's new key, the new `contractRef` and "Updated 1 condition." in the region.

## 8. Docs and records

- [ ] 8.1 Rewrite the `latest-at-spawn` paragraph of `.claude/rules/process-contract.md`'s Subprocesses section. State what the signature covers and leaves out, by design D1 to D6.
- [ ] 8.2 Add a paragraph to the Contract section of `docs/authoring-guide.md`. Say which version a newest-matching call takes, and which child changes hold its callers back. Say how "Call the newest version" moves them.
- [ ] 8.3 Add the subprocess section's Developer view to the Developer view row of `.claude/rules/ui-glossary.md`. Keep the file's antislop count at or below its base.
- [ ] 8.4 Add a `docs/browser-checks.md` entry for the subprocess section and the new check row, covering design D10, D11, D13, D14 and D15. Keep its antislop count at or below its base.
- [ ] 8.5 Move KEYFOLLOW-3 and KEYFOLLOW-12 from `docs/decisions.md` to `docs/decisions-archive.md` word for word. Put them under a new section "Closed by `contract-signature-covers-reads`", with a line naming this change.
- [ ] 8.6 Add a section "Open from contract-signature-covers-reads" to `docs/decisions.md` with two entries. First, the cross-process check and the `child` operands still read a hand-loaded child. They never read the bound version. Second, the studio reads each version list once per mount.

## 9. Browser check

- [ ] 9.1 On the production build, run the entry of task 8.4 on a seeded parent and child. Run `/impeccable critique` and `/impeccable audit` on the step page's call section and on the Checks tab in one context. Record the results in the PR description.

## 10. Verification

- [ ] 10.1 Run `bun run typecheck`, `bun run lint` and `bun run build` in the devcontainer. Verify each exits 0.
- [ ] 10.2 Run the full `bun test` suite with `DATABASE_URL` set, in the foreground, and verify 0 fail with no gate breach.
- [ ] 10.3 Run the prose, whitespace and machine-paths gates on the host over `origin/main..HEAD`, and verify each exits 0.
- [ ] 10.4 Run `OPENSPEC_TELEMETRY=0 openspec validate contract-signature-covers-reads --strict` on the host. Verify it reports the change valid.

## Workflow follow-up

- Verify, sync and archive the change. Push, open the PR, merge on green CI, then clean up the worktree and the pod.
