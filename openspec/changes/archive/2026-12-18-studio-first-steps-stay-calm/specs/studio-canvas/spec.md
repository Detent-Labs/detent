# Spec Delta

<!-- antislop: allow-file negation-habit -->
<!-- Why: two MODIFIED blocks keep base wording verbatim ("holds no matter", "carry no guard"); an inline directive would count toward the requirement text's length. -->

## ADDED Requirements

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

## MODIFIED Requirements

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
