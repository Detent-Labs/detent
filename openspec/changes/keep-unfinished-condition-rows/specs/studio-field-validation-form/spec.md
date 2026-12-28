# Spec Delta

## ADDED Requirements

### Requirement: An unfinished rule row keeps its last finished form

A rule row the author has not finished SHALL stay visible and marked
incomplete. When the row was complete before, the written `rule` SHALL keep its
last finished form. The author finishes or removes the row to replace that
form. A row that was never complete SHALL stay out. An action that writes
nothing new SHALL leave the stored `rule` character for character.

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

### Requirement: The rule sentence names a rule that waits on a row

The sentence SHALL read the stored rule while a row stands on its last finished
form. It SHALL say that the rule stays until the author finishes the row. It
SHALL ask for a finished row where the author never finished one.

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

### Requirement: A rule comparison the builder cannot write reads as a raw row

A stored rule may compare a field against a literal the builder cannot write
back. Examples are an empty text, a decimal on an integer field and a text on a
number field. The rule builder SHALL read that comparison as a raw row with its
own text. The row then survives an edit beside it.

#### Scenario: A rule against an empty text survives an edit beside it

- **WHEN** a rule reads `data.note != "" && data.amount > 5.0`
- **THEN** the builder shows a raw row holding `data.note != ""`
- **AND** an author who gives the amount row the value `7` gets
  `(data.note != "") && data.amount > 7.0`
