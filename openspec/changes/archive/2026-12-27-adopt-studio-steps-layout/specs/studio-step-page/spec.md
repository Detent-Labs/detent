## ADDED Requirements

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

### Requirement: A section header shows whether it stands open

Each section header SHALL lead its name with a chevron. It SHALL point down
while the section stands open, and right while it stands closed. The chevron
SHALL hide from assistive technology; the header's expanded state SHALL carry
the same fact. The open header SHALL also take the ledger wash.

#### Scenario: The open section's chevron points down

- **WHEN** the step page opens on a task step with Who acts open
- **THEN** the Who acts header's chevron points down
- **AND** every other header's chevron points right

### Requirement: The step page caps its reading column

The step page's column SHALL cap at the narrow layout cap and stand flush
left beside the rail. The Fields view card SHALL take the same cap.

#### Scenario: A wide window keeps the column capped

- **WHEN** an author opens the Steps tab at a 1600px window
- **THEN** the step page's column ends at the narrow layout cap

## MODIFIED Requirements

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
