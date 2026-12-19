<!-- antislop: allow-file passive-voice -->
<!-- The MODIFIED block copies the live studio-app requirement, whose passive phrasing predates this change. -->

## MODIFIED Requirements

### Requirement: A choice's value follows its name until the first publish

A choice's stored value SHALL follow its name the way a field's key follows
its label. A value the prior name derived SHALL take the new name's
derivation, stepped past the sibling values. An empty value SHALL take it
too. A value typed in the Developer view SHALL stay.

Once a choice's value
stands in a published version, that value SHALL NOT move. A choice added
after the publish follows its name. A moved value SHALL carry the field's
own `default` along where it equals the old value. It SHALL also carry every
comparison of the field with the old value. The `studio-condition-builder`
requirement "A choice rename rewrites comparison literals through the parsed
tree" states how.

#### Scenario: Naming a new choice sets its value

- **WHEN** the developer adds a choice and types "In review" as its name
- **THEN** the draft's option carries `value: "in_review"`

#### Scenario: Renaming a choice moves a derived value

- **WHEN** a choice named "In review" carries the value `in_review`
- **AND** the developer renames it "Under review"
- **THEN** the option's value reads `under_review`

#### Scenario: A hand-set value stays

- **WHEN** the developer types `rv` into a choice's "Stored value" input and
  then renames the choice
- **THEN** the option's value stays `rv`

#### Scenario: A second choice steps past a sibling's value

- **WHEN** two choices are both named "Yes"
- **THEN** the second carries the value `yes_2`

#### Scenario: A published choice's value stays

- **WHEN** the draft's base version holds the field with the choice `open`
- **AND** the developer renames that choice
- **THEN** the option's value stays `open`
- **AND** the Developer view reads "This field is in a published version. The
  name no longer sets its values."

#### Scenario: A choice added to a published field follows its name

- **WHEN** the draft's base version holds the field without the choice
- **AND** the developer adds a choice and names it "In review"
- **THEN** the option's value reads `in_review` and follows a later rename
- **AND** the Developer view keeps the published sentence while any choice
  stays locked

#### Scenario: A moved value carries the default along

- **WHEN** a field carries `default: "in_review"` and the choice `in_review`
- **AND** the developer renames that choice "Under review"
- **THEN** the field's `default` reads `under_review`

#### Scenario: A moved value carries a guard comparison along

- **WHEN** a way out's guard reads `data.status == "in_review"`
- **AND** the developer renames the choice `in_review` "Under review"
- **THEN** the guard reads `data.status == "under_review"`

## ADDED Requirements

### Requirement: A choice rename says how many comparisons it updated

A choice rename that moves comparisons SHALL show its count in the rewrite
line under the field's label. It SHALL use the key change's sentences: "Updated
1 condition." and "Updated {count} conditions." One expression counts once.

A rename that moves no comparison SHALL leave the line as it stands.

#### Scenario: A rename that moves two guards says so

- **WHEN** two guards compare `data.status` with `"in_review"`
- **AND** the developer renames the choice `in_review` "Under review"
- **THEN** the sentence under the label reads "Updated 2 conditions."

### Requirement: A hand key commit names the readers it inherits

A hand key commit may write a key that expressions already read while no
field carried it. The rewrite line SHALL then add a sentence after any
rewrite sentence. One reads "1 condition already read this key, so it now
reads this field." More read "{count} conditions already read this key, so
they now read this field."

The count SHALL come from the draft before the write. A commit that inherits
no reader SHALL add no such sentence. No dialog and no confirm SHALL stand in
the way of the commit.

#### Scenario: A key a removed field left behind says so

- **WHEN** two guards read `data.amount` and no field carries `amount`
- **AND** the author commits the key `amount` by hand for the field `total`
- **THEN** the line under the label reads "2 conditions already read this
  key, so they now read this field."

#### Scenario: A free key leaves the line without an inherit sentence

- **WHEN** no expression reads `data.total_cost`
- **AND** the author commits the key `total_cost` by hand
- **THEN** the line under the label shows only what a rewrite wrote

### Requirement: The Read by section names a field nothing writes

The Read by section may list a row while no source writes the field. The
section SHALL then open with one warning sentence above its rows. It reads "No step
asks for this field and nothing fills it, so it stays empty. A condition that
waits for its value never opens."

A separate requirement states which sources write a field. It reads "A
field's writers are its editable view entries and its structural sources".

#### Scenario: A guard on a field no step asks for warns

- **WHEN** a guard reads `data.approved`
- **AND** no step places `approved` editable and no structural source writes it
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: A field a step asks for raises no warning

- **WHEN** a guard reads `data.amount`
- **AND** the step "Submit" places `amount` editable
- **THEN** the Read by section of that field lists its rows alone

#### Scenario: A field nothing reads raises no warning

- **WHEN** no expression reads `data.notes` and nothing writes it
- **THEN** the Read by section reads "No condition reads this field." and no
  warning sentence

### Requirement: A field's writers are its editable view entries and its structural sources

Five sources SHALL count as a writer of a field. They are a step's view entry
that places the field editable, an action's output and a subprocess's output
mapping. A column mapping and a contract input field count too.

A `default` SHALL NOT count as a writer, since the engine applies none to the
instance data. A view entry with `readonly: true` or `visible: false` SHALL
NOT count.

#### Scenario: A read-only entry is no writer

- **WHEN** a guard reads `data.approved`
- **AND** the only step that places `approved` marks it read-only
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: An action output is a writer

- **WHEN** a guard reads `data.approved` and an action's output writes it
- **THEN** the Read by section of that field lists its rows alone

#### Scenario: A default is no writer

- **WHEN** a guard reads `data.approved`, the field carries a `default` and nothing else writes it
- **THEN** the Read by section of that field opens with the warning sentence
