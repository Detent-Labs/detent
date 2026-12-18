# studio-canvas Specification

## Purpose

Interactive graph editing on the studio area of `packages/web`'s `/processes/:id/edit` screen
(see `studio-app`): a hand-rolled SVG canvas, not Mermaid and not a
graph-editing library, positioning steps by the draft's `layout` and letting
an author drag to reposition a step or drag-to-connect a path between two
steps. Node position writes to `EditorArea`'s `saveState.layout` (see
`process-drafts` for the server-side `layout` storage contract); path
creation writes through the Draft model's `mutate()`, the same surface
`PathsPanel`'s own "add path" action uses. Connection validity reuses
`checkPathTriggerConsistency` (see `definition-contract`) rather than
re-implementing the all-manual-or-all-automatic rule. The canvas adds no
authoring operation the panels can't already do — it is a faster way to
position and connect, not a new capability surface.

## Requirements

### Requirement: Step nodes are repositioned by dragging, and position persists as draft layout

<!-- antislop: allow synonym-rotation -->
<!-- "edit" in this file's later "canvas edit screen" term names a distinct UI surface, not a synonym choice against "update"/"change" below. -->
The canvas SHALL render each step of the loaded draft as a node positioned by
the draft's `layout` (`{ [stepId]: { x, y } }`, per `process-drafts`) and
SHALL let the user drag a node to a new position. A drag SHALL update
`layout` through the same local state (`EditorArea`'s `saveState`) that
`DraftToolbar` already reads for save — layout is not part of the Draft
model's `mutate()` surface panels use for body edits, since position was
never body — so the change is included in the draft's next save the same way
a `saveState.layout` change from any other source would be.

#### Scenario: Dragging a step updates local state

- **WHEN** a step node is dragged to a new position and released
- **THEN** `saveState.layout`'s entry for that step id reflects the new
  `{x, y}` before any save is issued

#### Scenario: A dragged position survives save and reload

- **WHEN** a step is dragged, the draft is saved, and the process is reopened
- **THEN** the step renders at the saved position

### Requirement: A step with no recorded layout position is auto-placed on load, without writing to the draft

A step id absent from the loaded draft's `layout` SHALL get a deterministic
on-screen position. The canvas computes it from a breadth-first traversal by
depth from `initialStep`. Depth selects the column. Traversal order among the
steps of one depth selects the row.

A computed position can overlap a step with a stored position. It SHALL then
move right until it clears every step. A step that only touches another
SHALL stay. Every other computed position SHALL stay where it is. A draft that
stores no position SHALL draw as it drew before this rule.

The computed position SHALL serve rendering only. A save before the step is
ever dragged SHALL leave `layout` without an entry for that step id. A connect
drag is the one exception, and its own requirement states what it stores.

#### Scenario: An empty layout still renders every step at a distinct position

- **WHEN** an author opens a draft with `layout: {}` and three or more steps
- **THEN** every step renders at a computed position and no two steps
  occupy the same coordinates

#### Scenario: An untouched auto-placed step is not persisted

- **WHEN** an author opens a draft with a step absent from `layout`
- **AND** edits an unrelated field through a panel, and the draft saves
- **THEN** the saved `layout` still has no entry for that step id

#### Scenario: Dragging an auto-placed step persists only that step

- **WHEN** a draft has two steps absent from `layout`
- **AND** the author drags only one of them before the save
- **THEN** the saved `layout` has an entry for the dragged step and still no
  entry for the other

#### Scenario: An auto-placed step clears a stored one

- **WHEN** a draft stores a position for "Review" on an automatic slot
- **AND** a new step's computed position is that same slot
- **THEN** the new step draws to the right of that slot, clear of every step
- **AND** no two steps occupy the same coordinates

#### Scenario: Only the overlapping step moves

- **WHEN** a stored step sits on the automatic slot of one step in a row
- **THEN** that one step moves right
- **AND** every other auto-placed step of the row draws where it drew before

#### Scenario: A touching step stays

- **WHEN** a stored step's edge touches an auto-placed step and overlaps none
- **THEN** every auto-placed step draws where it drew before

#### Scenario: A draft with no stored position keeps its drawing

- **WHEN** a draft with `layout: {}` opens
- **THEN** every step draws where it drew before this rule

### Requirement: Dragging to a step creates a path; dragging to empty canvas creates a step and a path

The canvas SHALL offer a connect handle on each step node. Releasing a
drag started from a terminal step's handle SHALL create neither a step
nor a path. This holds no matter where the release lands. It SHALL
surface the same inline rejection other rejected gestures already
surface. This check runs before any other check the gesture would
otherwise run.

The handle SHALL also carry a non-interactive visual state on a
terminal step. The rejection SHALL NOT be the first signal an author
sees.

A drag from a non-terminal step's handle can still target another step.
Releasing it there SHALL create a path from the source to the target.
It SHALL use the same path-creation method `PathsPanel`'s own "add
path" action already calls. It SHALL default to that step's existing
trigger type (manual or automatic) when one is already set.

Releasing a connect-handle drag over empty canvas SHALL first check
the candidate path's trigger consistency. This is the same
`checkConnection` check the drag-to-a-step gesture already runs.

When that check rejects the candidate, the release SHALL create
neither a step nor a path. It SHALL surface the same inline rejection
the drag-to-a-step gesture already shows for a rejected candidate.

When that check accepts the candidate, the release SHALL draw a pending
step at the drop point. The committed name SHALL create the step and a
path from the source step to it, in one write. Both SHALL use the same
methods `StepsRail`'s "add step" button and `PathsPanel`'s "add path"
action already call. A rejected candidate draws no pending step.

#### Scenario: A completed drag to an existing step creates a path

- **WHEN** a connect-handle drag starts on step A
- **AND** the developer releases the drag over step B
- **THEN** a path from A to B exists in the Draft model, creatable
  through the same call `PathsPanel` uses

#### Scenario: A completed drag to empty canvas creates a step and a path

- **WHEN** a connect-handle drag starts on step A
- **AND** the developer releases the drag over empty canvas
- **AND** the candidate path's trigger consistency passes
- **AND** the developer names the pending step and presses Enter
- **THEN** a new step exists at the drop point
- **AND** a path from A to that new step exists in the Draft model

#### Scenario: A trigger-inconsistent drag to empty canvas creates nothing

- **WHEN** a connect-handle drag starts on step A, which already carries
  an automatic path with no `priority`
- **AND** the developer releases the drag over empty canvas
- **THEN** no new step exists at the drop point
- **AND** no pending step stands there
- **AND** no new path exists in the Draft model
- **AND** the same inline rejection the drag-to-a-step gesture shows
  for a trigger-inconsistent candidate appears

#### Scenario: A drag from a terminal step's handle creates nothing

- **WHEN** a connect-handle drag starts on a terminal step
- **AND** the developer releases the drag over another step
- **THEN** no new path exists in the Draft model
- **AND** an inline rejection appears at the drop point

#### Scenario: A drag from a terminal step's handle to empty canvas creates nothing

- **WHEN** a connect-handle drag starts on a terminal step
- **AND** the developer releases the drag over empty canvas
- **THEN** no new step and no new path exist in the Draft model
- **AND** an inline rejection appears at the drop point

#### Scenario: A terminal step's connect handle renders as non-interactive

- **WHEN** the canvas renders a terminal step
- **THEN** that step's connect handle carries a visual state distinct
  from a non-terminal step's handle

### Requirement: A step dropped on a path lands inside that path

<!-- Why: "edit rail" is the glossary's one word for the creation palette. -->
<!-- antislop: allow synonym-rotation -->

A release of an edit-rail drag over a rendered path SHALL draw a pending step
there. The
committed name SHALL put the new step inside the path, between its source step
and its target. The canvas SHALL apply three draft mutations for it, in one commit.

The new step SHALL join `workflow.steps`. The dropped-on path SHALL retarget
its `to` to the new step's id. The new step SHALL take one path, pointing at
the id that path named before.

The retargeted path SHALL keep its `id`, its `key`, its guard and its
priority. It is the same path, and the guard on it still decides whether the
flow enters this branch.

The new path SHALL take the retargeted path's trigger, and nothing else from
it. It SHALL carry no guard and no priority. An automatic chain therefore
stays automatic, and a manual one stays manual.

A guardless automatic path is legal here without a priority. The new step
holds one path, and the priority rule binds two or more.

The insert SHALL clear the retargeted path's stored waypoints. The author
placed them for a route that ended somewhere else. `Arrange` discards
waypoints for that same reason.

The new step SHALL land at the drop point, snapped to the grid. The canvas
SHALL select it, as it selects a free-standing drop.

A step of kind `end` SHALL never land inside a path. A terminal step has no
outgoing path, so it cannot stand between two steps. A release of one over a
path SHALL place it free-standing, which is what it does today.

The topmost element under the pointer SHALL decide. A node draws over a path,
so a release where the two overlap places a free-standing step. A path with no
target draws no edge, so it SHALL never take an insert.

#### Scenario: A task step dropped on a path splits it

- **WHEN** the developer drags a Step from the edit rail
- **AND** releases it over the path from "Submit" to "Approve"
- **AND** names the pending step "Check" and presses Enter
- **THEN** the draft holds the step "Check" at the release point
- **AND** the "Submit" step's path names that new step as its target
- **AND** the new step holds one path naming "Approve"
- **AND** the canvas selects the new step

#### Scenario: The retargeted path keeps its guard and the new path takes the trigger

- **WHEN** the dropped-on path is automatic and carries a guard and priority 10
- **THEN** that path still carries the same guard and priority 10
- **AND** the new path is automatic, with no guard and no priority

#### Scenario: The insert clears the split path's waypoints

- **WHEN** the dropped-on path holds two waypoints in the draft layout
- **THEN** the layout holds none for that path after the insert
- **AND** the new path holds none of its own

#### Scenario: An end step drops free-standing over a path

- **WHEN** the developer releases an End from the edit rail over a path
- **AND** names the pending step and presses Enter
- **THEN** the draft holds a new terminal step at that point
- **AND** the path names the target it named before

### Requirement: A newly created path defaults to a name derived from its source and target steps

Path creation SHALL no longer default `key` to an empty string. It SHALL
no longer leave `label` absent either. `newPath()` is the one
path-creation method every path-creating gesture calls. Those gestures are
drag-to-connect, `PathsPanel`'s "add path" action, and `insertOnPath.ts`'s
step-dropped-on-a-path gesture. `newPath()` SHALL compute a default `key`
and `label` from the source step and the target step, at the moment of
creation.

The default `label` SHALL name the source step, then an arrow, then the
target step. Each step contributes its own label when it carries one
non-empty after trimming. A step with no such label contributes the
"unnamed step" placeholder. A step's key SHALL NOT stand in the label.

The default `key` SHALL be a slug built the same way. The slug SHALL
transliterate first, by the rule the process key derivation states. It SHALL
join its words with `-`. A side whose name slugs to an empty string SHALL
contribute the placeholder's slug instead. That way the joined `key` never
comes out empty.

Neither default
stays in sync with a later rename of either step. Each gets computed
once, at creation. Each stays freely editable afterward, like any other
path field.

A drag to empty canvas creates a new step as part of the same gesture. So
does a step dropped on an existing path, and the way-out menu's "A new
step". Each new step takes its name before it enters the draft. That
path's default SHALL come from that name. A step whose label is empty
SHALL contribute the "unnamed step" placeholder. An empty or arrow-only
string SHALL NOT stand in its place.

#### Scenario: A path dragged between two named steps gets a derived label

- **WHEN** a connect-handle drag from step "Manager review" to step
  "Finance sign-off" creates a path
- **THEN** the path's `label` reads "Manager review → Finance sign-off"
- **AND** the path's `key` is a non-empty slug derived from the same two
  steps

#### Scenario: A path between two punctuation-named steps still gets a non-empty key

- **WHEN** a connect-handle drag runs from step "!!!" to step "???"
- **THEN** each side contributes the placeholder's slug, and the path's
  `key` is non-empty

#### Scenario: PathsPanel's "add path" action stays disabled with no target chosen

- **WHEN** the developer opens `PathsPanel` for a step and has not yet
  chosen a target in the new target selector
- **THEN** the "add path" action stays disabled
- **AND** the panel creates no path

#### Scenario: A path added through the Paths tab gets the same derived default

- **WHEN** the developer chooses a target step in `PathsPanel`'s target
  selector, then uses the "add path" action
- **THEN** `newPath()` computes the new path's `key` and `label` from the
  currently selected step and the chosen target
- **AND** this matches how a canvas drag computes them from its own
  source and target
- **AND** neither field ends up empty or absent
- **AND** the target selector resets to no selection, ready for the next
  path

#### Scenario: Renaming a step afterward does not touch an existing path's label

- **WHEN** a path's default `label` came from a step's label at creation
- **AND** the developer later renames that step
- **THEN** the path's `label` stays what it was, unchanged by the rename

#### Scenario: A drag to empty canvas derives its default from the new step

- **WHEN** a connect-handle drag from step "Submit" to empty canvas creates
  both a new step and a path to it
- **AND** the developer names the new step "Approve" before it enters the draft
- **THEN** the path's `label` reads "Submit → Approve"
- **AND** the path's `key` reads `submit-approve`

#### Scenario: A path to a freshly created, unnamed step falls back to a placeholder

- **WHEN** the JSON surface adds a step with no `key` and no `label`
- **AND** a gesture then connects a new path to that step
- **AND** that path either ends at the step or starts from it
- **THEN** the new path's default `label` names the step with the
  "unnamed step" placeholder, on whichever side it sits. It is not an
  empty or arrow-only string
- **AND** the placeholder is the same one `CanvasView.tsx`'s own
  `stepLabel()` helper already falls back to

#### Scenario: A path inserted on a path whose target no longer exists falls back for the target side

- **WHEN** the step-dropped-on-a-path gesture runs on a path whose `to`
  names a step the draft no longer holds. This is a pure-function edge.
  The canvas draws no edge for such a path, so the gesture cannot fire
  there in production
- **THEN** the derivation falls back to the "unnamed step" placeholder for
  the target side
- **AND** the new path keeps the original `to` id

#### Scenario: A path from a step with an umlaut keeps the letter's reading

- **WHEN** a connect-handle drag runs from step "Prüfung" to step
  "Abschluss"
- **THEN** the path's `label` reads "Prüfung → Abschluss"
- **AND** the path's `key` reads `pruefung-abschluss`

#### Scenario: A step with a key and no label contributes the placeholder

- **WHEN** an author creates a path from a step whose label is empty and
  whose key reads `review`
- **THEN** the path's `label` names that side with the "unnamed step"
  placeholder
- **AND** the label does not contain `review`

### Requirement: A path draws as the drop target under an edit-rail drag

While an edit-rail drag runs, the path under the pointer SHALL render in a
drop-target state. That state is the affordance the gesture has. The canvas
SHALL add no permanent control to an edge for it.

At most one path SHALL carry the state. It SHALL clear on release, and as soon
as the pointer leaves the path.

The state SHALL differ from a plain path in stroke weight as well as in color.
The signal then does not rest on color alone.

A drag carrying an `end` step SHALL draw the state on no path. Such a step
never lands inside one, so nothing may suggest that it does.

The state SHALL NOT move the way out's sentence. It SHALL NOT
add a second control at the route midpoint. A selected path already carries a
waypoint handle there.

#### Scenario: The path under the pointer marks itself

<!-- antislop: allow synonym-rotation -->
<!-- Why: the line repeats the live spec's wording verbatim; this change edits another sentence of the block. -->
- **WHEN** the developer holds a Step from the edit rail over a path
- **THEN** that path renders in the drop-target state
- **AND** every other path renders unchanged

#### Scenario: The state clears when the pointer moves off

- **WHEN** the pointer moves from the path to empty canvas
- **THEN** no path renders in the drop-target state

#### Scenario: An end step marks nothing

- **WHEN** the developer holds an End from the edit rail over a path
- **THEN** no path renders in the drop-target state

### Requirement: A connection that would break the all-manual-or-all-automatic rule is rejected inline

Before creating a path from a drag-to-connect drop, the canvas SHALL check
the candidate against the same trigger-consistency and priority-uniqueness
rule the engine's structural validation already enforces (a step's paths are
all-manual or all-automatic; automatic paths carry a unique `priority`),
using one shared predicate rather than a re-implementation. A candidate that
violates it SHALL be rejected — no path created — and the reason SHALL be
shown at the drop location.

#### Scenario: A manual connection is rejected on an all-automatic step

- **WHEN** a drag-to-connect drop targets a source step whose existing paths
  are all automatic, offered as a manual path
- **THEN** no path is created and a reason is shown at the drop point

#### Scenario: An automatic connection is rejected on an all-manual step

- **WHEN** a drag-to-connect drop targets a source step whose existing paths
  are all manual, offered as an automatic path
- **THEN** no path is created and a reason is shown at the drop point

#### Scenario: A consistent connection succeeds

- **WHEN** a drag-to-connect drop's trigger type matches the source step's
  existing paths (or the source step has no paths yet)
- **THEN** the path is created

### Requirement: A new path takes the trigger its source step already uses

A new path SHALL take its trigger from its source step, whichever surface
creates it. The canvas's connect drag and the step page's "add path" action
SHALL apply one rule. A source step of type `subprocess` gets `automatic`.
Any other source step with paths gets the trigger of its first path. A source
step with no path gets `manual`.

A step's paths are all manual or all automatic. A subprocess step's paths are
all automatic. The rule keeps a new path from making the step invalid at the
moment of creation.

#### Scenario: Add path on a step with automatic paths

- **WHEN** the developer picks a target on a step with automatic paths
- **AND** uses the step page's "add path" action
- **THEN** the new path is automatic

#### Scenario: Add path on a subprocess step

- **WHEN** the developer uses "add path" on a step of type `subprocess`
- **THEN** the new path is automatic, whatever paths the step already holds

#### Scenario: Add path on a step with no path

- **WHEN** the developer uses "add path" on an ordinary step with no path
- **THEN** the new path is manual

#### Scenario: A connect drag from a subprocess step

- **WHEN** an author drags a connection from a subprocess step that has no path
- **THEN** the new path is automatic

### Requirement: Path lines visually encode trigger type, automatic-path priority, and terminal outcomes

An automatic path SHALL render as a solid line and a manual path as a dashed
line.

A path SHALL carry one sentence on its line, in the author's words. A guarded
path reads "Only if" and its condition. A step can have two or more automatic
paths. A guarded one there leads with its place in the order, as in "First,
only if". The guardless default there reads "Otherwise". A guardless manual path, and a lone guardless automatic
path, have no sentence.

The place SHALL count the step's automatic paths by `priority`, lowest first.
A guarded path with no `priority` SHALL read "Only if" alone. No path SHALL
draw a number badge or an "else" marker.

The condition SHALL read in the condition builder's clause words. A
condition with no readable row, and source that does not parse, SHALL read "a
hand-written rule holds". A raw row beside readable rows reads "a hand-written
rule", as the builder's sentence does. The sentence SHALL NOT carry CEL
source.

A terminal step SHALL carry an end stamp. A terminal step bound to a
contract `outcome` SHALL carry that outcome's whole name on the stamp.

#### Scenario: Automatic and manual paths are visually distinct

- **WHEN** a step has an automatic path and, on a different step, a manual
  path
- **THEN** the automatic path renders solid and the manual path renders
  dashed

#### Scenario: Automatic path priority is visible

- **WHEN** a step has two guarded automatic paths at priorities 10 and 20,
  and one guardless default
- **THEN** the first reads "First, only if" and its condition, and the second
  reads "Second, only if" and its condition
- **AND** the default reads "Otherwise"
- **AND** no number and no "else" draws on any of the three lines

#### Scenario: A terminal step shows its bound outcome

- **WHEN** a terminal step is bound to an `outcome` in a contracted process
- **THEN** the step's end stamp carries that outcome's whole name

#### Scenario: A manual path's guard reads as a sentence

- **WHEN** a manual path carries the guard `data.amount > 1000.0` over a field
  labelled "Amount"
- **THEN** its line reads "Only if Amount is greater than 1,000"

#### Scenario: An unreadable guard prints no CEL

- **WHEN** a path's guard reads `size(data.amount) > 3`, which no row of the
  builder reads
- **THEN** its line reads "Only if a hand-written rule holds"
- **AND** the guard's source text appears nowhere on the canvas

### Requirement: A canvas stamp names its fact in words

The start stamp SHALL read "Start". An end stamp SHALL read "End", or "End:"
and the whole outcome name. A stamp SHALL never cut a word or print a lone
symbol.

A stamp SHALL be a straight rectangle across the node's top edge. It SHALL
read in the uppercase mono stamp face, at 11px or above. A long stamp SHALL wrap to a
second line rather than clip. The stamp SHALL leave the accessibility tree;
the node's accessible name carries its words.

#### Scenario: The start stamp reads its word

- **WHEN** the canvas renders the draft's initial step
- **THEN** that node's stamp reads "Start"

#### Scenario: An end stamp carries the whole outcome

- **WHEN** the canvas renders an end step bound to the outcome `rejected`
- **THEN** its stamp reads "End: rejected", in the stamp's uppercase face
- **AND** no stamp on the canvas reads "REJE" or "•"

#### Scenario: An end with no outcome reads End

- **WHEN** the canvas renders an end step bound to no outcome
- **THEN** its stamp reads "End"

#### Scenario: A long outcome wraps

- **WHEN** an end step binds an outcome name wider than its corner of the
  node
- **THEN** the stamp takes a second line, and every letter of the name shows

#### Scenario: A stamp stays out of the accessibility tree

- **WHEN** the canvas renders a stamp
- **THEN** the stamp carries `aria-hidden`
- **AND** the node's accessible name carries the stamp's words

### Requirement: A way out's sentence wraps on its line

A way out's sentence SHALL wrap over up to six lines. It SHALL sit on its
way out's route, as near the route's midpoint as the room allows. Its width
SHALL stay within a fixed floor and cap.

A sentence longer than six lines SHALL end in an ellipsis. It SHALL carry
the full sentence as its hover title, and only where the lines cut it.

A press on the sentence SHALL select its way out, as a press on the line
does.

#### Scenario: A long condition wraps rather than cuts

- **WHEN** a way out's sentence reads "Only if Amount is greater than 1,000
  and Cost centre is “Finance”"
- **THEN** the sentence shows whole over two or more lines
- **AND** it has no hover title

#### Scenario: A sentence past six lines keeps its full text

- **WHEN** a way out's sentence needs more than six lines at its width
- **THEN** the sixth line ends in an ellipsis
- **AND** the hover title carries the sentence untruncated

#### Scenario: The sentence centres on the route where it has room

- **WHEN** a way out's route crosses open canvas at its midpoint
- **THEN** the sentence's block centres on that midpoint

### Requirement: A way out's sentence clears the nodes, the stamps and the other sentences

A sentence SHALL NOT cover a node, a stamp or another sentence where it can
avoid them. A narrower width or a place further along its route avoids
them. The sentence SHALL first slide along its route or across it at its widest
width. Only then SHALL it narrow and take more lines. Its line SHALL stay
inside its block. Where
nothing avoids them, the sentence SHALL take the place that covers least.

#### Scenario: A sentence clears the nodes in a tight column gap

- **WHEN** two steps stand side by side with the 60-unit gap Arrange leaves
- **AND** the way out between them carries a 39-character sentence
- **THEN** the sentence stands inside the gap, over more lines
- **AND** it covers neither step's label nor any stamp

#### Scenario: Two sentences in one gap stand apart

- **WHEN** two ways out run through the same column gap, one above the other
- **THEN** their sentences slide apart along their routes, and neither covers
  the other

### Requirement: The connect handle explains its gesture

The connect handle SHALL carry a hover tooltip that says what a drag from it
does. It reads: "Drag to a step to add a way out, or to empty space to add a
new step." An end step's handle SHALL read: "An end has no way out."

Each docking point's press target SHALL reach 12px outward from the node's
border and 6px inward. That holds at a canvas scale of 1. Neighbouring targets meet
halfway along a side, and the nearer point takes the press. A press deeper
inside the node SHALL move the step, as it does today. The cursor SHALL read
as a crosshair, and as not-allowed on an end step.

A press target is smaller than 24px on both axes. The way-out menu SHALL add
a way out from the canvas itself, with no small target. That is the
equivalent control WCAG 2.5.8 allows for a target under its floor.

#### Scenario: Hovering the handle names the gesture

- **WHEN** the author rests the pointer on a task step's connect handle
- **THEN** the tooltip names both drags: to a step, and to empty space
- **AND** the cursor is a crosshair

#### Scenario: An end step's handle says why it does nothing

- **WHEN** the author rests the pointer on an end step's connect handle
- **THEN** a tooltip reads "An end has no way out."
- **AND** the cursor reads not-allowed

#### Scenario: The handle is easy to hit

- **WHEN** the author presses 10px outward from a docking point on a node's
  right side, at a canvas scale of 1
- **THEN** the press starts a connect drag

#### Scenario: A press inside the node moves the step

- **WHEN** the author presses 10px inside a node's border and drags
- **THEN** the step moves, and no connect drag starts

### Requirement: The connect handle draws above the way-out sentences

The connect handle SHALL draw above every way-out sentence, so a sentence
never takes its press.

#### Scenario: A sentence beside a handle leaves the drag alone

- **WHEN** a sentence in a 60-unit column gap reaches the source step's
  connect handle
- **AND** the author presses the handle and drags to another step
- **THEN** the drag adds a way out, as it does from a clear handle

### Requirement: A double-click opens the step on the Steps tab

A double-click on a step node SHALL select that step. It SHALL open the Steps
tab on it, as Enter on a focused node does. A double-click on a way out's
line or sentence SHALL open its source step's Ways out. That way out SHALL be
the selected one, as after Enter on a focused path.

A single click SHALL still select alone and leave the author on the canvas.
A double-click on a waypoint handle SHALL still delete that waypoint, and
SHALL open nothing.

#### Scenario: A double-click on a node opens its step

- **WHEN** the author double-clicks the node of the step "Review"
- **THEN** the Steps tab opens with "Review" as the current step

#### Scenario: A double-click on a way out opens Ways out

- **WHEN** the author double-clicks the line of the way out "Approve" from
  "Review"
- **THEN** the Steps tab opens on "Review", with Ways out open and "Approve"
  selected

#### Scenario: Ways out reopens for the way out already selected

- **WHEN** the author selected the way out "Approve", then folded Ways out
  on the step page
- **AND** the author double-clicks "Approve" on the Map tab
- **THEN** the step page opens with Ways out open again

#### Scenario: A double-click on a waypoint opens nothing

- **WHEN** the author double-clicks a waypoint handle on the selected way out
- **THEN** the waypoint goes, and the Map tab stays open

### Requirement: The midpoint handle opens its way out on a double-click

The selected way out's midpoint handle can stand over its sentence. A
double-click on that handle SHALL open the way out, as a double-click on its
line does. It SHALL NOT add a waypoint.

#### Scenario: The midpoint handle passes a double-click on

- **WHEN** the author selected a way out whose sentence sits at its
  midpoint, under the midpoint handle
- **AND** the author double-clicks that handle
- **THEN** the step page opens on the way out's source step, with Ways out
  open

### Requirement: The canvas supports pan and zoom over the process graph

The canvas SHALL support panning by dragging empty canvas space. The canvas
SHALL support zooming through scroll or wheel input. The canvas SHALL offer a
"fit to view" control that frames every step. This SHALL reuse
`@panzoom/panzoom`. `packages/editor`'s read-only graph view used that same
library for the same purpose, before this repository dropped
`packages/editor`.

"Fit to view" SHALL frame every step at whatever zoom level it selects. The
control SHALL reduce the zoom level for a graph too wide at level 1. Every
step SHALL still land inside the visible area.

The result SHALL NOT depend on the pan and zoom state the author starts from.
Two activations in a row SHALL leave the same framing.

Only the canvas edge SHALL clip the graph. No element between the two SHALL.
A step outside the drawing surface's own bounds SHALL still come into view.
It comes into view once the zoom level drops far enough to hold it.

The framed area SHALL cover more than the step rectangles. It SHALL cover
what a step draws beside its rectangle. That includes the start arrow and
the start stamp beside the initial step. It also includes the terminal
stamp above a terminal step. It SHALL also keep the framed content clear of
any control the canvas overlays on itself, such as the toolbar.

The entire visible canvas area SHALL stay interactive for panning and
zooming. This holds at any pan or zoom state the canvas currently holds. A
drag or a scroll started anywhere inside the visible canvas SHALL move or
scale the graph the same way. This holds regardless of where the graph
itself currently sits, or how much the current zoom level has shrunk it.

#### Scenario: Fit to view frames all steps

- **WHEN** an author activates "fit to view"
- **THEN** every step in the current draft is within the visible canvas area

#### Scenario: Fit to view frames a graph wider than the canvas

- **WHEN** an author activates "fit to view" on a canvas too narrow for the
  graph at zoom level 1
- **THEN** every step sits inside the visible canvas area, with no step
  clipped at an edge

#### Scenario: Fit to view frames a graph outside the drawing surface

- **WHEN** a draft holds steps beyond the drawing surface's own bounds, and an
  author activates "fit to view"
- **THEN** every step renders inside the visible canvas area, at whatever
  reduced zoom level holds them all

#### Scenario: Fit to view repeats without drift

- **WHEN** an author activates "fit to view" twice in a row
- **THEN** the second activation leaves the same zoom level and the same pan
  offset as the first

#### Scenario: Fit to view keeps the toolbar off the graph

- **WHEN** an author activates "fit to view"
- **THEN** no step, start arrow, start stamp or terminal stamp comes to rest
  under the toolbar

#### Scenario: Panning works from the margin a zoomed-out graph leaves behind

- **WHEN** "fit to view" has reduced the zoom level, leaving empty canvas
  space between the graph and the canvas edge
- **AND** an author starts a drag inside that empty space, on any side of
  the graph
- **THEN** the drag pans the graph, the same as a drag started over the
  graph itself

#### Scenario: Zooming by wheel works from anywhere over the canvas

- **WHEN** the current pan and zoom state leaves empty canvas space beside
  the graph
- **AND** an author scrolls the wheel while pointing at that empty space
- **THEN** the graph zooms, the same as a wheel scroll pointed at the graph
  itself

#### Scenario: The toolbar keeps its own click and scroll behavior

- **WHEN** an author clicks "Fit to view", or scrolls the wheel while
  pointing at the toolbar
- **THEN** the click activates "Fit to view" and the scroll does not pan or
  zoom the graph

### Requirement: The canvas centers the graph automatically the first time a draft's steps render

The canvas SHALL settle the automatic fit once, the first time it is visible.
A draft holding steps then SHALL frame as an explicit "fit to view" frames it.
A draft holding none SHALL count as fitted, and no later step in that mount
SHALL trigger the pass. A step added while the canvas is hidden fits then.

After that first time, an edit SHALL NOT trigger the pass, and the author's own
pan and zoom survive. An author SHALL be able to pan or zoom from the first
frame.

#### Scenario: A draft with steps centers on open, with no author action

- **WHEN** the author opens a draft holding one or more steps
- **THEN** the canvas renders already framed, matching an explicit
  "fit to view" activation, with no action from the author

#### Scenario: A later edit does not re-trigger the automatic fit

- **WHEN** the automatic fit has already run
- **AND** the author pans, zooms, or edits the graph afterward
- **THEN** no further automatic fit occurs during that mount
- **AND** the author's own pan and zoom state persists

#### Scenario: An empty draft renders with no automatic fit

- **WHEN** the author opens a draft with no steps yet on the Map tab
- **THEN** the canvas renders at its default pan and zoom
- **AND** no step the author adds later in that mount triggers an automatic fit

#### Scenario: The first step of an empty draft stays where the author named it

- **WHEN** the author opens a draft with no steps on the Map tab
- **AND** presses Add step, types "First" and presses Enter
- **THEN** the step "First" stands in the canvas where its pending step stood
- **AND** the canvas keeps its pan and zoom

#### Scenario: A step added on another tab fits when the Map tab first opens

- **WHEN** the author opens a draft with no steps on the Steps tab
- **AND** adds a step there, then opens the Map tab
- **THEN** the canvas renders framed, matching an explicit "fit to view"
  activation

#### Scenario: The canvas is fully interactive right after the automatic fit

- **WHEN** the automatic fit has just run on opening a draft
- **AND** the author starts a drag in canvas space the automatic fit left
  empty beside the graph
- **THEN** the drag pans the graph

### Requirement: The canvas introduces no authoring operation unavailable through the panels

<!-- Why: the copied paragraphs repeat the base spec's wording; remove and delete name two controls. -->
<!-- antislop: allow sentence-length passive-voice synonym-rotation -->

Every mutation the canvas can trigger SHALL have an existing panel-based
equivalent. Those mutations are positioning a step, connecting a path,
inserting a step into a path, and deleting a selection. The canvas SHALL NOT
be the only way to perform any authoring operation. Deletion keeps its panel
route. The step page's own remove control removes each step the canvas bar's
delete control removes.

The insert gesture holds to this rule by composition. It performs no mutation
the panels lack. The rail's own existing step-creation drag creates the step.
Then `PathsPanel` retargets the source step's existing path to the new step.
It also adds a new path on it, naming the old target. Both are
already-existing panel actions.

The canvas spends one gesture where the panels spend four operations, and
reaches the same draft.

Selection, traversal and connecting two steps answer the keyboard on the
canvas itself. The way-out menu is the connect drag's keyboard route there. The
panel route stays a keyboard equivalent beside it. Every other drag keeps the
panel route as its keyboard equivalent.

#### Scenario: A step and its paths remain deletable without the canvas

<!-- Why: the scenario repeats the base spec's own wording, character for character. -->
<!-- antislop: allow passive-voice synonym-rotation -->
- **WHEN** a step or path is deleted through its panel
- **THEN** the deletion succeeds identically to before this change, with no
  canvas-only deletion affordance introduced

#### Scenario: The panels reach an inserted step's end state

<!-- Why: this scenario repeats the base spec's own wording; the rail carries that name on the screen. -->
<!-- antislop: allow synonym-rotation -->
- **WHEN** the developer drags a Step from the edit rail onto empty canvas
- **AND** retargets the source step's path to it in `PathsPanel`
- **AND** adds a path on the new step naming the old target
- **THEN** the draft matches what one drop on that path produces
- **AND** it differs in the new step's position and the cleared waypoints

#### Scenario: A way out added from the keyboard has a panel route too

- **WHEN** a keyboard author adds a way out from "Review" to "Booking Error"
  through the way-out menu
- **THEN** the step page's Ways out section can add the same way out from the
  keyboard
- **AND** that way out takes the same trigger, name and key

<!-- Why: a MODIFIED block keeps the base heading and every base scenario word for word. -->
<!-- antislop: allow passive-voice -->

### Requirement: The canvas is keyboard-operable, and traversal follows the paths

The canvas SHALL be one stop in the page's tab order. Entering it SHALL place
focus on the entry point the rule below defines. A roving `tabindex` SHALL
move focus inside it, so no node takes a stop of its own.

Each step node SHALL carry `role="button"`, an `aria-label` and that roving
`tabindex`. The `<svg>` SHALL carry `role="application"`, an `aria-label`
naming the graph, and a `tabindex` of its own. The role is load-bearing: a
screen reader's browse mode otherwise consumes an arrow key before the
element's handler sees it.

Arrow keys SHALL move focus. Right SHALL follow an outgoing path. Left SHALL
follow an incoming path. Up and Down SHALL move through the draft's step
order, the order `workflow.steps` holds. Enter SHALL select the focused step
and open the Steps tab on it.

A pointer press SHALL select alone and leave the author on the canvas. A
shift-click builds a set there, and the delete control acts on one. A
double-click is the pointer's route to the Steps tab.

Escape SHALL move focus to the `<svg>`, which carries the `tabindex` that call
needs. Escape SHALL also move the roving stop itself. The `<svg>` takes
`tabindex="0"`, and every node, path and box drops to `-1`. Tab then leaves
the canvas rather than re-entering it. Re-entering the canvas SHALL land on
that root. An arrow key from a root focus SHALL move to the entry point.

A pointer press SHALL move the roving stop to what it presses. A node press
SHALL take a step focus. A path press SHALL take a path focus, entered through
its source. A disclosure press SHALL take that group's focus.

Without that move an arrow key walks from whatever the keyboard last touched.
Enter binds for a step focus and a path focus alone. A disclosure press
therefore leaves no stop a following Enter also answers.

A key press originating inside a text-entry field SHALL NOT reach the canvas
handler. The exclusion SHALL read the event's target. A disclosure button the
canvas draws is not such a field. An arrow key and Escape SHALL reach the
handler from one.

Focus SHALL alternate between a step and a path. Right from a step SHALL move
to that step's first outgoing path, and Right again to that path's target
step. Left from a step SHALL move to its first incoming path, and Left again
to that path's source step. Right from a path SHALL move to its target step,
whichever end the author arrived through. Left from a path SHALL move to its
source step, on the same rule.

Focus SHALL NOT wrap at a boundary. Right on an end step SHALL move nothing,
and Left on the initial step SHALL move nothing. Down on the last step in the
draft order and Up on the first SHALL move nothing. The same holds at either
end of a fan.

The step's `aria-label` SHALL name four things in order. They are the text its
node prints, its kind, its count of ways out and its stamps' words. It SHALL NOT name the step's
key. The kind SHALL read the phrase the step page's kind control prints. The
count SHALL cover the reachable paths alone, and SHALL read "way out" or
"ways out" in agreement with it.

#### Scenario: Tab reaches the canvas and lands on the initial step

- **WHEN** a keyboard author tabs into the canvas
- **THEN** focus lands on the draft's initial step, and the canvas takes one
  stop rather than one per node

#### Scenario: Right walks an outgoing path to its target

- **WHEN** focus sits on a step carrying one outgoing path, and the author
  presses Right twice
- **THEN** focus moves to that path, then to the path's target step

#### Scenario: Left walks an incoming path back to its source

- **WHEN** focus sits on a step carrying one incoming path, and the author
  presses Left twice
- **THEN** focus moves to that path, then to the path's source step

#### Scenario: A step with several outgoing paths reaches each of them

- **WHEN** focus sits on a step carrying three outgoing paths, the author
  presses Right, and then presses Down twice
- **THEN** focus visits the three paths in fan order
- **AND** Right from any of them reaches that path's target

#### Scenario: Up and Down reach a step no path touches

- **WHEN** a draft holds a step with no incoming and no outgoing path
- **THEN** Up and Down still reach it, because they walk the draft's step
  order rather than the graph

#### Scenario: The boundary moves nothing

- **WHEN** focus sits on an end step and the author presses Right
- **THEN** focus stays where it is, and no wrap to another step happens

#### Scenario: Enter selects the focused step

- **WHEN** focus sits on a step and the author presses Enter
- **THEN** that step becomes the selection, and the Steps tab opens on it
- **AND** a click on the node takes the selection alone, keeping the author on
  the canvas

#### Scenario: An arrow key leaves a focused group box

- **WHEN** focus sits on a group box's disclosure button and the author
  presses Down
- **THEN** the canvas handler receives that key, and focus moves on through
  the step order

#### Scenario: A pointer press moves the roving stop

- **WHEN** the author clicks a node other than the focused one, then presses
  Right
- **THEN** focus walks from the clicked node
- **AND** a click on a disclosure moves the stop there, so Enter then toggles
  the group alone

#### Scenario: Escape leaves the canvas, and an arrow key re-enters it

- **WHEN** the author presses Escape on a focused node, then Tab, then
  Shift+Tab, then Right
- **THEN** Escape puts the stop on the `<svg>`, and Tab leaves the canvas
- **AND** Shift+Tab lands on the `<svg>`, and Right moves to the entry point

#### Scenario: A screen reader names a terminal step in full

- **WHEN** focus reaches an end step labelled "Approved", keyed `approved`,
  carrying outcome `approved` and no outgoing path
- **THEN** its accessible name reads "Approved, An end, 0 ways out, End:
  approved"
- **AND** the key `approved` stands in it only as the outcome's name

#### Scenario: A step carrying one path announces the singular

- **WHEN** focus reaches a step carrying exactly one outgoing path
- **THEN** its accessible name reads "1 way out", never the plural
<!-- "function" here is the mathematical sense; "method" elsewhere names a TypeScript method. -->
<!-- antislop: allow synonym-rotation -->

### Requirement: The traversal is a total function over a deep-partial draft

The traversal reads a `Draft`. `DraftOf` makes that type optional at every
level. Every field the traversal touches MAY therefore be absent while an
author edits. The definition contract's fan invariants hold for a published
`ProcessBody`, validated at publish time. This rule SHALL NOT rest on them,
and SHALL define an outcome for every input below.

A focus SHALL name one of four things: a step, a path, a group, or the `<svg>`
root. The collapsed-group rule returns the third. The entry-point rule returns
the third or the fourth.

A step carrying no `id` SHALL be unreachable. It SHALL hold no place in the
Up/Down order. A path carrying no `id`, and a path carrying no `to`, SHALL
each be unreachable in the same way. The canvas already draws none of the
three as an identified element.

A path whose owning step carries no `id` SHALL be unreachable too. The canvas
draws no path at all for such a step, whatever that path itself carries.

A path SHALL resolve both ends. A path whose `to` names no step in
`workflow.steps` SHALL be unreachable. So SHALL a path whose source and target
sit in one collapsed group. The canvas draws neither.

A group SHALL draw a box only where two of its members resolve to steps the
draft holds. Below that it draws none, hides none of its members, and offers
no entry point. Its members stay drawn and reachable, so the traversal SHALL
NOT read a group's collapsed flag alone.

Fan order SHALL take the step's own `paths` array as its base, filtered to the
reachable paths. One condition SHALL admit `priority` as a refinement. Every
path in the fan carries `trigger: "automatic"`. And every one carries a
`priority` that no sibling in the fan repeats. The fan SHALL then order by
`priority`, ascending.

A fan that fails that condition SHALL keep array order. Three shapes fail it:

- a fan mixing manual and automatic paths
- a fan where one `priority` is absent
- a fan where two paths share one `priority`

A path carrying no `trigger` SHALL keep its array place. Its presence SHALL
put its whole fan into array order. No ordering comparison SHALL read an
absent `priority`.

The entry point SHALL resolve in four steps. It is `workflow.initialStep`
where that names a reachable step. Otherwise the first reachable step in
`workflow.steps` order. Otherwise the first group box the canvas draws.
Otherwise the `<svg>` itself, which SHALL then carry `tabindex="0"` so the
canvas keeps its stop. Where `initialStep` names a step hidden inside a
collapsed group, the entry point SHALL be that group's box.

Where the current focus stops being reachable, the focus SHALL fall back to
that entry point. Collapsing the group around the focused step is one such
case. Deleting the focused step or its path from a panel is another. Some
element inside the canvas SHALL always carry the tab stop.

#### Scenario: A fan missing one priority keeps array order

- **WHEN** a step carries three automatic paths and one of them declares no
  `priority`
- **THEN** the fan walks in the order the step's own `paths` array holds,
  and no comparison reads the absent value

#### Scenario: A fan repeating one priority keeps array order

- **WHEN** two automatic paths on one step declare the same `priority`
- **THEN** the fan walks in the step's own array order

#### Scenario: A mixed fan keeps array order

- **WHEN** a step carries one manual path and one automatic path
- **AND** the contract forbids that fan in a published body, while a draft
  can still hold it
- **THEN** the fan walks in the step's own array order, and the traversal
  raises nothing

#### Scenario: An id-less step and an id-less path are unreachable

- **WHEN** a draft holds a step with no `id`, and another step holds a path
  with no `id`
- **THEN** neither takes focus, and neither holds a place in any order

#### Scenario: A path on an id-less step is unreachable

- **WHEN** a step carrying no `id` holds a path with an `id`, a resolvable
  `to`, and both ends outside any collapsed group
- **THEN** that path takes no focus, because the canvas draws no path for a
  step with no `id`

#### Scenario: A draft with no initial step still enters

- **WHEN** a draft declares no `workflow.initialStep`
- **THEN** the entry point is the first reachable step in `workflow.steps`
  order

#### Scenario: A draft with no reachable step keeps its tab stop

- **WHEN** a draft holds no reachable step and no group
- **THEN** the entry point is the `<svg>`, which carries `tabindex="0"`, so
  the canvas stays in the page's tab order

#### Scenario: Collapsing the group around the focused step keeps the stop

- **WHEN** the focused step disappears, because the author collapsed the group
  holding it or deleted it from a panel
- **THEN** the focus falls back to the entry point, and one element inside the
  canvas still carries `tabindex="0"`

### Requirement: A path is a focusable control carrying its own name

Each path SHALL be a focusable control with `role="button"`, a roving
`tabindex` and an `aria-label`. Activating a path SHALL resolve to that path's
source step. The step page then holds that source step, with Ways out open on
that way out.

The guard label's own `<div>` SHALL leave the accessibility tree. A pointer
already reaches the path anywhere along its route. The edge group's own
handler and its full-route hit area do that today. What the canvas lacks is a
tab stop, a role and a name. The path itself now carries all three.

The path's `aria-label` SHALL name its label, its source step, its target
step, its trigger and its sentence. The trigger reads "a person chooses" or
"happens by itself". The sentence slot SHALL take the sentence
the line draws, its place in the order included. A path with no sentence
SHALL say "no condition". The name SHALL NOT carry the trigger's enum value,
a `priority` number or CEL source.

While focus sits on a path, Up and Down SHALL walk the fan the author arrived
through. A path entered from its source SHALL walk that source's outgoing
set. A path entered from its target SHALL walk that target's incoming set.

#### Scenario: A keyboard author reaches a path's guard

- **WHEN** a keyboard author moves focus to a path and presses Enter
- **THEN** the step page opens on that path's source step, and the author can
  change the guard it carries

<!-- The scenario name repeats the live spec's; a MODIFIED block cannot rename a scenario. -->
#### Scenario: An automatic path announces its priority

- **WHEN** focus reaches the first of two automatic paths, carrying
  `priority: 10` and a guard
- **THEN** its accessible name carries the label, both step names, "happens
  by itself" and "First, only if" with the condition
- **AND** the number 10 stands nowhere in it

<!-- antislop: allow negation-habit -->
<!-- Why: the scenario name repeats the live spec's; a MODIFIED block cannot rename a scenario. -->
#### Scenario: A guardless default says it carries no guard

- **WHEN** focus reaches the guardless automatic path at a step's highest
  priority, beside a guarded one
- **THEN** its accessible name ends in "Otherwise"

#### Scenario: A guard announces as the phrase the canvas draws

- **WHEN** focus reaches a path guarded by a condition the edge label
  summarizes in words
- **THEN** its accessible name carries that summary, and no CEL source

#### Scenario: The guard label leaves the accessibility tree

- **WHEN** the canvas renders a path carrying a guard
- **THEN** the path itself is focusable and named, and the guard label's
  `<div>` carries `aria-hidden`

#### Scenario: A manual path names its trigger in words

- **WHEN** focus reaches a guardless manual path "Send" from "Capture" to
  "Review"
- **THEN** its accessible name reads "Send, from Capture to Review, a person
  chooses, no condition"

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->

### Requirement: A focused canvas element draws a 2px accent ring

The design language fixes the focus indicator at a 2px accent outline, at 2px
offset, on every focusable thing. An SVG element takes no CSS `outline` that
follows its shape, so the canvas SHALL draw the ring as an element.

A step node SHALL carry a ring `<rect>`. It sits three pixels outside the node
on each side. It takes no fill and a 2px accent stroke, painted centered so
the gap reads 2px.

That ring SHALL carry a dash. A selected node draws the same 2px accent, and only
the ring's offset stands between them. That offset scales with the canvas zoom
while the stroke does not. The gap alone therefore cannot separate focus from
selection at every zoom.

A path SHALL carry a halo `<path>` instead. A stroke holds no offset. A line's
indicator is therefore a band around the shape, not a ring at a gap.

That halo sits before the edge and shares the edge's own `d`. It takes no
fill, the accent stroke and a `stroke-width` of 6. It SHALL carry no
`stroke-dasharray`. The 1.5px edge paints over the halo's middle. A manual
path therefore keeps its own dash, and the accent reads on each side.

Each SHALL take `vector-effect="non-scaling-stroke"`, so the canvas zoom does
not scale the width the token states.

CSS SHALL hide each ring by default, and SHALL make it visible under
`:focus-visible` on the element that owns it. The rule SHALL read the state
from that pseudo-class rather than from a class the component sets.

The node and the path SHALL each also set `outline: none`. A bare
`:focus-visible` rule in the shell's tokens gives every focused element a 2px
accent outline. A browser paints that outline on an SVG element as a bounding
box. Exactly one ring SHALL draw on a focused element.

Two focus targets draw no ring element and keep that global outline instead.
The `<svg>` root is one, and a group box's disclosure button is the other. The
button is HTML, so the outline follows its shape already.

#### Scenario: The ring appears on keyboard focus alone

- **WHEN** a keyboard author moves focus to a step node
- **THEN** the node draws a 2px accent ring at 2px offset
- **AND** a pointer click on the same node draws none

#### Scenario: Only the drawn ring appears

- **WHEN** a keyboard author moves focus to a step node
- **THEN** the node draws one ring, not the drawn one beside the shell's
  global `:focus-visible` outline

#### Scenario: The ring keeps its width under zoom

- **WHEN** a focused node is on a canvas zoomed to 200 percent
- **THEN** the ring's stroke still measures 2px on screen

#### Scenario: A focused node reads apart from a selected one

- **WHEN** a keyboard author moves focus to a node that is also selected
- **THEN** the dashed ring reads apart from the node's own solid selection
  stroke, at any canvas zoom

<!-- antislop: allow passive-voice -->
<!-- The MODIFIED header must match the live spec byte for byte. -->

### Requirement: Canvas interaction logic is tested as pure functions, independent of rendering

Twenty-one computations SHALL live in pure modules with `bun:test` coverage. Five
came first: hit-testing, drag-delta computation, the auto-place traversal, the
connection-validity predicate and the fit-to-view computation.

Two arrived with the selection set. One toggles a step in that set. The other
is the marquee's overlap test against node rectangles. The eighth is the edge
route between two anchors.

The ninth is the anchor rule. It takes a node position and the point that node
faces. It returns that node's anchor and the side it leaves on.

The tenth is the route through a waypoint list. It takes two node positions
and the list. It returns one polyline and the index at which each leg of that
polyline begins.

The eleventh is the group rule set. It gives a group's box, the hidden step
ids, and the box a path anchors on.

The twelfth is the keyboard traversal step. It takes the current focus, a key,
the draft's steps, its groups and its initial step. It reads that last one for
a root focus alone, which resolves to the entry point. The traversal reaches a
path through its owning step. A path lives at `workflow.steps[i].paths`, and no separate
collection holds one.

It returns the next focus, and it is total over a deep-partial draft. `packages/web/src/areas/app/screens/inboxLogic.ts` sets that
convention.

The keyboard adds the last nine. The reveal returns the pan that brings one
box into view. The inset reading returns the room the view leaves around it.
The zoom step returns the transform that keeps one point in place.

The menu's item list returns the items in order. The type-ahead and the menu's
key step each return the next item. The source check returns a connect refusal
or none, and the refusal sentence returns that refusal's words. The new-step
spot returns where "A new step" lands. None of the nine reads the DOM.

The tests need not cover the SVG rendering or the pointer-event wiring.

#### Scenario: Connection validity holds without rendering

<!-- antislop: allow negation-habit -->
- **WHEN** a test gives the connection-validity predicate a step's existing
  paths and a candidate path
- **THEN** it returns accept or reject-with-reason, and the test needs no DOM
  or canvas rendering

#### Scenario: The fit computation holds without rendering

<!-- antislop: allow negation-habit -->
- **WHEN** a test gives the fit-to-view computation a content bounding box and
  a viewport size
- **THEN** it returns a zoom level and a pan offset, and the test needs no DOM
  or canvas rendering

#### Scenario: The selection toggle and the overlap test hold without rendering

<!-- antislop: allow negation-habit -->
- **WHEN** a test gives the toggle a list of ids and one more id
- **AND** gives the overlap test a rectangle and a list of node positions
- **THEN** each returns its own list of ids, and the test needs no DOM or
  canvas rendering

#### Scenario: The edge route holds without rendering

<!-- antislop: allow negation-habit -->
- **WHEN** a test gives the routing computation a source anchor, a target
  anchor and a style
- **THEN** it returns the route's corner points, and the test needs no DOM or
  canvas rendering

#### Scenario: The anchor rule holds without rendering

<!-- antislop: allow negation-habit -->
- **WHEN** a test gives the anchor rule a node position and a facing point
- **THEN** it returns that node's anchor and the side it leaves on
- **AND** the test needs no DOM or canvas rendering

#### Scenario: The group rules hold without rendering

<!-- antislop: allow negation-habit -->
- **WHEN** a test gives the group rules a list of groups and a list of node
  positions
- **THEN** it returns each group's box, the hidden step ids, and the box a
  given step anchors on
- **AND** the test needs no DOM or canvas rendering

#### Scenario: The waypoint route holds without rendering

<!-- antislop: allow negation-habit -->
- **WHEN** a test gives the waypoint route two node positions and a list of
  points
- **THEN** it returns one polyline through every point in that list
- **AND** it returns the index at which each leg of that polyline begins
- **AND** the test needs no DOM or canvas rendering

#### Scenario: The traversal step holds without rendering

<!-- antislop: allow negation-habit -->
- **WHEN** a test gives the traversal step a focus, a key, a draft's steps, its
  groups and its initial step
- **THEN** it returns the next focus, naming the step, the path, the group or
  the `<svg>` root that takes it
- **AND** the test needs no DOM or canvas rendering

#### Scenario: The reveal holds without rendering

- **WHEN** a test gives the reveal a box, the view's size, its insets and the
  current transform
- **THEN** it returns the new pan at the same zoom level
- **AND** the test does not need a DOM or canvas rendering

#### Scenario: The zoom step holds without rendering

- **WHEN** a test gives the zoom step a transform, a target level, an anchor
  point and the view's size
- **THEN** it returns a clamped level and a pan that keeps the anchor in place
- **AND** the test does not need a DOM or canvas rendering

#### Scenario: The menu's item list holds without rendering

- **WHEN** a test gives the item list the draft's steps, the hidden step ids
  and the step texts
- **THEN** it returns the step items in the draft's order, then the separator
  and "A new step"
- **AND** the test does not need a DOM or canvas rendering

### Requirement: Layout computation does not re-run on pointer movement

The canvas's auto-placement result and its derived node positions SHALL be
memoized on their actual inputs (the steps, the initial step id, and the
stored layout), so that a drag — which updates pointer state many times per
second — does not recompute them.

Neither computation reads the drag state, so recomputing them per pointer
event is pure waste on the one surface where a dropped frame is most visible.
The scale is bounded in practice (auto-placement early-returns once every step
has a recorded position, and its traversal is small on realistic processes),
which is why this is a targeted memoization and not a rendering rework.

Further memoization of the per-node and per-edge subtrees SHALL be driven by
a profile rather than added speculatively.

#### Scenario: Dragging a node does not recompute the layout

- **WHEN** a node is dragged across the canvas
- **THEN** the auto-placement and node-position computations are not re-run
  for each pointer event

#### Scenario: Changing the graph does recompute it

- **WHEN** a step is added, removed, or repositioned in the stored layout
- **THEN** the computations re-run and the canvas reflects the change

<!-- antislop: allow synonym-rotation -->

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->
<!-- antislop: allow synonym-rotation -->

### Requirement: The structure surface lays out a canvas ribbon, a steps register and the configuration pane

The Canvas tab SHALL carry the canvas bar and the canvas, in that order. The
canvas SHALL fill the body the bar leaves. No other bar and no band SHALL
stand over it. No expand control SHALL stand, and no control SHALL change the
canvas height.

The steps register and the configuration pane SHALL NOT stand. The steps rail
and the step page hold that work, per `studio-step-page`.

Every canvas gesture the other requirements of this capability state SHALL
stay live. Those gestures cover the drag, the connect and the drop on a path.
They cover the pan, the zoom, the keyboard traversal and the focus ring. They
also cover auto layout, Arrange, the grid snap, groups, waypoints and the
double-click.

The canvas and the step page SHALL share one selected step. Pressing a node
SHALL make that step the one the step page holds. Pressing a rail row SHALL
mark that step's node on the canvas. Pressing a path edge SHALL resolve to
that path's source step. The step page then holds that source step, with its
Path to section in view.

The canvas bar SHALL keep the delete control for a selection of one step or
more. It SHALL keep the selection count for a selection of more than one step.
This capability's own selection requirement states both rules.

The canvas SHALL fill the height the tab body leaves under the bar, above a
floor of 36rem. Past that floor the page scrolls.

<!-- The scenario names below repeat the live spec's wording verbatim, so a delta can match them. -->
<!-- antislop: allow synonym-rotation -->
#### Scenario: The three regions appear

- **WHEN** an author opens the Canvas tab
- **THEN** the canvas bar stands under the tab row
- **AND** the canvas fills the body under it
- **AND** no ribbon, no steps register and no configuration pane stand beside
  it

#### Scenario: The ribbon starts collapsed

- **WHEN** an author opens the Canvas tab
- **THEN** the canvas stands at its full height under the bar, carrying no
  band

#### Scenario: The control expands and collapses the ribbon

- **WHEN** an author looks for a control that changes the canvas height
- **THEN** the Canvas tab carries none

#### Scenario: The bar holds its height across a selection

- **WHEN** an author selects three steps, then clears the selection, in a
  window wide enough for the row
- **THEN** the bar's height never changes
- **AND** the canvas never reflows

#### Scenario: A canvas selection opens the pane

- **WHEN** an author presses a step node on the Canvas tab
- **THEN** the step page holds that step
- **AND** the node reads as selected

#### Scenario: A register selection marks the node

- **WHEN** an author presses a row of the steps rail
- **THEN** that step's node reads as selected on the Canvas tab

<!-- The scenario name repeats the live spec's wording verbatim, so a delta can match it. -->
<!-- antislop: allow synonym-rotation -->
#### Scenario: Several steps show the count

- **WHEN** an author selects more than one step on the canvas
- **THEN** the canvas bar carries the selection count and its delete control

#### Scenario: A reload returns the ribbon to collapsed

- **WHEN** an author reloads the Canvas tab
- **THEN** the canvas fills the body under the bar, as it did before the
  reload

#### Scenario: Saving a draft writes no ribbon state

- **WHEN** an author saves the draft
- **THEN** the saved `layout` blob has no key naming a ribbon

#### Scenario: A short window holds the floor

- **WHEN** an author opens the Canvas tab in a window shorter than the floor
- **THEN** the canvas keeps 36rem and the page scrolls

### Requirement: The Canvas tab stands without a steps register

The steps register SHALL NOT stand. The Canvas tab carries the canvas alone,
and no register of rows beside it.

The steps rail carries every step of the draft, in the draft's own order. That
rail and its rows belong to `studio-step-page`.

The process links SHALL NOT stand either. Those were Fields, Data sources,
Contract, Field matrix, Changes and Paths. The tab row carries each one now,
per `studio-process-tabs`.

#### Scenario: Every step takes a row

- **WHEN** a draft holds seven steps and an author opens the Canvas tab
- **THEN** the canvas draws seven nodes
- **AND** no register of rows stands beside them

#### Scenario: Rows follow the draft's own order

- **WHEN** an author reads the draft's steps in the order `workflow.steps`
  holds them
- **THEN** the steps rail carries that order, per `studio-step-page`
- **AND** the Canvas tab has no such list

#### Scenario: An issue count prints on its row

- **WHEN** one step carries two open issues and another carries none
- **THEN** the first step's rail row carries a count of two
- **AND** the Canvas tab has no row and no row count

#### Scenario: A row is a real control

- **WHEN** a keyboard author tabs through the Canvas tab
- **THEN** no register row takes focus, because no register stands
- **AND** the canvas keeps the one tab stop its keyboard requirement states

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->

<!-- antislop: allow synonym-rotation -->

### Requirement: The configuration pane's masthead names the step

<!-- Why: a remove control acts on one step; the canvas's delete control acts on a whole selection. -->
<!-- antislop: allow synonym-rotation -->
The masthead SHALL NOT stand. The step page carries the step's name line, its
first-step mark and its remove control. Those belong to `studio-step-page`.

The step's key field SHALL stand in the step page's Developer view. The
key-derivation requirement below governs it.

The step's `id` SHALL stand in the step page's Developer view. That disclosure
carries the step's JSON as well, read-only.

The missing-translation warning SHALL stand beside the name line and beside
the description line. Those stay two of the six `LocalizedTextInput` sites
`studio-app` requires a warning at. Each warning is a sibling of its field,
never nested inside a label.

The step's open issue count SHALL stand on its rail row. That count totals the
step's own issues and those of its paths, timers and actions.

The outcome field SHALL stand in the step page's "How the case ends" section.
An end step declares its outcome on departure.

<!-- The scenario names below repeat the live spec's wording verbatim, so a delta can match them. -->
<!-- antislop: allow synonym-rotation -->
#### Scenario: The masthead shows the step's identity

- **WHEN** an author opens a step on the step page
- **THEN** the page carries the step's kind, its label, its key and its
  description
- **AND** the Canvas tab has no masthead

#### Scenario: The label edits inline

- **WHEN** an author types a new label into the step page's name line
- **THEN** the draft's step label changes
- **AND** the key derives per the key-derivation requirement below

#### Scenario: The masthead keeps its translation warnings

- **WHEN** the content locale is `de` and the step's label has no `de`
  value
- **THEN** the missing-translation warning stands beside the name line

#### Scenario: The masthead sets the initial step

- **WHEN** an author marks a step as the draft's first step
- **THEN** the draft's `workflow.initialStep` names that step
- **AND** the step page carries the first-step mark

#### Scenario: The overflow shows raw JSON

- **WHEN** an author opens the step page's Developer view
- **THEN** that disclosure carries the step's JSON, read-only

#### Scenario: The overflow offers step removal

- **WHEN** an author presses the step page's remove control
- **THEN** the step leaves the draft
- **AND** the step page holds the first remaining step in the rail's order

#### Scenario: The issue count covers a path's issue

- **WHEN** a step has no issue of its own, and one of its paths carries a
  failing guard
- **THEN** that step's rail row counts one

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->

<!-- antislop: allow synonym-rotation -->

### Requirement: The configuration pane's sections follow the performed-by control

The step page's sections SHALL follow the performed-by control. A section
stands only where the step's kind declares it. `studio-step-page` states which
section each kind carries.

The performed-by control SHALL stand on the step page. Changing it SHALL
re-shape the page's sections at once. No section collapses there, so no open
section survives the change.

The no-assignment warning SHALL NOT stand on an end step. That mirrors the
existing rule: `terminal === true || assignment !== undefined`.

#### Scenario: A terminal step omits Paths and Timers

- **WHEN** an author opens an end step on the step page
- **THEN** the page carries no section for an outgoing path and none for a
  time limit
- **AND** one line states that an end step carries neither

#### Scenario: A terminal step suppresses the no-assignment warning

- **WHEN** an author opens an end step carrying no `assignment`
- **THEN** no no-assignment warning stands for that step

#### Scenario: A subprocess step swaps Assignment and Form for Subprocess

- **WHEN** an author opens a step of type `subprocess` on the step page
- **THEN** the page carries the section naming which process the step calls
- **AND** the page carries no Assignment section and no form section

#### Scenario: Leaving Subprocess drops its section

- **WHEN** an author changes performed-by from a call to another process, to
  a step someone works
- **THEN** the page drops the section naming which process the step calls
- **AND** the Assignment section and the form section stand at once

### Requirement: A canvas bar offers Step, Subprocess, and End as an always-available way to add a step

The Canvas tab SHALL carry a canvas bar at all times. The bar stands between
the tab row and the canvas. It runs the tab body's full width.

While the bar's controls fit the window, its height SHALL stay fixed whatever
the canvas selection holds. That height SHALL be one row of its controls. A
field in the bar SHALL carry its label beside the field. A row wider than the
window SHALL scroll sideways inside the bar. The scrollbar MAY add its own
height to the bar.

The bar SHALL carry three add controls. They add a step someone works, a call
to another process, and an end, per `studio-guided-vocabulary`. No control
prints "terminal". A step someone works SHALL stand as the bar's own button,
under an action phrase. The menu its caret opens SHALL list the other two
kinds alone: a call to another process, and an end.

Each add control SHALL be a drag source. Dragging one onto the canvas SHALL
draw a pending step of that kind at the drop point. Its committed name SHALL
add the step through the method the steps rail's own add controls call.

<!-- Why: "edit rail" is the live spec's own fixed term for these controls. -->
<!-- antislop: allow synonym-rotation -->
The spec's older word for these three controls is the edit rail. Every
requirement naming an edit-rail drag names a drag from these controls.

Activating an add control without a drag SHALL draw a pending step of that
kind. It SHALL stand at the centre of the visible canvas, on the lattice, clear
of every step already placed. The committed step SHALL become the selection.

The add controls SHALL stay usable whatever the canvas selection holds. No
expand control gates them, because the bar has no collapsed state.

A draft holding no step SHALL still reach the add controls. The steps rail's
foot carries the same three controls, per `studio-step-page`.

#### Scenario: Dragging an add control adds a step

- **WHEN** an author drags the bar's step control onto the canvas
- **AND** names the pending step and presses Enter
- **THEN** a new step of type `task` stands at the drop point

#### Scenario: Pressing the button adds a step at the centre

- **WHEN** an author presses the bar's step button and drags nothing
- **AND** names the pending step and presses Enter
- **THEN** a new step of type `task` stands at the visible canvas centre
- **AND** that step becomes the selection

#### Scenario: A pressed step never lands on another

- **WHEN** an author presses the bar's step button twice, naming each
  pending step
- **THEN** the second step stands clear of the first

#### Scenario: The menu holds the other two kinds

- **WHEN** an author opens the bar's menu
- **THEN** the menu offers a call to another process, and an end
- **AND** each entry draws a pending step of that kind
- **AND** the menu offers no step someone works

#### Scenario: The bar stands one control row tall

- **WHEN** an author selects a set that matches one group, in a window wide
  enough for the row
- **THEN** the group name's label stands beside its field
- **AND** the bar keeps the height it has with nothing selected

#### Scenario: A narrow window scrolls the row

- **WHEN** an author selects a set matching one group in a window too narrow
  for the row
- **THEN** the bar scrolls the row sideways
- **AND** every control in it stays reachable by pointer

#### Scenario: The add controls work with nothing selected

- **WHEN** an author selects nothing on the canvas
- **THEN** every add control stays usable

#### Scenario: An empty draft adds its first step from the bar

- **WHEN** a draft has no step and an author opens the Canvas tab
- **THEN** the bar stands, and dragging its step control draws a pending
  step of type `task`
- **AND** the steps rail's foot carries the same three add controls

#### Scenario: The add controls name themselves in plain words

- **WHEN** an author reads the bar
- **THEN** the bar's button names adding a step
- **AND** the menu names a call to another process, and an end

### Requirement: The canvas bar reports one selected step's reachability

The canvas bar SHALL report the reachability of a single selected step. A step
the draft's initial step reaches through paths reads as nothing. A step no
chain of paths reaches reads as unconnected.

A step counts as reached when the draft's initial step reaches it over paths.
That rule stands on its own. The steps rail's order no longer applies it. A
draft naming no initial step leaves every step unconnected. The rule reaches a
terminal step the same way it reaches any other.

The report SHALL stand only for a selection of exactly one step. A selection
of none has no report. A selection of several carries the count instead.

#### Scenario: An unreached step reads as unconnected

- **WHEN** an author selects a step no path reaches
- **THEN** the bar reads as unconnected

#### Scenario: A reached step has no report

- **WHEN** an author selects the draft's initial step
- **THEN** the bar has no reachability report

#### Scenario: Several selected steps carry the count instead

- **WHEN** an author selects two steps, one of them unreached
- **THEN** the bar reports a count of two and no reachability

### Requirement: The canvas bar's menu is a dismissible disclosure

The bar's menu SHALL open from a button that reports its own expanded state.
Escape SHALL close the menu and return focus to that button. A press outside
the menu SHALL close it too.

The menu SHALL stay open for the whole of a drag that starts inside it. It
SHALL close on the release that ends such a drag.

#### Scenario: Escape closes the menu

- **WHEN** an author opens the bar's menu and presses Escape
- **THEN** the menu closes and focus returns to the button

#### Scenario: A press outside closes the menu

- **WHEN** an author opens the bar's menu and presses the canvas
- **THEN** the menu closes

#### Scenario: A drag out of the menu keeps it open

- **WHEN** an author drags the end entry from the menu onto the canvas
- **THEN** the menu stays open until the release
- **AND** the step lands at the drop point

### Requirement: The header bar holds back, name, state, Test, Publish and the menu

The process surface SHALL carry a header bar above the tab row, directly under
the shared header. No row SHALL stand between the two while no banner stands.

The bar SHALL hold, in order, a back control, the process name and the draft's
state. The Test control, the Publish control and the `⋮` menu trail them. The
back control reads "← Processes". Its accessible name SHALL read "Back to
processes".

#### Scenario: A clean draft's bar holds six things

- **WHEN** an author opens a saved draft of a published process
- **THEN** the bar reads the back control, the name, the state, Test, Publish
  and the `⋮` menu
- **AND** no key, revision, hash or locale code prints in the bar

#### Scenario: The back control keeps the leave guard

- **WHEN** an author presses the back control while a change has not landed
- **THEN** that change saves first, and the leave dialog asks only if the save fails

### Requirement: The header bar's process name fits its text

The process name SHALL size to its own text, up to a cap. Its check sentences
SHALL stand in the bar under its first row, from the name's left edge above
30rem. Its missing translation warning SHALL stand below the bar. While the name has no entry
in the edited language, its placeholder SHALL read the base-language name.

The name input SHALL carry an accessible name. It SHALL carry `aria-invalid="true"`
while its name check stands. It SHALL then name that sentence through
`aria-describedby`.

#### Scenario: A long name keeps the commands on the row

- **WHEN** an author types a 60-character name at 1440 wide
- **THEN** Test, Publish and the `⋮` trigger keep their line

#### Scenario: The name sentence stands under the name

- **WHEN** a draft holds a step and no name, at 1024 px wide
- **THEN** the name sentence stands under the name, inside the header bar
- **AND** Test, Publish and the `⋮` trigger stay on the bar's first row

#### Scenario: The name input names its sentence

- **WHEN** a draft holds a step and no name
- **THEN** the name input carries `aria-invalid="true"`
- **AND** its `aria-describedby` names the name sentence
- **AND** its accessible name still reads "Process name"

### Requirement: The header bar keeps no command logic

`useDraftToolbarActions` SHALL compute when each command is available and what it
does. The bar SHALL keep no copy of that logic.

#### Scenario: The bar calls the one hook

- **WHEN** an author presses Publish or Try again
- **THEN** the call runs the logic `useDraftToolbarActions` holds

### Requirement: The header bar prints no machine value

The bar SHALL print no key, no process id, no revision, no hash and no locale
code. A language's name SHALL print in two places alone. They are the "Editing"
note `studio-app` states and the process name check's sentence. That sentence SHALL name the
base language by its English name.

#### Scenario: The note is the one locale site

- **WHEN** an author edits a draft in another language
- **THEN** the "Editing" note is the one place the bar names the edited
  language
- **AND** the name's missing translation warning stands below the bar
- **AND** the name's placeholder reads the base-language name

#### Scenario: The name check names the base language

- **WHEN** an author edits a draft in `de` whose base is `en`, and the draft
  holds a step and no `en` name
- **THEN** the bar's name sentence names English
- **AND** no locale code prints in the bar

### Requirement: The header bar's state says what holds for the draft

The state SHALL read "Saving…" from a change until its save answers. It SHALL read
"Saved just now" for the first minute after a save in this session. It SHALL then read
"Saved at" and a time. It SHALL read "Saved" where no save has run in this session.

It SHALL read "Unsaved changes", in the refusal tone, in four cases. A save has
failed. A conflict stands over a dirty draft. A restore notice holds a change back. The
JSON surface holds text no Apply has taken.

Where a published version exists, the state SHALL add that version and the word
"published". The version SHALL print in the mono face.

A save point restore is a stored write, so it counts as a save for these readings.

The visible state SHALL be no live region, so a save stays quiet for an author typing.
A polite status beside it SHALL announce three moments. They are "Unsaved changes" on
entering that state, "Saved" on leaving it, and the version after a publish. That
announcement moves no focus. Only the Try again rule in `studio-process-tabs` sends
focus to the state.

#### Scenario: The words stand on the version's baseline

- **WHEN** the state reads "Saving…", "Saved just now" or "Unsaved changes" beside a version
- **THEN** the words' text top matches the version's

#### Scenario: A dirty draft's bar names its state

- **WHEN** a save has failed and the draft carries the change
- **THEN** the bar prints "Unsaved changes" in the refusal tone

#### Scenario: A save names its time

- **WHEN** a save succeeds
- **THEN** the state reads "Saved just now"
- **AND** it reads "Saved at" and the time of that save a minute later

#### Scenario: A restore names its time

- **WHEN** a save point restore lands
- **THEN** the state reads "Saved just now"

#### Scenario: Unapplied JSON reads as unsaved

- **WHEN** the JSON surface holds text no Apply has taken, over a clean draft
- **THEN** the bar prints "Unsaved changes" in the refusal tone

#### Scenario: A published process names its version

- **WHEN** an author opens a saved draft whose base version is 1
- **THEN** the state reads "Saved" and "v1 published"

#### Scenario: A process with no published version prints no version

- **WHEN** an author opens a draft with no base version
- **THEN** the state prints no version

#### Scenario: A change reads as saving

- **WHEN** an author changes the draft
- **THEN** the state reads "Saving…" in the muted tone until the save answers

#### Scenario: A save stays silent for a screen reader

- **WHEN** an author types and an automatic save succeeds
- **THEN** the polite status announces nothing

### Requirement: The header bar's process key auto-derives from the process label

<!-- "produce" names key derivation's output; "create" elsewhere names a gesture adding a step or path. -->
<!-- antislop: allow synonym-rotation -->
The Settings tab's Developer view holds the process key field.
That field SHALL auto-fill from the process label as the
developer types. This holds while the draft's key is empty. It also holds
while the key still matches what derivation would produce from the label's
prior value.

Derivation SHALL read only the process label's base-locale entry. An edit
to any other locale's translation SHALL NOT trigger key derivation.

Derivation SHALL lower-case the label. It SHALL then transliterate. The
letters "ä", "ö" and "ü" read "ae", "oe" and "ue", and "ß" reads "ss". The
letters "æ" and "œ" read "ae" and "oe", "ø" reads "o" and "ł" reads "l".
Every other letter SHALL lose its combining marks, so "é" reads "e".

A base
letter typed with a combining mark SHALL read as the letter they compose. So
"u" plus a diaeresis reads "ue".

After that, derivation SHALL collapse every run of
characters outside `[a-z0-9]` to a single `_`. It SHALL trim a leading or
trailing `_`. A result starting with a digit SHALL gain a leading `_`.

The first edit the developer types directly into the key field SHALL
disable this auto-fill. That holds for the rest of the draft's lifetime in
the browser. No later label edit SHALL overwrite a key the developer has
hand-set. The key field SHALL remain an ordinary editable text input
throughout. Nothing about it SHALL become read-only or disabled otherwise.

#### Scenario: A new process's key follows its label as the developer types

- **WHEN** the developer types "Expense Approval" into a new draft's
  process label, having never touched the key field
- **THEN** the process key reads `expense_approval`

#### Scenario: A hand-edited process key no longer follows the label

- **WHEN** the developer changes the auto-derived process key to `expenses`
  and then edits the process label further
- **THEN** the process key stays `expenses`

#### Scenario: Editing a non-base-locale translation leaves an already-derived process key untouched

- **WHEN** the developer types a base-locale process label, deriving a
  key, then switches the studio's content locale
- **AND** the developer types a translation into the process label's
  non-base-locale entry
- **THEN** the process key stays unchanged

#### Scenario: A process label with umlauts derives a readable key

- **WHEN** the developer types "Prüfung der Änderung" into a new draft's
  process label, having never touched the key field
- **THEN** the process key reads `pruefung_der_aenderung`

#### Scenario: A letter with an accent loses only its mark

- **WHEN** the developer types "Café Straße" into a new draft's process
  label, having never touched the key field
- **THEN** the process key reads `cafe_strasse`

### Requirement: A step node prints the step's label, centred and resolved for the content locale

A step node SHALL print the step's `label`, resolved against the studio's
content locale with fallback to the draft's `baseLocale`. It SHALL print the
step text the step page's selects print. An unnamed step reads the
unnamed-step string, numbered when two or more steps lack one. A label two
steps share adds the rail number. The node SHALL NOT fall back to the step's
`key`.

That resolved text is the only text the node body draws. The node SHALL NOT
draw the step's key on a line of its own. The terminal and initial stamps are
not node body text, and this requirement does not touch them.

The text SHALL wrap inside the node's own width, over at most two lines. It
SHALL stay within the node's four edges at every length. It SHALL also stay
clear of the connect handle on the right edge.

A word wider than that width SHALL break rather than run past it. German
compounds into one long token. A rule that breaks only at spaces therefore
leaves the ordinary German label one line wide and uncut.

Text too long for two lines SHALL end in an ellipsis. The node SHALL carry the
untruncated text as its hover title, and only where the text is cut. A title on
every node, cut or not, stops saying that more text is hiding.

The node's own size SHALL NOT change with the label's length. The label block
SHALL sit centred between the node's top and bottom edges. That holds at one
line and at two, so every node reads from its own middle.

<!-- antislop: allow synonym-rotation -->
<!-- Why: "JSON surface" is the glossary's name for that view. -->
The key stays in the step page's Developer view and in the JSON surface.

Changing the content locale SHALL change what every node prints, for a step
carrying a translation in the chosen locale.

<!-- antislop: allow trailing-negation -->
<!-- The scenario tests the label against the key, so the contrast is its name. -->
#### Scenario: A node prints the label, not the key

- **WHEN** the canvas renders a step keyed `capture` and labelled
  `{ en: "Capture the request" }`, with the content locale `en`
- **THEN** the node body reads "Capture the request"
- **AND** the node draws no key line, so `capture` is nowhere in the node body

#### Scenario: A label wider than the node wraps to a second line

- **WHEN** the canvas renders a step labelled "Confirm Completion to Contoso"
- **THEN** the node body reads the whole label, over two lines
- **AND** no part of it crosses the node's own border
- **AND** neither line runs under the connect handle

#### Scenario: A label too long for two lines truncates and keeps its full text

- **WHEN** a step's label needs more than two lines at the node's width
- **THEN** the node body ends in an ellipsis
- **AND** the node's hover title carries the label untruncated

#### Scenario: A German compound breaks instead of running past the node

- **WHEN** a step carries the label `Arbeitsunfähigkeitsbescheinigungsprüfung`,
  one word wider than the node
- **THEN** the word breaks and the label takes two lines
- **AND** no part of it is cut mid-glyph without an ellipsis

#### Scenario: A label that fits has no hover title

- **WHEN** a step labelled "Done" renders beside one the clamp cut
- **THEN** the cut node carries its full label as a hover title
- **AND** the node reading "Done" carries none

#### Scenario: One line and two lines share a centre

- **WHEN** one node's label takes one line and its neighbour's takes two
- **THEN** each label block sits centred between its own node's top and
  bottom edges
- **AND** the two blocks read from one shared centre line

#### Scenario: A long label leaves the node's size alone

- **WHEN** one step carries the label "Go" and the next needs both lines
- **THEN** the two nodes measure the same width and the same height

#### Scenario: The content locale switch reaches the canvas

- **WHEN** a step's `label` is `{ en: "Review", de: "Prüfen" }` and the author
  switches the content locale to `de`
- **THEN** the node prints "Prüfen"

<!-- The scenario name repeats the live spec's; a MODIFIED block cannot rename a scenario. -->
#### Scenario: A step with no resolvable label falls back to its key

- **WHEN** a step carries key `capture` and a `label` with no entry for the
  content locale and none for the base locale
- **THEN** the node prints "(unnamed step)"
- **AND** `capture` is nowhere in the node body

#### Scenario: Two unnamed steps read apart

- **WHEN** the draft's third and fifth steps have no label
- **THEN** their nodes print "(unnamed step 3)" and "(unnamed step 5)", as the
  steps rail does

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->

<!-- antislop: allow synonym-rotation -->

### Requirement: A step's key auto-derives from its label on the step page

The step page's key field SHALL fill from the step's label as the author
types. That holds while the key is empty or matches the label's prior
derivation. It
SHALL follow the process key's rule. A colliding key SHALL take the next free
suffix: `_2`, then `_3`. The first value typed into the key field SHALL stop
the fill for that step.

The step page's name line and a pending step's name input are the two routes
that write a step's label. Both SHALL derive the key this way.

#### Scenario: A new step's key follows its label as the developer types

- **WHEN** the developer, while the studio's content locale is the draft's
  base locale, creates a step from the canvas bar
- **AND** the developer types "Manager review" into its label, having never
  touched its key field
- **THEN** the step's key reads `manager_review`

#### Scenario: A new step's key stays empty while the developer types in a non-base content locale

- **WHEN** the developer has switched the studio's content locale away from
  the draft's base locale
- **AND** the developer creates a step from the canvas bar and types a label
  into it
- **AND** the developer never touches its key field
- **THEN** the step's key stays empty. A newly created step's label seeds
  under the current content locale. Derivation reads only the base-locale
  entry

#### Scenario: A colliding derived step key gets a numeric suffix

- **WHEN** the developer creates a second step and types the same label an
  existing step already carries
- **THEN** the new step's key reads the existing step's derived key with a
  `_2` suffix

#### Scenario: A hand-edited step key no longer follows its label

- **WHEN** the developer changes a step's auto-derived key, then changes that
  step's label further
- **THEN** that step's key stays what the developer typed

#### Scenario: Editing a non-base-locale translation leaves an already-derived step key untouched

- **WHEN** the developer types a base-locale step label, deriving a key, then
  switches the studio's content locale
- **AND** the developer types a translation into the step label's
  non-base-locale entry on the step page's name line
- **THEN** the step's key stays unchanged

### Requirement: The masthead's type and terminal controls render as a "performed by" segmented control

The step page SHALL render the step's existing `type` and `terminal` fields as
a segmented control of three entries, labeled "performed by". The three
entries take the plain phrases `studio-guided-vocabulary` states. They read as a step
someone works, a call to another process, and an end.

The control SHALL set the same two fields it sets today. It adds no new field.
The word `terminal` SHALL NOT stand on it.

<!-- The scenario name repeats the live spec's wording verbatim, so a delta can match it. -->
<!-- antislop: allow synonym-rotation -->
#### Scenario: Choosing a "performed by" option sets the step's type

- **WHEN** an author picks the call-to-another-process entry in a step's
  "performed by" control
- **THEN** the step's `type` becomes `subprocess`, the same field the control
  already sets

#### Scenario: The control names an end in plain words

- **WHEN** an author reads a step's "performed by" control
- **THEN** its third entry reads as an end
- **AND** no entry prints "terminal"

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->

### Requirement: The initial step shows a distinct stamp

The canvas SHALL draw a stamp on the node of the draft's
`workflow.initialStep`, distinct from a terminal step's outcome stamp. This
lets an author identify the process's entry point from the canvas alone. An
<!-- antislop: allow negation-habit -->
<!-- Why: the sentence repeats the live spec's wording verbatim. -->
author needs no JSON inspection and no per-step identity check.

The stamp SHALL read "Start". It sits in the node's top-left corner, and an
end stamp sits in the top-right corner.

#### Scenario: The initial step shows its stamp

- **WHEN** a step is the draft's `workflow.initialStep`
- **THEN** the canvas draws that step's stamp, distinct from a terminal
  step's outcome stamp

#### Scenario: Changing the initial step moves the stamp

- **WHEN** the developer sets a different step as `workflow.initialStep`
- **THEN** the stamp moves to the newly chosen step and leaves the previous
  one

#### Scenario: A step that is both initial and terminal shows both stamps

- **WHEN** a step is both the draft's `workflow.initialStep` and terminal
- **THEN** the canvas draws both stamps, in opposite corners, with neither
  stamp obscured by the other

### Requirement: A subprocess step's node is distinct from a task step's node

The canvas SHALL draw a marker on the node of every step whose `type` is
`subprocess`. It SHALL draw no such marker on a step whose `type` is `task`.
This lets an author see which steps call another process, from the canvas
alone and with no per-step inspection.

The marker SHALL be a second rule inside the node's rectangle, inset from the
outer one. It SHALL carry no corner radius and no fill. It SHALL read the same
colour role the node's outer rule reads. A selected subprocess step keeps the
selection treatment on its outer rule. The marker therefore never hides which
steps the author holds.

The canvas SHALL draw the marker before the node's label, its key, its stamps
and its connect handle. The marker therefore obscures none of them. A
subprocess step that is also initial or terminal SHALL show the marker and
every stamp it earns.

#### Scenario: A subprocess step shows the marker

- **WHEN** a step's `type` is `subprocess`
- **THEN** the canvas draws the inset rule inside that step's node

#### Scenario: A task step shows no marker

- **WHEN** a step's `type` is `task`
- **THEN** the canvas draws that step's node with its outer rule alone

#### Scenario: Changing the step type adds or removes the marker

- **WHEN** the developer switches a selected step's type between `task` and
  `subprocess`
- **THEN** the marker appears on, or leaves, that step's node, with no reload
  and no other node affected

#### Scenario: A subprocess step that is also terminal shows both

- **WHEN** a step's `type` is `subprocess` and the step is terminal
- **THEN** the canvas draws the marker and the outcome stamp, with neither
  one obscured by the other

#### Scenario: A selected subprocess step keeps its selection treatment

- **WHEN** the author selects a subprocess step
- **THEN** the node's outer rule shows the selection treatment every selected
  step shows
- **AND** the marker draws as it does on an unselected step

### Requirement: A canvas node draws no corner radius

Every rect a step node draws SHALL carry `rx="0"`. The design language admits
no exception to the zero-radius rule. An SVG presentation attribute sits
outside the token system's reach. The attribute SHALL therefore state the zero
rather than omit it.

#### Scenario: The node rect is square

- **WHEN** the canvas renders a step node
- **THEN** its rect carries `rx="0"`, matching the subprocess rect inside the
  same node

<!-- antislop: allow synonym-rotation -->

### Requirement: The masthead constrains a terminal step's outcome to the process's declared outcomes

The outcome field stands in the step page's "How the case ends" section. When
the draft's contract declares one or more `outcomes`, that field SHALL offer
only those values, not free text.

Without a contract, or with a contract that declares no outcomes, the field
carries no validated meaning. It SHALL stay a free-text field.

#### Scenario: The developer picks an outcome from the declared list

- **WHEN** the developer opens an end step on a draft whose contract declares
  one or more outcomes
- **THEN** the outcome field offers only those declared outcomes as choices

#### Scenario: An outcome field stays free text without a declared outcome list

- **WHEN** the developer opens an end step on a draft with no contract, or a
  contract that declares no outcomes
- **THEN** the outcome field accepts any text

### Requirement: A step lands on the canvas lattice

The canvas SHALL define one grid step. It SHALL round a step's position to
that lattice on every write it makes.

Four sites write a position, and all four SHALL round:

- The release of a node drag.
- The drop of a step from the edit rail.
- The in-flight drag preview, so the node the author sees under the pointer is
  the node they get on release.
- Activating Arrange, for every step it repositions at once.

Rounding SHALL be nearest. A node therefore moves at most half a step from
where the pointer left it.

A click SHALL stay a click. The existing threshold that separates a click from
a drag runs first. A movement under it SHALL select the step rather than move
it.

Position stays in the opaque `layout` blob. No schema and no hash moves.

#### Scenario: A dragged step lands on the lattice
- **WHEN** an author drags a step and releases it between two lattice points
- **THEN** the stored position is the nearer lattice point on both axes

#### Scenario: The preview shows where the step will land
- **WHEN** an author holds a dragged step between two lattice points
- **THEN** the drawn node already sits on the lattice, and it does not move on
  release

#### Scenario: A dropped step lands on the lattice
- **WHEN** an author drops a step from the edit rail
- **THEN** the stored position sits on the lattice

#### Scenario: A click still selects
- **WHEN** an author presses and releases on a step without passing the
  click threshold
- **THEN** the canvas selects the step, and its position stays where it was

#### Scenario: An arranged step lands on the lattice
- **WHEN** an author activates Arrange
- **THEN** every step's newly stored position sits on the lattice
- **AND** it lands there the same way a drag or a drop already does

### Requirement: The painted grid follows the canvas transform

`.canvas-wrap` SHALL derive its `background-size` from the live canvas scale,
and its `background-position` from the live pan. The canvas SHALL rewrite both
whenever the transform changes.

The lattice and the drawn dots therefore agree at every zoom and every pan. A
node released on a dot lands on that dot. An author reads the snap against the
grid in front of them.

The grid SHALL stay painted on `.canvas-wrap` rather than on the SVG. Panzoom
transforms the SVG, so a grid painted there shrinks with the zoom. It leaves
the rest of the canvas bare. That reason still holds. This requirement makes
the still surface track the moving one, rather than moving the grid onto it.

#### Scenario: The dots track a zoom
- **WHEN** an author zooms the canvas
- **THEN** the drawn dots take their spacing from the scale, and a node sitting
  on a dot stays on it

#### Scenario: The dots track a pan
- **WHEN** an author pans the canvas
- **THEN** the drawn dots move with the graph, and a node sitting on a dot
  stays on it

#### Scenario: A node dropped on a dot lands on it at any zoom
- **WHEN** an author releases a step over a drawn dot at a scale other than 1
- **THEN** the step renders centred on that same dot

### Requirement: Auto layout places steps on the lattice

`ROW_HEIGHT` and `NODE_HEIGHT` SHALL be whole multiples of the grid step, as
`COLUMN_WIDTH` and `NODE_WIDTH` already are.

An auto-placed step SHALL therefore already sit on the lattice. It SHALL NOT
shift when an author first drags it.

A constant off the lattice would move every auto-laid-out step on its first
drag. That reads as the canvas losing the position, rather than correcting
it.

#### Scenario: An auto-placed step does not shift on its first drag
- **WHEN** an author drags an auto-placed step by an exact multiple of the grid
  step
- **THEN** the step moves by exactly that amount, with no extra offset

#### Scenario: Every layout constant sits on the lattice
- **WHEN** the grid step divides the row pitch, the column pitch, the node
  width and the node height
- **THEN** each division leaves no remainder

<!-- Why: "edit rail" is `canvas/EditRail.tsx`'s fixed name
     (`.claude/rules/ui-glossary.md`). The rule reads it as a synonym for
     the "change" this document uses in the OpenSpec sense elsewhere. -->
<!-- antislop: allow synonym-rotation -->

### Requirement: An Arrange control repositions every step from the workflow graph

The canvas toolbar SHALL offer an Arrange control. Activating it SHALL
compute a position for every step in the draft, from the workflow's
steps and paths. It SHALL NOT limit itself to a step with no stored
position, unlike the auto-placed default.

Two steps joined by a path that does not close a cycle SHALL land in
flow order. The step such a path leads to SHALL sit in a later column
than the step the path leaves. That column axis is the one the
auto-placed default already uses. A path that closes a cycle is exempt
from this ordering. Such a path is a rework loop, back to a step the
process already passed through. A cycle makes both directions
impossible to satisfy at once.

An arranged position SHALL already sit on the canvas lattice, whether
or not its path is exempt from flow order.

#### Scenario: Every step receives an explicit position

- **WHEN** an author activates Arrange on a draft with N steps
- **THEN** the saved layout carries an explicit position for all N step
  ids, including a step that already carried one

#### Scenario: A chain of steps arranges in flow order

- **WHEN** three steps form a chain, each joined to the next by one path
- **AND** an author activates Arrange
- **THEN** the second step lands in a later column than the first
- **AND** the third step lands in a later column than the second

#### Scenario: A rework loop is exempt from flow order

- **WHEN** a path leads from a later step back to an earlier one in the
  same cycle
- **AND** an author activates Arrange
- **THEN** both steps still receive a position on the lattice
- **AND** Arrange draws no violation for that one path's own ordering

#### Scenario: An arranged step does not shift on its first drag

- **WHEN** an author drags a step Arrange has just positioned, by an
  exact multiple of the grid step
- **THEN** the step moves by exactly that amount, with no extra offset

### Requirement: A group arranges as one rigid unit

Arrange SHALL treat a group as one node in the workflow graph it
positions. This holds whether the author collapses or expands the
group. Every member of a group SHALL keep its position relative to the
group's other members after an arrange. Only the group's own position
on the canvas SHALL move.

#### Scenario: A collapsed group moves as one box

- **WHEN** an author activates Arrange on a draft holding a collapsed
  group
- **THEN** the group's box appears at a new position on the lattice
- **AND** every member keeps its position relative to the group's other
  members

#### Scenario: An expanded group's members keep their arrangement

- **WHEN** an author activates Arrange on a draft holding an expanded
  group of steps
- **THEN** every member's position changes by the same offset
- **AND** the box drawn around them keeps the size and the internal
  arrangement it had before

### Requirement: Arrange clears the draft's stored waypoints

Activating Arrange SHALL remove every entry from the draft's stored
waypoints. A waypoint anchors to the positions of the two steps its
path joins, and an arrange moves both.

#### Scenario: Arrange clears an existing waypoint

- **WHEN** a path carries a waypoint and an author activates Arrange
- **THEN** the saved layout carries no waypoint for that path afterward

#### Scenario: A waypoint-free draft arranges without changing that

- **WHEN** no path in the draft carries a waypoint and an author
  activates Arrange
- **THEN** the saved layout still carries no waypoints afterward

### Requirement: Arrange confirms before discarding a hand-placed layout

Arrange SHALL ask the author to confirm before it runs, in the studio's
dialog form. This holds
whenever the draft carries at least one step with an explicit stored
position, or at least one waypoint. One stored docking point SHALL ask for it
too. A draft with none of the three SHALL arrange with no confirmation, since
nothing hand-placed is at risk. The confirmation text SHALL say that each
path loses the bends placed on it, the author's word for a waypoint. It SHALL
also say that each path goes back to the middle of a side.

#### Scenario: A brand-new canvas arranges without a confirmation

- **WHEN** every step in the draft is still at its computed default,
  with no explicit stored position
- **AND** no path in the draft carries a waypoint or a stored docking point
- **AND** an author activates Arrange
- **THEN** the layout updates with no confirmation step

#### Scenario: A hand-placed draft confirms before arranging

- **WHEN** at least one step in the draft carries an explicit stored
  position
- **AND** an author activates Arrange
- **THEN** Arrange asks the author to confirm before the layout updates

#### Scenario: A waypoint-only draft confirms before arranging

- **WHEN** no step in the draft carries an explicit stored position,
  but at least one path carries a waypoint
- **AND** an author activates Arrange
- **THEN** Arrange asks the author to confirm before the layout updates

#### Scenario: Declining the confirmation leaves the layout untouched

- **WHEN** the confirmation appears and the author declines it
- **THEN** the draft's stored layout keeps its prior positions

#### Scenario: The confirmation names the waypoints an arrange will clear

- **WHEN** the draft carries at least one waypoint and an author
  activates Arrange
- **THEN** the confirmation text says each path loses the bends placed on it

#### Scenario: A draft with stored docking points alone confirms before arranging

- **WHEN** no step carries an explicit stored position and no path carries a
  waypoint
- **AND** one path stores a docking point
- **AND** an author activates Arrange
- **THEN** Arrange asks the author to confirm before the layout updates
- **AND** the confirmation text says each path goes back to the middle of a
  side

### Requirement: Removing steps from the canvas confirms first

The canvas bar's Remove step and Remove steps SHALL open the studio's dialog form before the removal. One selected step SHALL take the dialog the step page's Remove this step opens. Several SHALL take a dialog that names each step. A decline SHALL leave the draft untouched and return the focus to the pressed control.

#### Scenario: One selected step asks first

- **WHEN** an author presses Remove step in the canvas bar with one step selected
- **THEN** a dialog reads "Remove “Review”?" and the draft still holds the step

#### Scenario: The dialog names several selected steps

- **WHEN** an author presses Remove steps with three steps selected
- **THEN** a dialog reads "Remove 3 steps?" and names each one
- **AND** declining leaves all three in the draft

### Requirement: The canvas holds a set of selected steps

The canvas selection SHALL be a set of step ids rather than one id. A set of
one step SHALL behave as a single selection behaves today.

A click on a step node SHALL replace the set with that one step. A shift-click
SHALL add that step to the set. A shift-click on a step the set already holds
SHALL drop it. A click on empty canvas SHALL empty the set.

A shift-drag on empty canvas SHALL draw a marquee rectangle. It spans the press
point and the pointer. On release the set SHALL hold every step whose node
rectangle the marquee overlaps. It SHALL hold no other step. An overlap of any
part of a node counts.

The marquee SHALL NOT pan the canvas while it draws. A drag with no shift held
SHALL pan the canvas as it does today.

A click on a path SHALL leave the set holding that path's source step alone.
The canvas SHALL hold one selected path at most.

#### Scenario: Shift-clicking a second node selects both

- **WHEN** the developer clicks one step node, then shift-clicks a second one
- **THEN** the canvas draws both nodes as selected

#### Scenario: Shift-clicking a node already in the set drops it

- **WHEN** the developer has selected two nodes and shift-clicks one of them
- **THEN** the canvas draws that node as unselected, and keeps the other one
  selected

#### Scenario: A plain click replaces the whole set

- **WHEN** the developer has selected three nodes and clicks a fourth one with
  no shift held
- **THEN** the canvas draws the fourth node alone as selected

#### Scenario: A marquee selects every node it touches

- **WHEN** the developer shift-drags a rectangle over empty canvas
- **AND** that rectangle overlaps two of five step nodes
- **THEN** the set holds those two steps and no other
- **AND** the canvas has not panned

#### Scenario: A plain background drag still pans

- **WHEN** the developer drags on empty canvas with no shift held
- **THEN** the canvas pans, and no marquee draws

### Requirement: Dragging a node in the set moves every step in it

A drag on a step node the set holds SHALL move every step in the set. Each one
moves by the same pointer delta.

A drag on a step node the set does not hold SHALL first replace the set with
that one step. It then moves that step alone.

Each moved step SHALL land on the canvas lattice. That is the rounding a single
drag applies today. Each moved step's position SHALL persist as draft layout,
by the route a single drag's position already takes.

The drag preview SHALL draw every moving node at its rounded position. The
group under the pointer is then the group the developer gets on release.

A movement under the click threshold SHALL still count as a click. It SHALL
write no position for any step in the set.

#### Scenario: Dragging one node of a set moves them all

- **WHEN** the developer has selected three steps and drags one of the three
- **THEN** all three move by the same delta, and each lands on the lattice

#### Scenario: Dragging a node outside the set drops the rest

- **WHEN** the developer has selected three steps and drags a fourth one
- **THEN** the fourth step alone moves, and the set then holds it alone

#### Scenario: A click inside a group writes no position

- **WHEN** the developer has selected three steps
- **AND** presses and releases on one of them under the click threshold
- **THEN** no step's layout position changes

### Requirement: A set of several steps offers a count and a delete control

The canvas bar SHALL carry the set's count while the set holds more than one
step. It SHALL carry a control that deletes every step in the set while the
set holds one step or more. No panel SHALL stand below the canvas for either.

The step page holds one step, and a set of several names no one step for it.
The canvas bar therefore carries the set's own controls. A single selected
step reaches the same delete control from the canvas, whose label then names
one step.

<!-- Why: the step page's control is named Remove; the delete control here acts on the canvas selection. -->
<!-- antislop: allow synonym-rotation -->
The delete control SHALL take each step in the set out of the draft's
`workflow.steps`. It SHALL leave a path that points at a deleted step as it is.

<!-- Why: the step page's control is named Remove, and acts on one step. -->
<!-- antislop: allow synonym-rotation -->
The step page's own remove control leaves such a path today, and the checks
rail reports it.

The draft SHALL take the first remaining step as its `workflow.initialStep`
when the deleted set held it. That is the rule one step's own removal applies
today.

The bar SHALL also carry a control that groups a set of more than one step.
Grouping SHALL create a group holding exactly the selected steps, with a name
the author can change. It SHALL leave the selection as it is.

The control SHALL refuse a set that any group already holds. A step SHALL
belong to at most one group, so nothing has to decide which box draws it.

When the selection exactly matches one group's members, the bar SHALL carry
that group's own controls instead. Those are its name, a collapse control and
an ungroup control.

The `studio-checks-rail` capability carries the checks rail's own home. The
canvas bar docks none of it.

The set SHALL be empty after the delete.

#### Scenario: Two selected steps show a count

- **WHEN** an author selects two steps
- **THEN** the canvas bar reports a count of two
- **AND** the step page has no section for the set

#### Scenario: One selected step shows the delete control, and no count

- **WHEN** an author selects one step
- **THEN** the canvas bar carries the delete control, labelled for one step
- **AND** the bar has no count and no grouping control

#### Scenario: The delete control deletes every step in the set

- **WHEN** an author has selected three of five steps
- **AND** activates the delete control
- **THEN** the draft holds the other two steps alone
- **AND** the bar's count and delete control leave

#### Scenario: The delete control deletes one selected step

- **WHEN** an author has selected one of five steps
- **AND** activates the delete control
- **THEN** the draft holds the other four steps alone
- **AND** the delete control leaves

#### Scenario: Deleting the initial step moves the marker

- **WHEN** the set holds the draft's initial step and an author deletes it
- **THEN** the draft's `workflow.initialStep` names the first remaining step

### Requirement: A path renders as an orthogonal route, under one canvas-wide style

A path SHALL render as an orthogonal route rather than a straight line. Every
segment SHALL lie on one axis.

A path end that stores a docking point SHALL anchor on that point. The
paragraphs below that choose a side govern an end that stores none.

Each such anchor SHALL sit at the midpoint of one side of its own box. That
side is the one the box turns toward the next point on the route. For the
source anchor that point is the first waypoint. Without waypoints it is the
target box's centre. For the target anchor it is the last waypoint, or the
source box's centre.

A box is a step node at the canvas node size. It is also a collapsed group, at
the group box's own size. The anchor rule SHALL read that size rather than
assume a node's. Nothing else about the rule changes.

The larger of the two offsets SHALL pick the axis. A horizontal offset larger
than the vertical one SHALL put the anchor on a left or a right side.
Otherwise it SHALL sit on a top or a bottom side.

A path with no waypoints and no stored docking point SHALL therefore draw
exactly as it drew before waypoints existed. Its two anchors read offsets that
negate each other exactly. They land on opposing sides, and both leave on one
axis.

A zero offset on the chosen axis SHALL put the anchor on the right
side. Two steps stacked on one position reach that case, and every path SHALL
draw.

An anchor SHALL NOT take a free angle on the node's border. A segment leaving
at an angle has no square turn, and every segment here stays on one axis.

The route SHALL leave each anchor along the axis that anchor sits on.

A path whose source or target sits inside a collapsed group SHALL anchor on
that group's box. It SHALL NOT anchor on the hidden member. A path between two
members of one collapsed group SHALL NOT render at all.

A path MAY carry an ordered list of waypoints. The route SHALL run from the
source anchor to the first waypoint. It SHALL run from each waypoint to the
next, and from the last waypoint to the target anchor. Every waypoint SHALL
lie on the drawn route.

<!-- antislop: allow negation-habit -->
<!-- Why: the line repeats the live spec's wording verbatim; this change edits another sentence of the block. -->
A leg between two points SHALL draw as one straight segment, or as two when
the points share no axis. It SHALL carry no gutter. The gutter clears the node
an anchor sits on, and a waypoint has no box to clear. A leg at a stored
docking point can face away from its waypoint. That leg is the one exception,
and the docking point requirements state it.

The route SHALL NOT double back on itself at any point. Two consecutive
segments on one axis SHALL NOT travel in opposite directions.

The first leg SHALL travel first along its anchor's own axis. The last leg
SHALL arrive along the target anchor's axis. A leg between two waypoints SHALL
travel first along the larger offset between them.

The canvas-wide style SHALL govern every segment of a waypointed route. A path
SHALL NOT carry a style of its own. Switching the toolbar control SHALL
re-route the path between the same waypoints.

The segment count SHALL follow from the two anchors, on both axes. It governs
a path with no waypoints whose anchors sit on opposing sides. A waypointed
route takes its count from its legs instead. A path whose anchors sit on any
other pair of sides takes the route the docking point requirements state.

A target is ahead when its entry anchor sits beyond the source's exit anchor.
That reading runs along the leaving axis, in the leaving direction. An anchor
pair that is ahead and level on the other axis SHALL take one segment. That is
the common case: the auto-layout places a linear chain of steps on one row. An
anchor pair that is ahead and not level SHALL take three segments.

An anchor pair that is not ahead SHALL take five segments. The route has to
reach the target's entry edge from outside it.

Each turn SHALL sit a whole grid step clear of the node it leaves or enters.
That clearance runs along the axis the anchor leaves on. The turn's
other coordinate follows the anchor.

Two styles SHALL ship, and no third. `step` draws square corners.
`smoothstep` draws the same route with rounded ones. There SHALL be no
straight style, and no style that reproduces the pre-change rendering.

The corner radius SHALL clamp to half the shorter of the two segments a corner
joins. A short segment therefore cannot carry an arc that overshoots its own
corner.

The route SHALL carry the pointer over its whole length. The area a developer
clicks SHALL follow the route. It SHALL NOT follow a straight line between the
anchors.

A way out's sentence SHALL sit on its own route, by the placement rule this
capability states for it.

A connect handle SHALL stay on its own docking point, whatever anchor a path
on that node takes. The handle is a control an author presses. A handle that
moved under the pointer would be harder to press.

The drag-to-connect preview SHALL stay a straight line from the pressed
handle. It follows the pointer. Over a step it SHALL end on that step's
nearest docking point. It has no route to draw.

A selected path SHALL draw one handle at each of its waypoints, and one at the
route's midpoint. An unselected path SHALL draw none. The canvas holds at most
one selected path, so at most one path shows handles.

A handle SHALL draw after the way out's sentence, which reads the same
midpoint. A handle stays grabbable that way. It may cover part of a
label, and an author reading a guard deselects the path to clear the handles.

A waypoint handle SHALL draw after the midpoint handle and take the pointer
where the two coincide. A symmetric bend puts the route midpoint on the
waypoint itself, and only the waypoint handle answers a double-click.

Dragging the midpoint handle SHALL add a waypoint at the release point.
Dragging a waypoint handle SHALL move that waypoint. Each SHALL land on the
canvas lattice, the way a dragged step already does.

A new waypoint SHALL take the position in the list that keeps the route's
order. The midpoint handle sits on one leg of the route, and the new waypoint
goes at that leg's own index.

A route segment's index SHALL NOT stand in for a waypoint's index. One leg
draws as one to four segments, so the route carries more segments than the list
carries points.

Double-clicking a waypoint handle SHALL delete that waypoint. A path whose
last waypoint goes SHALL draw the direct route again. That is the whole of
reset, and nothing stores what the route was before.

#### Scenario: A path along one row draws straight

- **WHEN** a step has a path to a step placed to its right on the same row
- **AND** neither end stores a docking point
- **THEN** the path renders as one horizontal segment, and it turns no corner

#### Scenario: A path to a step ahead of it on another row turns two corners

- **WHEN** a step has a path to a step placed to its right and one row down
- **AND** neither end stores a docking point
- **AND** the horizontal gap is the larger of the two
- **THEN** the path renders as three axis-aligned segments, leaving the source
  horizontally and entering the target horizontally

#### Scenario: A path to a step below it leaves the bottom side

- **WHEN** a step has a path to a step placed below it
- **AND** neither end stores a docking point
- **AND** the vertical gap is the larger of the two
- **THEN** the path leaves the source's bottom-middle and enters the target's
  top-middle
- **AND** every segment lies on one axis

#### Scenario: A path to a step above it leaves the top side

- **WHEN** a step has a path to a step placed above it
- **AND** neither end stores a docking point
- **AND** the vertical gap is the larger of the two
- **THEN** the path leaves the source's top-middle and enters the target's
  bottom-middle

#### Scenario: A path to a step behind it on the same row draws straight

- **WHEN** a step has a path to a step placed to its left on the same row
- **AND** neither end stores a docking point
- **AND** the two nodes do not overlap on the horizontal
- **THEN** the path leaves the source's left-middle and enters the target's
  right-middle
- **AND** it renders as one horizontal segment, and it turns no corner

#### Scenario: A path to a step behind it reaches the entry edge from outside

- **WHEN** a step has a path to a step placed to its left and one row down
- **AND** neither end stores a docking point
- **AND** the two nodes overlap on the horizontal
- **THEN** the path renders as five axis-aligned segments
- **AND** it enters the target from outside the target's entry edge

<!-- antislop: allow negation-habit -->
<!-- Why: the scenario name repeats the live spec's, so the delta can match it. -->
#### Scenario: A straight route carries no arc under either style

- **WHEN** a same-row path renders under `smoothstep`
- **THEN** it draws as one straight segment, with no arc at either end

#### Scenario: The smooth style rounds the same route

- **WHEN** the developer switches the style to `smoothstep`
- **THEN** every path keeps its corner points and draws each corner as an arc

#### Scenario: A short segment does not overshoot its corner

- **WHEN** two steps sit close enough that a route segment is shorter than
  twice the corner radius
- **THEN** the arc clamps to half that segment, and the route stays within its
  own corner points

<!-- The scenario name repeats the live spec's; a MODIFIED block cannot rename a scenario. -->
#### Scenario: A guard label follows the route

- **WHEN** a way out with a sentence renders under either style, over open
  canvas
- **THEN** its sentence centres on the midpoint of the route
- **AND** it does not sit at the midpoint of a straight line between the
  anchors

#### Scenario: Clicking the route selects the path

- **WHEN** the developer clicks a route where it turns a corner, away from the
  straight line between its anchors
- **THEN** the canvas draws that path as selected

#### Scenario: The connect handle stays put while the anchor moves

- **WHEN** a step's only path leaves its bottom side
- **THEN** each of that step's connect handles still sits on its own docking
  point
- **AND** a drag from one of them still previews as a straight line to the
  pointer

#### Scenario: Dragging a step moves its anchors

- **WHEN** the developer drags a target step from the right of its source to
  below it
- **THEN** both anchors move with their own steps, with no reload
- **AND** each stays on the docking point it held before the drag

#### Scenario: A waypointed route passes through its waypoint

- **WHEN** a path carries one waypoint
- **THEN** the drawn route passes through that point
- **AND** every segment lies on one axis

#### Scenario: A waypointed route never doubles back

- **WHEN** a path carries a waypoint the route reaches head-on
- **THEN** no segment of the route travels back along the one before it
- **AND** no spike stands out of the route at that waypoint

#### Scenario: A waypoint above the two steps turns the route above them

- **WHEN** a path between two steps on one row carries a waypoint above both
- **THEN** the route leaves the source, rises to that waypoint, and comes back
  down into the target

#### Scenario: The source anchor faces the first waypoint

- **WHEN** a path to a step on its right carries a first waypoint above the
  source
- **AND** its source end stores no docking point
- **THEN** the route leaves the source's top side rather than its right side

#### Scenario: The style still governs a waypointed route

- **WHEN** a path carrying waypoints renders under `smoothstep`
- **THEN** every corner of every leg draws as an arc
- **AND** the waypoints do not move

#### Scenario: Only a selected path shows handles

- **WHEN** the developer selects a path
- **THEN** that path draws a handle at each waypoint and one at its midpoint
- **AND** no other path draws a handle

#### Scenario: Dragging the midpoint handle adds a waypoint

- **WHEN** the developer drags a selected path's midpoint handle and releases
- **THEN** the path carries one more waypoint, at the released point rounded
  to the lattice
- **AND** the route passes through it

#### Scenario: Dragging a waypoint handle moves that waypoint

- **WHEN** the developer drags an existing waypoint handle and releases
- **THEN** that waypoint sits at the released point rounded to the lattice
- **AND** the list holds the same number of waypoints as before

#### Scenario: Double-clicking a waypoint handle deletes it

- **WHEN** the developer double-clicks a waypoint handle
- **THEN** the path carries one fewer waypoint

#### Scenario: Deleting the last waypoint restores the direct route

- **WHEN** the developer deletes a path's only waypoint
- **THEN** the path draws the route it drew before any waypoint existed

### Requirement: A step node carries fixed docking points

Every step node SHALL carry docking points on its border. The left and the
right side SHALL hold three each. The top and the bottom side SHALL hold seven
each. Neighbours SHALL stand one grid step apart, and the middle point of a
side SHALL sit at that side's midpoint.

A docking point has no direction. A path SHALL be free to leave from any
point and to arrive at any point. Several path ends SHALL be free to share
one.

#### Scenario: A node carries twenty points

- **WHEN** the canvas draws the docking points of one step node
- **THEN** it draws three on the left side and three on the right side
- **AND** it draws seven on the top side and seven on the bottom side

#### Scenario: The middle point sits at the side's midpoint

- **WHEN** the canvas draws a node's docking points
- **THEN** the second point on its right side sits at that side's midpoint
- **AND** the fourth point on its top side sits at that side's midpoint

#### Scenario: One point takes a path in and a path out

- **WHEN** a path arrives at the top-middle point of step "Review"
- **AND** the author drags a new way out from that same point to another step
- **THEN** both paths end on that one point

### Requirement: Docking points draw on a pointed-at or selected step, and during a drag

The canvas SHALL draw a step's docking points while the pointer rests on that
step. A point's press target counts as the step. It SHALL draw them on a
selected step. It SHALL draw them on a step under a connect drag or an end
handle drag. In
every other case the canvas SHALL draw none.

A point that holds a path end SHALL draw filled, and a free point SHALL draw
as an outline. An end step's points SHALL draw dashed. A collapsed group's box
SHALL draw none.

#### Scenario: A resting canvas draws no points

- **WHEN** the selection is empty and the pointer rests on empty canvas
- **THEN** the canvas draws no docking point

#### Scenario: Pointing at a step draws its points

- **WHEN** the author rests the pointer on the node of step "Review"
- **THEN** the canvas draws the twenty docking points of "Review"
- **AND** it draws none on any other step

#### Scenario: A selected step keeps its points

- **WHEN** the author selects step "Review" and moves the pointer away
- **THEN** the canvas still draws the docking points of "Review"

#### Scenario: A held point draws filled

- **WHEN** a path leaves the right-middle point of a selected step
- **THEN** that point draws filled, and a point no path end sits on draws as
  an outline

### Requirement: Every docking point is a connect handle

A press on a drawn docking point SHALL start a connect drag from that point.
A step node SHALL have no other connect handle, so the handle at a node's
right middle goes. Where the press targets of two points overlap, the point
nearer to the press SHALL take it. Every rule this capability states for the
connect handle SHALL hold for each docking point, an end step's refusal
included.

#### Scenario: A drag starts at the pressed point

- **WHEN** the author presses the first point on the top side of "Review" and
  drags
- **THEN** the connect preview starts at that point

#### Scenario: A press between two points takes the nearer one

- **WHEN** the author presses 4px left of the middle point on a node's top
  side, at a canvas scale of 1
- **THEN** the connect drag starts at the middle point

#### Scenario: A resting node draws no handle

- **WHEN** the canvas draws a step the pointer is away from, with no selection
- **THEN** the node draws no connect handle at its right middle

#### Scenario: An end step's points refuse a drag

- **WHEN** the author presses a docking point of an end step and drags to
  another step
- **THEN** no new path exists in the Draft model
- **AND** the inline rejection appears, as it does today

### Requirement: A connect drag stores the points it joins

A connect drag released over a step SHALL end on that step's docking point
nearest to the release. A release on a press target of that step counts as a
release over it. The new path SHALL store the pressed point as its
source point and that nearest point as its target point. A drag released over
empty canvas SHALL store the source point alone. A way out added by any route
other than a drag SHALL store no point.

#### Scenario: A drag between two steps stores both points

- **WHEN** the author drags from the bottom-middle point of "Review"
- **AND** releases nearest to the first point on the left side of "Approve"
- **THEN** the new path leaves "Review" at its bottom-middle point
- **AND** it arrives at the first point on the left side of "Approve"
- **AND** the draft layout stores both points for that path

#### Scenario: A drag to empty canvas stores the source point

- **WHEN** the author drags from the top-middle point of "Review" to empty
  canvas
- **THEN** the new path leaves "Review" at its top-middle point
- **AND** the draft layout stores no target point for that path

#### Scenario: A way out added from the menu stores no point

- **WHEN** a keyboard author adds a way out through the way-out menu
- **THEN** the draft layout stores no docking point for that path
- **AND** each end takes the midpoint of the side the automatic rule picks

### Requirement: A path end stays on its stored docking point

A path end that stores a docking point SHALL anchor on that point. It SHALL
stay there when its own step moves, and when the step at the path's other end
moves. A waypoint change SHALL leave it there too. The route between the two
anchors SHALL redraw, and neither anchor SHALL change its point.

#### Scenario: Moving a step leaves the path on its points

- **WHEN** a path stores the right-middle point of "Review" and the left-middle
  point of "Approve"
- **AND** the author drags "Approve" from the right of "Review" to below it
- **THEN** the path still leaves "Review" at its right-middle point
- **AND** it still arrives at the left-middle point of "Approve"

#### Scenario: Bending a path leaves its ends on their points

- **WHEN** a path stores both of its points
- **AND** the author drags its midpoint handle above both steps
- **THEN** each end still sits on the point it stored

### Requirement: A step move stores the points of the paths on it

A drag that moves steps SHALL first read every path that starts or ends on a
moved step. An end of such a path may store no docking point. The drag SHALL
store the point that end held before it. That store
SHALL travel in the same layout write as the new positions. A press that moves
no step SHALL store nothing. Opening a draft SHALL store nothing.

A path from a step to itself SHALL store nothing either.

#### Scenario: A first move keeps the side an author saw

- **WHEN** a path stores no docking point and leaves "Review" at its
  right-middle point for "Approve" on its right
- **AND** the author drags "Approve" to below "Review"
- **THEN** the path still leaves "Review" at its right-middle point
- **AND** the draft layout now stores both points of that path

#### Scenario: A drag of several steps stores each of their paths

- **WHEN** the selection holds two steps and the author drags one of them
- **THEN** each path on either step stores every end that sits on a step node

#### Scenario: A path from a step to itself stores nothing

- **WHEN** a path leads from "Review" back to "Review" and stores no point
- **AND** the author drags "Review"
- **THEN** the draft layout stores no docking point for that path
- **AND** the path draws the loop it drew before the drag

#### Scenario: A click on a step stores nothing

- **WHEN** the author presses and releases on a node with no pointer movement
- **THEN** the draft layout stores no new docking point

#### Scenario: Opening an older draft writes nothing

- **WHEN** a draft whose layout has no `dockingPoints` key opens on the Map tab
- **THEN** the state line does not read Unsaved changes
- **AND** every path draws the route it drew before this change

### Requirement: A selected path's end hangs on another point of its step

A selected path SHALL draw one end handle at each of its two ends. Dragging
an end handle SHALL draw the docking points of that end's own step. A release
on that step or on one of its press targets SHALL store the nearest point for
that end. A release anywhere else SHALL change nothing. The drag
SHALL leave the Draft model as it was. The handle's tooltip SHALL read: "Drag
to another point on this step."

#### Scenario: An end moves to another point

- **WHEN** the author selects a path that arrives at the left-middle point of
  "Approve"
- **AND** drags its target end handle to the top-middle point of "Approve"
- **THEN** the path arrives at the top-middle point of "Approve"
- **AND** its source end keeps the point it had

#### Scenario: A release away from the step changes nothing

- **WHEN** the author drags an end handle and releases over empty canvas
- **THEN** the end sits on the point it had before the drag

#### Scenario: A release over another step changes nothing

- **WHEN** the author drags the target end handle of a path into "Approve"
- **AND** releases over the node of "Reject"
- **THEN** the path still names "Approve" as its target
- **AND** the end sits on the point it had before the drag

#### Scenario: The end handle takes the press over its docking point

- **WHEN** a selected path's end handle sits on a drawn docking point
- **AND** the author presses there and drags
- **THEN** the drag moves that end, and no connect drag starts

### Requirement: A route joins any two sides

A path may have no waypoints and at least one stored docking point. It SHALL
then draw an orthogonal route between its two anchors, on any pair of sides. The
route SHALL leave each anchor outward, along that side's own axis. It SHALL
hold at most five segments and SHALL NOT double back. Each turn SHALL sit a
whole grid step clear of the node it leaves or enters. Two anchors on opposing
sides that face each other SHALL take the route this capability already
states for that pair.

#### Scenario: Stored opposing midpoints draw the automatic route

- **WHEN** a path stores the right-middle point of its source and the
  left-middle point of a target on its right
- **THEN** it draws the route it would draw with no stored point

#### Scenario: A turn onto a neighbouring side takes two segments

- **WHEN** a path leaves the right-middle point of its source
- **AND** arrives at the top-middle point of a target
- **AND** that point lies a grid step or more right of the source's right side
- **AND** it lies a grid step or more below the source anchor
- **THEN** the route holds two segments, one level and one upright

#### Scenario: Two anchors on one side draw around

- **WHEN** a path leaves the top-middle point of its source
- **AND** arrives at the top-middle point of a target on the same row
- **THEN** the route holds three segments and passes above both nodes

#### Scenario: An anchor facing away reaches the target from outside

- **WHEN** a path leaves the left-middle point of its source
- **AND** arrives at the right-middle point of a target on the source's right
- **THEN** the route holds five segments
- **AND** every segment lies on one axis

### Requirement: A route stays out of its own two boxes

A route between two anchors SHALL NOT cross the inside of its source box or
of its target box. It SHALL NOT run along a border of either. Both SHALL hold where the two boxes stand two grid steps
apart or more on one axis. Closer than that, the route SHALL still draw.

#### Scenario: A route around its own source

- **WHEN** a path leaves the left-middle point of its source
- **AND** its target stands on the source's right, two grid steps away or more
- **THEN** no segment of the route crosses the inside of either node

#### Scenario: Two touching nodes still draw a path

- **WHEN** a path with stored points joins two nodes that stand closer than
  two grid steps
- **THEN** the canvas draws a route for it

### Requirement: A waypointed route keeps its stored docking points

A path with waypoints SHALL run from its stored source point to the first
waypoint. It SHALL run from the last waypoint to its stored target point. A leg at a
stored point SHALL leave along that point's own side. Where the waypoint lies
behind that side, the leg SHALL first run one grid step outward. It SHALL then
pass the node one grid step clear, in at most four segments. That leg carries
a gutter, and no other leg does.

#### Scenario: A waypoint ahead of a stored point draws the plain leg

- **WHEN** a path stores the right-middle point of its source
- **AND** its first waypoint lies to the right of that point
- **THEN** the first leg draws as one segment, or as two

#### Scenario: A waypoint behind a stored point draws around the node

- **WHEN** a path stores the right-middle point of its source
- **AND** its first waypoint lies to the left of the source node, on the
  node's own row
- **THEN** the route leaves the right side by one grid step before it turns
- **AND** it passes above or below the node, one grid step clear
- **AND** no segment crosses the inside of the source node

### Requirement: A step move stores nothing for an end on a collapsed group's box

A step move SHALL store nothing for a path end that sits on a collapsed
group's box. The other end of that path SHALL store the point it held, read
against the box. A path between two members of one collapsed group SHALL store
nothing, since it draws no point.

#### Scenario: A hidden end stores nothing

- **WHEN** a path runs from "Review" to a step inside a collapsed group
- **AND** neither end stores a docking point
- **AND** the author drags "Review"
- **THEN** the draft layout stores a source point for that path
- **AND** it stores no target point for it

#### Scenario: A path inside a collapsed group stores nothing

- **WHEN** the author drags a collapsed group that holds both ends of a path
- **THEN** the draft layout stores no docking point for that path

### Requirement: A connect drag keeps every step where the author saw it

A connect drag SHALL store the drawn position of every step that stores
none. That store SHALL travel in the same layout write as the points. A new
path can change where the automatic placement puts a step. The stored
positions keep every step in place, so no step lands on another.

#### Scenario: A connect drag on an auto-placed draft moves no step

- **WHEN** a draft's layout stores no position
- **AND** the author drags from a point of "Review" to a point of "Approve"
- **THEN** the draft layout stores a position for every step of the draft
- **AND** each equals the place that step drew at before the drag
- **AND** no step moves when the new path draws

#### Scenario: A stored position stays as it is

- **WHEN** "Review" already stores a position
- **AND** the author drags from a point of "Review" to empty canvas
- **THEN** the layout keeps that position for "Review"

#### Scenario: A way out from the menu stores no position

- **WHEN** a keyboard author adds a way out through the way-out menu
- **THEN** the draft layout stores no position it did not store before

### Requirement: A connect drag released on its own step joins two points

A connect drag that ends on its source step SHALL take a target point other
than the pressed one. That point SHALL be the nearest one to the release. The
path SHALL draw around the node and SHALL NOT cross its inside.

#### Scenario: A self path leaves and arrives at two points

- **WHEN** the author drags from the top-middle point of "Review"
- **AND** releases on "Review" beside that same point
- **THEN** the new path leaves at the top-middle point
- **AND** it arrives at a neighbouring point, outside the node

### Requirement: A docking point has no panel route and no key

A docking point is a drawing aid in the draft layout, as a waypoint is. It
SHALL reach no definition. The canvas SHALL offer it through the pointer
alone, with no panel route and no key.

#### Scenario: Hanging an end leaves the definition alone

- **WHEN** the author hangs a path end on another docking point
- **THEN** the Draft model equals the one before the drag
- **AND** the draft layout alone differs

### Requirement: Docking points persist in the draft layout

A path's stored points SHALL persist as `layout.dockingPoints[pathId]`, the
fourth reserved key of that blob. An entry holds a source end, a target end or
both. Each end names a side and a whole-number position counted from that
side's middle point. There SHALL be no schema change and no API change. An
absent entry or end SHALL read as no stored point. So SHALL an end naming no
side, or a position the side does not hold.

#### Scenario: Stored points survive a save and a reload

- **WHEN** the author connects two steps by a drag and the draft saves
- **AND** the author opens that draft's canvas again
- **THEN** the path leaves and arrives at the same two points

#### Scenario: A malformed entry falls back

- **WHEN** a draft's `layout.dockingPoints` entry is not an object of ends
- **THEN** both ends of that path take the automatic side
- **AND** the render does not fail

#### Scenario: A position the side does not hold falls back

- **WHEN** a stored source end names the left side and a position five from
  its middle
- **THEN** that end takes the automatic side
- **AND** the target end keeps its own stored point

#### Scenario: A deleted path may leave its entry behind

- **WHEN** the author deletes a path that stores docking points
- **THEN** the canvas draws the remaining paths as before
- **AND** the published body has no docking point

### Requirement: Arrange clears the draft's stored docking points

Activating Arrange SHALL clear every entry from the draft's stored docking
points. An author chose each point for the places the two steps held, and an
arrange moves both. Every path SHALL then take the automatic side again.

#### Scenario: Arrange clears a stored point

- **WHEN** a path stores both of its points and an author confirms Arrange
- **THEN** the saved layout has no docking point for that path afterward
- **AND** each of its ends sits at the midpoint of a side

### Requirement: The insert keeps the split path's source point

A step dropped on a path SHALL leave the retargeted path's stored source
point in place. It SHALL clear that path's stored target point, since the path
now ends on another step. The new path SHALL store no point.

#### Scenario: The retargeted path keeps where it leaves

- **WHEN** a path stores the bottom-middle point of "Submit" and a point on
  "Approve"
- **AND** the developer drops a new Step on that path
- **THEN** the path still leaves "Submit" at its bottom-middle point
- **AND** the layout stores no target point for it
- **AND** the layout stores no point for the new path

### Requirement: A path on a collapsed group's box takes the automatic side

A path end that sits on a collapsed group's box SHALL take the automatic
side on that box. A point stored for the hidden member SHALL stay stored.
Expanding the group SHALL put the end back on that point.

#### Scenario: Collapsing and expanding keeps a stored point

- **WHEN** a path stores the top-middle point of a step inside a group
- **AND** the developer collapses that group and expands it again
- **THEN** the path ends on the top-middle point of that step

#### Scenario: A collapsed box draws the automatic anchor

- **WHEN** a path stores a point on a step inside a collapsed group
- **THEN** the path ends at the midpoint of one side of the group's box

### Requirement: Docking point logic lives in pure, tested functions

Six more computations SHALL live in pure modules with `bun:test` coverage.
The first returns the docking points of a box. The second returns the point
nearest to a position. The third turns a stored end into an anchor. The
fourth reads an anchor back as a side and a position.

The fifth returns the route between two anchors and their sides. The sixth
returns the points a step move stores. None of the six SHALL read the DOM.

#### Scenario: The docking point computations hold without rendering

- **WHEN** a test gives the nearest-point computation a box and a position
- **AND** gives the route computation two anchors and their two sides
- **THEN** each returns its result
- **AND** each test runs without a DOM or a rendered canvas

<!-- Why: the header must match the base spec character for character, or the
     delta adds a requirement rather than modifying one. -->
<!-- antislop: allow passive-voice -->

### Requirement: The canvas edge style persists in the draft layout

One control on the canvas toolbar SHALL switch the style for the whole canvas.
No path SHALL carry a style of its own.

The choice SHALL persist as `layout.canvasEdgeStyle`. That key sits inside the
same opaque `layout` blob the draft round-trips for node positions. There SHALL
be no schema change and no API change.

An absent value SHALL read as `step`. A value this version does not know SHALL
also read as `step`, rather than failing the render.

A path's waypoints SHALL persist as `layout.waypoints[pathId]`, an ordered
list of points. That key sits in the same blob, and it is the second reserved
one.

An absent list SHALL read as no waypoints. So SHALL a value that is not a list
of points, rather than failing the render.

A path the author deletes MAY leave its list behind in `layout`. A step the
author deletes already leaves its position behind, and neither one reaches the
published body.

A draft's groups SHALL persist as `layout.groups`, the third reserved key. It
holds an ordered list. Each entry carries an id, its member step ids, a name
and a collapsed flag.

An absent list SHALL read as no groups. So SHALL a value that is not a list of
groups, rather than failing the render.

A group naming a step the draft no longer holds SHALL drop that member. It
SHALL draw the rest. A group left with fewer than two members SHALL NOT draw.

The reserved keys SHALL NOT collide with a node position. Every step id carries
a `step_` prefix, and the position reader admits only a point.

#### Scenario: The style survives a save and a reload

- **WHEN** the developer switches the style to `smoothstep` and saves the draft
- **AND** opens that draft's canvas again
- **THEN** the canvas draws the smooth style, and the control reports it

#### Scenario: A draft saved before this change renders as step

- **WHEN** a draft whose layout carries no `canvasEdgeStyle` opens
- **THEN** the canvas draws the square style, and the render does not fail

#### Scenario: An unknown style falls back rather than failing

- **WHEN** a draft's layout carries a `canvasEdgeStyle` this version does not
  know
- **THEN** the canvas draws the square style

#### Scenario: The style leaves node positions alone

- **WHEN** the developer switches the style and saves
- **THEN** every step keeps the position it had, and the layout still carries
  one entry per placed step

#### Scenario: Waypoints survive a save and a reload

- **WHEN** the developer bends a path and saves the draft
- **AND** opens that draft's canvas again
- **THEN** the path draws through the same waypoints

#### Scenario: A draft saved before waypoints renders without them

- **WHEN** a draft whose layout carries no `waypoints` opens
- **THEN** every path draws its direct route, and the render does not fail

#### Scenario: A malformed waypoint list falls back rather than failing

- **WHEN** a draft's `layout.waypoints` entry is not a list of points
- **THEN** that path draws its direct route

#### Scenario: Waypoints leave node positions and the style alone

- **WHEN** the developer bends a path and saves
- **THEN** every step keeps its position and the canvas keeps its style

<!-- Why: the header must match the base spec character for character, or the
     delta adds a requirement rather than modifying one. -->
<!-- antislop: allow passive-voice -->

<!-- antislop: allow synonym-rotation -->
<!-- Why: this delta copies four requirement blocks from the base spec
     verbatim, and the base's own established wording uses "render" for what a
     path does and "show" for what the third column does. Changing either verb
     here would fork this file's wording from the spec it modifies. -->

### Requirement: A group gathers steps into one movable, collapsible box

The canvas SHALL draw a box around the members of every group the draft holds.
The box SHALL enclose every member's node, with a margin, and it SHALL carry
the group's name.

A group is an organizational device on the canvas. It SHALL NOT reach
`ProcessBody`. It SHALL NOT change which step an instance holds. It SHALL NOT
introduce parallelism.

The box SHALL draw behind every node, so no member sits under it.

Dragging the box SHALL move every member by the same delta. Each member SHALL
land on the canvas lattice, the rule a multi-step drag already applies. The
box follows its members, so it needs no position of its own.

A group SHALL collapse. A collapsed group SHALL draw one box at the canvas
node size, at its own top-left corner. That box carries the group's name and
its member count. Its members SHALL NOT draw.

Expanding SHALL restore every member at the position it held. A collapse
stores no position, since a member keeps its own entry in `layout` throughout.

Ungrouping SHALL drop the group and leave every member where it is. No step
moves, and no path changes.

Selecting a group's box SHALL select exactly its members. The canvas keeps one
selection concept, so a group needs no selection state of its own.

A marquee SHALL NOT select a hidden member on its own. It SHALL select every
member of a collapsed group whose box it overlaps. That is the rule it applies
to a node it overlaps.

A hidden member SHALL NOT be a connect-drag target. Releasing a connect drag
over a collapsed group's box SHALL behave as a release over any other node.

A path into a collapsed group SHALL keep its waypoints. Its legs re-route
between those waypoints and the box. Expanding restores the route the
waypoints described.

#### Scenario: A group draws a box around its members

- **WHEN** a draft holds a group of three steps
- **THEN** the canvas draws one box enclosing all three nodes, carrying the
  group's name

#### Scenario: The box sits behind its members

- **WHEN** a group's box overlaps its member nodes
- **THEN** every member node draws over the box, and the box hides none of
  them

#### Scenario: Grouping the selection creates a group

- **WHEN** the developer selects three steps and activates the group control
- **THEN** the draft's layout holds a group of exactly those three steps
- **AND** the selection still holds those three steps

#### Scenario: A step belongs to at most one group

- **WHEN** the developer selects a set that any existing group already holds
- **THEN** the group control refuses, and the draft gains no second group

#### Scenario: Dragging the box moves every member

- **WHEN** the developer drags a group's box
- **THEN** every member moves by the same delta, and each lands on the lattice
- **AND** the box encloses them at their new positions

#### Scenario: Collapsing hides the members

- **WHEN** the developer collapses a group
- **THEN** the canvas draws one box at the node size, with the group's name and
  its member count
- **AND** no member node draws

#### Scenario: A path into a collapsed group draws to the box

- **WHEN** a step outside a collapsed group has a path to a member of it
- **THEN** that path draws to the group's box

#### Scenario: A path inside a collapsed group does not draw

- **WHEN** two members of one collapsed group have a path between them
- **THEN** that path does not draw

#### Scenario: Expanding restores every member

- **WHEN** the developer expands a collapsed group
- **THEN** every member draws at the position it held before the collapse

#### Scenario: Ungrouping leaves the steps alone

- **WHEN** the developer ungroups a group
- **THEN** the box goes, every step keeps its position, and every path still
  draws

#### Scenario: A group whose member the draft dropped still draws

- **WHEN** a group names a step the draft no longer holds
- **THEN** the canvas draws the group around its remaining members, and the
  render does not fail

#### Scenario: Selecting the box selects the members

- **WHEN** the developer clicks a group's box
- **THEN** the canvas selects exactly that group's member steps

#### Scenario: A marquee over a collapsed group selects its members

- **WHEN** the developer drags a marquee over a collapsed group's box
- **THEN** the selection holds that group's members
- **AND** it holds no hidden step of any group the marquee missed

#### Scenario: A bent path into a collapsed group keeps its bend

- **WHEN** a path carrying a waypoint enters a group the developer collapses
- **THEN** the route still passes through that waypoint and ends at the box
- **AND** expanding restores the route it drew before

### Requirement: A group box is a disclosure, and traversal skips a hidden member

A group box SHALL carry a real disclosure control. That control is a
`<button type="button">` inside a `<foreignObject>` at the box's bottom-right
corner. The host SHALL measure 28 by 28, at `x + width - 24` and
`y + height - 24`. The button SHALL measure 20 by 20 and sit centered in it,
which puts the button itself at `x + width - 20` and `y + height - 20`.

Those 4 units clear on each side are the focus outline's room. The outline
paints 2px at a 2px offset, outside the button's border box, and a
`<foreignObject>` clips to its own rect. A host cut to the button therefore
draws no indicator at all.

The canvas SHALL draw those hosts last inside the `<svg>`, after every other
pass. No route, node, guard label or waypoint handle then covers one.

The box itself SHALL keep drawing behind every node. Only its disclosure host
draws in the late pass. The group's 20-unit margin keeps that host clear of
every member node.

Enter SHALL toggle the group's collapsed state, through a groups writer the
canvas takes as a prop. The button handles that key itself, so the canvas
handler SHALL leave Enter alone for a group focus. The button SHALL sit in the
canvas's roving `tabindex`. The box SHALL sit in the Up/Down step order
immediately before its first member, collapsed or expanded. A member SHALL
lose its own place in that order only where a collapsed group holds it. A box
holding no place takes no roving stop, and no key then reaches its button.

The button SHALL carry `aria-expanded` reporting the group's collapsed state.
Its accessible name SHALL identify the group by the group's own name.

The canvas SHALL wrap each drawn group's member nodes in a `<g>` carrying a
stable DOM `id`. The button's `aria-controls` SHALL name that `<g>`. That
wrapper SHALL exist in both states. A collapsed group's wrapper holds
nothing, so the attribute never names an absent element.

A press on the button SHALL open the group rather than move it.

The selection toolbar's own collapse control SHALL carry the same
`aria-expanded` and `aria-controls`. It writes the same collapsed flag, so the
two controls SHALL NOT report that state two different ways. That control
SHALL carry `aria-controls` only where the group draws a box. Below two
resolvable members no box draws, and no wrapper `<g>` exists to name.

A step hidden inside a collapsed group SHALL NOT be focusable. Traversal SHALL
skip it. Where a path's far end hides, Right or Left SHALL land on the
collapsed box. That box is the element the path already anchors on.

Right SHALL move from a group box to the first path leaving that box. That is
the first path whose source hides inside it. Left SHALL move to the first path
entering it, on the same rule. A box no such path crosses SHALL keep the
focus. Up and Down SHALL keep the step order they already walk.

A collapsed box stands in for its members, so it stands in for their fan too.
The canvas draws a path between two collapsed groups, names it and gives it a
roving stop. Neither end step is focusable. Without this rule no arrow
sequence reaches that path, and the canvas draws a pointer-only control.

#### Scenario: A collapsed group opens from the keyboard

- **WHEN** focus reaches a collapsed group box and the author presses Enter
- **THEN** the group expands, and its `aria-expanded` reports the new state
- **AND** focus stays on that button, and an arrow key still moves

#### Scenario: An expanded group's disclosure takes the roving stop

- **WHEN** focus sits on the step above an expanded group and the author
  presses Down
- **THEN** focus lands on that group's disclosure button
- **AND** Down again reaches the group's first member

#### Scenario: Traversal lands on the box rather than a hidden step

- **WHEN** focus sits on a step whose outgoing path targets a step hidden
  inside a collapsed group
- **AND** the author presses Right twice
- **THEN** focus lands on the collapsed group box, not on the hidden step

#### Scenario: An arrow key leaves a collapsed box along a crossing path

- **WHEN** focus sits on a collapsed box holding the source of a path leaving
  it
- **AND** the author presses Right
- **THEN** focus lands on that path, entered through its source
- **AND** Left on the box at the far end lands on the same path, entered
  through its target

#### Scenario: A hidden step takes no tab stop

- **WHEN** the author collapses a group
- **THEN** none of its member steps renders a focusable element

#### Scenario: The disclosure is a real button naming what it controls

- **WHEN** the canvas draws a group box
- **THEN** a `<button type="button">` sits in a corner `<foreignObject>` on
  that box, carrying `aria-expanded` and a name identifying the group
- **AND** its `aria-controls` names the `<g>` holding the group's member nodes

#### Scenario: A pointer press on the disclosure moves no group

- **WHEN** the author presses the pointer on a group box's disclosure button
- **THEN** the press reaches the button, and the group starts no drag

#### Scenario: The toolbar's collapse control reports the same state

- **WHEN** a screen reader reaches the selection toolbar's collapse control
- **THEN** it announces the group's expanded state through `aria-expanded`,
  the same attribute the canvas button carries

### Requirement: The process-identity header bar renders from compiled styles

<!-- antislop: allow sentence-length -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
`panels/ProcessHeaderBar.tsx` renders the process-identity header bar,
per this capability's own "The header bar holds back, name, state, Test,
Publish and the menu" requirement. The header bar SHALL render from
compiled component styles. Its two dialogs are each a different
capability's own concern. Only the header bar itself is this
requirement's scope.

#### Scenario: The header bar keeps its look

- **WHEN** a browser renders the process-identity header bar
- **THEN** its layout, spacing, color and border come from compiled styles

### Requirement: The inspector's Paths and Timers tabs render from compiled styles

`panels/PathsPanel.tsx`, the body of the step page's Path to section, SHALL
render from compiled component styles.

The path row's `label` and `key` fields SHALL render in that order, `label`
first. Each SHALL take the Step masthead's stacked field pattern
(`StepPage.tsx`'s `fieldLabel`/`fieldLabelText`). The field's label sits
above its control, both flush left, 4px apart. The `key` field's control
SHALL also take the masthead's mono treatment (`monoInput`), the same
treatment `StepPage.tsx` gives a step's own `key`.

The path row's `to` (target step) field SHALL render as a studio select.
So SHALL the "add path" target selector below the list. A studio select is
a native `<select>` with the browser's own chevron removed
(`appearance: none`). A decorative Lucide `ChevronDown` (18px, 1.75 stroke,
slate) sits over the control's trailing edge. The select takes the same
stacked `fieldLabel` pattern as `label` and `key`. Neither selection value
is a value the engine matches by its own text, so neither field takes the
mono treatment.

`panels/TimersPanel.tsx`, the body of the Time limit section, renders no
class this migration covers. It already satisfies this requirement,
unchanged.

#### Scenario: The Paths tab keeps its look

- **WHEN** a browser opens the step page's Path to section
- **THEN** its computed layout, spacing, color and border equal the values
  this requirement now declares
- **AND** that supersedes the pixel-for-pixel match to the deleted
  stylesheet an earlier migration once asserted here

#### Scenario: The path row shows label before key, both stacked

- **WHEN** a browser opens the step page's Path to section
- **THEN** the path row's `label` field renders above its own control,
  before the `key` field
- **AND** the `key` field renders above its own control, in the mono face

#### Scenario: The target step select carries a styled disclosure arrow

- **WHEN** a browser opens the step page's Path to section
- **THEN** the `to` field's `<select>` shows a slate `ChevronDown` glyph in
  place of the browser's own dropdown arrow
- **AND** the "add path" target selector below the path list shows the same
  glyph

### Requirement: The bench renders from compiled styles

The steps rail, the step page and the Canvas tab's own chrome SHALL render
from compiled component styles, reading `form-ui/tokens.stylex`. No literal
class name stands in any of the three beyond the `.btn` family and the three
exceptions `web-styling` pins.

Every string a person reads in the three SHALL come from the studio catalog.
That includes the no-assignment warning, the section names, and the end
step's one-line explanation.

#### Scenario: The bench carries no stray literal class

- **WHEN** a browser renders the steps rail, the step page and the Canvas tab
- **THEN** no element inside the three carries a literal class beyond the
  `.btn` family, `canvas-node`, `panzoom-exclude` and `studio-dialog`

#### Scenario: The no-assignment warning reads from the catalog

- **WHEN** an author opens a step someone works that carries no assignment
- **THEN** the warning's text resolves through the studio catalog's `t`

<!-- The heading repeats the live spec's wording verbatim, so a delta can match it. -->

<!-- antislop: allow synonym-rotation -->

### Requirement: The edit screen's own layout renders from compiled styles

`screens/` collapses its edit screen and its panels screen into one process
surface component. That component's own layout SHALL compile from typed
StyleX style objects. The layout covers the header bar, the tab row and the
tab body. The header bar's own requirement states its layout.

#### Scenario: The edit screen keeps its look

- **WHEN** a browser opens the process surface
- **THEN** its layout comes from compiled styles

#### Scenario: The group-rename label still renders correctly, unmigrated

<!-- This scenario's title predates the change that ended the state it names; the title stays so a later delta reads this as one scenario evolving. -->
- **WHEN** the canvas draws a group's rename label
<!-- antislop: allow negation-habit -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
- **THEN** it carries no literal `canvas-group-name` class
- **AND** its computed style, including its `cursor: grab` affordance, equals
  the value the deleted stylesheet declared

### Requirement: The canvas renders from compiled styles

`canvas/CanvasView.tsx` and `canvas/EditRail.tsx` SHALL render from compiled
component styles, reading `form-ui/tokens.stylex`. The rendered result
SHALL match the previous stylesheet declaration for declaration. This
covers every pointer-driven state (drag, selection, insert-target,
group-collapsed) and every keyboard-driven state (roving focus ring,
`:focus-visible` halo).

`canvas-node` and `panzoom-exclude` SHALL remain literal, unhashed class
strings on every element that carries them today. Keyboard-focus targeting
and Panzoom's own exclude-class contract both read one of these two strings
directly, outside the compiled-style system.

#### Scenario: The canvas keeps its look and its keyboard model

- **WHEN** a browser renders the canvas edit screen
- **AND** a developer walks its nodes and edges with the keyboard, in
  Chromium and in Firefox
- **THEN** the canvas's computed layout, spacing, color and border equal
  the values the deleted stylesheet declared
- **AND** the keyboard traversal, selection and focus-ring behavior stay
  exactly as they were before

#### Scenario: Panzoom still excludes every node and edge group from panning

<!-- antislop: allow synonym-rotation -->
<!-- Why: the line repeats the live spec's wording verbatim; this change edits another sentence of the block. -->
- **WHEN** a developer starts a pointer drag on one of the canvas's
  excluded elements
- **AND** the element is a step node, an edge group or a waypoint handle
- **THEN** the press reaches the canvas's own handlers and does not pan
  the canvas
- **AND** each of those elements still carries the literal
  `panzoom-exclude` class Panzoom's own exclude-class option reads

### Requirement: The canvas bar renders from compiled styles

The canvas bar SHALL have no hand-authored CSS class for its own layout,
spacing or color.

<!-- Why: "surface" is the project's word for what the studio presents. -->
<!-- antislop: allow synonym-rotation -->
Its styles SHALL compile from the tokens, the way every studio surface's do.

#### Scenario: The bar's styles compile

- **WHEN** the web package builds
- **THEN** the canvas bar's rules come from compiled styles alone

### Requirement: The Arrange command loads its layout library on first use

The layout library the Arrange command runs SHALL load through a dynamic import
when the command first runs. Opening the canvas SHALL NOT download it. The
command SHALL keep the confirmation and the result the Arrange requirements
state. A library that fails to load SHALL leave the layout as it was. The
command SHALL then tell the author the load failed.

#### Scenario: Opening the canvas does not load the layout library

- **WHEN** an author opens a draft's Canvas tab
- **THEN** the browser does not request the layout library's chunk

#### Scenario: Arrange loads the library and then arranges

- **WHEN** the author runs the Arrange command
- **THEN** the browser requests the library's chunk once, and the command
  repositions every step as before

### Requirement: The canvas frame clips the graph without scrolling

The canvas frame SHALL clip the graph without being a scroll container. Its
scroll offsets SHALL stay at zero, whatever takes focus inside it. Each focus
move the canvas makes itself SHALL ask the browser not to scroll. Pan and zoom
SHALL stay the one way the view moves.

#### Scenario: A focus move off the visible canvas leaves the frame unscrolled

- **WHEN** the canvas stands at 200 percent zoom
- **AND** a keyboard author moves focus to a step outside the visible canvas
- **THEN** the frame's horizontal and vertical scroll offsets both read 0
- **AND** the step draws where the pan transform puts it

#### Scenario: Fit to view frames the graph after a focus move

- **WHEN** a keyboard author moved focus across the whole graph at 200 percent
  zoom
- **AND** the author then activates "Fit to view"
- **THEN** the framing matches the one "Fit to view" gives on a fresh open

### Requirement: A keyboard focus move reveals the focused element

A keyboard focus move SHALL bring the step, way out or group disclosure it
lands on fully into view. The canvas SHALL pan by the least amount
that does so. It SHALL keep its zoom level. The visible area leaves out the
toolbar and the gutter of "Fit to view".

An element larger than that area SHALL align to the area's top-left corner. An
element already in view SHALL move nothing. A pointer press SHALL reveal
nothing.

#### Scenario: A step past the right edge comes into view

- **WHEN** focus sits on a step, and the next step in the draft's order stands
  past the canvas's right edge
- **AND** the keyboard author presses Down
- **THEN** the graph pans left until that step's focus ring stands 16px inside
  the canvas edge
- **AND** the zoom level stays as it was

#### Scenario: A step under the toolbar comes clear of it

- **WHEN** a keyboard author moves focus to a step that sits under the toolbar
- **THEN** the graph pans down until the step stands 16px below the toolbar

#### Scenario: Tab into the canvas reveals the entry step

- **WHEN** the draft's initial step stands outside the visible canvas
- **AND** a keyboard author tabs into the canvas
- **THEN** focus lands on the initial step, and the graph pans it into view

#### Scenario: An element in view moves nothing

- **WHEN** a keyboard author moves focus to a way out already fully in view
- **THEN** the graph keeps its pan and its zoom

#### Scenario: An element larger than the view aligns to its top-left

- **WHEN** a keyboard author moves focus to a way out whose route is wider than
  the visible area
- **THEN** the route's leftmost point stands 16px inside the canvas's left edge

#### Scenario: A pointer press reveals nothing

- **WHEN** an author clicks a step that stands half outside the visible canvas
- **THEN** the graph keeps its pan, and the click selects the step

### Requirement: Zoom keys scale the canvas

With focus on the canvas's `<svg>` or an element inside it, `+` and `=` SHALL
zoom in by a factor of 1.25.
The `-` key SHALL zoom out by the same factor. The zoom level SHALL stay
between the canvas's least and greatest level. The `0` key SHALL run "Fit to
view". A key pressed with Ctrl, Meta or Alt SHALL reach the browser untouched.

A zoom key SHALL keep the focused element's centre in place on screen. On a
root focus, the view's centre SHALL stay in place instead.

#### Scenario: Plus zooms in about the focused step

- **WHEN** the canvas stands at 100 percent zoom and a step holds focus
- **AND** the keyboard author presses `+`
- **THEN** the canvas stands at 125 percent
- **AND** the focused step's centre stays at the same point on screen

#### Scenario: Minus zooms out about the view's centre from the root

- **WHEN** the canvas `<svg>` itself holds focus at 100 percent zoom
- **AND** the keyboard author presses `-`
- **THEN** the canvas stands at 80 percent
- **AND** the graph point under the view's centre stays there

#### Scenario: The greatest level holds

- **WHEN** the canvas stands at its greatest zoom level
- **AND** the keyboard author presses `=`
- **THEN** the zoom level stays where it is

#### Scenario: Zero frames the graph

- **WHEN** a keyboard author presses `0` inside the canvas
- **THEN** the canvas shows the framing "Fit to view" gives

#### Scenario: A modifier leaves the key to the browser

- **WHEN** a keyboard author presses Ctrl and `+` inside the canvas
- **THEN** the canvas keeps its own zoom level
- **AND** the browser zooms the page

### Requirement: The canvas announces through one polite live region

The canvas SHALL hold one live region. It is polite and visually hidden, and
it lays out inside the canvas frame. It SHALL stay mounted while the canvas
shows. Each zoom key SHALL announce the new level, as in "Map at 125 percent".
An added way out and a refused source SHALL announce too.

A zoom level and an added way out SHALL read from the studio catalog, in the
author's words. Neither SHALL say "edge", "node" or "port". A refusal SHALL
read the sentence the drop shows.

#### Scenario: A zoom key announces the level

- **WHEN** a keyboard author presses `+` at 100 percent zoom
- **THEN** the live region reads "Map at 125 percent"

#### Scenario: The region stands before its first announcement

- **WHEN** the Map tab first shows a draft
- **THEN** the canvas frame already holds the empty live region

### Requirement: Opening from the canvas lands focus on the step page

Enter on a focused step SHALL move focus to the step page's Name input, once
the Steps tab shows. Enter on a focused way out SHALL open Ways out on its
source step. Focus SHALL then move to that way out's own Name input, in its
row. A double-click SHALL land focus the same way. Focus SHALL NOT fall to the
page body.

#### Scenario: Enter on a step lands on its Name input

- **WHEN** focus sits on the step "Review" and the author presses Enter
- **THEN** the Steps tab shows "Review", and its Name input holds focus

#### Scenario: Enter on a way out lands on its row

- **WHEN** focus sits on the way out "Approve" from "Review"
- **AND** the author presses Enter
- **THEN** the Steps tab shows "Review" with Ways out open
- **AND** the Name input in the row of "Approve" holds focus

#### Scenario: A double-click lands the same way

- **WHEN** the author double-clicks the step "Review"
- **THEN** its Name input on the step page holds focus

### Requirement: C opens the way-out menu on a focused step

On a focused step, the `C` key SHALL open a menu anchored at that step,
headed "Way out to …". It SHALL list the draft's steps in the draft's order,
each by the text its node prints. The source step SHALL stand in the list. A
step hidden inside a collapsed group SHALL NOT.

A separator SHALL follow the steps, then the item "A new step". The first item
SHALL take focus. Shift SHALL change nothing. With Ctrl, Meta or Alt, the key
SHALL reach the browser untouched.

#### Scenario: The menu lists the steps, then a new step

- **WHEN** a draft holds "Review", "Booking Error" and "Done", in that order
- **AND** the keyboard author presses `C` on "Review"
- **THEN** a menu headed "Way out to …" opens beside "Review"
- **AND** it lists "Review", "Booking Error" and "Done", a separator, then "A
  new step"
- **AND** "Review" holds focus

#### Scenario: A lowercase c opens the menu

- **WHEN** focus sits on "Review"
- **AND** the keyboard author presses `c` with no modifier
- **THEN** the menu headed "Way out to …" opens beside "Review"

#### Scenario: A collapsed group hides its members from the menu

- **WHEN** "Done" sits inside a collapsed group
- **AND** the keyboard author presses `C` on "Review"
- **THEN** the menu does not list "Done"

#### Scenario: C answers a step alone

- **WHEN** focus sits on a way out, a group's disclosure or the `<svg>` root
- **AND** the keyboard author presses `C`
- **THEN** no menu opens

#### Scenario: A screen reader learns the key

- **WHEN** the canvas draws a step
- **THEN** the step carries `aria-keyshortcuts="C"`, and no visible key hint
  draws

### Requirement: The way-out menu answers the keyboard

Down and Up SHALL move focus through the menu's items, wrapping at either end.
Home and End SHALL reach the first and the last item. A typed letter SHALL
move focus to the next item whose text starts with it. Enter SHALL add the way
out the focused item names. On "A new step" it SHALL draw a pending step first.

Escape SHALL close the menu and add nothing. Tab SHALL do the same. Either one
SHALL return focus to the source step. A press outside the menu SHALL close it
and add nothing.

#### Scenario: A typed letter jumps by name

- **WHEN** the menu lists "Review", "Booking Error" and "Done"
- **AND** the keyboard author types `b`
- **THEN** "Booking Error" holds focus

#### Scenario: Escape returns to the step

- **WHEN** the menu is open on "Review"
- **AND** the keyboard author presses Escape
- **THEN** the menu closes, and "Review" holds focus
- **AND** the draft has no new way out

#### Scenario: Down wraps at the end

- **WHEN** "A new step" holds focus
- **AND** the keyboard author presses Down
- **THEN** the first item holds focus

### Requirement: The way-out menu adds what a connect drop adds

Enter on a step's item SHALL add the way out a connect drop on that step adds.
Enter on "A new step" SHALL draw the pending step a drop on empty canvas draws.
Its committed name SHALL add the step and the way out together. Each way out
SHALL come from the drop's own `newPath` call, with its trigger, name and key.
Focus SHALL then move to the new way out, and the live region SHALL announce it.

#### Scenario: Enter adds a way out to an existing step

- **WHEN** the menu is open on "Review", which has no way out yet
- **AND** the keyboard author presses Enter on "Booking Error"
- **THEN** a manual way out from "Review" to "Booking Error" exists, named
  "Review → Booking Error"
- **AND** that way out holds focus
- **AND** the live region reads "Added a way out from Review to Booking Error."

#### Scenario: Enter on a new step adds a step and a way out

- **WHEN** the menu is open on "Review", and the place one column right of it
  is free
- **AND** the keyboard author presses Enter on "A new step"
- **AND** types "Approve" in the pending step's input and presses Enter
- **THEN** a new task step "Approve" exists one column right of "Review"
- **AND** a way out "Review → Approve" from "Review" to it exists, and holds focus
- **AND** the live region reads "Added a way out from Review to Approve."

#### Scenario: A subprocess source takes an automatic way out

- **WHEN** the menu is open on a subprocess step with no way out
- **AND** the keyboard author presses Enter on any item
- **THEN** the new way out is automatic, as a connect drop's would be

#### Scenario: The source itself is a target

- **WHEN** the menu is open on "Review"
- **AND** the keyboard author presses Enter on "Review"
- **THEN** a way out from "Review" back to "Review" exists, as a drop on
  "Review" adds

<!-- Why: a MODIFIED heading repeats the live heading verbatim, and "render" is its word. -->
<!-- antislop: allow synonym-rotation -->

### Requirement: The menu places a new step beside its source

A new step the way-out menu adds SHALL stand one column right of its source
when that spot is free. Otherwise it SHALL stand at the first free lattice
point to the right of that spot. No step SHALL overlap it, a step hidden in a
collapsed group included. The canvas SHALL pan by the least distance that shows
the pending step whole. It does so before the input takes focus. The commit
SHALL then pan by the least distance that shows the new step and its way out.

#### Scenario: A taken spot moves the new step right

- **WHEN** the step "Booking Error" stands one column right of "Review"
- **AND** the keyboard author presses Enter on "A new step" in the menu on
  "Review"
- **THEN** the new step stands at the first free lattice point right of that
  spot

#### Scenario: A new step past the edge comes into view

- **WHEN** the keyboard author presses Enter on "A new step" and the spot
  lies past the frame's right edge
- **AND** the author names the pending step and presses Enter
- **THEN** the pending step stood whole in the frame before its input took focus
- **AND** the new step and its way out stand whole in the frame
- **AND** the new step overlaps no step

### Requirement: A refused source opens no menu

The `C` key SHALL open no menu on a step the connect drop refuses as a source.
A terminal step is one. A step whose existing paths reject the new way out's
trigger is another. The canvas SHALL show the refusal the drop shows, beside
the step. The live region SHALL announce the same text.

Focus SHALL stay on the step, and the draft SHALL stay unchanged. One shared
check SHALL decide the refusal for the drop and the key.

#### Scenario: An end refuses the key

- **WHEN** focus sits on an end
- **AND** the keyboard author presses `C`
- **THEN** no menu opens, "An end has no way out." shows beside the end, and
  the live region reads it

### Requirement: A refusal reads the author's words

A connect refusal, from the drop or the key, SHALL read a studio catalog
sentence in the author's words. It SHALL NOT print the engine's rule text. An
end SHALL read "An end has no way out.", the connect handle's own sentence. A
missing order SHALL read the canvas's own sentence, since the checks rail's
sentence does not fit a valid step. Every other trigger refusal SHALL read the
checks rail's sentence for the same rule. Any other rule SHALL read one general
catalog sentence.

#### Scenario: An inconsistent source refuses the key

- **WHEN** focus sits on "Check credit", a call to another process with one way
  out
- **AND** that way out happens by itself and carries the number 1
- **AND** the keyboard author presses `C`
- **THEN** no menu opens
- **AND** "“Check credit” already has a way out that happens by itself. Add the
  next one under Ways out, and give it a number." appears beside the step
- **AND** the engine's text "automatic paths need a priority" appears nowhere

#### Scenario: A drop's refusal reads the same sentence

- **WHEN** the author drags a connect handle from "Check credit" and drops it
  on another step
- **THEN** the canvas shows the sentence the `C` key shows
- **AND** the draft does not gain a way out

#### Scenario: A mixed source reads the checks rail's sentence

- **WHEN** focus sits on a call to another process whose one way out a person
  chooses
- **AND** the keyboard author presses `C`
- **THEN** no menu opens, and the checks rail's sentence for mixed ways out
  appears beside the step

### Requirement: A canvas gesture that adds a step asks the step's name first

Every canvas gesture that adds a step SHALL first draw the new step at its spot as
a dashed node. The node SHALL hold a focused name input. Nothing SHALL enter the
draft until the process author commits a name.

Enter SHALL commit the whole gesture in one write: the step, its position, and
any way out or path split. Esc SHALL write nothing, and an empty name SHALL write
nothing either. A blur SHALL commit a typed name. Every commit SHALL select the
new step.

#### Scenario: A press draws a pending step and writes nothing

- **WHEN** an author presses the canvas bar's step button
- **THEN** a dashed node stands at the visible canvas centre, its name input
  focused
- **AND** the draft has no new step

#### Scenario: Enter adds the named step

- **WHEN** the author types "Review" into that input and presses Enter
- **THEN** the draft holds a new task step named "Review" at that point, keyed
  `review`
- **AND** the canvas selects it
- **AND** no structural banner stands for it

#### Scenario: A connect drop or the way-out menu selects the named step

- **WHEN** an author names a pending step from a connect drop or from the
  way-out menu's "A new step"
- **AND** commits the name by Enter or by a blur
- **THEN** the canvas selects the new step

#### Scenario: Esc writes nothing

- **WHEN** the author presses Esc in a pending step's input
- **THEN** the dashed node leaves
- **AND** the draft has no new step

#### Scenario: An empty name writes nothing

- **WHEN** the author presses Enter in a pending step's input that holds only
  spaces
- **THEN** the dashed node leaves, and the draft has no new step

#### Scenario: A blur keeps a typed name

- **WHEN** the author types "Review" into a pending step's input and presses on
  empty canvas
- **THEN** the draft holds a new step named "Review"

#### Scenario: The name lands under the edited language

- **WHEN** the base language is `en`, the edited language is `de`, and an author
  names a pending step "Prüfung"
- **THEN** the new step's label holds "Prüfung" under `de`
- **AND** its name check stands under the step page's Name

### Requirement: A pending step's input reads at one size and leaves the canvas's keyboard model at rest

The name input SHALL exist only while a pending step stands. At rest the canvas
SHALL keep its one tab stop. Its only focusable HTML SHALL be its group
disclosures. The input SHALL carry an accessible name that names the step's kind.
Its description SHALL name the Enter and Esc keys.

The input's text SHALL stay at 14px at any canvas zoom. The dashed node SHALL
scale with the canvas, as every node does. At a small zoom the input MAY reach
past the node.

#### Scenario: A canvas at rest has no text input

- **WHEN** no pending step stands
- **THEN** the canvas has no text input

#### Scenario: The input keeps its size at 40 % zoom

- **WHEN** the canvas stands at 40 % zoom and an author presses the canvas
  bar's step button
- **THEN** the pending step's input text reads at 14px
- **AND** the dashed node draws at 40 % of its full size
- **AND** the canvas's zoom stays at 40 %

#### Scenario: The input names its kind

- **WHEN** an author picks an end from the canvas bar's menu
- **THEN** the pending step's input reads the accessible name "New end"
<!-- antislop: allow synonym-rotation -->
<!-- Why: "Esc cancels" quotes the hint the UI prints; "tab stop" names a focus position. -->
- **AND** its description reads "Enter or leaving the box adds the step, and Esc
  cancels."

### Requirement: A pending step's Esc and Enter place focus

Esc SHALL return focus to the canvas bar's step button after its own press. It
SHALL return focus to the caret after a menu item. Esc SHALL return focus to
the source step after a connect drag or the way-out menu. Esc SHALL return focus
to the canvas after a bar drag. An Enter commit SHALL move focus and the roving
stop to the new step's node after three gestures. They are a canvas bar press, a
bar drag and a connect drag.

#### Scenario: Enter moves focus to the new step

- **WHEN** an author presses the canvas bar's step button, types "Review" and
  presses Enter
- **THEN** focus stands on the node of "Review"
- **AND** that node holds the canvas's roving stop

#### Scenario: Esc returns focus to the pressed control

- **WHEN** an author presses the canvas bar's step button, then presses Esc in
  the pending step's input
- **THEN** focus stands on the canvas bar's step button

#### Scenario: Esc returns focus to the source step

- **WHEN** a connect drag from "Submit" ends on empty canvas, and the author
  presses Esc in the pending step's input
- **THEN** focus stands on the node of "Submit"

#### Scenario: Esc after a bar drag returns focus to the canvas

- **WHEN** an author drags the bar's step control onto the canvas, then presses
  Esc in the pending step's input
- **THEN** focus stands on the canvas itself

### Requirement: The selection's commands wait while a step waits for its name

While a pending step stands on the canvas, the canvas bar's selection commands
SHALL be unavailable. Each SHALL carry `aria-disabled`. A press on one SHALL
write nothing to the draft, and the name input SHALL keep the focus.

#### Scenario: Remove step waits for the name

- **WHEN** the canvas selects "Submit", and an author presses the canvas bar's
  step button and types "Review"
- **THEN** the canvas bar's "Remove step" carries `aria-disabled`
- **WHEN** the author presses "Remove step"
- **THEN** no dialog opens, and "Submit" stays in the draft
- **AND** the pending step's input keeps the focus and the text "Review"

### Requirement: A narrow header bar gives its sentences the whole width

Below 30rem the header bar's check sentences SHALL start from the bar's left edge,
under the back control. They SHALL stay inside the bar, under its first row.

#### Scenario: A narrow bar gives the name sentence its whole width

- **WHEN** a draft holds a step and no name, at 375 px wide
- **THEN** the name sentence starts at the header bar's left edge, under the back
  control
- **AND** it stands inside the header bar, under the first row
