## 1. Kind and segments on each shape issue

- [ ] 1.1 Add `segments` and `kind` to `DraftShapeIssue` in `src/schema/draft-shape.ts`, per design.md decision 1.
  Set both at every push site. Keep `path` and `message` as they are.
  Give the two web literals, in `draftJsonLogic.ts` and `draftRepairLogic.ts`, `segments: []` and `kind: "root"` until task 2.1 retypes them.
- [ ] 1.2 Update the expectations in `packages/web/test/studio-load-guard.test.ts` to the new fields.
  Also add `segments` and `kind` to the fixture in `studio-draftRepairScreen.test.tsx`.
- [ ] 1.3 Add tests for the two `process-drafts` scenarios: kind and segments of a nested container, and a localized key holding a dot.
- [ ] 1.4 Add an exact assertion to `test/drafts.test.ts` for a body whose `workflow.steps` is an object.
  The message reads `draft body has a malformed shape: workflow.steps must be an array if present`.

## 2. Studio logic: words and places

- [ ] 2.1 Retype the parse result per design.md decision 1. Do all of it in this one task, so the tree stays green:
  - In `panels/draftJsonLogic.ts`, add `DraftTextIssue` with the `json` and `empty` kinds. Make `parseDraftText` return them.
  - `ParsedDraft` becomes `{ draft } | { issues: DraftTextIssue[] }`, and the `error` string goes. Make `planApply` test `"issues" in parsed`.
  - Retype `ApplyPlan`, `ApplyResult` and the repair screen's `issues` state to `DraftTextIssue[]`.
  - In `JsonView.tsx`, test `"issues" in parsed` as a stopgap. Set the refusal text from `parsed.issues.map((i) => i.message).join("; ")`.
  - Keep the line `const parsed = parseDraftText(text);` in `JsonView.tsx` intact.
  - In `studio-jsonView-unapplied.test.ts`, replace the `if ("error" in parsed)` pattern with `if ("issues" in parsed)`.
- [ ] 2.2 Read the offset from the parser's text: `at position N` first, then `line N column M`. Store it on the `json` issue.
  Test the V8, Firefox and JSC texts as fixtures, including one with no position.
- [ ] 2.3 Add `panels/draftIssues.ts`, which maps each kind to its sentence of design.md decision 2.
  Put the `draftIssue.*` keys in `packages/web/src/i18n/catalogs/studio.ts`. Test every kind.
  Add `draftIssue.jsonAt`, `draftIssue.countOne`, `draftIssue.countMany` and `jsonView.issuesLabel` per design.md decision 4.
  Move `issueCountSentence` into `panels/draftIssues.ts` and drop the two `draftRepair.count*` keys.
- [ ] 2.4 Add `draft/locateInJsonText.ts` per design.md decision 3. Test a key, an array index and a localized key holding a dot.
  Also test a path in edited text, a path that is gone, and text that does not parse.
  Test two equal keys in one object: the selection takes the last.
- [ ] 2.5 Move `planApply`'s empty-text issue to the `empty` kind in `screens/draftRepairLogic.ts`.

## 3. Shared list and input, and the JSON surface

- [ ] 3.1 Add `panels/shared/DraftShapeIssueList.tsx` per design.md decision 4.
  It takes issues, a `label`, a stale flag, a `refusal` number and a locate callback that takes the issue.
  In `panels/shared/IssueList.tsx`, move `item` into its own exported `stylex.create` block, `calloutRow`, which `IssueList.tsx` reads too.
  Use `calloutRow` for the rows.
- [ ] 3.2 Add `panels/shared/DraftTextInput.tsx` per design.md decision 4: a labelled textarea that forwards a ref and keeps the caller's id.
  Set the 12-row `minHeight` floor and the cap of design.md decision 4.
- [ ] 3.3 Rebuild `panels/JsonView.tsx` on both, per design.md decisions 4 and 5. Pass `id={JSON_SURFACE_INPUT_ID}` as written.
  Pass `jsonView.issuesLabel` as the list's label.
  Keep the issues of the last refusal and the text they came from. The stale flag is the text differing from it.
  Style the three files with StyleX from `form-ui/tokens.stylex` only, with no stylesheet class.
- [ ] 3.4 In `JsonView.tsx`, keep `const unapplied = text !== seed;`, the `onUnappliedChange` effect, and a refusal branch before `setSeed(text);`.
  After a refusal whose list head stands above the viewport, call `scrollIntoView({ block: "nearest" })` on the list.
- [ ] 3.5 Add markup tests for the list. Cover no issues, the count head, the stale line, and rows with and without a path.
  Cover a `json` row with an offset: its button reads `line {line}, column {column}`.
  Keep `studio-jsonView-note.test.tsx` green: with no issue, no `<p>` stands before the input.
- [ ] 3.6 Test the list's live region. At `refusal` 0 the count stands in a plain `<p>`. Above 0 it stands in `[role=alert]`.
  The stale line stands outside `[role=alert]`.
- [ ] 3.7 Add a test that a path press calls the locate callback with that issue. Cover a `json` issue's line and column button too.

## 4. The repair screen

- [ ] 4.1 Rebuild the repair screen's list and input in `screens/DraftRepairScreen.tsx` on the shared components.
  Move its count sentence into the list's head. Keep the banner, the heading, the controls and their focus rules.
  Pass `draftRepair.issuesLabel` as the list's label. The `refusal` number starts at 0 on open.
- [ ] 4.2 On the repair screen, the stale flag is the text differing from the text the shown issues came from.
  That text is the stored body's text on open, then the last refused text.
  A path press calls `locateInJsonText` on the current text.
- [ ] 4.3 Update `studio-draftRepairScreen.test.tsx` and `studio-draftRepairLogic.test.ts` to the new markup and the `empty` kind.
  Keep the "announces no count yet" case, reworded to "no alert holds the count".
  Move the `issueCountSentence` test to the new keys: "1 issue to fix" and "3 issues to fix".
- [ ] 4.4 Update `e2e/draft-repair.e2e.ts` to the author's words.
  Press `workflow.steps` and assert the selection covers `"steps"`.

## 5. End-to-end and documentation

- [ ] 5.1 Add `e2e/json-surface-refusal.e2e.ts` at 375 by 667. Open the long "E2E writes" draft and type `"steps": {}`.
  Assert the draft text holds more than 100 lines first, or type filler.
  Press Apply with `click()`, which scrolls Apply into view. Assert `toBeInViewport()` on the count and on the first row.
  Assert `aria-invalid` "true" on the input, and `aria-describedby` equal to the list's id.
- [ ] 5.2 In the same flow, assert `expect(apply).toBeFocused()`. Tag the alert node through `page.evaluate`, press Apply again, and assert the tag is gone.
  Press a path deep in the long draft, read the selection, and assert the input's `scrollTop` > 0.
  Replace the text with `{}` and assert the input stands at least 12 lines tall.
- [ ] 5.3 In the same flow, type once and read the stale line. Apply a fixed text. The list then goes.
- [ ] 5.4 Move REFUSE-1, REPAIR-1, REPAIR-2 and REPAIR-3 word for word from `docs/decisions.md` to `docs/decisions-archive.md`, with a closing note.
  Delete the section "Open from harden-studio-json-surface" once REFUSE-1 moves.
  Update the intro of the guard-draft-shape-on-every-load section.
- [ ] 5.5 Update the repair screen entry in `docs/browser-checks.md`, and add what the new flow leaves to a person: a screen reader's announcement.
  Replace the line "it reads how many issues remain" with "it reads how many issues there are to fix".
- [ ] 5.6 Extend the JSON surface row of `.claude/rules/ui-glossary.md` by one sentence.
  It reads: "A refused Apply lists its issues above the input, each path a button to its place."

## 6. Verification

- [ ] 6.1 Run `bun run typecheck`, `bun run build` and `bun run lint` in the devcontainer. Each exits 0.
- [ ] 6.2 Run the full suite with `DATABASE_URL` set through `scripts/test-gated.sh`. Read the verdict off named tests:
  `rtk test sh scripts/dev-exec.sh sh scripts/test-gated.sh bun test`
- [ ] 6.3 Run the prose and whitespace gates over the branch range on the host. Each reports no rise.
- [ ] 6.4 Run `openspec validate readable-draft-shape-refusals --strict` on the host with `OPENSPEC_TELEMETRY=0`.
- [ ] 6.5 Run the e2e suite. Then run the browser check against the worktree's pod on the production build.
  Run `/impeccable critique` and `/impeccable audit` on the JSON surface and the repair screen.
