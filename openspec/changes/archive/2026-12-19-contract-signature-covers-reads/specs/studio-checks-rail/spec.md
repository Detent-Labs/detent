## ADDED Requirements

### Requirement: The rail reports a comparison with a value no choice of the called process stores

A subprocess step SHALL report each value that a comparison of
`child.data.<key>` reads and no choice of the called field stores. The field
is a contract output field of the version the binding resolves. It has a
non-empty `options` list and no `dataSource`. The shapes are those of the
`studio-condition-builder` requirement "A choice rename rewrites comparison
literals through the parsed tree".

#### Scenario: A renamed choice leaves a caller's guard behind

- **WHEN** a subprocess step's guard reads `child.data.status == "open"`
- **AND** the bound child version's output field `status` stores the choices `pending` and `closed`
- **THEN** the rail shows a Worth a look row naming “open”

#### Scenario: Two guards on one value raise one row

- **WHEN** two guards on one step compare `child.data.status` with `"open"`, which no choice stores
- **THEN** the rail shows exactly one row for that step, field and value

#### Scenario: A stored value raises nothing

- **WHEN** a guard reads `child.data.status == "pending"` and a choice stores `pending`
- **THEN** the rail shows no row for it

#### Scenario: A pinned binding counts too

- **WHEN** a step pinned at version 2 compares `child.data.status` with a value version 2 stores in no choice
- **THEN** the rail shows the row

### Requirement: The called-process choice check never blocks and skips what it cannot read

One step, field and value SHALL raise one Worth a look row. The row SHALL NOT
block a publish. A field bound to a data source, a field with no choices and an
empty literal SHALL raise no row. A step whose bound version has not loaded
SHALL raise none either.

#### Scenario: A data-source field raises nothing

- **WHEN** the called output field binds a data source and a guard compares it with any string
- **THEN** the rail shows no row for it

#### Scenario: An empty literal raises nothing

- **WHEN** a guard reads `child.data.status == ""`
- **THEN** the rail shows no row for it

#### Scenario: The row leaves Publish open

- **WHEN** the rail's only row is this check
- **THEN** the rail counts no row that blocks a publish

### Requirement: The called-process choice check reads one sentence

<!-- antislop: allow sentence-length -->
<!-- Why: the quoted catalog sentence stays verbatim. -->
The row SHALL read "A condition on “{step}” compares “{childField}” of the
called process with “{value}”, which none of its choices stores. Under
{section}, fix the condition." The field's label reads the child's base locale.
The section is Ways out when the first comparing expression is a path guard,
else Which process it calls. Its Fix SHALL land there.

#### Scenario: The row names the step, the field and the value

- **WHEN** the step "Check credit" has a guard reading `child.data.status == "open"`
- **AND** the child labels `status` "Status" and stores no choice `open`
<!-- antislop: allow sentence-length -->
<!-- Why: the quoted catalog sentence stays verbatim. -->
- **THEN** the row reads "A condition on “Check credit” compares “Status” of the called process with “open”, which none of its choices stores. Under Ways out, fix the condition."

#### Scenario: Fix lands on the section

- **WHEN** the author presses that row's Fix
- **THEN** the step page of "Check credit" opens with Ways out open
