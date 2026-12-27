# studio-step-page Specification

## Purpose

The Steps tab is the guided way through a process. A numbered rail stands
beside one wide page, and that page holds everything one step declares. An
author walks the process from its first step to its last without a diagram.

## Requirements

### Requirement: The Steps tab lays out a rail beside one page

The Steps tab SHALL carry a steps rail on its leading edge and one step page
beside it. The rail SHALL keep a fixed width of 22rem and scroll on its own.
The page SHALL hold the one selected step.

Selecting a step in the rail SHALL open that step on the page. The rail SHALL
mark which step the page holds.

Below 64rem the rail SHALL stand above the page, capped at 20rem, and scroll
inside that cap. The page SHALL then scroll with the tab body rather than on
its own. The tab body then holds two scroll boxes.

#### Scenario: Picking a step in the rail opens it

- **WHEN** an author presses the third row of the steps rail
- **THEN** the step page holds that step
- **AND** the rail marks that row as the current one

#### Scenario: The page scrolls with the tab body below 64rem

- **WHEN** the window stands 420px wide and the open step's body outgrows the
  viewport
- **THEN** the tab body scrolls the rail and the page as one
- **AND** the page has no scroll box of its own

### Requirement: The steps rail lists each step in the draft's own order

With no filter set, the rail SHALL list every step of the draft, in the order
`workflow.steps` holds them. No walk over the paths SHALL decide where a row
stands. A row's number SHALL name the step's place in that order. A drag to
any position SHALL move the row there, in the rail and the draft together.

Each row SHALL carry a number, the step's label and any kind mark. No row
SHALL carry a summary line, whatever the step's kind. A step with no label SHALL read
"(unnamed step)". The row SHALL print no key.

#### Scenario: The rail numbers steps in the draft's own order

- **WHEN** a draft holds a call step, then an end step, then a task step
- **THEN** the rail numbers the call one, the end two and the task three

#### Scenario: A move control moves its own row

- **WHEN** an author drags the rail's fourth row and drops it between the
  first and second row
- **THEN** that row stands second
- **AND** the rows that stood first through third each move one place later

#### Scenario: A keyboard move relocates the focused row

- **WHEN** an author focuses the rail's third row's grip and issues the
  move-later command
- **THEN** that row stands fourth
- **AND** keyboard focus stays on the moved row's grip
- **AND** a live region announces the row's label and its new position

#### Scenario: A task row names no assignment and no field count

- **WHEN** a task step names a group as its assignment and carries four view
  fields
- **THEN** its rail row carries the step's number and label
- **AND** the row names neither who works the step nor a field count

#### Scenario: A call row names no process

- **WHEN** a subprocess step calls the process labeled "Credit check"
- **THEN** its rail row has no line naming that process

#### Scenario: An end row names no outcome

- **WHEN** an end step declares the outcome `approved`
- **THEN** its rail row has no line naming that outcome

#### Scenario: An unnamed step's row reads the placeholder

- **WHEN** a step has an empty label and the key `review`
- **THEN** its rail row reads "(unnamed step)"
- **AND** the row does not contain `review`

### Requirement: A rail row names its step's kind

Three kinds of row SHALL carry an icon after the label. They are the first
step's row, a call step's and an end step's. The icon SHALL hide from assistive technology.
Its tooltip SHALL read its words: "First step", "Calls another process" or
"End". The same words SHALL stand out of view, in the row's accessible name.

A row SHALL carry each mark that applies. A task step that is not the first
SHALL carry none.

#### Scenario: The first step's row names itself

- **WHEN** a screen reader reaches the row of the draft's initial step
- **THEN** the row's accessible name holds the step's label and "First step"

#### Scenario: An end row carries its mark

- **WHEN** the rail lists an end step
- **THEN** its row carries the end icon and the hidden words "End"

#### Scenario: A call row carries its mark

- **WHEN** the rail lists a step that calls another process
- **THEN** its row carries the call icon and the hidden words "Calls another process"

#### Scenario: A plain task row has no mark

- **WHEN** the rail lists a task step that is not the first step
- **THEN** its row has no kind icon and no kind words

### Requirement: The steps rail filters its rows by name

Above five steps, a filter input SHALL stand at the rail's top. It SHALL stay
in view while the rows scroll. A typed query SHALL keep
the rows whose printed label contains it, ignoring case and outer spaces. No
key SHALL count.

A query matching no row SHALL leave the words "No matching
steps." in the list's place. A row SHALL keep its number from the whole draft.
A changed query SHALL show the list from its top.

#### Scenario: A query keeps the matching rows

- **WHEN** a draft holds seven steps, two of them labeled with "Review"
- **AND** an author types "review" in the rail's filter
- **THEN** the rail shows those two rows, each with its own draft number

#### Scenario: A key never matches

- **WHEN** a step labeled "Approve" has the key `review_gate`
- **AND** an author types "review" in the rail's filter
- **THEN** the rail does not show that step's row

#### Scenario: A query with no match says so

- **WHEN** an author types a query no step label contains
- **THEN** the rail reads "No matching steps."

#### Scenario: A changed query starts at the first match

- **GIVEN** a long rail scrolled to its end
- **WHEN** an author types a query that keeps more rows than the rail can show
- **THEN** the first matching row stands in view

#### Scenario: A short draft has no filter

- **WHEN** a draft holds five steps
- **THEN** the rail has no filter input

### Requirement: The rail filter announces its result

While a query applies, the rail's polite status region SHALL count its shown
rows against the draft's steps. Without a query it SHALL read
nothing.

#### Scenario: A query reads its count

- **WHEN** a draft holds seven steps and a query keeps two of them
- **THEN** the rail's status region reads "2 of 7 steps"

### Requirement: The rail filter yields to the step the author goes to

A query SHALL apply only while its input shows. A press on one of the foot's
add controls SHALL clear the query. A change of the current step to a step the query
hides SHALL also clear it. A query that excludes the current step as the
author types SHALL stay.

#### Scenario: A query outliving its input hides nothing

- **WHEN** a draft holds six steps and an author types "xyz" in the filter
- **AND** the author removes one step
- **THEN** the rail lists all five steps
- **AND** every grip but a lone row's stands enabled

#### Scenario: Adding a step clears the query

- **WHEN** an author has typed "review" in the filter
- **AND** presses one of the foot's add controls
- **THEN** the filter is empty and every row shows, before the author types a name
- **AND** after Enter on the name "Archive", the "Archive" row holds keyboard focus

#### Scenario: The walk to a hidden step clears the query

- **WHEN** the filter hides the next step
- **AND** an author walks to the next step from the step page
- **THEN** the filter is empty and the rail marks that step's row

### Requirement: A filtered rail holds its order still

While a query applies, every grip in the rail SHALL stand disabled. A drag
or a keyboard move SHALL then move no row.

#### Scenario: A filtered rail refuses a move

- **WHEN** an author has typed a query in the rail's filter
- **THEN** every visible row's grip stands disabled

### Requirement: A rail row carries its own open issue count

A rail row SHALL carry the number of open issues that name its step. A row
with no issue SHALL display no badge. The badge SHALL take the blocker color
where any of those issues blocks a publish.

#### Scenario: The rail marks a step with a blocker

- **WHEN** one step leads nowhere and has no other issue
- **THEN** that step's rail row carries a badge reading one
- **AND** the badge takes the blocker color

### Requirement: The rail reorders steps and adds new ones

Each rail row SHALL carry a grip that drags it to any position in the list.
A drop SHALL move that step to the dropped position in the draft. Each row SHALL also
answer a move-earlier and a move-later command from the keyboard. That holds
whenever an author focuses its grip.

The capability `spa-accessibility` already requires this. A list offering a
drag move answers that same move from the keyboard, in the list itself. The first row
SHALL refuse the move-earlier command. The last row SHALL refuse the
move-later command.

The rail's foot SHALL carry three controls that add a step, a call to another
process, and an end.

#### Scenario: The first row cannot move earlier

- **WHEN** an author, with the rail's first row's grip focused, issues the
  move-earlier command
- **THEN** the row stays first

#### Scenario: The foot adds an end step

- **WHEN** an author presses the add-an-end control in the rail's foot
- **AND** types "Done" in the foot's name input and presses Enter
- **THEN** the draft carries one more end step, named "Done"
- **AND** the step page holds the new step

#### Scenario: Adding a step focuses its name

- **WHEN** an author presses an add control in the rail's foot
- **THEN** keyboard focus stands in the foot's name input for the new step
- **AND** the draft has no new step until the author commits a name

### Requirement: The step page names its step and keeps its key in the Developer view

The step page SHALL open with a kicker naming the step's number and its
kind. Under it, a line captioned "Name" SHALL sit beside the step-kind
picker. "Description" SHALL follow as a text area. Typing a name SHALL rename
the step. The masthead SHALL have no key input; the Developer view SHALL hold
it under "Key".

The page SHALL mark the first step. Any other step's kicker row SHALL carry
the control that makes it the first. One control SHALL remove the step, after
the confirmation dialog.

#### Scenario: Renaming the step on the page

- **WHEN** an author types a new name in the step page's name line
- **THEN** the draft carries the new label
- **AND** the rail row for that step reads the new label

#### Scenario: The page marks the first step

- **WHEN** the step page holds the draft's initial step
- **THEN** the page carries a mark naming it the first step

#### Scenario: The masthead has no key input

- **WHEN** an author opens a step on the step page
- **THEN** the masthead carries the name line and the description
- **AND** no input in the masthead holds the step's key

#### Scenario: The key stands in the Developer view and still writes

- **WHEN** an author opens the Developer view and types a new key
- **THEN** the draft carries the new key for that step
- **AND** the JSON in the same disclosure shows it

#### Scenario: A missing-translation warning stays under the name

- **WHEN** the step's label is missing a translation for the content locale
- **THEN** the warning stands under the name line

#### Scenario: A name check stands under the name

- **WHEN** the step's label has no base-locale entry
- **THEN** one sentence stands directly under the name line
- **AND** it names no validator

#### Scenario: The name stands beside the kind picker

- **WHEN** an author opens a step at a 1280px window
- **THEN** the name line and the step-kind picker stand side by side
- **AND** the description text area stands under both, two rows high

#### Scenario: A narrow window stacks the name and the kind picker

- **WHEN** an author opens a step at a 420px window
- **THEN** the step-kind picker stands under the name line

#### Scenario: Any other step offers the set-first control in the kicker row

- **WHEN** the step page holds a step that is not the initial step
- **THEN** the kicker row carries the control that makes it the first step

### Requirement: The step page caps its reading column

The step page's column SHALL cap at the narrow layout cap and stand flush
left beside the rail. The Fields view card SHALL take the same cap.

#### Scenario: A wide window keeps the column capped

- **WHEN** an author opens the Steps tab at a 1600px window
- **THEN** the step page's column ends at the narrow layout cap

### Requirement: A way out reads as a sentence and keeps its key in its own Developer view

Each row in the Ways out section SHALL open with a heading, such as
"Approve → Done". The heading reads the way out's name, an arrow and the
name of the target step. The target's name SHALL read as the "Leads to"
select prints that step. An unnamed way out SHALL read "(unnamed way out)"
there, and a way out with no target "(no step yet)". A target step with no
label SHALL read "(unnamed step)". The heading SHALL print no step key and no
step id.

The row's "Name" input and its "Leads to" select SHALL follow. The row SHALL hold a "Developer view"
disclosure, closed until opened, holding the way out's key input under
"Key". No key input SHALL stand outside it.

#### Scenario: A way out heads its row as a sentence

- **WHEN** a step carries a way out labelled "Approve" leading to a step
  labelled "Done"
- **THEN** that row's heading reads "Approve → Done"

#### Scenario: An unnamed way out says so in its heading

- **WHEN** a way out has an empty label
- **THEN** its heading reads "(unnamed way out)" before the arrow

#### Scenario: A way out's key stands in its Developer view

- **WHEN** an author opens a way out's row
- **THEN** no key input is visible until the row's Developer view opens
- **AND** typing a key inside that disclosure writes the way out's key

#### Scenario: A target step with no label reads as unnamed

- **WHEN** a way out labelled "Send" leads to a step with an empty label
  and the key `review`
- **THEN** that row's heading reads "Send → (unnamed step)"
- **AND** the heading does not contain `review`

### Requirement: Every step and way-out select on the step page lists labels

Three selects on the step page list steps or ways out. They are "Leads to",
"Where the new way out leads" and the time limit's way-out select. No option
SHALL print a key or an id.

A step SHALL read its label at the content locale, else at the base locale,
else "(unnamed step)". A way out SHALL read its row heading. Ways out that
share a heading SHALL add a count in list order, as in "Approve → Book (2)".
Each option SHALL store the entity's `id`.

#### Scenario: "Leads to" lists step labels

- **WHEN** a draft holds steps labelled "Antrag", "Prüfung" and "Abschluss"
  with the keys `antrag`, `pr_fung` and `abschluss`
- **THEN** a way out's "Leads to" select offers "Antrag", "Prüfung" and
  "Abschluss"
- **AND** no option reads `pr_fung`

#### Scenario: The new way out's target lists step labels

- **WHEN** an author opens the select "Where the new way out leads" on the
  same draft
- **THEN** it offers "Antrag", "Prüfung" and "Abschluss"

#### Scenario: An unnamed step reads as unnamed

- **WHEN** a draft holds a step with an empty label and the key `review`
- **THEN** both step selects offer that step as "(unnamed step)"

#### Scenario: The time limit lists ways out by their heading

- **WHEN** a step carries a way out labelled "Freigeben" leading to
  "Abschluss", with the key `pr-fung-abschluss`
- **THEN** the time limit's way-out select offers "Freigeben → Abschluss"
- **AND** no option reads `pr-fung-abschluss`

#### Scenario: A removed target reads as removed

- **WHEN** a way out names a step the draft no longer holds
- **THEN** its heading and its Leads to select read "(step removed)"
- **AND** the select holds that as a disabled choice
- **AND** picking a step writes it

### Requirement: Every field-map select on the step page lists labels

Three field-map selects on the step page list fields. No option SHALL print
a key.

A field SHALL read its label at the content locale, else at the base locale,
else "(unnamed field)". A called process's field SHALL read its label in that
process's base locale. No group SHALL appear. A repeated text SHALL add a
count in list order. Each option SHALL store the field's `id`.

A stored id that no list holds SHALL print with the "(not in the list)" mark.

#### Scenario: An action's output mapping lists field labels

- **WHEN** an action on the step maps its result into the field labelled
  "Credit score" with the key `credit_score`
- **THEN** the row's select shows "Credit score"
- **AND** no option prints `credit_score`

#### Scenario: A field-map select leaves out a group

- **WHEN** the catalog holds a group labelled "Applicant" with two fields
- **THEN** the output-mapping select offers the two fields and not
  "Applicant"

#### Scenario: A stored id the list no longer holds stays visible

- **WHEN** an output-mapping row stores the id of a field the catalog no
  longer declares
- **THEN** the row's select shows that id with the "(not in the list)" mark

#### Scenario: A group the called process's contract names is not offered

- **WHEN** the called process's `contract.inputFields` names a group field
  and a field labelled "Amount"
- **THEN** the input-mapping select offers "Amount" and not the group

### Requirement: A repeated step label carries its steps-rail number

Steps that share a label SHALL each add their steps-rail number, as in
"Review (step 6)". This holds in every step select and way-out heading. Unnamed steps that
share the placeholder SHALL each read "(unnamed step 8)" with that number. A
step whose label no other step shares SHALL read its label alone.

#### Scenario: Two steps sharing a label carry their rail numbers

- **WHEN** a draft holds two steps labelled "Review", at rail rows 2 and 6
- **THEN** both step selects offer "Review (step 2)" and "Review (step 6)"
- **AND** a way out leading to the second one heads its row with
  "Review (step 6)"

#### Scenario: Two unnamed steps carry their rail numbers

- **WHEN** a draft holds two steps with empty labels, at rail rows 7 and 8
- **THEN** both step selects offer "(unnamed step 7)" and "(unnamed step 8)"

### Requirement: A way-out heading names its target once

A way-out heading SHALL name its target by the step select's text. A
way-out label can already end with an arrow and the target's label, plain
or numbered. The heading SHALL then print the label alone. A plain tail SHALL
take the numbered text where the target carries one. The time limit's select
SHALL take the studio select's form and span its column.

#### Scenario: A default way-out label does not repeat its target

- **WHEN** a way out labelled "Prüfung → Capture" leads to the step "Capture"
- **THEN** its row heading reads "Prüfung → Capture"
- **AND** the time limit's select offers "Prüfung → Capture"

#### Scenario: A default label names a repeated target by its number

- **WHEN** a way out labelled "Antrag → Review" leads to the second of two
  steps labelled "Review", at rail row 6
- **THEN** its row heading reads "Antrag → Review (step 6)"

### Requirement: A field-map row's controls carry accessible names

Each field-map row's select, value input and remove control SHALL carry an
accessible name. The remove control's name SHALL name the row's field.

#### Scenario: A mapping row's controls have names

- **WHEN** an action maps its result into the field labelled "Credit score"
- **THEN** the row's select, its value input and its remove control each
  carry an accessible name
- **AND** the remove control's name contains "Credit score"

### Requirement: The operand picker and the selects share one count rule

The condition builder's operand picker, the way-out select and the field-map
selects SHALL number a repeated text by one rule. The second and later item
sharing a text SHALL read "{label} ({n})", in list order. The step selects
name a repeat by its steps-rail number in its place, since the rail already
numbers each step.

#### Scenario: The picker and a select number a repeat alike

- **WHEN** the catalog holds two fields labelled "Name"
- **THEN** the operand picker offers "Name" and "Name (2)"
- **AND** an output-mapping select offers "Name" and "Name (2)"

### Requirement: The step page folds its sections into one accordion

The step page SHALL lay its sections in one column, under the masthead. Each
section SHALL hold a header and a body. The header SHALL be a button that
opens and closes the body. The body of a closed section SHALL stay out of
view. No section SHALL stand beside another.

#### Scenario: A task step's sections stand in one column

- **WHEN** the step page holds a task step
- **THEN** its sections stand one under the other
- **AND** each section's header is a button

#### Scenario: A closed body stays out of view

- **WHEN** a section stands closed
- **THEN** none of its controls is visible
- **AND** its header stays visible

### Requirement: A step's kind decides its sections

A task step SHALL carry six sections. They read Who acts, Form, Ways out,
Time limit, When entered or left and More, in that order. A subprocess step
SHALL swap Who acts and Form for Which process it calls, standing first. An
end step SHALL swap Ways out for How the case ends and have no Time limit.
Its fifth section SHALL read When entered.

More SHALL hold the Developer view. It SHALL hold Cancellable and the
Collaboration controls where the kind carries them.

#### Scenario: A task step carries six sections

- **WHEN** the step page holds a task step that is not an end
- **THEN** the headers read Who acts, Form, Ways out, Time limit, When entered
  or left and More, in that order
- **AND** no header reads Which process it calls or How the case ends

#### Scenario: A subprocess step calls a process first

- **WHEN** the step page holds a subprocess step
- **THEN** the headers read Which process it calls, Ways out, Time limit, When
  entered or left and More
- **AND** that is their order
- **AND** no header reads Who acts or Form

#### Scenario: An end step says how the case ends

- **WHEN** the step page holds an end step
- **THEN** the headers read Who acts, Form, How the case ends, When entered
  and More, in that order
- **AND** no header reads Ways out or Time limit

#### Scenario: More gathers the step's settings

- **WHEN** an author opens More on a task step
- **THEN** the body holds the cancelling control, the Comment and Attachments
  controls and the Developer view

### Requirement: A section header carries a summary and its state

Each header SHALL carry the section's name, a one-line summary of what it
holds, and a state. The summary SHALL use the author's words. A machine value
in it SHALL print in the mono face.

A done section SHALL carry a check mark named "Done". A section with an open
check SHALL carry the count instead, in the steps rail's badge. A section
still to do SHALL carry the word "To do". A section with nothing set and
nothing needed SHALL have no mark, and its summary SHALL say what is missing.

#### Scenario: Who acts names the assignment

- **WHEN** a task step assigns a group's members
- **THEN** the Who acts header's summary names that strategy in words
- **AND** the header carries the Done mark

#### Scenario: Ways out lists the ways out

- **WHEN** a step carries a way out "Approve → Done" and one "Reject →
  Rework"
- **THEN** the Ways out header's summary reads both headings
- **AND** the header carries the Done mark

#### Scenario: An empty section says what is missing

- **WHEN** a task step has no way out, and no check names its paths
- **THEN** the Ways out header's summary reads "No way out yet"
- **AND** the header reads "To do" and has no Done mark

#### Scenario: A section with a check carries the count

- **WHEN** a structural check names a step's assignment
- **THEN** the Who acts header carries a badge reading 1
- **AND** the header has no Done mark

#### Scenario: The open header carries the current mark

- **WHEN** Form stands open
- **THEN** the Form header carries the current mark on its leading edge
- **AND** its name prints in ink while the other five print in slate

#### Scenario: More summarizes the overrides

- **WHEN** a step overrides nothing of cancelling, comments or attachments
- **THEN** the More header's summary reads "Follows the process settings"

#### Scenario: How the case ends prints the outcome in mono

- **WHEN** an end step declares the outcome `approved`
- **THEN** the How the case ends header's summary reads `approved` in the
  mono face

### Requirement: A section header shows whether it stands open

Each section header SHALL lead its name with a chevron. It SHALL point down
while the section stands open, and right while it stands closed. The chevron
SHALL hide from assistive technology; the header's expanded state SHALL carry
the same fact. The open header SHALL also take the ledger wash.

#### Scenario: The open section's chevron points down

- **WHEN** the step page opens on a task step with Who acts open
- **THEN** the Who acts header's chevron points down
- **AND** every other header's chevron points right

### Requirement: One section stands open at a time

At most one section SHALL stand open. Opening a section SHALL close the open
one. Pressing the open section's header SHALL close it. A selected way out
SHALL open Ways out. A repeated open request for the selected way out SHALL
open Ways out again.

#### Scenario: Opening one closes the other

- **WHEN** Who acts stands open and the author presses the Form header
- **THEN** Form stands open
- **AND** Who acts stands closed

#### Scenario: The open header closes its section

- **WHEN** Form stands open and the author presses the Form header
- **THEN** no section stands open

#### Scenario: A selected way out opens Ways out

- **WHEN** a press on a canvas path selects a way out of this step
- **THEN** Ways out stands open
- **AND** that way out's row carries the current mark

#### Scenario: A repeated request reopens Ways out

- **WHEN** a way out of this step stays selected, and the author folded Ways
  out
- **AND** the Map tab opens that way out again
- **THEN** Ways out stands open

### Requirement: The page opens on the section that needs the author

On open, the page SHALL open the first section carrying an open check. It
SHALL open the first section still to do when no section carries a check. It
SHALL open the first section when none is to do.

A section is to do where it is empty and the step needs it. Those are Ways
out and Which process it calls. Who acts counts on a task step with a manual
way out or none. How the case ends counts where the process declares
outcomes. Who acts also counts wherever it stands and holds a strategy whose
config does not hold. So does a person-field strategy whose field reaches nobody.

#### Scenario: A check decides which section opens first

- **WHEN** a step opens with a check on a time limit and none elsewhere
- **THEN** Time limit stands open

#### Scenario: An unassigned task step opens on Who acts

- **WHEN** a task step opens with no assignment and no open check
- **THEN** Who acts stands open

#### Scenario: A complete step opens on its first section

- **WHEN** a task step opens with an assignment, a way out and no open check
- **THEN** Who acts stands open

#### Scenario: An automatic step does not open on Who acts

- **WHEN** a task step with no assignment has two automatic ways out and no
  open check
- **THEN** Who acts has no To do word
- **AND** the page opens on Who acts only because it is the first section

#### Scenario: An incomplete strategy opens Who acts on an automatic step

- **WHEN** a task step with two automatic ways out holds `{ "candidates": [] }` and no open check
- **THEN** Who acts stands open
- **AND** Who acts carries the To do word

#### Scenario: A person field that reaches nobody opens Who acts on an end step

- **WHEN** an end step holds a person-field strategy on a field nothing writes, and no open check
- **THEN** Who acts stands open

### Requirement: Removing a step confirms first

Remove this step SHALL open a modal dialog before the removal. The dialog
SHALL name the step. It SHALL state that the studio has no undo.

Cancel SHALL hold the initial focus. The confirming control SHALL stay outlined. A decline
SHALL leave the step as it was. The control that opens the dialog SHALL take
the destructive outline.

#### Scenario: Pressing Remove this step opens the dialog

- **WHEN** an author presses Remove this step
- **THEN** a dialog opens naming the step
- **AND** the step stays until the author confirms

#### Scenario: Confirming removes the step

- **WHEN** the author confirms that dialog
- **THEN** the draft no longer holds the step
- **AND** the ways out that led to it stay, and the Checks tab reports them
- **AND** focus lands on the steps rail's current row

#### Scenario: Cancel holds the focus

- **WHEN** the dialog opens
- **THEN** keyboard focus stands on Cancel
- **AND** Enter on the open dialog declines

### Requirement: The removal dialog counts what the removal reaches

The dialog SHALL count the ways out of other steps that lead to the step. It
SHALL count the fields on its form too. Each count SHALL stand in one fact
row, where it is above zero. Where other steps lead to the step, the dialog
SHALL say that those ways out stay. It SHALL say the checks report them. Where the step
is the first step, the dialog SHALL say that the first remaining step takes
its place.

#### Scenario: Removing a step the others lead to

- **WHEN** an author presses Remove this step on a step two ways out lead to
- **THEN** the dialog counts two ways out leading here
- **AND** it says those ways out stay and the checks report them

#### Scenario: Removing a step nothing leads to

- **WHEN** an author presses Remove this step on a step no way out leads to
- **THEN** the dialog shows no fact row for ways out leading here

#### Scenario: Removing the first step

- **WHEN** an author presses Remove this step on the process's first step
- **THEN** the dialog says the first remaining step takes its place

### Requirement: The Form section states the form's size in words

The Form section SHALL state the step's form in one sentence. It counts field
entries as a Forms tab card counts them (`studio-forms-overview`). A group
entry and a note add nothing. Where a counted entry declares `required:
true`, the sentence SHALL state how many do. A view with no counted entry,
and a step with no view, SHALL read "No fields yet".

The section SHALL print no count of the whole catalog. The form editor SHALL
print no count of its own.

#### Scenario: A form with a required field

- **WHEN** a step's view holds four field entries and one declares
  `required: true`
- **THEN** the Form section reads "4 fields, 1 required"

#### Scenario: A step with no form yet

- **WHEN** a step declares no view
- **THEN** the Form section reads "No fields yet"

#### Scenario: A note raises no count

- **WHEN** a step's view holds one field entry and three notes
- **THEN** the Form section reads "1 field"

#### Scenario: A view of notes alone reads as empty

- **WHEN** a step's view holds notes alone
- **THEN** the Form section reads "No fields yet"

#### Scenario: The form editor shows no count

- **WHEN** the author opens the form editor
- **THEN** the editor prints no count of the form's fields

### Requirement: The Form section opens the step's form

The Form section SHALL carry one control that opens the form editor for the
step. It SHALL read "Start the form" while the section reads "No fields
yet", and "Open the form" otherwise. Those are the Forms card's own words.

#### Scenario: The control names an existing form

- **WHEN** a step's view holds one field entry
- **THEN** the Form section's control reads "Open the form"

#### Scenario: The control names a form to start

- **WHEN** a step declares no view
- **THEN** the Form section's control reads "Start the form"

#### Scenario: The control opens the form editor

- **WHEN** the author presses the Form section's control on the Approve
  step
- **THEN** the form editor opens for Approve, under the tab row with Steps
  current

### Requirement: The Cancellable section sets a step's participant-cancel override

<!-- antislop: allow sentence-length -->
<!-- Why: this paragraph is the live spec's own text, copied so the archive keeps it; only its first words changed. -->
The More section SHALL let an author set that step's `cancellable`
field to one of three states. Those are unset (inherit the process's own
default), explicitly cancellable, or explicitly not cancellable. Setting it SHALL write
`Step.cancellable` in the draft; choosing the inherit state SHALL remove the
key from the step rather than writing a redundant explicit value equal to the
process's current default.

The control SHALL name the effective outcome in the inherit state: whether a
running instance would resolve as cancellable there. That way, an author
need not open the process-wide setting separately to know what "inherit"
currently means. An end step SHALL have no cancelling control.

#### Scenario: Setting a step to explicitly not cancellable

- **WHEN** an author sets a task step's cancelling control to "not
  cancellable"
- **THEN** the draft's step carries `cancellable: false`

#### Scenario: Returning a step to the inherited default

- **WHEN** an author returns a step's cancelling control from an explicit
  state to "inherit"
- **THEN** the draft's step has no `cancellable` key

#### Scenario: The inherit state names the process's current default

- **WHEN** a step's cancelling control stands in the inherit state and the
  process itself declares `cancellable: false`
- **THEN** the control names the effective outcome as not cancellable

### Requirement: The Collaboration section offers a three-state control per field

The More section SHALL carry a three-state control each for
Comment and Attachments, offering three states: Default, On, and Off.
Selecting Default SHALL clear the step's own override for
that key, so the step reads as `undefined` for it. It then inherits the
process default at once, including any later change to it. Selecting On
or Off SHALL set the step's own override to `true` or `false`. While
Default is the selected state, the control SHALL visibly name the
process-wide default's current resolved value for that key. That value
might read as "Currently: on", for example.

A subprocess step SHALL carry neither control.

#### Scenario: Selecting Default clears the step's own override

- **WHEN** an author selects Default on the Attachments control for a
  step that previously overrode `attachments: false`
- **THEN** the step's `collaboration.attachments` becomes `undefined`,
  and the control names the process's current default value

#### Scenario: A step's override survives a later process-default change

- **WHEN** an author sets a step's Attachments control to On, overriding
  a process default of `false`
- **THEN** changing the process-wide default afterward SHALL NOT change
  that step's resolved `attachments`, which stays `true`

### Requirement: A section prints its own open issues beside its heading

Each section SHALL print the open issues that belong to it inside its body,
above its controls, as sentences. The header SHALL count them. An issue about
the assignment SHALL stand at Who acts. An issue about a way out SHALL stand
at Ways out, in that way out's row. An issue about the form SHALL stand at
Form. An issue about the step's key SHALL stand at More.

An issue SHALL stand at exactly one section. The Checks tab SHALL keep listing
every issue, including those a section already prints.

#### Scenario: An unassigned step prints its issue at Assignment

- **WHEN** a task step declares no assignment
- **THEN** the Who acts section prints that issue inside its body

#### Scenario: The Checks tab keeps the same issue

- **WHEN** the Who acts section prints an issue
- **THEN** the Checks tab still lists that issue

#### Scenario: A way out's issue stays at its row

- **WHEN** a check names a way out's guard
- **THEN** the sentence stands at that way out's row inside Ways out
- **AND** the Ways out header counts it once

### Requirement: The step page walks to the previous and the next step

The step page's foot SHALL carry one control that opens the previous step and
one that opens the next step. The order SHALL be the rail's order. Each
control SHALL name the step it opens. A neighbour with no label SHALL read
"(unnamed step)" there, and the control SHALL print no key.

The control SHALL refuse the press at the end of the walk it belongs to.

#### Scenario: The next control names its step

- **WHEN** the next step in the rail carries the label "Credit check"
- **THEN** the next control names "Credit check"

#### Scenario: The last step refuses the next control

- **WHEN** the step page holds the last step in the rail's order
- **THEN** the next control refuses the press

#### Scenario: An unnamed neighbour reads the placeholder

- **WHEN** the next step in the rail has an empty label and the key `review`
- **THEN** the next control reads "Next: (unnamed step)"
- **AND** it does not contain `review`

### Requirement: The step page carries a Developer view of the step

The step page SHALL carry a Developer view disclosure inside the More
section, after the cancelling and collaboration controls. The disclosure
SHALL stand closed until an author opens it, or until a check names the
step's key. An open disclosure SHALL carry
the step's key input, the step's `id` and the step's own JSON.

<!-- antislop: allow synonym-rotation -->
<!-- Why: "JSON surface" is this codebase's fixed UI-glossary term for the raw definition-editing screen (.claude/rules/ui-glossary.md), not a rotated synonym for a display/show/carry verb used elsewhere in this file. -->
The JSON SHALL be read-only here. The JSON surface stays the one place for
hand-authoring a definition. The key input is the one writable control in
the disclosure.

#### Scenario: The Developer view carries the step's JSON

- **WHEN** an author opens the Developer view disclosure
- **THEN** the disclosure carries that step's JSON
- **AND** the disclosure names the step's `id`

#### Scenario: The Developer view accepts no typing

- **WHEN** an author types into the Developer view's JSON
- **THEN** the draft does not change

#### Scenario: The Developer view stands inside More

- **WHEN** an author opens More
- **THEN** the Developer view disclosure stands last in its body, closed

#### Scenario: A key check opens the Developer view

- **WHEN** a check names the step's key
- **THEN** More's Developer view stands open, with the key input in view
- **AND** an author may still close it

### Requirement: The first process choice on a subprocess step writes a whole spec

A new subprocess step has no `subprocess` spec. An author may pick a process
in "Which process it calls" on such a step. The step page SHALL then write a
complete spec in one edit. The spec SHALL hold the chosen `processId` and
`versionBinding: "pinned"`. It SHALL hold the chosen process's newest version
as `pinnedVersion`, and an empty `inputMapping` and `outputMapping`.

A step that already has a spec keeps its binding and its mappings when the
author picks another process. Only `processId` changes. A pinned binding also
takes the newest version of the new process as `pinnedVersion`.

A step with no spec SHALL show the process select alone. It SHALL show no
binding select, no version field and no mapping editor. The draft therefore
never reads "pinned" while the stored body lacks it.

#### Scenario: Choosing a process on a new subprocess step

- **WHEN** an author picks the process "Credit check", whose newest version is
  3, on a subprocess step with no spec
- **THEN** the step has that `processId`, `versionBinding` `pinned`,
  `pinnedVersion` 3, `inputMapping` `{}` and `outputMapping` `{}`
- **AND** the Checks tab reports no Zod "Required" issue for the spec

#### Scenario: Choosing another process on a step with a spec

- **WHEN** an author picks a different process on a subprocess step whose
  binding is `latest-at-spawn` with a `contractRef`
- **THEN** the step keeps `versionBinding`, `contractRef` and both mappings
- **AND** only `processId` changes

#### Scenario: A step with no spec shows the process select alone

- **WHEN** the step page shows a subprocess step with no `subprocess` spec
- **THEN** "Which process it calls" shows the process select
- **AND** it shows no binding select, no version field and no mapping editor

### Requirement: The inputMapping editor offers the child's input fields by label

The `inputMapping` editor in "Which process it calls" SHALL offer the called
process's `contract.inputFields` as its targets. It SHALL offer none of the
calling process's own fields. Each option SHALL print the child field's label
in the child's base locale. It SHALL store its `id` and never print its `key`.

The `outputMapping` editor keeps the calling process's fields.

#### Scenario: A pinned binding lists the child's input fields

- **WHEN** a subprocess step calls "Credit check" pinned at version 2
- **AND** version 2 declares `contract.inputFields` of the fields labelled
  "Amount" and "Applicant", keyed `amount` and `applicant`
- **THEN** the `inputMapping` select offers "Amount" and "Applicant"
- **AND** no option prints `amount` or `applicant`
- **AND** the select offers no field of the calling process

#### Scenario: Opening a valid mapping shows the child field's label

- **WHEN** an author opens a step whose `inputMapping` maps the child field
  labelled "Amount", and the child lists it
- **THEN** the row's select shows "Amount"
- **AND** the stored key stays as it was

### Requirement: The inputMapping editor's add control and note follow the child's list

"+ add" SHALL pick the first child input field no row holds. It SHALL stay
disabled while the list is empty, exhausted, loading or failed. It SHALL also
stay disabled while no version matches the binding. A one-line note SHALL then
say why. The reasons are loading, failed, no input fields, every field has a
row, and no version matches.

The note SHALL stand in a status region, and the disabled "+ add" SHALL point
at it. Both SHALL read the list the select offers.

#### Scenario: The read fails

- **WHEN** the child's version body fails to load
- **THEN** "+ add" stays disabled
- **AND** a note says the child's input fields could not load
- **AND** every stored `inputMapping` row stays as stored

#### Scenario: Every input field has a row

- **WHEN** the child lists two input fields and the `inputMapping` has a row for
  each
- **THEN** "+ add" stays disabled
- **AND** a status note says every input field has a row

#### Scenario: No version matches the binding

- **WHEN** a `latest-at-spawn` step's `contractRef` equals no listed version's signature
- **THEN** "+ add" stays disabled
- **AND** a note reads "No version of the called process matches this step, so its input fields stay unknown."

### Requirement: The inputMapping editor keeps every stored key

The editor SHALL keep every stored key as stored. The loaded list of the
child's input fields can lack a stored key. That key SHALL then appear as its
own marked option, which prints the stored id. Before then, a stored key shows
its id without the mark, because the list is unknown. The select therefore
never shows another entry than the stored one.

The author may remove that row or pick a listed field for it.

#### Scenario: A stored key while the list loads

- **WHEN** a row has a stored key and the child's version body is still loading
- **THEN** the row's select shows the stored id without a mark

#### Scenario: A stored key the child no longer lists

- **WHEN** a row has a key that the child's contract does not list
- **THEN** the row's select shows a marked option that prints the stored id
- **AND** the row stays until the author changes or removes it

### Requirement: A kind switch confirms before it removes keys

The step's "performed by" control SHALL remove the keys a new kind cannot
carry. It SHALL confirm first when the step has any of them. The keys per
target kind are:

- A task step (the "participant" option) cannot carry `subprocess` or
  `outcome`.
- A subprocess step cannot carry `outcome`.
- An end step cannot carry `subprocess`, `paths`, `timers`, `onExit`,
  `onCancel` or `cancellable`.

A switch that removes nothing SHALL apply at once, with no dialog. A switch
that removes something SHALL open a modal dialog first. The dialog SHALL name
the target kind and count what it removes, one fact row per kind of key. A
count is the number of entries, or 1 for a single key. The dialog SHALL show
no step content and SHALL state that the studio has no undo.

Cancel SHALL hold the initial focus. The confirming control SHALL stay outlined.
It SHALL remove the keys and switch the kind in one edit. Cancel, Escape or a
confirm SHALL return focus to the control that opened the dialog. A decline
leaves the step as it was.

#### Scenario: A subprocess step switches to a task step

- **WHEN** an author presses the task option on a subprocess step that has a
  `subprocess` spec
- **THEN** a dialog opens that counts one subprocess call
- **AND** the step stays as it was until the author confirms

#### Scenario: Confirming removes the spec

- **WHEN** the author confirms that dialog
- **THEN** the step has `type` `task` and no `subprocess` key
- **AND** the Checks tab stops reporting "only a subprocess step may declare a
  subprocess spec"

#### Scenario: A task step with paths switches to an end

- **WHEN** an author presses the end option on a task step with three paths,
  one timer and one `onExit` action
- **THEN** the dialog counts three paths, one time limit and one exit action
- **AND** a decline leaves all of them in place

#### Scenario: A switch that removes nothing skips the dialog

- **WHEN** an author presses the end option on a task step
- **AND** the step has no paths, timers, exit actions, cancel actions or
  `cancellable` key
- **THEN** the step becomes an end step at once
- **AND** no dialog opens

#### Scenario: Cancel holds the focus

- **WHEN** the dialog opens
- **THEN** keyboard focus stands on Cancel
- **AND** Enter on the open dialog declines

### Requirement: An emptied outcome field writes no outcome

The "How the case ends" outcome text field SHALL write no `outcome` key when
the author empties it. The field shows where the process declares no
`contract.outcomes`. An empty string would stay on the step after a later kind
switch and trip the publish check that restricts `outcome` to an end step.

#### Scenario: Emptying the outcome text

- **WHEN** an author clears the outcome text on an end step
- **THEN** the step has no `outcome` key

### Requirement: A timer keeps the kind the author chose

A timer has one of two kinds, a time limit or a deadline. The kind select SHALL show the kind the stored timer holds. Clearing the deadline text SHALL keep the timer a deadline with an empty expression. It SHALL NOT turn the timer into a time limit, and the deadline input SHALL stay on the page.

#### Scenario: An emptied deadline stays a deadline

- **WHEN** a timer holds the deadline `data.due_at`
- **AND** the author clears the deadline text
- **THEN** the kind select still reads the deadline kind
- **AND** the deadline input still shows, empty
- **AND** the timer holds `deadline` with an empty `src` and no `duration`

#### Scenario: The author can still switch kind

- **WHEN** the deadline text is empty
- **AND** the author picks the time limit kind
- **THEN** the timer holds a `duration` and no `deadline`
- **AND** the number and unit controls show

### Requirement: The walk keeps keyboard focus

Previous and Next walk from one step to its neighbour. Each press mounts the page of the other step. After a press, keyboard focus SHALL stay on the control the author pressed. At the end of the walk that control turns off. Focus SHALL then move to the other walk control.

#### Scenario: Next keeps the focus

- **WHEN** the author presses Next on step 2 of 4
- **THEN** the page of step 3 shows
- **AND** Next holds the focus

#### Scenario: The last step hands focus to Previous

- **WHEN** the author presses Next and reaches the last step
- **THEN** Previous holds the focus

### Requirement: The steps rail keeps the current row in view

When the current step changes, the steps rail SHALL scroll that row into view,
by the least distance.

#### Scenario: A Fix landing shows its row

- **WHEN** a Fix control opens a step whose rail row sits past the rail's
  capped height, below 64rem
- **THEN** that row stands whole in the rail's view

### Requirement: A failed child file load raises an alert

A failed load of a called process's file on a subprocess step SHALL print its
message with `role="alert"`.

#### Scenario: A bad file reports

- **WHEN** an author picks a file with no process definition in it
- **THEN** the message stands under the file control with `role="alert"`

### Requirement: Who acts offers a way back to no assignment

The Who acts strategy picker SHALL open on "Nobody in particular". Choosing it SHALL remove the step's `assignment` key from the draft, its `description` included.

#### Scenario: Choosing nobody removes the key

- **WHEN** a task step assigns a group's members and the author chooses "Nobody in particular"
- **THEN** the draft's step has no `assignment` key
- **AND** the Checks tab gains no issue from the choice

#### Scenario: A stored empty type can still reach nobody

- **WHEN** a step's strategy holds an empty `type`
- **THEN** the picker shows a separate placeholder as its value
- **AND** "Nobody in particular" stays a choice that removes the key

#### Scenario: A switch to nobody and back restores the config

- **WHEN** the author chooses "Nobody in particular" and then chooses the old strategy again
- **THEN** the draft's `config` and `description` hold what that strategy held before

#### Scenario: The way back survives a missing registry

- **WHEN** the registry has not loaded or its read failed
- **THEN** the picker still offers "Nobody in particular"
- **AND** the section draws no free-text type input

### Requirement: An empty Who acts section asks for one choice

A step with no strategy type SHALL show the strategy picker and no other Who acts control. The raw JSON box and the Description input SHALL stand only once the author picks a strategy.

#### Scenario: A new step shows the picker alone

- **WHEN** the author opens Who acts on a new task step
- **THEN** the section shows the strategy picker
- **AND** the section shows no Settings (JSON) box and no Description input

### Requirement: A fixed list names people or roles in words

The fixed-list control SHALL read the caption "People or roles, one per line". The curated strategies' captions SHALL NOT print a config key.

A plugin strategy's generated form keeps its schema key, since the registry states nothing else.

#### Scenario: The caption replaces the key

- **WHEN** a step takes the fixed-list strategy
- **THEN** the control's caption reads "People or roles, one per line"
- **AND** the word `candidates` stands nowhere outside a Developer view and Edit as JSON

### Requirement: The group strategy picks a group by name

The group strategy SHALL show one picker listing the groups open to this process by name. The author SHALL NOT type or see a group id. A held group can stand on the process's list while the route omits it. That group SHALL read its id, marked as not offered.

#### Scenario: Picking a group writes its id

- **WHEN** the author picks the group named IT Ops
- **THEN** the draft's `config` reads `{ "groupId": "group_it_ops" }`

#### Scenario: A held group outside the offer stays visible

- **WHEN** the step holds a group id on the process's list that the route no longer returns
- **THEN** the picker shows that id marked as not offered

### Requirement: The group picker states its waiting, failed and empty states

The group picker SHALL print one line while the groups load. A failed read SHALL print its message where the picker stands. Edit as JSON SHALL stay reachable. An empty list SHALL say that no group is open to this process. It SHALL say that an operator adds one on the admin Groups screen.

#### Scenario: No group is open to the process

- **WHEN** the route returns no group
- **THEN** the section says so in words and offers no empty picker

#### Scenario: An empty route with a held group keeps the picker

- **WHEN** the route returns no group and the step holds an id on the process's list
- **THEN** the picker stands with that id marked as not offered
- **AND** the empty sentence stands under it

#### Scenario: The read fails

- **WHEN** the groups read fails
- **THEN** the section prints the message in the picker's place
- **AND** Edit as JSON stays available

### Requirement: Picking a group keeps the process's group list

A picked group SHALL join `allowedGroups` in the same draft write as its `groupId`. The author SHALL NOT edit that list by hand to finish the strategy.

#### Scenario: The pick writes both lists

- **WHEN** the process has no `allowedGroups` and the author picks IT Ops
- **THEN** `allowedGroups` holds `group_it_ops`
- **AND** the Checks tab shows no group issue for the step

#### Scenario: A group already listed stays once

- **WHEN** `allowedGroups` already holds the picked group
- **THEN** the list holds that id once

#### Scenario: A held id missing from the list reads as unchosen

- **WHEN** the step holds a group id missing from `allowedGroups`
- **THEN** the picker reads its "Choose a group" placeholder
- **AND** picking that group again writes both lists

#### Scenario: A switch back restores the list entry

- **WHEN** leaving a group for the starter's manager took the id off `allowedGroups`
- **AND** the author then chooses the group strategy again
- **THEN** `allowedGroups` holds the id
- **AND** the picker shows the group chosen
- **AND** the Checks tab shows no group issue for the step

### Requirement: Leaving a group drops an entry nothing else reads

Picking another group, choosing another strategy or choosing nobody SHALL remove the old id from `allowedGroups` when two facts hold. No other step's strategy names it, and no bare person field reads the list. A bare person field declares `format: "person"` with neither `options` nor `dataSource`. An emptied list SHALL leave the body.

#### Scenario: An unread entry leaves

- **WHEN** one step names `group_it_ops`, no bare person field exists, and the author picks another group
- **THEN** `allowedGroups` holds the new group alone

#### Scenario: A second step keeps the entry

- **WHEN** another step also names the old group
- **THEN** `allowedGroups` keeps the old id

#### Scenario: A bare person field keeps the entry

- **WHEN** a bare person field exists and the author chooses nobody
- **THEN** `allowedGroups` keeps the old id

#### Scenario: Raw JSON leaves the list alone

- **WHEN** the author edits `groupId` through Edit as JSON
- **THEN** `allowedGroups` stays as it was

### Requirement: The group picker names its effect on a person field

One note SHALL stand under the picker while the step holds a group and a bare person field exists. The note SHALL say the process's people pickers offer this group too.

#### Scenario: The note stands with a bare person field

- **WHEN** the step holds a group and a bare person field exists
- **THEN** the note stands under the picker

#### Scenario: No person field, no note

- **WHEN** the step holds a group and no bare person field exists
- **THEN** no such note stands

### Requirement: The person-field strategy picks a field by label

The person-field strategy SHALL show one picker listing the single-person fields by label, nested fields included. The author SHALL NOT type or see a field id. A held field for several people SHALL read in the list, marked. A note SHALL say the step then reaches nobody.

#### Scenario: Picking a field writes its id

- **WHEN** the author picks the field labelled Approver
- **THEN** the draft's `config` holds that field's `fieldId`

#### Scenario: A list field is not offered

- **WHEN** a process declares a People list field and the step does not hold it
- **THEN** the picker does not list that field

#### Scenario: A note explains a held list field

- **WHEN** the step holds a field of `type: "list"` and `format: "person"`
- **THEN** the picker shows it marked as holding several people
- **AND** a note says the step reaches nobody until the author chooses a field that holds one

#### Scenario: A held field the picker does not offer reads as unchosen

- **WHEN** the step holds a field id the catalog lacks, or a field without `format: "person"`
- **THEN** the picker reads its "Choose a field" placeholder
- **AND** no id stands on screen

### Requirement: The author can add a person field from Who acts

The person-field strategy SHALL offer "Add a person field". It SHALL take a name inline and press Add. One draft write SHALL add the single-person field to the catalog and write its `fieldId` to the strategy. The section SHALL keep the author in place and SHALL NOT place the field on any form.

#### Scenario: Adding selects the new field

- **WHEN** the author names a new field Approver and presses Add
- **THEN** the catalog holds a person field labelled Approver
- **AND** the picker shows it chosen
- **AND** each step's form stays as it was

#### Scenario: An empty name adds nothing

- **WHEN** the name input holds only spaces
- **THEN** the Add control stays disabled

#### Scenario: Cancel leaves the draft alone

- **WHEN** the author cancels the inline name
- **THEN** the draft stays as it was and the control returns

### Requirement: Who acts warns about a field nothing writes

The section SHALL print a note under the person-field picker while no source writes the chosen field. Three sources count: another step's editable, visible form entry, a default, and a structural writer outside this step. The note SHALL say the step reaches nobody until an earlier form asks for the field.

#### Scenario: A new field carries the note

- **WHEN** the author adds a person field no form asks for
- **THEN** the note stands under the picker

#### Scenario: A form entry clears the note

- **WHEN** another step's form asks for the chosen field and the entry is editable
- **THEN** the note does not stand

#### Scenario: An entry on this step does not count

- **WHEN** the chosen field's only editable entry stands on the assigned step
- **THEN** the note stands

#### Scenario: A hidden entry does not count

- **WHEN** the chosen field's only entry declares `visible: false`
- **THEN** the note stands

#### Scenario: An expression default counts

- **WHEN** the chosen field's `default` is a CEL expression
- **THEN** the note does not stand

#### Scenario: This step's own action does not count

- **WHEN** the chosen field's only writer is an action on the assigned step
- **THEN** the note stands

#### Scenario: No note without a chosen field

- **WHEN** the picker reads its placeholder, or the step holds a list field
- **THEN** the note does not stand

#### Scenario: A read-only entry does not count

- **WHEN** the chosen field's only form entry is read-only
- **THEN** the note stands

### Requirement: Who acts reads Done only when its config holds

The Who acts header SHALL carry the Done mark only when the strategy names a type and its config holds. A strategy with no description in `GET /registry` SHALL read Done on its type alone. A held config missing a value SHALL read "To do" on every step kind that stands Who acts. An open check SHALL show its count instead. A person-field strategy whose note says the step reaches nobody SHALL also read "To do".

#### Scenario: An empty group reads as not done

- **WHEN** a step takes the group strategy, its config has no `groupId`, and the draft compiles
- **THEN** the header carries the count of its open check
- **AND** the header has no Done mark

#### Scenario: An empty group reads To do while the draft does not compile

- **WHEN** a step takes the group strategy and its config has no `groupId`
- **AND** another step carries a structural issue
- **THEN** the header reads "To do"
- **AND** the header has no Done mark

#### Scenario: A config that is not an object has no Done mark

- **WHEN** raw JSON stores `null` as a fixed-list strategy's config
- **THEN** the header carries the count of its open check
- **AND** the header has no Done mark
- **AND** the step page keeps rendering

#### Scenario: An incomplete strategy reads To do on an end step

- **WHEN** an end step holds a fixed-list strategy with `{ "candidates": [] }`
- **THEN** the header reads "To do"

#### Scenario: An emptied list reads To do

- **WHEN** a fixed-list step holds `{ "candidates": [] }`
- **THEN** the header reads "To do"
- **AND** the Checks tab shows no issue for it, since a publish accepts it

#### Scenario: A held config reads Done

- **WHEN** a step's group strategy names a group on the process's list
- **THEN** the header carries the Done mark

#### Scenario: A field nothing writes reads To do

- **WHEN** a step's person-field strategy holds a field no source writes
- **THEN** the header reads "To do" and has no Done mark
- **AND** the Checks tab shows no issue for it, since a publish accepts it

#### Scenario: A held list field reads To do

- **WHEN** a step's person-field strategy holds a field for several people
- **THEN** the header reads "To do" and has no Done mark

#### Scenario: A written field reads Done

- **WHEN** another step's form asks for the chosen single-person field
- **THEN** the header carries the Done mark

#### Scenario: A strategy with no description reads on its type

- **WHEN** a step's strategy type has no description in `GET /registry`
- **THEN** the header carries the Done mark

### Requirement: The steps rail's foot asks the new step's name before it adds the step

A press on one of the foot's add controls SHALL open one focused name input in the
foot. Its label SHALL name the kind: "New step", "New call to another process" or
"New end". A hint SHALL name the Enter and Esc keys.

Enter SHALL add the named step at the end of the list and open the step page on
it. Focus SHALL then stand on the step's row in the steps rail. A blur SHALL add a
typed step and leave the selection as it stands. Esc SHALL write nothing and
return focus to the pressed control.

#### Scenario: Enter adds the named step and selects it

- **WHEN** an author presses "Add a step" in the foot, types "Review" and presses
  Enter
- **THEN** the draft's last step is a task step named "Review", keyed `review`
- **AND** the step page holds "Review"
- **AND** focus stands on the row of "Review" in the steps rail

#### Scenario: Esc returns to the add control

- **WHEN** an author presses "Add a step" in the foot, then presses Esc
- **THEN** the foot's name input leaves
- **AND** the draft has no new step
- **AND** focus stands on "Add a step"

#### Scenario: An empty name adds nothing

- **WHEN** an author presses Enter in the foot's name input while it holds only
  spaces
- **THEN** the draft has no new step

#### Scenario: A blur keeps a typed name

- **WHEN** an author types "Review" in the foot's name input
- **AND** presses a control that is no rail row, grip or foot add control
- **THEN** the draft holds a new step named "Review"
- **AND** the step page keeps the step it held
- **AND** focus stays on the control the author pressed

#### Scenario: The step page keeps its step while a name waits

- **WHEN** the step page holds "Submit" and an author presses "Add a step" in
  the foot
- **THEN** the step page still holds "Submit" while the foot's input waits

#### Scenario: A first task step raises no banner

- **WHEN** an author adds a first task step named "Review" to a named process
- **THEN** no structural banner stands
- **AND** the step's missing way out prints under its Ways out

### Requirement: An open name holds the order still

While the foot's name input is open, every grip in the rail SHALL stand
disabled. A press on a grip SHALL then leave the name open and move no row.

#### Scenario: A drag while a name is open moves nothing

- **WHEN** an author has typed "Review" in the foot's name input
- **AND** drags a row's grip to another row
- **THEN** every grip stands disabled and no row moves
- **AND** the foot's name input still holds "Review"

### Requirement: A press in the rail keeps an open name until release

A press on a rail row or a foot add control SHALL act at release while a name is
open. A row press SHALL add the typed step and then select that row. An add
control press SHALL add it and open the next name input. That input SHALL stand
focused and empty. A blank name SHALL add nothing. A release outside the control
SHALL leave the name open.

#### Scenario: A row press adds the step and selects the row

- **WHEN** an author types "Review" in the foot's name input and presses a rail row
- **THEN** the draft holds a new step named "Review"
- **AND** the step page holds the pressed row's step, and that row has focus

#### Scenario: An add control press opens the next name

- **WHEN** an author types "Review" in the foot's name input and presses "Add an end"
- **THEN** the draft holds a new step named "Review"
- **AND** a "New end" input stands focused and empty

#### Scenario: A release outside keeps the name open

- **WHEN** an author presses down on a rail row while a name is open
- **AND** releases outside that row
- **THEN** the draft has no new step
- **AND** the foot's name input keeps its text and focus

### Requirement: The rail's foot stays in view

Above 64rem the rail's foot SHALL stay in view at the rail's bottom while the
rows scroll. Below 64rem the foot SHALL follow
the last row and scroll with the list. Above 64rem neither the rail filter
nor the foot SHALL cover a row. At every width, a row that takes focus or
scrolls into view SHALL stand clear of both. Its whole ring SHALL be in view.

#### Scenario: A long rail keeps its add controls in view

- **WHEN** a draft holds 25 steps at a 1280px window
- **AND** an author scrolls the rail to its top
- **THEN** the foot's three add controls stand in the rail's view

#### Scenario: A narrow rail ends with its foot

- **WHEN** a draft holds 25 steps at a 420px window
- **THEN** the foot stands after the last row, inside the rail's scroll

#### Scenario: A focused last row keeps its whole ring

- **WHEN** keyboard focus lands on the last row of a 25-step rail at 1280px
- **THEN** the row's whole focus ring stands in view, clear of the foot

#### Scenario: A focused mid-list row stands clear in a narrow window

- **GIVEN** a draft of 25 steps at a 420px window
- **AND** a middle row stands partly out of view
- **WHEN** keyboard focus lands on that row
- **THEN** the row's whole focus ring stands in view
- **AND** neither the rail filter nor the foot covers the row

### Requirement: The inputMapping editor reads the version the binding resolves

The page SHALL read the child's contract from the version the engine would
spawn. A `pinned` binding names its `pinnedVersion`, with no version list. A
`latest-at-spawn` binding names the highest listed version whose
`contractSignature` equals `contractRef`. One that matches none SHALL read no
version. The studio SHALL read each version list once per process and each
body once per process and version.

#### Scenario: A latest-at-spawn binding reads the matching version

- **WHEN** a subprocess step calls "Credit check" with `latest-at-spawn`
- **AND** versions 3 and 4 carry the step's `contractRef`, and version 5 carries another signature
- **THEN** the editor reads the contract of version 4

#### Scenario: A latest-at-spawn binding that matches nothing reads nothing

- **WHEN** a subprocess step's `contractRef` equals no listed version's signature
- **THEN** the editor reads no version body
- **AND** "+ add" stays disabled

#### Scenario: A pinned binding reads its pinned version

- **WHEN** a subprocess step calls "Credit check" pinned at version 2
- **THEN** the editor reads the contract of version 2
- **AND** it reads it while the version list is still loading

#### Scenario: A loading version list reads as loading

- **WHEN** the version list of a `latest-at-spawn` step is still loading
- **THEN** the note under the input mapping editor reads "Loading the input fields of the called process."

#### Scenario: Two steps share one body read

- **WHEN** two subprocess steps bind the same process and version
- **AND** the author opens one step, then the other, then the first again
- **THEN** the studio has read that version's body once

### Requirement: A latest-at-spawn call says which version it calls

On a `latest-at-spawn` step, the section "Which process it calls" SHALL hold
one binding line under the binding select. The line SHALL name the version the
binding resolves. It SHALL read one of five states: reading, failed, newest,
older, or none. An older line over a newest version with no contract SHALL
say the step stays. A pinned binding SHALL show no binding line. A process the
picker does not list SHALL show none either.

#### Scenario: The binding points at the newest version

- **WHEN** a step calls "Credit check" with `latest-at-spawn`, and its `contractRef` equals the signature of version 5, the newest
- **THEN** the line reads "Calls version 5, the newest version of “Credit check”."

#### Scenario: The binding points at an older version

- **WHEN** the step's `contractRef` equals the signature of version 3 alone, and version 5 is the newest
- **THEN** the line reads "Calls version 3 of “Credit check”. Version 5 changed what it takes in or gives back."

#### Scenario: The binding points at no version

- **WHEN** the step's `contractRef` equals no listed version's signature
- **THEN** the line reads "No version of “Credit check” takes in and gives back what this step expects."
- **AND** the line stands in the warning callout

#### Scenario: The newest version declares no contract

- **WHEN** the step binds version 3, and version 5, the newest, declares no `contract`
- **THEN** the line reads "Calls version 3 of “Credit check”. Version 5 takes in and gives back nothing, so this step stays here."

#### Scenario: The version list is loading or failed

- **WHEN** the version list of "Credit check" is still loading
- **THEN** the line reads "Reading the versions of “Credit check”."
- **WHEN** that read fails
- **THEN** the line reads "The versions of “Credit check” could not load."

#### Scenario: A pinned binding shows no line

- **WHEN** a step calls "Credit check" pinned at version 2
- **THEN** the section shows no binding line

### Requirement: Call the newest version moves the step onto the newest signature

While the line reads older or none, the section SHALL offer the command "Call
the newest version". It SHALL set `contractRef` to the newest version's
signature. In the same write it SHALL move each `child.data.<key>` read in the
step's path guards and `outputMapping` values. The new key is the one the
newest version gives the same field id. A comparison literal SHALL stay as
written.

#### Scenario: A renamed output key moves with the command

- **WHEN** the step binds version 3, whose output field `field_s` has the key `status`
- **AND** version 5, the newest, gives `field_s` the key `state`
- **AND** a path guard reads `child.data.status == "approved"`
- **AND** the author presses "Call the newest version"
- **THEN** the guard reads `child.data.state == "approved"`
- **AND** `contractRef` equals the signature of version 5

#### Scenario: Two swapped keys move at once

- **WHEN** version 5 swaps the keys `a` and `b` of two output fields of version 3
- **AND** a guard reads `child.data.a && !child.data.b`
- **AND** the author presses "Call the newest version"
- **THEN** the guard reads `child.data.b && !child.data.a`

#### Scenario: A choice literal stays as written

- **WHEN** version 5 renames the choice value `open` of an output field to `pending`
- **AND** a guard compares that field with `"open"`
- **AND** the author presses "Call the newest version"
- **THEN** the guard still compares with `"open"`

#### Scenario: The command waits for both bodies

- **WHEN** the line reads older and the newest version's body has not loaded
- **THEN** the command shows disabled
- **AND** it points at the sentence "Reading version 5…"
- **WHEN** the line reads older and the bound version's body has not loaded
- **THEN** the command shows disabled

#### Scenario: A failed body read keeps the command disabled

- **WHEN** the read of the newest version's body fails
- **THEN** the command shows disabled
- **AND** it points at the sentence "Version 5 could not load. A change to the draft tries again."

#### Scenario: The newest binding offers no command

- **WHEN** the line reads newest
- **THEN** the section offers no "Call the newest version" command

#### Scenario: An uncontracted newest version offers no command

- **WHEN** the newest version of the called process declares no `contract`
- **THEN** the section offers no "Call the newest version" command

### Requirement: The command says what it moved

After the command, one polite status region under it SHALL say what it moved.
It SHALL count the changed expressions. It SHALL add one sentence counting the
expressions whose read the newest version does not carry. A field that left the
contract SHALL count, even when another field took its key. Both counts SHALL
come from the draft before the write. The focus SHALL move to the binding
select, and the region SHALL clear when another step opens.

#### Scenario: Two expressions moved

- **WHEN** the command moves two expressions onto version 5
- **THEN** the region reads "This step now calls version 5. Updated 2 conditions."

#### Scenario: Nothing needed to move

- **WHEN** the command adopts version 5 from version 3, and no read names a renamed key
- **THEN** the region reads "This step now calls version 5. No condition needed a change."

#### Scenario: An adoption from no version maps no key

- **WHEN** the line read none and the author presses the command
- **THEN** the region reads "This step now calls version 5."

#### Scenario: A key another field took counts as stale

- **WHEN** version 3 gives the key `note` to `field_n`, and version 5 drops `field_n` and gives `note` to `field_m`
- **AND** a guard reads `child.data.note != ""`
- **AND** the author presses "Call the newest version"
- **THEN** the region adds "1 condition reads a value version 5 does not give back."

#### Scenario: The command hands the focus on

- **WHEN** the author presses "Call the newest version"
- **THEN** the focus stands on the "Which version it calls" select

#### Scenario: A read the newest version does not give back

- **WHEN** after the command one guard still reads a key no output field of version 5 holds
- **THEN** the region adds "1 condition reads a value version 5 does not give back."

### Requirement: The contract signature stands in the section's Developer view

The section SHALL hold its own Developer view, last in its fieldset and
closed on open. The view SHALL hold the `contractRef` input, captioned
"Contract signature", in the mono face. The input SHALL stay editable. No
other control in the section SHALL print the signature.

#### Scenario: The binding row prints no hash

- **WHEN** an author opens a `latest-at-spawn` step's section "Which process it calls"
- **THEN** no control outside the Developer view prints the `contractRef` value
- **AND** the Developer view stands closed

#### Scenario: A typed signature changes the binding

- **WHEN** the author opens the Developer view and types a signature into "Contract signature"
- **THEN** the step's `contractRef` holds the typed text
- **AND** the binding line reads the version that signature resolves

### Requirement: A binding switch keeps the version the step reads

A switch from pinned to `latest-at-spawn` SHALL write the pinned version's
contract signature as `contractRef`. It SHALL write `""` while the version
list is not ready or that version declares no contract. A switch from
`latest-at-spawn` to pinned SHALL write the version the binding resolves as
`pinnedVersion`. It SHALL write the newest listed version when none resolves,
and 1 while the list is not ready.

#### Scenario: Pinned to latest-at-spawn takes the pinned signature

- **WHEN** a step pinned at version 3 switches to `latest-at-spawn`
- **THEN** `contractRef` equals the signature of version 3

#### Scenario: Latest-at-spawn to pinned takes the resolved version

- **WHEN** a `latest-at-spawn` step whose binding resolves version 4 switches to pinned
- **THEN** `pinnedVersion` is 4
