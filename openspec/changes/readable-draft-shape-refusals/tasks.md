## 1. Kind and segments on each shape issue

- [ ] 1.1 Add `segments` and `kind` to `DraftShapeIssue` in `src/schema/draft-shape.ts`, per design.md decision 1.
  Set both at every push site. Keep `path` and `message` as they are.
- [ ] 1.2 Update the expectations in `packages/web/test/studio-load-guard.test.ts` to the new fields.
- [ ] 1.3 Add tests for the two `process-drafts` scenarios: kind and segments of a nested container, and a localized key holding a dot.
- [ ] 1.4 Confirm that `test/drafts.test.ts` still passes unchanged. The server's message reads `path` and `message` alone.

## 2. Studio logic: words and places

- [ ] 2.1 In `panels/draftJsonLogic.ts`, add `DraftTextIssue` per design.md decision 1, with the `json` and `empty` kinds.
  Make `parseDraftText` return them. Keep the line `const parsed = parseDraftText(text);` in `JsonView.tsx` intact.
- [ ] 2.2 Read a line and a column from the parser's text when it names them. Store the offset on the `json` issue.
  Test it with the texts of at least two browser engines.
- [ ] 2.3 Add `panels/draftIssues.ts`, which maps each kind to its sentence of design.md decision 2.
  Put the `draftIssue.*` keys in `packages/web/src/i18n/catalogs/studio.ts`. Test every kind.
- [ ] 2.4 Add `draft/locateInJsonText.ts` per design.md decision 3. Test a key, an array index and a localized key holding a dot.
  Also test a path in edited text, a path that is gone, and text that does not parse.
- [ ] 2.5 Move `planApply`'s empty-text issue to the `empty` kind in `screens/draftRepairLogic.ts`.

## 3. Shared list and input, and the JSON surface

- [ ] 3.1 Add `panels/shared/DraftShapeIssueList.tsx` per design.md decision 4. It takes issues, a stale flag and a locate callback.
- [ ] 3.2 Add `panels/shared/DraftTextInput.tsx` per design.md decision 4: a labelled textarea that forwards a ref and keeps the caller's id.
- [ ] 3.3 Rebuild `panels/JsonView.tsx` on both, per design.md decisions 4 and 5. Pass `id={JSON_SURFACE_INPUT_ID}` as written.
  Keep the issues of the last refusal and the text they came from. The stale flag is the text differing from it.
- [ ] 3.4 Add markup tests for the list. Cover no issues, the count head, the stale line, and rows with and without a path.
  Keep `studio-jsonView-note.test.tsx` green: with no issue, no `<p>` stands before the input.
- [ ] 3.5 Add a test that a path press calls the locate callback with that issue's segments.

## 4. The repair screen

- [ ] 4.1 Rebuild the repair screen's list and input in `screens/DraftRepairScreen.tsx` on the shared components.
  Move its count sentence into the list's head. Keep the banner, the heading, the controls and their focus rules.
- [ ] 4.2 Update `studio-draftRepairScreen.test.tsx` and `studio-draftRepairLogic.test.ts` to the new markup and the `empty` kind.
- [ ] 4.3 Update `e2e/draft-repair.e2e.ts` to the author's words and the list's new name.

## 5. End-to-end and documentation

- [ ] 5.1 Add `e2e/json-surface-refusal.e2e.ts`. At 375 by 667, apply `"steps": {}` and see the count and first row without scrolling.
  Press the path, then read the selection. Type once and read the stale line.
  Apply a fixed text. The list then goes.
- [ ] 5.2 Move REFUSE-1, REPAIR-1, REPAIR-2 and REPAIR-3 word for word from `docs/decisions.md` to `docs/decisions-archive.md`, with a closing note.
  Update both section intros.
- [ ] 5.3 Update the repair screen entry in `docs/browser-checks.md`, and add what the new flow leaves to a person: a screen reader's announcement.

## 6. Verification

- [ ] 6.1 Run `bun run typecheck`, `bun run build` and `bun run lint` in the devcontainer. Each exits 0.
- [ ] 6.2 Run the full suite with `DATABASE_URL` set through `scripts/test-gated.sh`. Read the verdict off named tests:
  `rtk test sh scripts/dev-exec.sh sh scripts/test-gated.sh bun test`
- [ ] 6.3 Run the prose and whitespace gates over the branch range on the host. Each reports no rise.
- [ ] 6.4 Run `openspec validate readable-draft-shape-refusals --strict` on the host with `OPENSPEC_TELEMETRY=0`.
- [ ] 6.5 Run the e2e suite. Then run the browser check against the worktree's pod on the production build.
  Run `/impeccable critique` and `/impeccable audit` on the JSON surface and the repair screen.
