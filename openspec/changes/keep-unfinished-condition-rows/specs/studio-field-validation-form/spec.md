# Spec Delta

## MODIFIED Requirements

### Requirement: The rule builder reads as a sentence

Under its rows the rule builder SHALL print the rule as one sentence, in
the note style. A condition site does the same. The sentence SHALL join by
"and" the clause of each row's last finished form. A row comparing against another field
SHALL name that field by its label as the value. With no row and nothing
stored it SHALL read "No rule yet: every answer passes." No "Writes" readout
and no CEL SHALL print outside the Developer view.

#### Scenario: A rule reads in words

- **WHEN** an author's rule compares "this answer" as "at least" `1000` on
  the field "Amount"
- **THEN** the sentence reads "This answer is at least 1,000."

#### Scenario: A field comparison names the other field

- **WHEN** a row compares "this answer" as "at most" the field "Budget"
- **THEN** the sentence reads "This answer is at most Budget."

#### Scenario: No rule reads as every answer passing

- **WHEN** a field has no `validation.rule` and the builder has no row
- **THEN** the sentence reads "No rule yet: every answer passes."
- **AND** no "Writes" readout prints

## ADDED Requirements

### Requirement: An unfinished rule row keeps its last finished form

A rule row the author has not finished SHALL stay visible and marked
incomplete. A row complete before SHALL keep its last finished form until
finished or removed. A row never complete SHALL stay out. Finishing a row
SHALL write the builder's own form; other actions writing nothing new SHALL
leave `rule` unchanged.

A held row's flag SHALL say its earlier comparison still counts. An empty field
picker or operand asks for a field. A row never finished SHALL keep its unheld
flag.

#### Scenario: Another field in one row keeps the rule

- **WHEN** a rule reads `data.amount > 5.0 && data.amount < 100.0`
- **AND** an author picks another field for the first row, which leaves the row
  without a value
- **THEN** the first row stands marked incomplete
- **AND** the stored rule still reads `data.amount > 5.0 && data.amount < 100.0`

#### Scenario: Removing the finished row keeps the unfinished one's comparison

- **WHEN** the first row of that rule stands unfinished
- **AND** an author removes the second row
- **THEN** the stored rule reads `data.amount > 5.0`

#### Scenario: Removing the last row removes the rule

- **WHEN** a rule has one row and that row stands unfinished
- **AND** an author removes that row
- **THEN** the field has no `rule`

#### Scenario: A row never finished stays out

- **WHEN** an author adds a row to a stored rule and enters no value
- **THEN** the stored rule stays as it was

#### Scenario: The same value again repairs a literal

- **WHEN** a rule reads `data.count == 5.0` and "Count" is a whole number
- **AND** an author empties the value and gives it `5` again
- **THEN** the stored rule reads `data.count == 5`

#### Scenario: A held rule row's flag states that its earlier comparison counts

- **WHEN** a rule reads `data.amount > 5.0 && data.amount < 100.0`
- **AND** an author clicks "another field" on the first row, then "a value"
- **THEN** the field picker reads "Needs a field. Until then its earlier comparison counts."
- **AND** the empty value reads "Needs a value. Until then its earlier comparison counts."
<!-- antislop: allow passive-voice -->
<!-- Why: quotes the existing UI flag string verbatim. -->
- **AND** a new empty row reads "Needs a value before it is written."
<!-- antislop: allow passive-voice -->
<!-- Why: quotes the existing UI flag string verbatim. -->
- **AND** an empty field picker or operand reads "Needs a field before it is written."

### Requirement: The rule sentence names a rule that waits on a row

The sentence SHALL read the stored rule while a row stands on its last finished
form. It SHALL say that the rule stays until the author finishes the row. It
SHALL ask for a finished row while rows stand and the author never finished one.

#### Scenario: The sentence says the rule stays

- **WHEN** a rule on the field "Amount" reads
  `data.amount > 5.0 && data.amount < 100.0`
- **AND** an author empties the first row's value
- **THEN** the sentence opens with "Until you finish the row, the condition
  stays:"
- **AND** it ends with "this answer is greater than 5 and this answer is less
  than 100."

#### Scenario: The sentence asks the author to finish a first row

- **WHEN** a field has no `rule` and an author adds a row without a value
- **THEN** the sentence reads "Finish a row to set the condition."

### Requirement: The rule builder keeps a stored comparison it cannot write

A stored rule may compare a field that is no number and no yes/no against an
empty text. The rule builder SHALL read that comparison as a raw row with its own text. A stored literal may
not fit the operand's type, such as a decimal on a whole-number field. The
builder SHALL read that one as an incomplete row with its controls. The written
rule SHALL keep either comparison until the author replaces or removes the row.

#### Scenario: Removing such a row takes its comparison out

- **WHEN** a rule reads `data.note != "" && data.amount > 5.0`
- **AND** an author removes the first row
- **THEN** the stored rule reads `data.amount > 5.0`

#### Scenario: A rule against an empty text survives an edit beside it

- **WHEN** a rule reads `data.note != "" && data.amount > 5.0`
- **THEN** the builder shows a raw row holding `data.note != ""`
- **AND** an author who gives the amount row the value `7` gets
  `(data.note != "") && data.amount > 7.0`

#### Scenario: A decimal on a whole-number field stays until replaced

- **WHEN** a rule reads `data.count > 1.5 && data.amount > 5.0` and "Count" is a
  whole number
- **THEN** the first row keeps its controls and stands marked incomplete
- **AND** an author who gives the amount row the value `7` gets
  `(data.count > 1.5) && data.amount > 7.0`
