# Design

## Context

See `proposal.md`, Why. Paths under `studio/` sit in
`packages/web/src/areas/studio/`.

**Step creation.** Five call sites mint a step, all through
`studio/draft/createStep.ts::newStep`. Every one seeds the label
`{ [contentLocale]: "" }` and the key `""`.

| Gesture | Handler | Focus after |
|---|---|---|
| Steps rail foot, three add controls | `EditScreen.tsx::onAddStep` | the step page's Name input |
| Canvas bar press, and its caret menu | `EditScreen.tsx::onCanvasBarAddStep` | none moves |
| Canvas bar drag, free or onto a path | `EditScreen.tsx::onCanvasBarDrop` | none moves |
| Connect drag released on empty canvas | `CanvasView.tsx::addWayOut`, point branch | none moves |
| The way-out menu's "A new step" | `CanvasView.tsx::onWayOutPicked`, then `addWayOut` | the new way out, announced |

Only the step page derives a step key from a name, in `StepPage.tsx::updateStepLabel`
through `nextStepKey`, which this change moves to `draft/deriveKey.ts`. The function `newPath` derives a
way out's label once, at creation. An empty step label gives the "(unnamed step)"
placeholder.

**The structural banner.** `draft/startGaps.ts::showsStructuralBanner` stands for
every Zod issue that is not `plain`. Only the process name gap carries `plain`, set
in `draft/validation.ts`. A new task step raises two Zod issues, its name and its
missing way out. Both already print a placed sentence: under Name, and under Ways
out. The banner still stands for them.

**Publish.** `PublishNavControl` in `panels/ProcessHeaderBar.tsx` always takes
`btn btn-primary`. `screens/draftToolbarState.ts::publishAvailability` answers the
permission, then the missing step, then `blocked`. The value `blocked` reads
`checksDotState(...) === "blocker"`. That state is also true while the registry has
not loaded, with no row behind it.

**The header bar's sentences.** `<IssueList entityId="process" />` stands inside the
bar's leading flex row, between the name and the state line. It prints every
process-level issue. At 1024 px it wraps to its own row and grows the bar by about
47 px. The name input has an accessible name and no `aria-invalid` and no
`aria-describedby`.

The browser measurement on main, 2026-12-17, confirmed all three findings at 1440
and 1024 px.

## The mockup choice

The owner chose **1A, 2A and 3A** from drawn mockups on 2026-12-17. A run of
`/impeccable shape` drew three options for each of the three problems. They are
the first step, Publish and the name sentence. The drawn page stays outside the
repository. This section records what each chosen option shows.

- **1A.** A step takes its name where the author creates it. The steps rail's foot holds a
  focused "New step" input with a hint under it. The hint reads "Enter or leaving
  the box adds the step, and Esc cancels." On the Map tab, the same input stands
  inside the new node. The banner stands only for a check with no place of its own.
- **2A.** Publish takes the accent fill only when a press would publish. Every
  other state draws it outlined.
- **3A.** The header bar's sentences stand in a warning callout under the name. The
  controls keep the first row.

The rejected options were 1B, 1C, 2B, 2C, 3B and 3C. 1B kept the unnamed step and
narrowed only the banner. 1C seeded "Step 1" as a name. 2B kept the fill and
changed only the reason. 2C dimmed Publish while anything blocked it.

3B moved the sentence into the name's placeholder. 3C let the
Publish reason name the missing name.

## Goals / Non-Goals

**Goals:**

- No unnamed step reaches the draft through a creation gesture.
- The structural banner stands only for a check that prints nowhere else.
- Publish looks ready only when a press opens the publish dialog.
- The header bar's sentences add no row to its controls. The controls wrap only
  where the back control, the name and the state line already leave them no room.

**Non-Goals:**

- A change to the definition contract. `src/schema/definition.ts`,
  `src/schema/compile.ts` and `src/validate.ts` stay as they are. A nameless step
  can still arise, from the JSON surface, a cleared name or another content
  locale. It meets the same refinements as today.
- A change to the shared `.btn[aria-disabled]` rule. START-2 narrows to the
  permission case and stays open.
- A rename on a node's double-click. The pending input exists only while a
  creation gesture waits for its name.
- The step page's own text while a pending step stands on the Steps tab.

## Decisions

### D1. A pending step before any draft write

Every creation gesture first records a pending step. It holds the step's kind
and where the step goes. That place is the rail's foot or a canvas point. It can
also be a path the step splits, or a source step that takes a way out to it. Nothing enters the draft
until the process author commits a name. Esc, or an empty input, cancels and
writes nothing.

So no unnamed step reaches autosave, the checks or the banner through the UI.

A new module `draft/pendingStep.ts` holds the type and two pure helpers:

```ts
export type PendingStep =
  | { origin: "rail"; kind: StepKind }
  | { origin: "bar"; kind: StepKind; at: Point; split?: { sourceStepId: string; pathId: string }; returnFocus: PendingReturn }
  | { origin: "connect"; at: Point; sourceStepId: string; ends?: PathDockingEnds }
  | { origin: "menu"; at: Point; sourceStepId: string };
export type PendingReturn = { kind: "element"; id: string } | { kind: "canvas" };
/** The trimmed name, or undefined for an empty or blank input. */
export function pendingName(text: string): string | undefined;
/** The pending step's input label key, by kind. */
export function pendingLabelKey(kind: StepKind): "pendingStep.task" | "pendingStep.subprocess" | "pendingStep.end";
/** What a blur does (D3): commit a typed name, cancel an empty one, or wait while the window has no focus. */
export function settleOnBlur(text: string, windowFocused: boolean): "commit" | "cancel" | "wait";
```

One pending step stands at a time. `EditScreen.tsx` holds it in one state value.
A new gesture first blurs the open input, so D3 settles the old one.

*Alternative rejected:* create the step at once and focus its Name input (1B and
today). The unnamed step raises two checks and the banner before the author types.

*Alternative rejected:* seed "Step 1" as the name (1C). The author did not choose
that name, and a way out takes it into its own label for good.

### D2. Where the input stands

**Steps tab.** Each of the foot's three add controls opens one name input in the
foot, focused. Its visible label reads the kind: "New step", "New call to another
process" or "New end". The input is a plain `<input type="text">`. Under it
stands the hint, tied through `aria-describedby`. The label, the input and the hint
scroll into view together, even in a capped rail. The hint reads "Enter or leaving the box adds the step, and Esc cancels."

Enter creates the step of that kind at the end of the list, through `appendStep`.
On Enter, the step becomes the selection, and the step page opens on it. Focus then lands on
the new step's row in the steps rail, `STEPS_RAIL_CURRENT_ID`. The author tabs on
into the step page. Esc closes the input, and focus returns to the control that
opened it.

**Map tab.** Each gesture draws the pending step at its spot as a dashed node. A
dashed border means "not there yet", per `DESIGN.md`. The border is a 1.5px dashed
stroke in slate, with no accent. A 2px dashed accent ring already marks keyboard
focus on a step. The pending node must not read as a focused step.

The node holds the same input in a `<foreignObject>` on the node's 180 × 60
box, focused. D18 keeps its text at 14px, so at a small zoom it reaches past
the box. The hint stands on the node visually hidden, and stays the input's
description. The node lives in the new component `canvas/PendingStepNode.tsx`,
and its host carries `panzoom-exclude`. It has no `canvas-node` class and no
`data-step-id`, so nothing that counts steps counts it.

Before the input takes focus, the canvas pans by the least distance that shows
the pending node whole. It reuses `CanvasView.tsx`'s `revealRect`. The input then
takes focus with `preventScroll: true`, so the browser's own scroll leaves the
pan library's transform alone. The reveal and the focus run in a layout effect, as
the `pendingPath` effect does. A passive effect would lose a race with the way-out
menu's own focus return, and the input would blur empty. The way-out menu's spot can lie past the frame's
edge, so this pan matters most there.

On a phone the frame runs past the Map tab's own scroll box. That box then
scrolls the least distance that shows the node.

`usePendingNode` reads the canvas scale as the pending step opens. The first
layout effect then reveals and focuses at once, with the input at its final size.
Panzoom paints a pan on the next animation frame. So the effect asks for the pan
before the focus, and the pan paints after it.

| Gesture | Spot | Esc returns focus to |
|---|---|---|
| Canvas bar press | the free lattice point at the canvas centre, as today | the pressed control |
| Canvas bar caret menu item | the same point | the caret control |
| Canvas bar drag | the snapped drop point; a path under it stays marked | the canvas `<svg>` |
| Connect drag on empty canvas | the drop point | the source step |
| Way-out menu, "A new step" | `menuNewStepSpot`, as today | the source step |

Enter commits the whole gesture: the step, its layout position, the path split or
the way out, and `initialStep ??=`. Each commit runs the code today's handler runs
after `newStep`, with the named step in its place.

While a pending step stands, the canvas bar's selection commands are unavailable.
They follow the shared `aria-disabled` rule, and a press on one keeps the input focused.

The input is transient. At rest the canvas keeps its one tab stop and draws no
focusable HTML beyond the group disclosures. The canvas key handler already skips
a text input, per `CanvasView.tsx::onCanvasKeyDown`.

### D3. Blur

Leaving the input with text commits. Leaving it empty cancels. A blur moves no
focus: the author already chose where focus goes.

On the Steps tab, a blur commit adds the step and changes no selection. Only Enter
selects it. A blur often comes from a press on the step page. Selecting the new
step there would remount the page before the click lands. The page would then drop
the click.

On the Map tab, a blur commit still selects the new step. The owner ruled on
2026-12-18 that every Map commit selects the new step. That holds after Enter
and after a blur, for all four gestures. The press behind the blur then acts as
it always does. A node press selects that node, and a press on
empty canvas clears the selection.

A blur while `document.hasFocus()` reads false settles nothing. An author who
switches windows to copy a name finds the pending step still waiting. Both inputs
read one pure helper, `settleOnBlur`, so the two tabs cannot drift.

The pan library calls `preventDefault()` on a canvas `pointerdown`, so a press on
the canvas does not move focus. The canvas's own `pointerdown` handler therefore
blurs a focused pending input first. That blur settles the pending step by the
rule above.

### D4. Key and locale

The commit derives the key the way `StepPage.updateStepLabel` does, through
`nextStepKey`, deduped against every sibling step's key. A collision takes the
suffix `_2`, then `_3`, as `deriveKey.ts::dedupeKey` writes it. A new helper beside
`newStep` builds the named step:

```ts
export function newNamedStep(kind: StepKind, name: string, contentLocale: string, baseLocale: string, siblingKeys: ReadonlySet<string>): DraftStep;
```

It returns `newStep(kind, { [contentLocale]: name })` with the derived key. The
label stays under the content locale, as every seed does today. The `studio-app`
requirement "Declaring a base locale moves the edited content locale" states that
rule. While the content locale differs from the base locale, the step-name check
still stands. That is correct. Its sentence prints under Name, so the banner stays
away.

While the content locale differs from the base locale, `newNamedStep` leaves the
key `""` and derives nothing. The name has no base-locale text to derive from.
A dedupe of `""` would mint the junk key `_2` beside a sibling keyed `""`.

### D5. Way-out names follow the real name

A way out that a creation gesture adds derives its label from the committed name,
as in "Review → Approve". The step exists before `newPath` runs. So `newPath` stays
as it is. The placeholder rule stays for a step whose name is empty for another
reason. The JSON surface can leave one, and so can a cleared name.

### D6. The banner's rule

The banner stands for a Zod issue only when its check has no place of its own:
`checkPlace` answers `"json"` or `undefined`. A gap whose sentence prints where it
lives no longer raises it. Those gaps include a step's name, a missing way out,
the process name and a field's name. The banner's text and color stay.

`EditorIssue` gains `placed?: true`. The function `runValidation` sets it where it
sets `sentence`, from `checkPlace(draft, issue)`. `showsStructuralBanner` then reads
`issue.source === "zod" && !issue.placed`.

`plain` retires, with `isProcessNameGap`. A placed name gap does not need a mark of
its own. The function `runValidation` also stops writing the catalog sentence
into the name gap's `message`. The message keeps the engine's raw text, as every other
issue's does, and the sentence comes from `checkSentence`.

*Alternative rejected:* read "placed" as "printed by some `IssueList`". The step
page's masthead end and the header bar print nearly every issue, so the banner
would almost never stand.

### D7. Three looks for Publish

| State | Class | `aria-disabled` | Reason | A press |
|---|---|---|---|---|
| Ready | `btn btn-primary` | none | none | opens the dialog |
| No step yet | `btn btn-secondary` | none | "Publish needs a first step", muted | opens the Checks tab |
| One or more blocking rows | `btn btn-secondary` | none | the count, refusal tone | opens the Checks tab |
| No publish permission | `btn btn-secondary` | `"true"` | the permission reason, muted | nothing |

The no-step and blocked states have no `aria-disabled`, so the shared 45 % rule
never dims them. START-2 closes for the no-step case every fresh draft met. The
permission case keeps the shared rule, and `docs/decisions.md` narrows START-2 to
it.

*Alternative rejected:* dim Publish while anything blocks it (2C). The author reads
"never", and the dim focus ring then stands in two states of three.

### D8. What "blocked" means for the press and the reason

The press and the reason read the count of blocking rows: issues whose
`issueSeverity` is `"blocker"`, so `source !== "view"`. A new pure helper
`draft/checksRail.ts::blockingRowCount(issues)` counts them.

They do not read `checksDotState`'s `"blocker"`. That state is also true while the
registry has not loaded, with no row behind it. With zero blocking rows the press
opens the dialog as today, and the engine checks again at publish. The Checks tab's
color keeps its own rule.

The dialog's blocked warning stays. A press with zero rows can still meet a
blocker: the registry may load while the dialog stands open. The warning reads the
same count as the gate. It stands while `blockingRowCount(validation.issues)` reads
more than 0. A held-back check with no row raises no warning in the dialog.

### D9. The reason text

| Key | Text |
|---|---|
| `draftToolbar.publishBlockedOne` | 1 check blocks publishing |
| `draftToolbar.publishBlockedMany` | {count} checks block publishing |
| `draftToolbar.publishNeedsStep` | Publish needs a first step (unchanged) |

`draftToolbar.publishBlockedReason` retires. Each key holds one whole sentence. The
count reads `blockingRowCount`, so it can differ from the Checks tab's number,
which counts advisory rows too.

### D10. The decision lives in the hook

`useDraftToolbarActions` takes three new options: `canPublish`, `blockingRows` and
`noStepYet`. It computes the gate itself and returns it on `DraftToolbarActions` as
`publishGate`. Its `publish()` returns `"conflict" | "checks" | undefined`. A standing conflict still
answers first. A gate that opens Checks answers `"checks"` and opens no dialog.

The header bar gains one prop, `onOpenChecks`. On `"checks"` it calls the prop,
the way it moves focus to Reload on `"conflict"`. The screen `EditScreen.tsx` wires
it to the tab row's own press handler. That handler becomes one named function,
`pressTab(target)`, which the tab row's `onOpen` also takes.

The function `pressTab` runs today's `onOpen` body. The JSON surface asks about
text no Apply has taken, then closes, and the form editor leaves. It then calls
`setPendingFocus({ tab: target })`, so focus lands on the Checks tab. A route
through `goToTab` alone would leave the JSON surface over the body.

The header bar's `canPublish` prop loses its last reader and goes. The checks
rail keeps its own `canPublish`.

The gate itself becomes one value:

```ts
export type PublishGate =
  | { look: "denied"; reasonKey: "draftToolbar.publishUnavailable" }
  | { look: "opensChecks"; reasonKey: "draftToolbar.publishNeedsStep" }
  | { look: "opensChecks"; reasonKey: "draftToolbar.publishBlockedOne" | "draftToolbar.publishBlockedMany"; count: number }
  | { look: "ready" };
export function publishAvailability(canPublish: boolean | undefined, blockingRows: number, noStepYet?: boolean): PublishGate;
```

`EditScreen.tsx` passes `canPublish`, `blockingRowCount(validation.issues)` and
`validation.noStepYet` to the hook. The header bar reads `actions.publishGate`.
`PublishNavControl` and `PublishReasonLine` read it and compute nothing. The rule
stays in the hook, as `studio-canvas` "The header bar keeps no command logic"
requires.

*Alternative rejected:* `EditScreen.tsx` computes the gate and hands it to the
hook and the bar. The rule then lives in a third place.

*Alternative rejected:* the header bar alone reads the gate and calls
`onOpenChecks`. That splits one command's logic across the bar and the hook
(`studio-canvas`, "The header bar keeps no command logic").

### D11. The header bar's sentences stand under the name

`<IssueList entityId="process" />` leaves the leading flex row. Every process-level
sentence stands in a block under the bar's first row. That covers the name, the
key, the base language, the description and the fallback. Each prints as a warning
callout, the form the missing-translation warning already takes.

The block starts at the name's left edge, inside the header bar, above its bottom
rule. The sentences add no row to the controls. The controls wrap only where the
back control, the name and the state line leave them no room. That holds today.
The cluster then stays trailing-aligned. A grid column for the back control gives
the block's left edge with no measured offset.

Below 30rem the block spans both columns and starts at the bar's left edge, under
the back control.

Below the grid's minimum width, the action cluster drops to its own grid row,
aligned right. The leading group's `minWidth` makes it do so today. The sentence
block stays the bar's last row, under the cluster.

The base requirement "The header bar prints no machine value" allowed a language
name only in the "Editing" note. D13 prints the base language's English name in
the name sentence, so a MODIFIED block names that second place. No locale code
prints in the bar. New styles go after
`warning` in `ProcessHeaderBar.tsx`'s `stylex.create`. The test
`studio-processSurface.test.ts` slices the styles from `headerBarNameInput` to
`warning`.

*Alternative rejected:* the sentence in the name's placeholder (3B). A placeholder
leaves on the first keystroke. An instruction in a placeholder is a known
accessibility issue.

### D12. The name input names its sentence

While the name gap stands, the name input carries `aria-invalid="true"` and
`aria-describedby` naming the name sentence. The header bar prints the name gap's
callout as its own list, with the id `PROCESS_HEADER_NAME_CHECK_ID`
(`"process-header-name-check"`) in `draft/process-tabs.ts`. The other process
sentences follow in a second list. `LocalizedTextInput` gains `ariaInvalid` and
`ariaDescribedBy` props. The accessible name stays "Process name".

### D13. A name sentence names the base language

| Key | Text |
|---|---|
| `issues.processNeedsName` | The process needs a name in {language}. Type it in the name box at the top of the page. |
| `checks.step.name` | “{step}” needs a name in {language}. Type it under Name at the top of its page. |

`{language}` reads the base locale's English name through
`draft/localized-text.ts::languageName`. The function `settle` in
`draft/checkSentence.ts` gains the `language` slot. It fills from
`site.body.baseLocale`, with `en` when the body names none.

### D14. Focus after a commit on the Map tab

Three gestures move focus to the new step's node on an Enter commit. They are the
canvas bar press, a bar drag and a connect drag. The node also takes the roving stop. The way-out menu's commit
keeps today's rule: focus moves to the new way out, and the live region names it.
The announcement now reads the real name.

The input that held focus leaves the DOM on commit. Without a target, focus drops
to the document body. The new node is the thing the author just made.

*Alternative rejected:* return focus where the gesture began, as Esc does. The
author then has to find the new step again before the next act.

### D15. Who owns the pending step

`EditScreen.tsx` holds the one `PendingStep` value. It passes the rail origin to
`StepsRail`, and the three Map origins to `CanvasView`.

- `StepsRail` draws the foot's input and calls `onPendingCommit` or
  `onPendingClear`.
- `CanvasView` draws `PendingStepNode` for a `bar`, `connect` or `menu` origin.
- `EditScreen.tsx` commits the `rail` and `bar` origins, the code of
  `onAddStep`, `onCanvasBarAddStep` and `onCanvasBarDrop`.
- `CanvasView` commits the `connect` and `menu` origins. `addWayOut` takes the
  named step in place of minting one, and the menu commit sets `pendingPath` as
  today.
- `CanvasView` opens a `connect` or `menu` pending step through a new prop,
  `onPendingStep`.

Both components take the same two callbacks:

```ts
/** Commits a `rail` or `bar` pending step. Returns the new step's id, or undefined when nothing was written. */
onPendingCommit(name: string, by: "enter" | "blur"): string | undefined;
/** Drops the pending step: Esc, an empty input, or `CanvasView`'s own commit of a `connect` or `menu` origin. */
onPendingClear(): void;
```

After an Enter commit of a `bar` origin, `CanvasView` focuses the node of the id
`onPendingCommit` returns, once that node draws.

The four new `CanvasView` props are optional: `pendingStep`, `onPendingStep`,
`onPendingCommit` and `onPendingClear`. With no `pendingStep` the canvas draws as
today. The connect and menu gestures call `onPendingStep?.(…)`. Three test files
draw `CanvasView` with today's props at four call sites, and they stay as they
are. They are the docking-point, docking-route and node-label tests.

The commit re-reads its source step and its split path by id. When either has
left the draft, the commit writes nothing and clears the pending step.

### D16. Spec encoding

A MODIFIED block must keep every base scenario by name. Two requirements carry a
scenario whose name states the rule this change reverses:

<!-- antislop: allow sentence-length synonym-rotation -->
<!-- Why: each line quotes two live requirement and scenario names verbatim. -->
- `studio-process-tabs` "A structurally invalid draft's banner carries the refusal color" holds "A new task step with no name or way out keeps the banner".
- `studio-publish` "The studio offers Publish only where the engine would admit it, and names the reason otherwise" holds "A draft with no step renders Publish unavailable".

Each takes REMOVED plus ADDED requirements under new names, each ADDED text under
500 characters. At sync, the ADDED requirements move to the removed one's place,
in the order the delta lists them. Every other requirement takes a MODIFIED block
that keeps every scenario. The new rules that fit no existing requirement come as
ADDED.

Six MODIFIED blocks keep a live rule true beside the new ones.

- In `studio-canvas`, "A step's key auto-derives from its label on the step page"
  names the step page alone. A pending step's input now writes a label too.
- `studio-canvas` "The menu places a new step beside its source" panned only for
  the new step. It now pans for the pending step too.
- `studio-canvas` "The way-out menu answers the keyboard" said Enter adds the way
  out at once. On "A new step" it now draws a pending step first.
- `studio-canvas` "The header bar prints no machine value" named the "Editing"
  note as the one place a language prints. The name sentence is a second one.
- `studio-app` "A LocalizedText entry missing the current locale draws an inline
  warning" said the bar keeps one row. A process check now adds a second row
  inside the bar.
<!-- antislop: allow synonym-rotation -->
<!-- Why: the line quotes the live requirement name verbatim. -->
- `studio-canvas` "The canvas centers the graph automatically the first time a
  draft's steps render" waited for the first step. An empty draft now counts as
  fitted (D19).

### D17. Records

- `docs/decisions.md`: START-1, START-3 and CHECKS-11 close. Each moves word for
  word to `docs/decisions-archive.md`, under "Closed by
  `studio-first-steps-stay-calm`", with one closing line. START-2 narrows to the
  permission case. CHECKS-20 and FIELDS-3 each gain a line: a placed check no
  longer raises the banner.
- `docs/authoring-guide.md` states two rules this change moves. A drop on empty
  space adds a step, and Publish waits for a first step. Its § 10 "Publish" also
  teaches press-then-refuse. All three passages change in the same commit.
- `docs/browser-checks.md`: the walks that add a step type a name first. The walks
  for path names, the blocked Publish and the fresh draft change. Two walks join:
  the dashed pending node and the three looks of Publish.
- `.claude/rules/ui-glossary.md` gains the term *pending step*.
- `DESIGN.md`'s dashed-border list and its canvas section gain the pending node.
  `.claude/rules/design-language.md` repeats that list, so it changes with it.
- `DESIGN.md`'s Buttons entry and its Do's, and `design-language.md`'s Actions,
  say "one filled primary action per screen". Under 2A they read "at most one".
  The primary action takes the accent fill only while a press would run it.
  Otherwise it draws as a secondary button at full strength, so a blocked screen
  has no filled action. The owner chose this with 2A on purpose.
- `ROADMAP.md` stays. Stage 64 closed, and its row lists only the changes that
  built the stage. `password-change-at-login` added no row either.

### D18. The pending input reads at one size at any zoom

The owner settled this on 2026-12-17. The pending step's name input keeps 14px
text at any canvas zoom. The dashed node scales with the canvas, as every node
does. At a small zoom the input may reach past the node.

A `<foreignObject>` inside the zoomed canvas draws its content at the zoom level.
The component `PendingStepNode.tsx` therefore scales the input's box by one over
the canvas's current zoom. That zoom is the value the zoom announcement reads. The
host grows by the same factor and keeps `overflow: visible`, so the input never
clips. The node's dashed box stays at the canvas scale.

`PendingStepNode` takes `zoom` as a prop. The pan library holds the scale outside
React, so `CanvasView` keeps it in state while a pending step stands. It updates
that state from the `panzoomchange` event the grid already reads. A wheel zoom
during naming then keeps the text at 14px.

*Alternative rejected:* let the input scale with the canvas. After a fit near
40 %, its text reads at about 5 px.

*Alternative rejected:* zoom the canvas to 100 % when naming starts. The author
loses the view they chose, and the zoom jumps under the pointer.

### D19. An empty draft counts as fitted

The owner settled this on 2026-12-18. The live spec ran the automatic fit when a
draft's first step appeared. On an empty draft that pan moved the first named
step 82px left at 1440 px and 90px left at 1024 px. The pending node no longer
stood where the step landed. The second step then landed 280px right of the
first, where the walk expects 200px.

The canvas now settles the automatic fit once, the first time it is visible. A
draft holding steps then fits, as before. A draft holding none counts as fitted,
so no later step in that mount moves the canvas. The rule lives in
`canvas/fit.ts::autoFitOnShow`.

A step added while the canvas is hidden fits then. The owner ruled on this case
on 2026-12-18. A step added on the Steps tab has no spot on screen to jump from.
An author can still pan or zoom from the first frame, as the live rule says.

*Alternative rejected:* keep the fit on the first step, and correct the browser
walk. The first step would still jump on Enter, against this change's aim.

*Side effect:* a JSON surface Apply that fills an empty draft no longer frames
the graph. "Fit to view" still does.

## Risks / Trade-offs

- [A pending step lost to a blur with an empty input] → That is the rule. An empty
  name means "no step". The author presses the add control again.
- [A blur commit where the author meant Esc] → Esc writes nothing. A wrong step
  costs one Remove step.
- [A pending input meets the canvas's focusable-HTML test] → That test draws a
  canvas with no pending step and stays green. A new test draws one pending step
  and pins exactly one text input.
- [The dialog's warning looks unreachable] → It still serves a blocker that
  appears while the dialog stands open.
- [The reason's count differs from the Checks tab's count] → The reason counts
  blocking rows, the tab counts every row. Each word says what it counts.
- [Validation one commit old] → RENDER-1 records this. A press reads the gate of
  the last commit. A blocker raised in that frame meets the dialog's warning.
- [An e2e flow presses Publish on a blocked draft] → The e2e drafts copy
  `examples/laptop-inventory.json`, which has no blocking row. The publish
  flows keep reaching the dialog.

## Migration Plan

No migration. Nothing stored changes shape. A draft that already holds an unnamed
step keeps it, and its name check prints under Name with no banner. A revert of
the change's commits rolls it back.

## Open Questions

None. The controller settled the two points the proposal left open on
2026-12-17. D14 stands as written. While a step waits for its name, the step
page keeps the step it showed before. On an empty draft it keeps its empty text.
