## 1. One shape check in `src/`

- [ ] 1.1 Move `packages/web/src/areas/studio/draft/load-guard.ts` to `src/schema/draft-shape.ts` with `git mv`. Rename `LoadGuardIssue` to `DraftShapeIssue`.
  Add `"./schema/draft-shape"` to the root `package.json` exports map, beside `./schema/canonical-json`.
- [ ] 1.2 Add the `strings` and `localized` row kinds of design.md decision 2 to `Shape`, and make a `"strings"` array entry check its elements.
  Fold the root `key` check into a `strings` row. Drop the path from each issue's `message`.
- [ ] 1.3 Add the rows for every string leaf and `LocalizedText` site of `processBody` outside a union and outside a plugin `config`.
  Update the `ponytail:` comment on `Shape`: number and boolean leaves and every leaf below a union stay unchecked.
- [ ] 1.4 Point `panels/draftJsonLogic.ts` and `packages/web/test/studio-load-guard.test.ts` at `workflow-engine/schema/draft-shape`.
  Update that test's expected messages to the path-free form.
- [ ] 1.5 Extend the schema walk in `studio-load-guard.test.ts` with string leaves and `localizedText` sites, compared with the table both ways.
  Extend `packages/web/test/zodContainerPaths.js` if the walk needs it.
- [ ] 1.6 Add check tests: an object among `contract.outcomes`, a number in `fields[0].key`, `label` as `{ "en": {} }`, a `null` string leaf.
  Add one test that an absent leaf passes, and one that a plugin `config` stays unread.
- [ ] 1.7 Update the `KNOWN_KEYS` mirror sentence in `CLAUDE.md` to the new path. Run `git grep -n load-guard` and re-point every hit outside `openspec/changes/archive/`.

## 2. The server refuses a malformed body

- [ ] 2.1 Call `checkDraftShape` from `checkEnvelope` in `src/engine/drafts.ts`, after the envelope and size checks, per design.md decision 3.
  Raise `RequestShapeError` with the message format that decision gives. Leave `checkJsonEnvelope` and `restoreSavePoint` as they are.
- [ ] 2.2 Update the module comment in `drafts.ts` that says the body stays unparsed.
- [ ] 2.3 Add `test/drafts.test.ts` cases: steps as an object, an object among the outcomes, more than ten issues, an unfinished body that saves.
  Assert the stored draft stays unchanged after each refusal.
- [ ] 2.4 Add a `test/http-studio.test.ts` case: a `PUT` whose `label.en` holds a number answers 400 with type `request-shape` and writes nothing.
- [ ] 2.5 Run the full suite. Fix every fixture that saves a body the check now refuses, by giving it the right shape.
  Leave each test's point as it was.

## 3. The repair screen

- [ ] 3.1 Add `screens/DraftRepairScreen.tsx` per design.md decision 5. Put each string in the studio catalog.
  Fix each finding of the design detector hook, which runs after every write.
- [ ] 3.2 Add the `malformed` load state to `EditScreen`. Its `load` checks the body before it sets `loaded`.
- [ ] 3.3 Wire Apply: `parseDraftText`, then `saveDraft` with the stored revision and layout, then the `loaded` state with the answer.
  Handle 409 with the conflict sentence and Reload, and 400 with the server's message.
- [ ] 3.4 Wire Discard draft through `DiscardDraftDialog` and `deleteDraft`. A confirmed discard opens the process list.
- [ ] 3.5 Add unit tests for the screen's logic. Cover the check on load and a failing Apply that sends nothing.
  Cover a passing Apply's save input and the 409 path.

## 4. Reload, save point restore and kept copy

- [ ] 4.1 Check the fetched body in `adoptDraft` (`panels/DraftToolbar.tsx`) before `replace`. Add the `onMalformedDraft(record, issues)` callback.
  `EditScreen` switches to the `malformed` state on it, per design.md decision 6.
- [ ] 4.2 Check the kept copy's body in `readRestorable`. Give `RestoreNotice` the refusal sentence of design.md decision 7, with only "Discard them".
- [ ] 4.3 Add unit tests: a reload of a malformed body leaves the store as it was and calls the callback.
  A malformed kept copy offers no restore control.

## 5. End-to-end and documentation

- [ ] 5.1 Add `e2e/draft-repair.e2e.ts`. Seed a draft with `"steps": {}` through SQL, since `saveDraft` now refuses it.
  Open it, read the issue list, repair the text, Apply, and reach the process surface.
- [ ] 5.2 Move LEAF-1 and LOAD-1 word for word from `docs/decisions.md` to `docs/decisions-archive.md`, with a closing note.
  Update the section's intro line and REFUSE-1's doubled-path sentence.
- [ ] 5.3 Add a `docs/browser-checks.md` entry for what the e2e flow does not cover.
  That is the layout at 320px and 375px, and the screen reader announcement.

## 6. Verification

- [ ] 6.1 Run `bun run typecheck`, `bun run build` and `bun run lint` in the devcontainer. Each exits 0.
- [ ] 6.2 Run the full suite with `DATABASE_URL` set through `scripts/test-gated.sh`. Read the verdict off named tests:
  `rtk test sh scripts/dev-exec.sh sh scripts/test-gated.sh bun test`
- [ ] 6.3 Run the prose and whitespace gates over the branch range on the host. Each reports no rise.
- [ ] 6.4 Run `openspec validate guard-draft-shape-on-every-load --strict` on the host with `OPENSPEC_TELEMETRY=0`.
- [ ] 6.5 Run the e2e suite. Then run the browser check against the worktree's pod on the production build.
  Run `/impeccable critique` and `/impeccable audit` on the repair screen.
- [ ] 6.6 At sync, place each ADDED `process-drafts` requirement where the removed one stood.
  Re-point the `studio-json-view` Purpose to `src/schema/draft-shape.ts`.
