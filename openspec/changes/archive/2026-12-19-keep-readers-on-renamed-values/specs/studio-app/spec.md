<!-- antislop: allow-file passive-voice -->
<!-- The MODIFIED block copies the live studio-app requirement, whose passive phrasing predates this change. -->

## MODIFIED Requirements

### Requirement: A choice's value follows its name until the first publish

A choice's stored value SHALL follow its name the way a field's key follows
its label. A value the prior name derived SHALL take the new name's
derivation, stepped past the sibling values. An empty value SHALL take it
too. A value typed in the Developer view SHALL stay. The requirement "A
derived choice value steps past an orphaned value" adds the values it steps
past.

Once a choice's value
stands in a published version, a name SHALL NOT move that value. A choice added
after the publish follows its name. A moved value SHALL carry the field's
own `default` along where it equals the old value. It SHALL also carry the
field's comparisons with the old value. The `studio-condition-builder`
requirement "A choice rename rewrites comparison literals through the parsed
tree" states how, and when a comparison stays.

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

### Requirement: A key change says how many expressions it updated

A key change can rewrite expressions in the field catalog's field editor.
At least one rewrite SHALL show one sentence under the field's label row. One rewrite SHALL read "Updated 1 condition."
More SHALL read "Updated {count} conditions." One expression counts once.

The sentence SHALL stand in a polite live region. A key change that rewrote
nothing and inherited no reader SHALL leave the sentence as it stands. The
sentence SHALL go when another field opens.

#### Scenario: A rename that moves two readers says so

- **WHEN** two expressions read `data.amount`
- **AND** the author commits the key `total` for the field `amount`
- **THEN** the sentence under the label reads "Updated 2 conditions."

#### Scenario: A field nothing reads shows no sentence

- **WHEN** no expression reads `data.amount`
- **AND** the author changes the label of the unpublished field `amount`
- **THEN** no sentence about updated conditions shows

## ADDED Requirements

### Requirement: A choice rename says how many comparisons it updated

A choice rename that moves comparisons SHALL show its count in the rewrite
line under the field's label. A "Stored value" commit SHALL do the same. It SHALL use the key change's sentences: "Updated
1 condition." and "Updated {count} conditions." One expression counts once.

A rename or commit that moves no comparison and adopts none SHALL leave the
line as it stands.

#### Scenario: A rename that moves two guards says so

- **WHEN** two guards compare `data.status` with `"in_review"`
- **AND** the developer renames the choice `in_review` "Under review"
- **THEN** the sentence under the label reads "Updated 2 conditions."

### Requirement: A choice's stored value input commits on blur or Enter

The Developer view's "Stored value" input SHALL hold the typed text locally.
It SHALL commit the text on blur or Enter, in one write. Typing SHALL write nothing
before the commit. A commit of the value the choice already stores SHALL
write nothing. Escape SHALL drop the typed text and show the stored value
again, writing nothing.

#### Scenario: Typing a stored value writes nothing until blur

- **WHEN** the developer types `opened` into the "Stored value" input of the
  choice `open`, one character at a time
- **THEN** the draft still holds `open` after each character
- **AND** after the input loses focus, the draft holds `opened`

#### Scenario: Comparisons move once, to the committed value

- **WHEN** a guard reads `data.status == "open"`
- **AND** the developer clears the choice's "Stored value" input, types
  `opened` and presses Enter
- **THEN** the guard reads `data.status == "opened"`

#### Scenario: Escape puts the stored value back

- **WHEN** the developer types `other` into the "Stored value" input of the
  choice `open`
- **AND** the developer presses Escape
- **THEN** the input reads `open`
- **AND** the draft still holds `open`

### Requirement: A stored value commit carries its comparisons

A "Stored value" commit SHALL move the value and carry its comparisons
along. The commit SHALL also move a value a published version holds. A
comparison stays where the `studio-condition-builder` requirement "A value
move leaves comparisons another holder may own" keeps it.

#### Scenario: A hand commit of a published value moves its comparisons

- **WHEN** the draft's base version holds the choice `open`
- **AND** a guard reads `data.status == "open"`
- **AND** the developer commits `opened` in that choice's "Stored value" input
- **THEN** the option's value reads `opened`
- **AND** the guard reads `data.status == "opened"`

### Requirement: A derived choice value steps past an orphaned value

A derived choice value SHALL step past every value a comparison of the field
reads that no choice stores. The orphaned comparison SHALL stay as
written, and the check for a value no choice stores SHALL keep reporting it.

#### Scenario: Typing a name through an orphaned value leaves its guard

- **WHEN** a guard reads `data.status == "held"` and no choice stores `held`
- **AND** the developer adds a choice and types "Helder" as its name
- **THEN** the option's value reads `helder`
- **AND** the guard still reads `data.status == "held"`

#### Scenario: A name that derives an orphaned value takes a suffix

- **WHEN** a guard reads `data.status == "held"` and no choice stores `held`
- **AND** the developer adds a choice and names it "Held"
- **THEN** the option's value reads `held_2`

### Requirement: A hand value commit names the comparisons it adopts

A "Stored value" commit may write a value that comparisons of the field read
while no choice stored it. The rewrite line SHALL then add a
sentence after any rewrite sentence. One reads "1 condition already compared
with this value, so it now compares with the choice “{choice}”." More read
"{count} conditions already compared with this value, so they now compare with
the choice “{choice}”." The slot `{choice}` holds the committed choice's name.

#### Scenario: A commit onto an orphaned value says so

- **WHEN** two guards compare `data.status` with `"held"` and no choice
  stores `held`
- **AND** the developer commits `held` in the "Stored value" input of the
  choice "Held back"
- **THEN** the line under the label shows the adopt sentence for 2
  conditions, naming the choice “Held back”

### Requirement: The adopt count follows the inherit count's rules

The adopt count SHALL come from the draft before the write. It SHALL leave
out an expression the same commit rewrites. It SHALL stay 0 while another
field carries the field's key. A commit that adopts no comparison SHALL add
no such sentence. No dialog and no confirm SHALL stand in the way of the
commit.

#### Scenario: A commit onto a free value shows no adopt sentence

- **WHEN** no expression compares `data.status` with `"closed"`
- **AND** the developer commits `closed` in a choice's "Stored value" input
- **THEN** the line under the label shows only what a rewrite wrote

### Requirement: A hand key commit names the readers it inherits

A hand key commit may write a key that expressions already read while no
field carried it. The rewrite line SHALL then add a sentence after any
rewrite sentence. One reads "1 condition already read this key, so it now
reads this field." More read "{count} conditions already read this key, so
they now read this field." The rewrite count stays the count of rewritten
expressions.

#### Scenario: A key a removed field left behind says so

- **WHEN** two guards read `data.amount` and no field carries `amount`
- **AND** the author commits the key `amount` by hand for the field `total`
- **THEN** the line under the label reads "2 conditions already read this
  key, so they now read this field."

#### Scenario: A free key leaves the line without an inherit sentence

- **WHEN** no expression reads `data.total_cost`
- **AND** the author commits the key `total_cost` by hand
- **THEN** the line under the label shows only what a rewrite wrote

### Requirement: The inherit count comes from the draft before the write

The inherit count SHALL come from the draft before the write. It SHALL leave
out an expression the same commit rewrites. A group's commit SHALL name no
inherited reader. A commit that inherits no reader SHALL add no such
sentence. No dialog and no confirm SHALL stand in the way of the commit.

A write that rewrote, inherited or adopted at least one expression SHALL
replace both sentences. An absent count SHALL print no sentence.

#### Scenario: An inherit-only commit replaces an earlier count

- **WHEN** the line reads "Updated 3 conditions."
- **AND** the author commits a key that rewrites nothing and inherits 2
- **THEN** the line reads only "2 conditions already read this key, so they
  now read this field."

### Requirement: The Read by section names a field nothing writes

<!-- antislop: allow run-ons -->
<!-- The quoted catalog sentence stays verbatim. -->
The Read by section may list a row while no source writes the field. The
section SHALL then open with one warning sentence above its rows. It reads "No
step lets a person fill in this field, and nothing else fills it, so it stays
empty. A condition that waits for its value never opens."

The requirement "A field's writers are its form entries, its structural
sources and its default" lists them.

#### Scenario: A guard on a field no step asks for warns

- **WHEN** a guard reads `data.approved`
- **AND** no step places `approved` editable and no structural source writes it
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: A field a step asks for raises no warning

- **WHEN** a guard reads `data.amount`
- **AND** the step "Submit", which has a manual way out, places `amount`
  editable
- **THEN** the Read by section of that field lists its rows alone

#### Scenario: A field nothing reads raises no warning

- **WHEN** no expression reads `data.notes` and nothing writes it
- **THEN** the Read by section reads "No condition reads this field." and no
  warning sentence

### Requirement: A field's writers are its form entries, its structural sources and its default

Six sources SHALL count as a writer of a field. A view entry counts on a step
with a manual path or on the initial step. It must place a field that is not
`technical`, editable, with neither `visible: false` nor `readonly: true`. An
action output, a subprocess output mapping, a column mapping and a contract
input count too. A `default`, literal or expression, counts, since the engine
seeds it at instance start.

#### Scenario: A read-only entry is no writer

- **WHEN** a guard reads `data.approved`
- **AND** the only step that places `approved` marks it read-only
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: An action output is a writer

- **WHEN** a guard reads `data.approved` and an action's output writes it
- **THEN** the Read by section of that field lists its rows alone

#### Scenario: A default is a writer

- **WHEN** a guard reads `data.approved`
- **AND** the field carries a `default` and nothing else writes it
- **THEN** the Read by section of that field lists its rows alone

#### Scenario: A technical field's entry is no writer

- **WHEN** a guard reads `data.score`
- **AND** `score` is technical and a step places it visibly
- **AND** no structural source writes it
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: An entry on a step with no manual way out is no writer

- **WHEN** a guard reads `data.approved`
- **AND** the only step that places `approved` editable is not the initial
  step and has automatic ways out alone
- **AND** no structural source writes it
- **THEN** the Read by section of that field opens with the warning sentence

#### Scenario: An editable entry on the initial step is a writer

- **WHEN** a guard reads `data.approved`
- **AND** the initial step has automatic ways out alone and places `approved`
  editable
- **AND** no structural source writes it
- **THEN** the Read by section of that field shows no warning
