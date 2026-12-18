## 1. One shape check in `src/`

- [x] 1.1 Move `packages/web/src/areas/studio/draft/load-guard.ts` to `src/schema/draft-shape.ts` with `git mv`. Rename `LoadGuardIssue` to `DraftShapeIssue`.
  Add `"./schema/draft-shape"` to the root `package.json` exports map, beside `./schema/canonical-json`.
- [x] 1.2 Add the `strings` and `localized` row kinds of design.md decision 2 to `Shape`, and make a `"strings"` array entry check its elements.
  Fold the root `key` check into a `strings` row. Drop the path from each issue's `message`.
  The unknown top-level key's message reads `is not a top-level field of a process body`.
- [x] 1.3 Add the rows for every string leaf and `LocalizedText` site of `processBody`, per design.md decision 2.
  Read a union of objects as the merge of its members, which adds the `view.fields[]` rows that decision names.
  Read no record but `localizedText`. Update the `ponytail:` comment on `Shape` to the ceiling that decision states.
- [x] 1.4 Point `panels/draftJsonLogic.ts` and `packages/web/test/studio-load-guard.test.ts` at `workflow-engine/schema/draft-shape`.
  Update that test's expected messages to the path-free form.
  Make `parseDraftText` return `{ draft }` or `{ error, issues }`, per design.md decision 2. `JsonView` keeps reading `error`.
- [x] 1.5 Extend the schema walk in `studio-load-guard.test.ts` with string leaves and `localizedText` sites, compared with the table both ways.
  Teach `packages/web/test/zodContainerPaths.ts` the object-union merge. Flip the assertion that `view.fields[].validation` is no container.
- [x] 1.6 Add check tests: an object among `contract.outcomes`, a number in `fields[0].key`, `label` as `{ "en": {} }`, a `null` string leaf.
  Add one test that an absent leaf passes, and one that a plugin `config` stays unread.
  Add tests for a note's `text` as `{ "en": {} }` and for an undeclared top-level key.
  Add `parseDraftText` tests: steps as an object print `workflow.steps: must be an array if present` once, with one issue.
- [x] 1.7 Update the `KNOWN_KEYS` mirror sentence in `CLAUDE.md` to the new path. Run `git grep -n load-guard` and re-point every hit outside `openspec/changes/archive/`.

## 2. The server refuses a malformed body

- [x] 2.1 Call `checkDraftShape` from `checkEnvelope` in `src/engine/drafts.ts`, after the envelope and size checks, per design.md decision 3.
  Raise `RequestShapeError` with the message format that decision gives. Leave `checkJsonEnvelope` and `restoreSavePoint` as they are.
- [x] 2.2 Update the comments that say the body stays unparsed. They are the module comment and `checkBaseVersionResolves`' comment in `drafts.ts`.
  The header of `test/drafts.test.ts` says so too.
- [x] 2.3 Add `test/drafts.test.ts` cases: steps as an object, an object among the outcomes, more than ten issues, an unfinished body that saves.
  Assert the stored draft stays unchanged after each refusal.
- [x] 2.4 Add a `test/http-studio.test.ts` case: a `PUT` whose `label.en` holds a number answers 400 with type `request-shape` and writes nothing.
- [x] 2.5 Run the full suite. Fix every fixture that saves a body the check now refuses, by giving it the right shape.
  Leave each test's point as it was. Where the point is a malformed stored body, seed the row with `INSERT INTO drafts`.
  The two `listDrafts` tests on a malformed name are such tests. `test/process-access.test.ts` holds the precedent.

## 3. The repair screen

- [x] 3.1 Add `screens/DraftRepairScreen.tsx` and `screens/draftRepairLogic.ts` per design.md decision 5.
  Put each string in `packages/web/src/i18n/catalogs/studio.ts`.
  Fix each finding of the design detector hook, which runs after every write.
- [x] 3.2 Add the `malformed` load state to `EditScreen`. Its `load` checks the body before it sets `loaded`.
- [x] 3.3 Wire Apply: `parseDraftText`, then `saveDraft` with the stored revision and layout, then the `loaded` state with the answer.
  Merge the answer over the record, per design.md decision 5. Handle each answer that decision lists, the empty text included.
- [x] 3.4 Wire Discard draft through `DiscardDraftDialog` and `deleteDraft`. Use the safe process label of design.md decision 5.
  A confirmed discard calls `clearStash`, then opens the process list. Every close returns the focus to Discard draft.
- [x] 3.5 Add unit tests for the screen's logic. Cover the check on load and a failing Apply that sends nothing.
  Cover a passing Apply's save input, the 409 path and an empty text.
  Cover a declined discard that sends no request, and a confirmed one that clears the kept copy.

## 4. Reload, save point restore and kept copy

- [x] 4.1 Check the fetched body in `adoptDraft` (`panels/DraftToolbar.tsx`) before `replace`, per design.md decision 6.
  On a failing body, call `drop()`, then the new `onMalformedDraft(record, issues)`, and return `false`.
  Make `reload` and the save point restore stop on `false`. `EditScreen` switches to the `malformed` state.
  Its handler merges the permission flags of the last loaded state over the record, per design.md decision 5.
- [x] 4.2 Check the kept copy's body in `readRestorable` (`draft/draftStash.ts`). Its answer gains the `malformed` flag.
  Give `RestoreNotice` the sentence of design.md decision 7, with only "Discard them".
  Update `studio-draftStash.test.ts` and `studio-stash-wiring.test.ts`.
- [x] 4.3 Add unit tests: a reload of a malformed body leaves the store as it was and calls the callback.
  A malformed reload over dirty work writes no kept copy. A malformed save point restore keeps the permission flags.
  A malformed kept copy offers no restore control.

## 5. End-to-end and documentation

- [ ] 5.1 Add `e2e/draft-repair.e2e.ts`. In `scripts/e2e.ts::addSuiteFixtures`, insert a draft with `"steps": {}` through `sql`.
  Add its Developer-list row through `appendCreatorAsDeveloper`, and export the new process id through `e2e/fixtures.ts`.
  Open it, read the issue list, repair the text, Apply, and reach the process surface.
- [ ] 5.2 Move LEAF-1 and LOAD-1 word for word from `docs/decisions.md` to `docs/decisions-archive.md`, with a closing note.
  Update the section's intro line and REFUSE-1's doubled-path sentence.
- [ ] 5.3 Add a `docs/browser-checks.md` entry for what the e2e flow does not cover.
  That is the layout at 320px and 375px, and the screen reader announcement.
- [ ] 5.4 Add `src/schema/draft-shape.ts` to the drafts entry of `docs/current-state.md`.

## 6. Verification

- [ ] 6.1 Run `bun run typecheck`, `bun run build` and `bun run lint` in the devcontainer. Each exits 0.
- [ ] 6.2 Run the full suite with `DATABASE_URL` set through `scripts/test-gated.sh`. Read the verdict off named tests:
  `rtk test sh scripts/dev-exec.sh sh scripts/test-gated.sh bun test`
- [ ] 6.3 Run the prose and whitespace gates over the branch range on the host. Each reports no rise.
- [ ] 6.4 Run `openspec validate guard-draft-shape-on-every-load --strict` on the host with `OPENSPEC_TELEMETRY=0`.
  The one accepted warning is the inherited length of the save conflict requirement.
- [ ] 6.5 Run the e2e suite. Then run the browser check against the worktree's pod on the production build.
  Run `/impeccable critique` and `/impeccable audit` on the repair screen.
- [ ] 6.6 At sync, place each ADDED `process-drafts` requirement where the removed one stood.
  Re-point the `studio-json-view` Purpose to `src/schema/draft-shape.ts`.
