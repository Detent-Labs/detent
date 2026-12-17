# Tasks

Paths under `studio/` sit in `packages/web/src/areas/studio/`. Tests sit in `packages/web/test/`. Every
decision named D1 to D17 lives in `design.md`. Each group ends green: typecheck, build and the full suite.

## 1. Setup

- [ ] 1.1 Copy the main checkout's impeccable skill folder and `.claude/settings.local.json` into this worktree.
- [ ] 1.2 Run `/impeccable hooks on` here. Probe it with `impeccable hook < /dev/null` and read a clean exit.

## 2. Name sentences name the base language, and the banner reads the place (studio-checks-rail, studio-process-tabs)

- [ ] 2.1 In `packages/web/src/i18n/catalogs/studio.ts`, set the two D13 texts for `issues.processNeedsName` and `checks.step.name`.
- [ ] 2.2 In `studio/draft/checkSentence.ts::settle`, add the `language` slot of D13. Import `languageName` from `screens/draftToolbarState.ts`.
- [ ] 2.3 In `studio-checkSentence.test.ts`, pin the two new texts at `:252` and in the process-name tests near `:675` and `:736`.
- [ ] 2.4 In the same file, add a test: a `de` base reads "German" in both sentences. Add one: no `baseLocale` reads "English".
- [ ] 2.5 In `studio/draft/issues.ts`, replace `plain?: true` on `EditorIssue` with `placed?: true`, as D6 states.
- [ ] 2.6 In `studio/draft/validation.ts::runValidation`, set `placed` from `checkPlace` where it sets `sentence`.
- [ ] 2.7 A place of `"json"` or `undefined` leaves `placed` unset. Check this with the tests in 2.10.
- [ ] 2.8 In `runValidation`, stop writing `issues.processNeedsName` into the name gap's `message`. Remove `isProcessNameGap` from `studio/draft/startGaps.ts`.
- [ ] 2.9 In `studio/draft/startGaps.ts::showsStructuralBanner`, read `source === "zod"` and no `placed`. Rewrite its doc comment.
- [ ] 2.10 In `studio-startGaps.test.ts`, replace every `plain` assertion with `placed`. The name gap's message is the raw Zod text.
- [ ] 2.11 Rewrite the test "brings the banner back with the step Add step mints". The unnamed task step keeps the banner away.
- [ ] 2.12 Add a test with two fields sharing one id: that Zod issue has no place, and the banner stands.
- [ ] 2.13 Add a test: a step named under `de` alone, on an `en` base, raises no banner.
- [ ] 2.14 In `docs/browser-checks.md` "The structurally-invalid banner's color" (`:4341`), open a draft with two fields sharing one id.
- [ ] 2.15 In the same file's fresh-draft walk (`:6826`), step 4 adds a named task step. The banner stays away.
- [ ] 2.16 In `docs/decisions.md`, close START-3. Move it word for word to `docs/decisions-archive.md`.
- [ ] 2.17 Put it under a new section "Closed by `studio-first-steps-stay-calm`", with one closing line naming D13.
- [ ] 2.18 Add one line to CHECKS-20 and to FIELDS-3: a placed check no longer raises the banner.

## 3. The header bar's sentences under the name (studio-canvas, studio-checks-rail)

- [ ] 3.1 Give `studio/panels/shared/LocalizedTextInput.tsx` two optional props, `ariaInvalid` and `ariaDescribedBy`. Each passes to the input.
- [ ] 3.2 Add `PROCESS_HEADER_NAME_CHECK_ID = "process-header-name-check"` beside `PROCESS_HEADER_NAME_ID` in `studio/draft/process-tabs.ts`.
- [ ] 3.3 In `studio/panels/ProcessHeaderBar.tsx`, remove `<IssueList entityId="process" />` from the leading row.
- [ ] 3.4 Under the bar's first row, draw the D11 block: the name gap's list, then the other process issues' list.
- [ ] 3.5 The name gap is the process issue at `loc` `label`. Its list takes `anchorId={PROCESS_HEADER_NAME_CHECK_ID}`.
- [ ] 3.6 The block starts at the name's left edge, inside the bar, above its bottom rule. Use a grid column for the back control.
- [ ] 3.7 Add the new styles after `warning` in the file's `stylex.create`. The test `studio-processSurface.test.ts` slices to `warning`.
- [ ] 3.8 While the name gap stands, pass `ariaInvalid` and `ariaDescribedBy={PROCESS_HEADER_NAME_CHECK_ID}` to the name input.
- [ ] 3.9 Add `studio-processHeaderBar-issues.test.tsx`. Render the bar for an unnamed draft holding one named end step.
- [ ] 3.10 In that test, assert the name sentence follows the leading row and the input's `aria-invalid` and `aria-describedby`.
- [ ] 3.11 In the same file, assert a named draft's input has neither attribute. Assert a key issue prints in the second list.
- [ ] 3.12 In `docs/browser-checks.md` fresh-draft step 2 (`:6840`), the sentence stands under the name, inside the bar.
- [ ] 3.13 In the same step, add: at 1024 px the bar's controls keep the first row.
- [ ] 3.14 Close START-1 in `docs/decisions.md`. Move it word for word to the archive section from 2.17, with a closing line naming D12.

## 4. Publish's three looks (studio-publish)

- [ ] 4.1 Add `blockingRowCount(issues)` to `studio/draft/checksRail.ts`. It counts issues whose `issueSeverity` reads `"blocker"`.
- [ ] 4.2 Test it in `studio-checksRail.test.ts`: two blockers and one `view` issue count 2.
- [ ] 4.3 Rewrite `studio/screens/draftToolbarState.ts::publishAvailability` to return the D10 `PublishGate`. Its second argument is `blockingRows`.
- [ ] 4.4 Add `draftToolbar.publishBlockedOne` and `draftToolbar.publishBlockedMany` with the D9 texts. Remove `draftToolbar.publishBlockedReason`.
- [ ] 4.5 Rewrite the `publishAvailability` tests in `studio-draftToolbarState.test.ts` (`:291-343`) for the four gate values.
- [ ] 4.6 Add a test: no permission and no step answers `denied`. Add one: zero blocking rows answers `ready`.
- [ ] 4.7 In `studio/panels/DraftToolbar.tsx`, give `useDraftToolbarActions` the option `publishGate`.
- [ ] 4.8 Make `publish()` return `"conflict" | "checks" | undefined`. A conflict answers first, as today.
- [ ] 4.9 A gate whose `look` reads `opensChecks` answers `"checks"` and opens no dialog. A `denied` gate opens no dialog.
- [ ] 4.10 In `studio/screens/EditScreen.tsx`, compute the gate once with `blockingRowCount(validation.issues)` and `validation.noStepYet`.
- [ ] 4.11 Pass the gate to the hook and to `ProcessHeaderBar`. Remove the bar's own `blocked` computation.
- [ ] 4.12 Give `ProcessHeaderBar` the prop `onOpenChecks`. Wire it in `EditScreen.tsx` to `goToTab("checks")` and `setPendingFocus({ tab: "checks" })`.
- [ ] 4.13 In `PublishNavControl`, take `btn btn-primary` for `ready` and `btn btn-secondary` for every other look.
- [ ] 4.14 Set `aria-disabled` for `denied` alone. On `"checks"`, call `onOpenChecks`. Keep the Reload focus on `"conflict"`.
- [ ] 4.15 In `PublishReasonLine`, take the refusal tone for the two blocked keys. Fill `{count}` from the gate.
- [ ] 4.16 Rewrite the regex in `studio-autosave-wiring.test.ts:170` to the new `onPublish` body.
- [ ] 4.17 Keep that regex checking the Reload focus on `"conflict"`, and add a check for the `onOpenChecks` call.
- [ ] 4.18 In `studio-processHeaderBar-publishGate.test.tsx`, a stepless draft renders `btn-secondary` with no `aria-disabled`.
- [ ] 4.19 In the same file, activating that control calls `onOpenChecks`, sends no request and opens no dialog.
- [ ] 4.20 In the same file, a blocked draft renders `btn-secondary` and the reason "1 check blocks publishing".
- [ ] 4.21 In the same file, a press there calls `onOpenChecks`. Two blocking rows read "2 checks block publishing".
- [ ] 4.22 In the same file, a permission-denied draft renders `btn-secondary` with `aria-disabled="true"`. A ready draft renders `btn-primary`.
- [ ] 4.23 Rewrite the dialog test at `:410`: the dialog's blocked warning stands when the gate read `ready` at the press.
- [ ] 4.24 In `docs/browser-checks.md` "The header bar's two rows" step 9 (`:3287`), a press on the blocked Publish opens Checks.
- [ ] 4.25 In "Publish's pre-click reason" (`:4308`), Publish draws outlined at full strength, and a click opens the Checks tab.
- [ ] 4.26 In the fresh-draft walk (`:6836`), Publish draws outlined, and a press opens the Checks tab.
- [ ] 4.27 Add a walk "Publish's three looks (`studio-first-steps-stay-calm`)": fresh, blocked, ready and permission-denied at 1440 px.
- [ ] 4.28 In that walk, read each state's computed opacity and fill. Only the ready state takes the accent fill.
- [ ] 4.29 In `docs/authoring-guide.md` (`:1059`), say that Publish opens Checks until the draft holds a step. Say the same for a blocking check.
- [ ] 4.30 In `docs/decisions.md`, narrow START-2 to the permission case. Close CHECKS-11 and move it word for word to the archive section.

## 5. The pending step and the steps rail's foot (studio-step-page)

- [ ] 5.1 Add `studio/draft/pendingStep.ts` with the D1 type `PendingStep`, `PendingReturn`, `pendingName` and `pendingLabelKey`.
- [ ] 5.2 Add `newNamedStep` of D4 to `studio/draft/createStep.ts`. It derives the key through `nextStepKey`, deduped.
- [ ] 5.3 Add `pendingStep.task` "New step", `pendingStep.subprocess` "New call to another process" and `pendingStep.end` "New end" to the catalog.
- [ ] 5.4 Add `pendingStep.hint` "Enter adds the step · Esc cancels" to the catalog.
- [ ] 5.5 Add `studio-pendingStep.test.ts`. Test `pendingName` on "  Review ", on "" and on spaces alone.
- [ ] 5.6 In the same file, test that `pendingLabelKey` answers one key per kind.
- [ ] 5.7 In `studio-createStep.test.ts`, test `newNamedStep`: label under the content locale, key `review`, and `review-2` beside a `review`.
- [ ] 5.8 In `studio/screens/EditScreen.tsx`, hold one `PendingStep` value in state, as D15 states.
- [ ] 5.9 Make `onAddStep` set a `rail` pending step. It writes nothing to the draft.
- [ ] 5.10 Add the rail commit: `newNamedStep`, then `appendStep`, `onSelectStep` and the focus of D2.
- [ ] 5.11 That focus is `setPendingFocus({ tab: "steps", elementId: STEPS_RAIL_CURRENT_ID })`. A blur commit moves no focus (D3).
- [ ] 5.12 In `studio/panels/StepsRail.tsx`, draw the foot's input while a `rail` pending step stands. Its label reads `pendingLabelKey`.
- [ ] 5.13 Give the input the hint by `aria-describedby`. Enter commits, Esc cancels and refocuses the pressed control, blur follows D3.
- [ ] 5.14 Give the three add controls stable ids in `studio/panels/stepRailRow.ts`, so Esc can return focus to each.
- [ ] 5.15 In `studio-stepsRail.test.tsx` (`:338-353`), render a `rail` pending step. Assert one input labelled "New step", with its hint.
- [ ] 5.16 In the same file, assert the end control's pending input reads "New end". The three controls keep their ids.
- [ ] 5.17 In `studio-processSurface.test.ts` (`:295-300`), rewrite the test for `onAddStep`: it sets the pending step alone.
- [ ] 5.18 Add a test there: the rail commit selects the step and asks for focus on `STEPS_RAIL_CURRENT_ID`.
- [ ] 5.19 In `docs/browser-checks.md`, the walks that add a step in the steps rail type a name first: `:4730`, `:7062` and `:7201`.
- [ ] 5.20 Add `pending step` to `.claude/rules/ui-glossary.md`'s tab table: a step waiting for its name, in the foot or as a dashed node.

## 6. The pending step on the Map tab (studio-canvas)

- [ ] 6.1 Add `studio/canvas/PendingStepNode.tsx`: a dashed node at the pending point, the node's size, with the input in a `<foreignObject>`.
- [ ] 6.2 Its host carries `panzoom-exclude`. Its input reads `pendingLabelKey`, and its hint stands as a visually hidden description.
- [ ] 6.3 Its dashed border reads the dashed-border rule of `DESIGN.md`. Every color reads a role.
- [ ] 6.4 Give the canvas bar's step button and caret stable ids in `studio/canvas/CanvasBar.tsx`, for the D2 return focus.
- [ ] 6.5 Make `onCanvasBarAddStep` and `onCanvasBarDrop` in `EditScreen.tsx` set a `bar` pending step. They write nothing.
- [ ] 6.6 A drop over a path keeps that path in `split` and keeps its drop-target mark while the pending step stands.
- [ ] 6.7 Add the bar commit in `EditScreen.tsx`: today's code after `newStep`, with `newNamedStep` in its place.
- [ ] 6.8 That code covers `appendStep` or `insertOnPath`, the layout write and `onSelectStep`. It re-reads the split path by id.
- [ ] 6.9 Pass the Map pending step to `CanvasView` with three props: `pendingStep`, `onPendingStep` and `onPendingDone`.
- [ ] 6.10 In `CanvasView.tsx`, draw `PendingStepNode` for a `bar`, `connect` or `menu` pending step.
- [ ] 6.11 Make the connect drop's `"connect-to-point"` branch set a `connect` pending step through `onPendingStep`. It writes nothing.
- [ ] 6.12 Make `onWayOutPicked`'s new-step branch set a `menu` pending step at `menuNewStepSpot`. It writes nothing.
- [ ] 6.13 Make `addWayOut`'s point branch take the named step from `newNamedStep` in place of minting one.
- [ ] 6.14 Commit `connect` and `menu` in `CanvasView.tsx` through `addWayOut`. The `menu` commit sets `pendingPath`, as today.
- [ ] 6.15 Each commit re-reads its source step by id. A source the draft no longer holds writes nothing.
- [ ] 6.16 After an Enter commit from `bar` or `connect`, move focus and the roving stop to the new node (D14).
- [ ] 6.17 Esc moves focus to the D2 table's target: the pressed control, the caret, the canvas `<svg>` or the source step.
- [ ] 6.18 Rewrite the comment in `CanvasView.tsx::onCanvasKeyDown`: the canvas draws a text input while a pending step stands.
- [ ] 6.19 In `studio-canvas-node-a11y.test.tsx`, keep the test at `:343` as it is.
- [ ] 6.20 Add a test there: a canvas drawn with one pending step holds one text input, labelled "New step".
- [ ] 6.21 In `studio-canvasBar.test.tsx`, assert the step button's and the caret's ids.
- [ ] 6.22 In `studio-processSurface.test.ts`, test that `onCanvasBarAddStep` and `onCanvasBarDrop` set a pending step and call no `appendStep`.
- [ ] 6.23 Keep the test at `:502-508` green: no code in `CanvasView.tsx` reads `renaming` or `inlineRename`.
- [ ] 6.24 In `e2e/canvas-keyboard.e2e.ts:135-166`, after Enter on "A new step", expect a focused textbox named "New step".
- [ ] 6.25 In that flow, type "Approve" and press Enter. Then expect one more node, one more edge and a focused edge.
- [ ] 6.26 In `docs/browser-checks.md`, rewrite "Studio: path creation names" (`:2637-2644`) for a named new step: "Submit → Approve".
- [ ] 6.27 In the same file, the canvas bar walk (`:376-385`) and the drop-on-path walk (`:1858`) name each pending step first.
- [ ] 6.28 The walks at `:4271` and `:5240` name the step from the canvas bar. The e2e note at `:3511` names the typed name.
- [ ] 6.29 Add a walk "Studio: a new step takes its name first (`studio-first-steps-stay-calm`)" for the dashed pending node.
- [ ] 6.30 That walk covers the Map tab and the Steps tab at 1440 and 1024 px. It runs in both schemes.
- [ ] 6.31 It also covers Esc's return focus, and the focus on the new node after Enter.
- [ ] 6.32 In `docs/authoring-guide.md` (`:1104-1109`), a drop on empty space and "A new step" each ask the name first.

## 7. Verification

- [ ] 7.1 Run `bun run typecheck` in the devcontainer. Expect exit code 0.
- [ ] 7.2 Run `bun run build` in the devcontainer. Expect exit code 0.
- [ ] 7.3 Run the full `bun test` with `DATABASE_URL` set: `rtk test sh scripts/dev-exec.sh sh scripts/test-gated.sh bun test`.
- [ ] 7.4 Read the pass, skip and fail counts off that run. Name any failing test.
- [ ] 7.5 Run `bun run lint` in the devcontainer. Expect exit code 0.
- [ ] 7.6 Run `bun run e2e` in the devcontainer, with no dev server and no `dev-up` running beside it. Expect every flow to pass.
- [ ] 7.7 Re-point the `docs/decisions.md` citations this change moved, after you merge main in.
- [ ] 7.8 Run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/prose.sh` on the host. Read its exit code.
- [ ] 7.9 Run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/whitespace.sh` on the host. Read its exit code.
- [ ] 7.10 On the production bundle at 1440 and 1024 px, walk the Steps tab: add, name, Esc and blur.
- [ ] 7.11 At both widths, walk the Map tab: each of the five gestures, Enter and Esc.
- [ ] 7.12 At both widths, walk the header bar. Use an unnamed draft, a blocked draft, a ready draft and a stepless draft.
- [ ] 7.13 Run `/impeccable critique` and `/impeccable audit` on the Steps tab, the Map tab and the header bar.

## Workflow follow-up

- Run `openspec-review-change` and resolve every finding before apply.
- Verify, sync the specs and archive. At sync, place the ADDED requirements at the removed ones' places (D16).
- Push, open the PR, and merge on green CI.
