# Design

## Context

See `proposal.md` for the motivation. Commit `efe641eb` already ships most of
the layout in `StepsRail.tsx`, `StepPage.tsx` and
`shared/PluginEnvelopeEditor.tsx`. It also adds a multi-line branch to
`shared/LocalizedTextInput.tsx` and a `textarea` field rule to
`shell/global.css`. This change keeps that code where the owner kept the
design. It corrects the code where an owner decision or a project rule says
otherwise.

Four causes turned 44 tests red:

1. The section header's name span now leads with a chevron `<svg>`. The
   parser in `studio-stepPage.test.tsx` reads the first `<span>` whose
   content is plain text, so it reads the summary span instead. About 40
   tests follow from that.
2. Description is now a `<textarea>`. The test "stands a description check
   directly under Description" counts `<input`.
3. The plugin envelope's `<legend>` now carries a compiled class. The data
   sources panel test matches `<legend>What kind of source</legend>` as a
   literal.
4. `StepsRail.tsx` prints "Filter steps", "Filter steps…" and "No matching
   steps." as literals. The literal-text scan refuses them, and the design
   language says every string a person reads comes from a catalog.

## Design brief (`/impeccable shape`)

The owner already decided the layout in code. Discovery was four questions,
answered on 2026-12-22. The brief records the result.

- **Job and audience:** a process author working one step at a time. This is
  Operate mode: the author scans, so the page stays precise and quiet. A long
  process (20+ steps) must stay easy to move through.
- **Direction:** the incumbent register world stays. The rail gains wayfinding:
  the rail filter, kind marks and a foot that stays in view. The page gains
  density where it saves scrolling: Name beside the kind picker, set-first in
  the kicker row. No new color, radius, shadow or motion.
- **States:** a rail with five or fewer steps has no rail filter. A query with
  no match says so in words. The rail filter never hides the step the page
  holds after an outside move (D5).
- **Anti-goals:** no visible keys and no machine chips in the rail. An icon
  never carries a fact a screen reader cannot read.
- **Constraints:** catalog strings only, the 4-point space scale, the type
  scale in `DESIGN.md`, and layout caps from tokens.

## Goals / Non-Goals

**Goals:**

- `main` passes the full suite again, and the specs describe the shipped
  layout.
- The owner decisions (D1 to D3, D5, D6, D11) land in code and spec.
  `DESIGN.md` records those that change the look.

**Non-Goals:**

- No new step page section and no change to section order or open rules.
- No change to the canvas, the Forms tab or the form editor.
- No change to the definition contract or any API.

## Decisions

### D1. The reading column takes the narrow layout cap (owner decision)

The step page column and the Fields view card both cap at `layout.capNarrow`
(`--layout-cap-narrow`, 61rem). The commit's 64rem is no token, and
`DESIGN.md` couples the card to the step page's column. Alternatives were
64rem for both, or 64rem for the page alone. The owner picked the token. The
checks rail keeps its own 52rem cap; nothing couples it to the step page.

### D2. Rail kind icons carry hidden words and a tooltip (owner decision)

Each kind icon sits in an `aria-hidden` wrapper whose `title` holds the
catalog word. The design language makes that word the icon's tooltip. A
visually hidden span with the same word sits beside it, inside the row's
button. The word then joins the row's accessible name.

The keys are `stepsRail.kindInitial` ("First step"),
`stepsRail.kindSubprocess` ("Calls another process") and `stepsRail.kindEnd`
("End"). The rail already compiles a `visuallyHidden` style; the spans reuse
it. Each span carries a `data-kind-mark` attribute, so a test can strip it.
A call step that is also the first step carries both marks. Alternatives were
pure decoration or no icons at all.

All three icons draw in slate (`colors.textMuted`). The commit drew the flag
in `accentOnMuted` on paper. The design language keeps that role for the
ledger ground, and the brief brings in no new color (my call).

### D3. The rail filter matches the visible name only (owner decision)

The rail filter compares the trimmed, lowercased query with the row's printed
label, the one `stepText` returns. That includes the "(unnamed step)"
placeholder. It never reads `step.key`. Every match then shows the typed text
on screen. The owner turned down the alternative, name plus key, because the
rail prints no key.

### D4. The query applies only while its input shows (my call)

The commit keeps the query in state when the step count drops to five or
fewer. The input then disappears while the query still hides rows. Nothing can
clear it. The query therefore applies only while the draft holds more than
five steps. One answer, "the query applies", drives both the rows and the
grips. A query that outlives the input hides no row and disables no grip.

### D5. The query clears where it would hide the step the author goes to (owner decision)

The rail's foot focuses a new step's row after Enter. A walk, a Fix or the
canvas can move the current step to any step. A filtered rail would hide
that row. Focus would fall nowhere, and the rail could not keep the current
row in view.

Two events therefore clear the query. One is a press on one of the foot's add
controls. The other is a change of the current step to a step the query does
not match. Typing a query that excludes the current step does not clear it.
That event changes only the query; the current step stays.

The owner picked the press over the commit on 2026-12-27. A clear at the
commit moved the rows during a press, and the rail lost that press. With a
clear at the add press, the full list stands before the author types the name.
Esc then leaves the filter empty, which the owner accepts.

Both clears must land before the commit's effects run. React runs a child's
effects before its parent's. The rail's scroll effect and the pending-focus
effect in `EditScreen.tsx` would otherwise look for a row one render too early.

The add press empties the query in its own event. A layout effect then brings
the current row back into view. It runs before the pending input scrolls
itself into view, so the input wins inside a capped rail.

A current-step move clears during render. The rail keeps the last
`currentStepId` it saw in state. When the new one names a hidden step, the
rail empties the query in that same render.

The name's commit still moves the list. The foot's input leaves, one row
arrives, and a sixth step brings the filter. A blur at mouse down ran that
commit, so the release missed the pressed row. The owner approved this rule.
While a name is open, a press on a rail row commits at release. It then
selects that row.

The row cancels the default action of mouse down, so the input keeps focus.
The row's click then moves focus to the row. That blur commits the name by the
same path as any blur, and the selection follows it. An empty name cancels, as
on any blur. A release outside the row leaves the name open. Tab, Enter and
Esc do not change.

The foot's add controls take the same guard (owner decision, 2026-12-27). A
press adds the typed step at release and opens the next name for the pressed
kind. Each press mounts a fresh input. The input's own settled flag and text
therefore never carry over, even for the same kind.

### D6. Grips stay disabled while the order must hold

A filtered list numbers rows by their place in the whole draft. A drag or a
keyboard move between two visible rows would land at a hidden position. The
grips therefore stay disabled while a query applies (D4), as in the commit.

The owner added a second case on 2026-12-27: an open name in the foot. A press
on a grip committed the name, the list moved, and the drag took another step.
Disabling alone does not stop that. A commit at mouse down enables the grips
again before the drag starts.

A disabled button also receives no mouse event. While a name is open, the grip
therefore takes no pointer events. The press reaches its row, and the row's
guard cancels mouse down. The name stays open, and nothing moves.

### D7. Typography follows the scale (my call)

The rail filter's input takes 14px, the control size `DESIGN.md`'s Inputs /
Fields entry states. The foot's name input already uses it, and
`e2e/pending-step-view.e2e.ts` pins it there. The commit's 13px goes. The
plugin envelope's legend takes the Legend style's 0.06em tracking. Its field
captions keep the Label style's 0.1em, which they already match.

### D8. Section headers mark their state twice, by design (kept from the commit)

A `ChevronDown` (open) or `ChevronRight` (closed) leads each section name, at
18px and a 1.75 stroke, `aria-hidden`. The button's `aria-expanded` stays the
state a screen reader reads. The open header keeps the current mark and adds
the ledger wash (`colors.surfaceMuted`).

### D9. Tests read structure over exact markup (my call)

The section parser takes the name span's text after stripping any `<svg>`
element. It still reads the first span of the header. The Form section's
`summary` helper reads the header's second span after the same strip. The
description test counts one text control, `<input` or `<textarea`. It bounds
the sentence by the first `<section` after the caption, since the kind
picker's fieldset now stands above Description.

The legend test matches `<legend[^>]*>What kind of source</legend>`. The
rail's `rowTexts()` helper strips every `data-kind-mark` span with its text,
then the tags. Its exact-match assertions then still prove that a row has no
summary line.

Each repaired test must still fail when the behavior it names breaks. The
implementer proves this once per test, with a mutation on a copy of the tree.
The shared tree stays untouched.

### D10. Above 64rem only the row list scrolls (my call, from review)

The commit made the rail filter and the foot sticky inside the rail's one
scroll box. Rows then scroll under them. `scrollIntoView` and the focus
scroll honor scroll padding, never a sticky box. A Fix could land a row under
the foot. The first row's focus ring would run under the rail filter.

Above 64rem the rail therefore becomes a frame. It is a flex column with
`overflow: hidden` in the 22rem column. Its middle child, a rows box, holds
the list, the empty sentence and the no-match sentence. That box takes
`flex: 1 1 auto`, `minHeight: 0`, `overflowY: auto`,
`overscrollBehavior: contain` and `padding` plus `scrollPadding` of
`focus.reach`. The rail filter stands above it and the foot below it, as
plain flex items. Neither takes `position: sticky`.

### D11. Below 64rem the foot ends the list (owner decision)

The 20rem narrow rail holds too little for a fixed foot and a fixed rail
filter. The owner picked this: below 64rem the foot scrolls with the list.
The rail filter stays at the rail's top at every width. Alternatives were a
28rem narrow cap, or both parts fixed at 20rem.

The same DOM serves both widths. Below 64rem the rail itself scrolls, capped
at 20rem. The rows box drops its own scroll and takes its content's height,
so the foot follows the list in flow. The rail filter takes `position:
sticky` at the rail's top, with a fixed block size. The rail's top scroll
padding equals that block size plus `focus.reach`. A scrolled or focused row
then never lands under it.

The rail also keeps a bottom scroll padding of
`focus.reach`, so the lowest row's ring stays whole.

Rows therefore pass under the rail filter during a free scroll below 64rem.
The owner accepted this on 2026-12-27. The rule there covers a row that takes
focus or scrolls into view.

A query the author changes puts the scrolling box back at its top. No match
then hides above it. The two clears of D5 do not.

### D12. A query announces its result (my call, from review)

A polite status region inside the rail reads "{shown} of {total} steps" while
a query applies, from one key, `stepsRail.filterStatus`. It reads nothing
without a query. The rail's keyboard-move region stays separate.

## Risks / Trade-offs

- [The rail filter's block size drifts from its scroll padding] → Both read
  one value. The browser check focuses the first row at 420px and finds its
  whole ring in view.
- [A cleared query surprises an author] → Only an add press and a move to a
  hidden step clear it. After an add press, Esc does not restore it. The owner
  accepts that loss.
- [61rem is narrower than 64rem] → Each masthead column loses about 1.5rem.
  The browser check reads a long German step name at 1280px.
- [The global `textarea` rule reaches participant forms] → It copies the
  `input` and `select` field rule the forms already meet. The browser check
  opens one participant form with a text area.

## Migration Plan

UI only, no stored data. Rollback is a revert of the merge commit.

## Open Questions

None.
