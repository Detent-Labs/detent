# Tasks

Paths under `studio/` sit in `packages/web/src/areas/studio/`. Tests sit in `packages/web/test/`. Every
decision named D1 to D19 lives in `design.md`. Each group ends green: typecheck, build and the full suite.

## 1. Setup

- [x] 1.1 Copy the main checkout's impeccable skill folder and `.claude/settings.local.json` into this worktree.
- [x] 1.2 Run `/impeccable hooks on` here. Probe it with `impeccable hook < /dev/null` and read a clean exit.

## 2. Name sentences name the base language, and the banner reads the place (studio-checks-rail, studio-process-tabs)

- [x] 2.1 In `packages/web/src/i18n/catalogs/studio.ts`, set the two D13 texts for `issues.processNeedsName` and `checks.step.name`.
- [x] 2.2 In `studio/draft/checkSentence.ts::settle`, add the `language` slot of D13. Import `languageName` from `draft/localized-text.ts`.
- [x] 2.3 In `studio-checkSentence.test.ts`, pin the two new catalog texts at `:252`.
- [x] 2.4 At `:711`, expect "“Step 1” needs a name in English. Type it under Name at the top of its page."
- [x] 2.5 In "the process's name" (`:672-679`), drop the swapped-message case. Expect the sentence with "English" filled.
- [x] 2.6 In "reads the process's name gap" (`:733-739`), drop `issue.plain`. Expect the raw `missing baseLocale` message.
- [x] 2.7 In the same test, expect the sentence with "English" filled.
- [x] 2.8 In the same file, add a test: a `de` base reads "German" in both sentences. Add one: no `baseLocale` reads "English".
- [x] 2.9 In `studio/draft/issues.ts`, replace `plain?: true` on `EditorIssue` with `placed?: true`, as D6 states.
- [x] 2.10 In `studio/draft/validation.ts::runValidation`, set `placed` from `checkPlace` where it sets `sentence`.
- [x] 2.11 A place of `"json"` or `undefined` leaves `placed` unset. Check this with the tests in 2.16 to 2.20.
- [x] 2.12 In `runValidation`, stop writing `issues.processNeedsName` into the name gap's `message`. Remove `isProcessNameGap` from `studio/draft/startGaps.ts`.
- [x] 2.13 Rewrite the doc of `propertyRule` in `studio/draft/checkSentence.ts:458-461`: no message reaches it swapped.
- [x] 2.14 Rewrite the doc of the new `placed` field in `studio/draft/issues.ts`, where the `plain` doc stood.
- [x] 2.15 In `studio/draft/startGaps.ts::showsStructuralBanner`, read `source === "zod"` and no `placed`. Rewrite its doc comment.
- [x] 2.16 In `studio-startGaps.test.ts`, replace every `plain` assertion with `placed`. The name gap's message is the raw Zod text.
- [x] 2.17 There, `:40-41`, `:47` and `:65` expect the raw message and the filled sentence in place of the unfilled template.
- [x] 2.18 Rewrite the test "brings the banner back with the step Add step mints". The unnamed task step keeps the banner away.
- [x] 2.19 Add a test with two fields sharing one id: that Zod issue has no place, and the banner stands.
- [x] 2.20 Add a test: a step named under `de` alone, on an `en` base, raises no banner.
- [x] 2.21 In `docs/browser-checks.md` "The structurally-invalid banner's color" (`:4341`), open a draft with two fields sharing one id.
- [x] 2.22 In the same file's fresh-draft walk (`:6826`), step 4 adds a named task step. The banner stays away.
- [x] 2.23 In the same walk's step 2 (`:6841`), quote "The process needs a name in English. Type it in the name box at the top of the page."
- [x] 2.24 In "Checks by subject" step 1 (`:7528`), add two fields sharing one id, written on the JSON surface.
- [x] 2.25 In its step 2 (`:7542`), the banner stands on every tab but Checks only because of that duplicate id.
- [x] 2.26 In `docs/decisions.md`, close START-3. Move it word for word to `docs/decisions-archive.md`.
- [x] 2.27 Put it under a new section "Closed by `studio-first-steps-stay-calm`", with one closing line naming D13.
- [x] 2.28 Add one line to CHECKS-20 and to FIELDS-3: a placed check no longer raises the banner.

## 3. The header bar's sentences under the name (studio-canvas, studio-checks-rail)

- [x] 3.1 Give `studio/panels/shared/LocalizedTextInput.tsx` two optional props, `ariaInvalid` and `ariaDescribedBy`. Each passes to the input.
- [x] 3.2 Add `PROCESS_HEADER_NAME_CHECK_ID = "process-header-name-check"` beside `PROCESS_HEADER_NAME_ID` in `studio/draft/process-tabs.ts`.
- [x] 3.3 In `studio/panels/ProcessHeaderBar.tsx`, remove `<IssueList entityId="process" />` from the leading row.
- [x] 3.4 Under the bar's first row, draw the D11 block: the name gap's list, then the other process issues' list.
- [x] 3.5 The name gap is the process issue at `loc` `label`. Its list takes `anchorId={PROCESS_HEADER_NAME_CHECK_ID}`.
- [x] 3.6 The block starts at the name's left edge, inside the bar, above its bottom rule. Use a grid column for the back control.
- [x] 3.7 Add the new styles after `warning` in the file's `stylex.create`. The test `studio-processSurface.test.ts` slices to `warning`.
- [x] 3.8 While the name gap stands, pass `ariaInvalid` and `ariaDescribedBy={PROCESS_HEADER_NAME_CHECK_ID}` to the name input.
- [x] 3.9 In `studio-processHeaderBar-publishGate.test.tsx`, add tests in the "The process name" describe. Draw the bar for an unnamed draft holding one named end step.
- [x] 3.10 In the first, assert the name sentence follows the leading row and the input's `aria-invalid` and `aria-describedby`.
- [x] 3.11 In the next, assert a named draft's input has neither attribute. Assert a key issue prints in the second list.
- [x] 3.12 In the same file, draw a draft edited in `de` on an `en` base with no `en` name. The sentence names English.
- [x] 3.13 Assert that no locale code prints in that bar.
- [x] 3.14 In `docs/browser-checks.md` fresh-draft step 2 (`:6840`), the sentence stands under the name, inside the bar.
- [x] 3.15 In the same step, add: at 1024 px the bar's controls keep the first row.
- [x] 3.16 Add: at 375 px the cluster wraps and stays right-aligned. The sentence block stands under it, inside the bar.
- [x] 3.17 Close START-1 in `docs/decisions.md`. Move it word for word to the archive section from 2.27, with a closing line naming D12.
- [x] 3.18 In `.claude/rules/ui-glossary.md`'s header bar row, add: its check sentences stand under that row, inside the bar.

## 4. Publish's three looks (studio-publish)

- [x] 4.1 Add `blockingRowCount(issues)` to `studio/draft/checksRail.ts`. It counts issues whose `issueSeverity` reads `"blocker"`.
- [x] 4.2 Test it in `studio-checksRail.test.ts`: two blockers and one `view` issue count 2.
- [x] 4.3 Rewrite `studio/screens/draftToolbarState.ts::publishAvailability` to return the D10 `PublishGate`. Its second argument is `blockingRows`.
- [x] 4.4 Add `draftToolbar.publishBlockedOne` and `draftToolbar.publishBlockedMany` with the D9 texts. Remove `draftToolbar.publishBlockedReason`.
- [x] 4.5 Rewrite the `publishAvailability` tests in `studio-draftToolbarState.test.ts` (`:291-343`) for the four gate values.
- [x] 4.6 Add a test: no permission and no step answers `denied`. Add one: zero blocking rows answers `ready`.
- [x] 4.7 In `studio/panels/DraftToolbar.tsx`, give `useDraftToolbarActions` three options: `canPublish`, `blockingRows` and `noStepYet`.
- [x] 4.8 The hook computes `publishAvailability` itself and returns it as `publishGate` on `DraftToolbarActions` (D10).
- [x] 4.9 Put `publishGate` after `discarding` in the returned object. The test `studio-discardDraftDialog.test.tsx:110` pins that order.
- [x] 4.10 Make `publish()` return `"conflict" | "checks" | undefined`. A conflict answers first, as today.
- [x] 4.11 A gate whose `look` reads `opensChecks` answers `"checks"` and opens no dialog. A `denied` gate opens no dialog.
- [x] 4.12 In `studio/screens/EditScreen.tsx`, pass `canPublish`, `blockingRowCount(validation.issues)` and `validation.noStepYet` to the hook.
- [x] 4.13 In `ProcessHeaderBar`, read `actions.publishGate` for Publish and its reason. Drop the `checksDotState` read at `:773`.
- [x] 4.14 Remove the `canPublish` prop from `ProcessHeaderBar`'s `Props` and from `EditScreen.tsx:1270`. The checks rail keeps its own.
- [x] 4.15 Remove the `canPublish` option from `renderHeader` in `studio-processHeaderBar-publishGate.test.tsx`.
- [x] 4.16 Give `PublishConfirmDialog`'s `blocked` prop `blockingRowCount(validation.issues) > 0`, as D8 states.
- [x] 4.17 Give `ProcessHeaderBar` the prop `onOpenChecks`. In `EditScreen.tsx`, move the tab row's `onOpen` body into one function, `pressTab(target)`.
- [x] 4.18 Make `pressTab` end with `setPendingFocus({ tab: target })`. Pass it to the tab row as `onOpen`.
- [x] 4.19 Wire `onOpenChecks={() => pressTab("checks")}`. The JSON surface then asks first and closes. The form editor leaves (D10).
- [x] 4.20 In `studio-processSurface.test.ts`, assert that `onOpenChecks` calls `pressTab`, the handler the tab row's `onOpen` takes.
- [x] 4.21 In `PublishNavControl`, take `btn btn-primary` for `ready` and `btn btn-secondary` for every other look.
- [x] 4.22 Set `aria-disabled` for `denied` alone. On `"checks"`, call `onOpenChecks`. Keep the Reload focus on `"conflict"`.
- [x] 4.23 In `PublishReasonLine`, take the refusal tone for the two blocked keys. Fill `{count}` from the gate.
- [x] 4.24 Rewrite the regex in `studio-autosave-wiring.test.ts:170` to the new `onPublish` body.
- [x] 4.25 Keep that regex checking the Reload focus on `"conflict"`, and add a check for the `onOpenChecks` call.
- [x] 4.26 In `studio-processHeaderBar-publishGate.test.tsx`, a stepless draft draws `btn-secondary` with no `aria-disabled`.
- [x] 4.27 In the same file, activating that control calls `onOpenChecks`, sends no request and opens no dialog.
- [x] 4.28 In the same file, a blocked draft draws `btn-secondary` and the reason "1 check blocks publishing".
- [x] 4.29 In the same file, a press there calls `onOpenChecks`. Two blocking rows read "2 checks block publishing".
- [x] 4.30 In the same file, a permission-denied draft draws `btn-secondary` with `aria-disabled="true"`. A ready draft draws `btn-primary`.
- [x] 4.31 Rewrite the dialog test at `:410`: the dialog's blocked warning stands when the gate read `ready` at the press.
- [x] 4.32 Add a test: a held-back draft with no row opens the dialog with no blocked warning.
- [x] 4.33 In `docs/browser-checks.md` "The header bar's two rows" step 9 (`:3287`), a press on the blocked Publish opens Checks.
- [x] 4.34 In that step (`:3290`) and in the publish-path walk (`:3208`), a denied actor's Publish reads outlined and dimmed.
- [x] 4.35 In "Publish's pre-click reason" (`:4308`), Publish draws outlined at full strength, and a click opens the Checks tab.
- [x] 4.36 In the fresh-draft walk (`:6836`), Publish draws outlined, and a press opens the Checks tab.
- [x] 4.37 Add a walk "Publish's three looks (`studio-first-steps-stay-calm`)": fresh, blocked, ready and permission-denied at 1440 px.
- [x] 4.38 In that walk, read each state's computed opacity and fill. Only the ready state takes the accent fill.
- [x] 4.39 In `docs/authoring-guide.md` (`:1059`), say that Publish opens Checks until the draft holds a step. Say the same for a blocking check.
- [x] 4.40 In the guide's § 10 "Publish" (`:1413`), say that Publish draws outlined and opens Checks while a check blocks publishing.
- [x] 4.41 In `docs/decisions.md`, narrow START-2 to the permission case. Close CHECKS-11 and move it word for word to the archive section.
- [x] 4.42 In `DESIGN.md` (`:481` and `:836`), change "one filled primary action per screen" to "at most one", with D17's reason.
- [x] 4.43 Make the same change in `.claude/rules/design-language.md`'s Actions paragraph.
- [x] 4.44 In `studio-processHeaderBar-findingFallback.test.tsx:65-74`, give the `actions` value a `publishGate` and pass `onOpenChecks`.
- [x] 4.45 In `studio-processHeaderBar-publishGate.test.tsx`, move every `PublishNavControl`, `PublishReasonLine` and `renderHeader` call to the gate.
- [x] 4.46 Keep the two placement tests at `:632-649` there, on the new reason text "1 check blocks publishing".
- [x] 4.47 In `docs/browser-checks.md` step 10 (`:7619`), a press on the blocked Publish opens the Checks tab.
- [x] 4.48 That step reaches the dialog's warning another way. The modal dialog holds the keyboard and the pointer, so the registry raises the blocker.
- [x] 4.49 On a draft with an unknown action type, hold the registry request with a playwright route. Open Publish.
- [x] 4.50 Release the request. Pass: the dialog's blocked warning appears while the dialog stands.

## 5. The pending step and the steps rail's foot (studio-step-page)

- [x] 5.1 Add `studio/draft/pendingStep.ts` with the D1 type `PendingStep`, `PendingReturn`, `pendingName` and `pendingLabelKey`.
- [x] 5.2 Add `newNamedStep` of D4 to `studio/draft/createStep.ts`. It derives the key through `nextStepKey`, deduped.
- [x] 5.3 Add `pendingStep.task` "New step", `pendingStep.subprocess` "New call to another process" and `pendingStep.end` "New end" to the catalog.
- [x] 5.4 Add `pendingStep.hint` "Enter or leaving the box adds the step, and Esc cancels." to the catalog.
- [x] 5.5 Add `studio-pendingStep.test.ts`. Test `pendingName` on "  Review ", on "" and on spaces alone.
- [x] 5.6 In the same file, test that `pendingLabelKey` answers one key per kind.
- [x] 5.7 Add `settleOnBlur` of D1 to `studio/draft/pendingStep.ts`. Test it there: text commits, blank cancels, no window focus waits.
- [x] 5.8 In `studio-createStep.test.ts`, test `newNamedStep`: label under the content locale, key `review`, and `review_2` beside a `review`.
- [x] 5.9 In the same file, a `de` name on an `en` base keeps the key `""`. It stays `""` beside a sibling keyed `""` (D4).
- [x] 5.10 In `studio/screens/EditScreen.tsx`, hold one `PendingStep` value in state, as D15 states.
- [x] 5.11 Make `onAddStep` set a `rail` pending step. It writes nothing to the draft.
- [x] 5.12 Add the rail commit: `newNamedStep`, then `appendStep`. On Enter it adds `onSelectStep` and the focus of D2.
- [x] 5.13 On a blur it adds the step alone and changes no selection (D3). The step page keeps its step.
- [x] 5.14 That focus is `setPendingFocus({ tab: "steps", elementId: STEPS_RAIL_CURRENT_ID })`. A blur commit moves no focus (D3).
- [x] 5.15 In `studio/panels/StepsRail.tsx`, draw the foot's input while a `rail` pending step stands. Its label reads `pendingLabelKey`.
- [x] 5.16 Give the input the hint by `aria-describedby`. Enter commits, Esc cancels and refocuses the pressed control, blur follows D3.
- [x] 5.17 A blur while `document.hasFocus()` reads false settles nothing, on both tabs (D3). Both inputs call `settleOnBlur`.
- [x] 5.18 Give the three add controls stable ids in `studio/panels/stepRailRow.ts`, so Esc can return focus to each.
- [x] 5.19 In `studio-stepsRail.test.tsx` (`:338-353`), draw a `rail` pending step. Assert one input labelled "New step", with its hint.
- [x] 5.20 In the same file, assert the end control's pending input reads "New end". The three controls keep their ids.
- [x] 5.21 In `studio-processSurface.test.ts` (`:295-300`), rewrite the test for `onAddStep`: it sets the pending step alone.
- [x] 5.22 Add a test there: the rail commit selects the step and asks for focus on `STEPS_RAIL_CURRENT_ID`.
- [x] 5.23 In `docs/browser-checks.md`, the walks that add a step in the steps rail type a name first: `:4730`, `:7062` and `:7201`.
- [x] 5.24 Add `pending step` to `.claude/rules/ui-glossary.md`'s tab table: a step waiting for its name, in the foot or as a dashed node.
- [x] 5.25 In `docs/browser-checks.md` step 12 (`:7631`), pressing Add a step focuses the foot's name input.
- [x] 5.26 In that step, Enter then puts focus on the new step's row in the steps rail.
- [x] 5.27 The walks at `:7263` and `:7268` type a name and press Enter before they read the step page.

## 6. The pending step on the Map tab (studio-canvas)

- [x] 6.1 Add `studio/canvas/PendingStepNode.tsx`: a dashed node at the pending point, the node's size, with the input in a `<foreignObject>`.
- [x] 6.2 The node has no `canvas-node` class and no `data-step-id`, so no step count reads it.
- [x] 6.3 Its host carries `panzoom-exclude`. Its input reads `pendingLabelKey`, and its hint stands as a visually hidden description.
- [x] 6.4 Its Enter commits through the origin's commit. A blank value cancels, as `pendingName` answers.
- [x] 6.5 A blur follows `settleOnBlur`: text commits and selects the new step, and no window focus waits (D3).
- [x] 6.6 In `CanvasView.tsx`, the canvas's `pointerdown` handler blurs a focused pending input first (D3).
- [x] 6.7 Its border is a 1.5px dashed stroke in slate, with no accent (D2). Every color reads a role.
- [x] 6.8 Scale the input's box by one over the canvas zoom. Its text then reads at 14px at any zoom (D18).
- [x] 6.9 Give `PendingStepNode` a `zoom` prop. `CanvasView` keeps the scale in state from `panzoomchange` while a pending step stands.
- [x] 6.10 The host grows by the same factor and keeps `overflow: visible`. The dashed box keeps the canvas scale.
- [x] 6.11 In `studio-canvas-node-a11y.test.tsx`, draw `PendingStepNode` with a zoom of 0.4. Assert the input's box scales by 2.5.
- [x] 6.12 Add the pending node to `DESIGN.md`'s dashed-border list (`:440-446`) and to its canvas section (`:762`).
- [x] 6.13 Add the same entry to the dashed-border paragraph of `.claude/rules/design-language.md`.
- [x] 6.14 Give the canvas bar's step button and caret stable ids in `studio/canvas/CanvasBar.tsx`, for the D2 return focus.
- [x] 6.15 Make `onCanvasBarAddStep` and `onCanvasBarDrop` in `EditScreen.tsx` set a `bar` pending step. They write nothing.
- [x] 6.16 A drop over a path keeps that path in `split` and keeps its drop-target mark while the pending step stands.
- [x] 6.17 Add the bar commit in `EditScreen.tsx`: today's code after `newStep`, with `newNamedStep` in its place.
- [x] 6.18 That code covers `appendStep` or `insertOnPath`, the layout write and `onSelectStep`. It re-reads the split path by id.
- [x] 6.19 Pass the Map pending step to `CanvasView` with four props: `pendingStep`, `onPendingStep`, `onPendingCommit` and `onPendingClear`.
- [x] 6.20 All four props are optional. With no `pendingStep` the canvas draws as today, and the gestures call `onPendingStep?.(…)`.
- [x] 6.21 Give `onPendingCommit` and `onPendingClear` the D15 signatures, on `StepsRail` too. The commit returns the new step's id.
- [x] 6.22 In `CanvasView.tsx`, draw `PendingStepNode` for a `bar`, `connect` or `menu` pending step.
- [x] 6.23 In `onHandlePointerUp`, the `"create-step-and-connect"` result reaches the bare `else` at `CanvasView.tsx:1640`.
- [x] 6.24 Make that branch set a `connect` pending step through `onPendingStep`. It writes nothing.
- [x] 6.25 That pending step carries `result.point` and `{ source: result.source }` as `ends`.
- [x] 6.26 Make `onWayOutPicked`'s new-step branch set a `menu` pending step at `menuNewStepSpot`. It writes nothing.
- [x] 6.27 Before any pending input takes focus, pan with `revealRect` until the node stands whole. Focus it with `preventScroll: true`.
- [x] 6.28 Run that reveal and focus in a layout effect, as the `pendingPath` effect at `CanvasView.tsx:1666` does.
- [x] 6.29 Make `addWayOut`'s point branch take the named step from `newNamedStep` in place of minting one.
- [x] 6.30 Commit `connect` and `menu` in `CanvasView.tsx` through `addWayOut`. The `menu` commit sets `pendingPath`, as today.
- [x] 6.31 Each commit re-reads its source step by id. A source the draft no longer holds writes nothing.
- [x] 6.32 After an Enter commit from `bar` or `connect`, move focus and the roving stop to the new node (D14).
- [x] 6.33 For a `bar` commit, focus the node of the id `onPendingCommit` returns, once that node draws.
- [x] 6.34 Esc moves focus to the D2 table's target: the pressed control, the caret, the canvas `<svg>` or the source step.
- [x] 6.35 Rewrite the comment in `CanvasView.tsx::onCanvasKeyDown`: the canvas draws a text input while a pending step stands.
- [x] 6.36 In `studio-canvas-node-a11y.test.tsx`, keep the test at `:343` as it is.
- [x] 6.37 Add a test there: a canvas drawn with one pending step holds one text input, labelled "New step".
- [x] 6.38 In `studio-canvasBar.test.tsx`, assert the step button's and the caret's ids.
- [x] 6.39 In `studio-processSurface.test.ts`, test that `onCanvasBarAddStep` and `onCanvasBarDrop` set a pending step and call no `appendStep`.
- [x] 6.40 Keep the test at `:502-508` green: no code in `CanvasView.tsx` reads `renaming` or `inlineRename`.
- [x] 6.41 In `e2e/canvas-keyboard.e2e.ts:135-166`, after Enter on "A new step", expect a focused textbox named "New step".
- [x] 6.42 At that point, expect the node count still to read `steps`.
- [x] 6.43 In that flow, type "Approve" and press Enter. Then expect one more node, one more edge and a focused edge.
- [x] 6.44 Expect the live region to read "Added a way out from" the source's name "to Approve."
- [x] 6.45 In `docs/browser-checks.md`, rewrite "Studio: path creation names" (`:2637-2644`) for a named new step: "Submit → Approve".
- [x] 6.46 In the same file, the canvas bar walk (`:376-385`) and the drop-on-path walk (`:1858`) name each pending step first.
- [x] 6.47 The walks at `:4271` and `:5240` name the step from the canvas bar. The e2e note at `:3511` names the typed name.
- [x] 6.48 Add a walk "Studio: a new step takes its name first (`studio-first-steps-stay-calm`)" for the dashed pending node.
- [x] 6.49 That walk covers the Map tab and the Steps tab at 1440 and 1024 px. It runs in both schemes.
- [x] 6.50 It also covers Esc's return focus, and the focus on the new node after Enter.
- [x] 6.51 It types "Review" in a pending node, then presses empty canvas. Pass: the step "Review" exists.
- [x] 6.52 It presses C, End and Enter on a step at the frame's right edge. The dashed node stands whole in the frame.
- [x] 6.53 It fits the canvas near 40 % zoom, then presses Add step. Pass: the input reads at 14px, and the zoom stays (D18).
- [x] 6.54 In `docs/authoring-guide.md` (`:1104-1109`), a drop on empty space and "A new step" each ask the name first.
- [x] 6.55 In `docs/browser-checks.md`, the drops at `:274`, `:1706` and `:7181` name each dropped step and press Enter.
- [x] 6.56 The walks at `:1065`, `:6520` and `:7757` name each new step and press Enter.
- [x] 6.57 Latch the automatic fit the first time the canvas is visible, so an empty draft counts as fitted (D19).

## 7. Verification

- [x] 7.1 Run `bun run typecheck` in the devcontainer. Expect exit code 0.
- [x] 7.2 Run `bun run build` in the devcontainer. Expect exit code 0.
- [x] 7.3 Run the full `bun test` with `DATABASE_URL` set: `rtk test sh scripts/dev-exec.sh sh scripts/test-gated.sh bun test`.
- [x] 7.4 Read the pass, skip and fail counts off that run. Name any failing test.
- [x] 7.5 Run `bun run lint` in the devcontainer. Expect exit code 0.
- [x] 7.6 Run `bun run e2e` in the devcontainer, with no dev server and no `dev-up` running beside it. Expect every flow to pass.
- [x] 7.7 Re-point the `docs/decisions.md` citations this change moved, after you merge main in.
- [x] 7.8 Run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/prose.sh` on the host. Read its exit code.
- [x] 7.9 Run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/whitespace.sh` on the host. Read its exit code.
- [x] 7.10 On the production bundle at 1440 and 1024 px, walk the Steps tab: add, name, Esc and blur.
- [x] 7.11 At both widths, walk the Map tab: each of the five gestures, Enter and Esc.
- [x] 7.12 At both widths, walk the header bar. Use an unnamed draft, a blocked draft, a ready draft and a stepless draft.
- [x] 7.13 Run `/impeccable critique` and `/impeccable audit` on the Steps tab, the Map tab and the header bar.

## Workflow follow-up

- Run `openspec-review-change` and resolve every finding before apply.
- Verify, sync the specs and archive. At sync, place the ADDED requirements at the removed ones' places (D16).
- Push, open the PR, and merge on green CI.
