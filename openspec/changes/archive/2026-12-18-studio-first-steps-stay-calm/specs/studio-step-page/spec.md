# Spec Delta

## ADDED Requirements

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

- **WHEN** an author types "Review" in the foot's name input and presses another
  control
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

## MODIFIED Requirements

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
