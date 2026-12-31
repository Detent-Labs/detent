# Spec Delta

## MODIFIED Requirements

### Requirement: The written literal follows the operand's declared type

The builder SHALL write a literal in the form the operand's CEL type requires.
The form the author typed does not govern. A `double` operand SHALL emit the
CEL `double` form. An `int` operand SHALL emit a bare integer, with no decimal
part, since a `double` literal does not type-check against an `int`.

The text SHALL be valid CEL for every finite number. A `double` literal whose
JavaScript text carries an exponent, such as `1e21`, SHALL keep that text
without a trailing `.0`. An `int` operand SHALL take a safe integer only.
A value beyond the safe range counts as no literal, and the row stays
incomplete.

The builder SHALL write a string literal in double quotes. It SHALL escape any
character the CEL string grammar requires it to escape. It SHALL write a bare
boolean operand as an explicit comparison against `true`.

#### Scenario: A value holding a quote stays parseable

- **WHEN** an author enters a value that itself holds a double quote or a
  backslash
- **THEN** the written literal escapes it, and the whole expression parses

<!-- antislop: allow passive-voice -->
<!-- Why: copied byte for byte from the live requirement. -->
#### Scenario: A number literal is written in double form

- **WHEN** an author types `1000` as the value of a `number` operand declaring
  no format
- **THEN** the builder writes `data.amount > 1000.0`, which type-checks

#### Scenario: The builder writes an integer literal bare

- **WHEN** an author types `3` as the value of a
  `{type: "number", format: "integer"}` operand
- **THEN** the builder writes `data.prioritaet > 3`, which type-checks

#### Scenario: A large double gets valid CEL text

- **WHEN** an author types `1e21` as the value of a `number` operand
- **THEN** the builder writes `data.amount > 1e+21`, which parses and type-checks

#### Scenario: An integer beyond the safe range is no literal

- **WHEN** an author types `9007199254740993` as the value of a
  `{type: "number", format: "integer"}` operand
- **THEN** the row stays marked incomplete, and the written expression has no
  such literal

<!-- antislop: allow passive-voice -->
<!-- Why: copied byte for byte from the live requirement. -->
#### Scenario: A single-quoted literal is normalised on edit

- **WHEN** a guard reads `data.status == 'failed'`
- **AND** an author adds a finished row that reads "Amount is greater than 5"
- **THEN** the guard reads `data.status == "failed" && data.amount > 5.0`

<!-- antislop: allow passive-voice -->
<!-- Why: copied byte for byte from the live requirement. -->

### Requirement: An incomplete row is held in the builder and not written

A row may name an operand and have no value. The builder SHALL then keep the
row visible and marked incomplete, and leave its unfinished state unwritten. A
group with no complete row counts as incomplete too, and takes the same dashed
border. The builder SHALL never emit a fragment that fails to parse.

A row contributes when it is complete or has a last finished form. When none contributes, the builder SHALL write nothing. Only a row's removal can remove the stored expression. That holds inside a group too. With no contributing row left it SHALL do so, the same as clearing the text input. A removal at a site whose draft has no condition SHALL leave the draft as it was.

While a row stands on its last finished form, the sentence SHALL read the stored condition. It SHALL say that this stays until the author finishes the row. It SHALL ask for a finished row while rows stand and none contributes.

#### Scenario: A half-filled row does not reach the draft

- **WHEN** an author adds a row, picks an operand and an operator but enters
  no value
- **THEN** the row stays visible and marked incomplete, and the written
  expression omits it

#### Scenario: Deleting the last row removes the condition

- **WHEN** an author deletes the last row of a path guard
- **THEN** the guard goes away, the same as clearing the text input
- **AND** the publish-time path rules judge the result as they do today

<!-- antislop: allow synonym-rotation -->
<!-- Why: a MODIFIED scenario heading must match the live spec's wording exactly. -->
#### Scenario: An unfinished edit keeps the stored condition

- **WHEN** a guard reads `data.amount > 1000.0`
- **AND** an author picks another operand for its only row, which leaves the
  row without a value
- **THEN** the row stays visible and marked incomplete
- **AND** the guard still reads `data.amount > 1000.0`
- **AND** the sentence reads "Until you finish the row, the condition
  stays: Amount is greater than 1,000."

#### Scenario: Removing a row added to an empty site changes nothing

- **WHEN** a condition site has no expression
- **AND** an author adds a row and then removes it
- **THEN** the site writes nothing

#### Scenario: An unfinished row over nothing says so

- **WHEN** a condition site has no expression
- **AND** an author adds a row and leaves it without a value
- **THEN** the sentence reads "Finish a row to set the condition."

#### Scenario: A group with no finished row holds the stored condition

- **WHEN** a guard reads `data.amount > 1000.0`
- **AND** an author adds a group and leaves its one row without a value
- **THEN** the group draws the dashed incomplete border
- **AND** the guard still reads `data.amount > 1000.0`

#### Scenario: Removing the last row inside a group removes the condition

- **WHEN** the builder shows one group holding one complete row and nothing else
- **AND** an author removes that row
- **THEN** the guard goes away, the same as clearing the text input

### Requirement: A group writes with parentheses and reads back as a group

A group with two or more contributing rows SHALL write in parentheses, joined
by its joiner. That holds when the condition writes another part beside it. A
group with one contributing row SHALL write that row bare. One with none SHALL
write nothing.

On read, a `&&` or `||` node under a chain of the other operator SHALL become
a group. Its chain SHALL flatten into the group's rows. A chain of the
condition's own operator SHALL flatten on either side.

#### Scenario: And over an or-group writes parentheses

- **WHEN** a condition holds the row `Amount is greater than 1,000` and a
  group of "any of these" holding `Department is Sales` and `Department is
  Marketing`
- **THEN** the builder writes
  `data.amount > 1000.0 && (data.department == "sales" || data.department == "marketing")`

#### Scenario: A parenthesised or-chain reads back as a group

- **WHEN** a guard reads
  `data.amount > 1000.0 && (data.department == "sales" || data.department == "marketing")`
- **THEN** the builder shows one comparison row and one group of two
  comparison rows whose control reads "any of these"

#### Scenario: An or over an and-chain reads back as a group

- **WHEN** a guard reads `data.a == "x" || data.b == "y" && data.c > 1.0`
- **THEN** the joiner reads "or" and the first row compares `a`
- **AND** the second row is a group of "all of these" holding `b` and `c`

#### Scenario: A nested chain of the same operator flattens

- **WHEN** a guard reads `data.a == "x" && (data.b == "y" && data.c > 1.0)`
- **THEN** the builder shows three comparison rows and no group

#### Scenario: A group of one complete row writes that row bare

- **WHEN** a group holds one complete comparison row and one row the author
  never finished
- **THEN** the written text carries the complete row with no parentheses
  around it

### Requirement: A condition reads as a sentence outside the builder

The studio SHALL read a stored condition as one sentence, for a place that
lists conditions without a builder. The sentence SHALL join the rows' clauses as the builder's own sentence does, a group's clause included. It SHALL start with a capital letter, unless it opens on a value, and end with a period. A row
the builder cannot read or write SHALL read as the catalog's phrase for it,
never as CEL.

Source that does not parse, and source with no row, SHALL read
"A hand-written rule."

#### Scenario: A guard reads in words

- **WHEN** a guard reads `data.amount > 1000.0`
- **AND** the field `amount` carries the label "Amount"
- **THEN** its sentence reads "Amount is greater than 1,000."

#### Scenario: Source that does not parse reads as a hand-written rule

- **WHEN** a guard reads `data.amount >`
- **THEN** its sentence reads "A hand-written rule."
- **AND** the sentence has no `data.`

#### Scenario: A field comparison reads in a Read by row

- **WHEN** a guard reads `data.end_date > data.start_date` over the fields
  "End date" and "Start date"
- **THEN** the Read by row of either field reads "End date is after Start date."

#### Scenario: A list guard keeps its value's case

- **WHEN** a guard reads `"vip" in data.tags` and the choice `vip` carries the label "vip"
- **THEN** its sentence reads "vip is one of Tags."

#### Scenario: A literal of the wrong type does not hide its comparison

- **WHEN** a guard reads `data.count > 1.5 && data.amount > 5.0`
- **AND** the field `count` holds a whole number and `amount` carries the label "Amount"
- **THEN** its sentence reads "A hand-written rule and Amount is greater than 5."

## ADDED Requirements

### Requirement: An unfinished row keeps its last finished form

An incomplete row that was complete before SHALL keep its last finished form.
That holds at the top level and inside a group. The author finishes or removes
the row to replace that form. A row never complete SHALL stay out. The form
ends when the builder re-reads the source.

A held row's flag SHALL say its earlier comparison still counts. An empty field
picker or operand asks for a field. A row never finished SHALL keep its unheld
flag.

#### Scenario: An unfinished row keeps its comparison beside a finished one

- **WHEN** a guard reads `data.amount > 1000.0 && data.region == "EU"`
- **AND** `region` offers the options "EU" and "US" under those labels
- **AND** an author picks the field "Note" for the first row, which leaves the
  row without a value
- **THEN** the first row stays visible and marked incomplete
- **AND** the guard still reads `data.amount > 1000.0 && data.region == "EU"`
- **AND** the sentence reads "Until you finish the row, the condition
  stays: Amount is greater than 1,000 and Region is EU."

#### Scenario: A new value in another row counts at once

- **WHEN** the first row of that guard stands unfinished
- **AND** an author gives the second row the value "US"
- **THEN** the guard reads `data.amount > 1000.0 && data.region == "US"`

#### Scenario: Removing the finished row keeps the unfinished one's comparison

- **WHEN** the first row of that guard stands unfinished
- **AND** an author removes the second row
- **THEN** the guard reads `data.amount > 1000.0`

#### Scenario: Removing the unfinished row takes its comparison out

- **WHEN** the first row of that guard stands unfinished
- **AND** an author removes that row
- **THEN** the guard reads `data.region == "EU"`

#### Scenario: Finishing the row replaces its last finished form

- **WHEN** the first row of that guard stands unfinished on the field "Note"
- **AND** an author types `x` as its value
- **THEN** the guard reads `data.note == "x" && data.region == "EU"`

#### Scenario: An unfinished row inside a group keeps its comparison

- **WHEN** a guard reads
  `data.amount > 1000.0 && (data.department == "sales" || data.department == "marketing")`
- **AND** an author empties the value of the group's second row
- **THEN** the guard still reads the same text, parentheses included

#### Scenario: A row never finished stays out

- **WHEN** a guard reads `data.amount > 1000.0`
- **AND** an author adds a row and leaves it without a value
- **THEN** the guard still reads `data.amount > 1000.0`
- **AND** the sentence reads "Amount is greater than 1,000."

#### Scenario: A held row's flag states that its earlier comparison counts

- **WHEN** a guard reads `data.amount > 1000.0 && data.region == "EU"`
- **AND** an author switches the first row to compare with a field, then back
  to a value
- **THEN** the field picker reads "Needs a field. Until then its earlier comparison counts."
- **AND** the empty value reads "Needs a value. Until then its earlier comparison counts."
<!-- antislop: allow passive-voice -->
<!-- Why: quotes the existing UI flag string verbatim. -->
- **AND** a new empty row reads "Needs a value before it is written."
<!-- antislop: allow passive-voice -->
<!-- Why: quotes the existing UI flag string verbatim. -->
- **AND** an empty field picker or operand reads "Needs a field before it is written."

### Requirement: An action that writes nothing new leaves the stored text alone

An action that finishes a row SHALL write the builder's own form. That holds
for the value the row had before too. It repairs a stored literal whose type
the operand no longer takes.

Any other action may leave every comparison, group and joiner of the written
expression as it was. The builder SHALL then keep the stored expression
character for character.

#### Scenario: An unfinished edit leaves hand-written quotes alone

- **WHEN** a guard reads `data.status == 'failed' && data.amount > 5.0`
- **AND** an author empties the value of the amount row
- **THEN** the stored `src` stands character for character

#### Scenario: A finished edit writes the builder's own form

- **WHEN** a guard reads `data.status == 'failed' && data.amount > 5.0`
- **AND** an author gives the amount row the value `7`
- **THEN** the guard reads `data.status == "failed" && data.amount > 7.0`

#### Scenario: The same value again repairs a literal

- **WHEN** a guard reads `data.count == 5.0` and an author makes the field
  "Count" a whole number
- **AND** the author empties the value and gives it `5` again
- **THEN** the guard reads `data.count == 5`

#### Scenario: Removing a row never finished leaves the text alone

- **WHEN** a guard reads `data.status == 'failed'`
- **AND** an author adds a row and removes it again without a value
- **THEN** the stored `src` stands character for character

### Requirement: A comparison against an empty text reads as a raw row

A stored condition may compare an operand that is no number and no yes/no
against an empty text. The builder writes no empty value. It SHALL read that comparison as a raw row with
its own text. The row then survives an edit beside it.

#### Scenario: A comparison with an empty text survives an edit beside it

- **WHEN** a guard reads `data.note != "" && data.amount > 5.0`
- **THEN** the builder shows a raw row and a comparison row for the amount
- **AND** neither row has the incomplete mark
- **AND** an author who gives the amount row the value `7` gets
  `(data.note != "") && data.amount > 7.0`

### Requirement: A literal of the wrong type stays until the author replaces it

A stored comparison may hold a literal that the operand's type does not take.
Examples are a decimal on a whole-number field and a word on a number field. The
builder SHALL read it as an incomplete comparison row with its controls. The
written expression SHALL keep the stored comparison until the author finishes
or removes the row.

#### Scenario: A field that becomes a whole number keeps its row

- **WHEN** a guard reads `data.count > 1.5 && data.amount > 5.0`
- **AND** an author makes the field "Count" a whole number
- **THEN** the first row keeps its controls and stands marked incomplete
- **AND** an author who gives the amount row the value `7` gets
  `(data.count > 1.5) && data.amount > 7.0`

#### Scenario: A new value replaces the wrong literal

- **WHEN** that first row stands marked incomplete
- **AND** an author gives it the value `2`
- **THEN** the guard reads `data.count > 2 && data.amount > 5.0`
