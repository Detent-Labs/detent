## Purpose

The studio area's per-field validation editor. It defines what an author can
set on a field's `validation` object without opening the JSON view. It also
defines which keys each field type offers. A third rule governs a key that does
not suit the field's type.

## Requirements

### Requirement: The field catalog edits a field's validation object

The field catalog panel SHALL offer an editor for each field's `validation`
object. The editor SHALL cover the six keys `FieldValidation` declares: `min`,
`max`, `minLength`, `maxLength`, `pattern` and `rule`. An author SHALL reach it
for a top-level field and for a field inside a group field.

The editor SHALL write through the draft store like every other panel field. It
SHALL introduce no route and no schema key.

#### Scenario: A field carries no validation yet

- **WHEN** an author opens the field catalog for a field whose `validation` is
  absent
- **THEN** the editor shows each offered key empty, and the draft body still
  carries no `validation` for that field

#### Scenario: The author sets one constraint

- **WHEN** an author enters `10` for `minLength` on a `string` field and the
  draft saves
- **THEN** the saved body carries `validation: { minLength: 10 }` for that
  field and no other validation key

#### Scenario: The author clears the last constraint

- **WHEN** an author empties the only key a field's `validation` carried and
  the draft saves
- **THEN** the saved body carries no `validation` key for that field, rather
  than an empty object

#### Scenario: A group holds the field

- **WHEN** an author expands a group field and selects one of its sub-fields
- **THEN** the same editor is available on that sub-field

### Requirement: The offered key set follows the field's declared type

The editor SHALL offer only the keys the engine evaluates for that field's
declared type. The function `checkConstraints` in `src/runtime/api.ts` reads
the submitted value's JavaScript type. The offered set SHALL mirror it:

| Declared type | Keys offered |
|---|---|
| `number` | `min`, `max`, `rule` |
| `string` | `minLength`, `maxLength`, `pattern`, `rule` |
| `list` | `minLength`, `maxLength`, `rule` |
| `boolean`, `group` | `rule` |
| `file`, a plugin type | `min`, `max`, `minLength`, `maxLength`, `pattern`, `rule` |

The declared `format` SHALL NOT narrow the offered set. A format fixes the
value's semantics, and `checkConstraints` still reads the same JavaScript type
underneath it. A `format: "date"` field is a string field to every branch that
function runs.

`typeMatches` (`src/schema/definition.ts`) treats `file` and a plugin type as
opaque. Neither constrains the submitted value's JavaScript shape, so
`checkConstraints` may apply any of its branches depending on what arrives.
The offered set mirrors that by offering everything.

`boolean` and `group` never reach a `checkConstraints` branch, regardless of
value. `rule` is all either can ever use.

The editor SHALL offer `rule` for every type. A CEL rule reads the whole
instance context, not one value's JavaScript type.

#### Scenario: A number field

- **WHEN** an author opens the validation editor on a `number` field
- **THEN** the editor offers `min`, `max` and `rule` alone

#### Scenario: A multiselect field

- **WHEN** an author opens the validation editor on a `list` field
- **THEN** the editor offers `minLength`, `maxLength` and `rule` alone, since a
  list carries no pattern

#### Scenario: A format leaves the offered set alone

- **WHEN** an author opens the validation editor on a
  `{type: "string", format: "date"}` field
- **THEN** the editor offers the same keys it offers on a `string` field
  declaring no format

#### Scenario: A field whose type carries a plugin envelope

- **WHEN** an author opens the validation editor on a field with a custom
  (plugin) type
- **THEN** the editor offers every key, since the type constrains no
  particular JavaScript shape for the submitted value

### Requirement: The editor keeps and marks a key that does not suit the type

A hand-authored or imported body may carry a validation key the field's
declared type does not offer. The editor SHALL show that key with its value. It
SHALL let the author change or remove it. It SHALL mark it as one the engine
does not evaluate for this field, and SHALL never drop it silently.

A type change on the field SHALL leave an existing key in place under the same
rule.

#### Scenario: An imported body carries pattern on a number field

- **WHEN** an author opens the validation editor on a `number` field whose body
  carries `pattern`
- **THEN** the editor shows `pattern` with its value and marks it as not
  evaluated for a `number` field

#### Scenario: The author changes a field's type

- **WHEN** a `string` field carrying `maxLength` becomes a `boolean` field
- **THEN** `maxLength` stays in the body with its value, and the editor marks
  it as not evaluated

#### Scenario: Opening the editor writes nothing

- **WHEN** an author opens the validation editor on any field and closes it
  without touching a control
- **THEN** the field's `validation` object stays exactly as it was

### Requirement: The pattern editor surfaces the draft's live validation inline

The editor SHALL show, beside the `pattern` input, this field's own `pattern`
issues. These come from the draft's existing live validation
(`compile.ts::checkPatterns`, run on every draft change). The editor SHALL
compute no check of its own. It SHALL read the same issue list `IssueList`
already shows for this field, never a second implementation.

`checkPatterns` reports two conditions. The source MUST compile as a
JavaScript `RegExp`. Its length MUST stay under the bound
`compile.ts::checkPatterns` declares, the constant `MAX_PATTERN_LENGTH`.
These reports SHALL stay advisory in the editor and SHALL NOT block saving.
Publish keeps `compile.ts::checkPatterns` unchanged. A body reaching publish
by another route meets the same bar.

#### Scenario: An uncompilable pattern

- **WHEN** an author types `[a-` into `pattern`
- **THEN** the editor shows the live-validation issue beside the input,
  reporting that the pattern does not compile
- **AND** the draft still saves the text as typed

#### Scenario: An over-long pattern

- **WHEN** an author pastes a pattern longer than the bound
  `compile.ts::checkPatterns` enforces
- **THEN** the editor shows the live-validation issue beside the input,
  reporting that the pattern exceeds the bound

#### Scenario: A valid pattern

- **WHEN** an author types `^[A-Z]{2}[0-9]{4}$`
- **THEN** the editor shows no pattern issue beside the input

### Requirement: The rule editor uses a structured row builder, with a CEL escape hatch

The `rule` key SHALL use a row builder as its default editor. A row
compares an operand against a literal or another field. The operand
defaults to "this answer," which SHALL compile to `data.<key>`, naming
the field's own catalog key. More rows join by "and."

The "another field" operand list SHALL filter to fields whose `celType`
matches the row's left operand. This narrowly reopens stage 27b's
deferred field-against-field comparison, scoped to `validation.rule`
alone; `ConditionBuilder` and its own sites keep their literal-only
`value`.

The builder SHALL write `{ lang: "cel", src }`, the same shape the raw
input wrote before this change. It reuses `ConditionBuilder`'s
parse-back approach. It reads the stored `rule` back into rows. It
falls back to a raw row when a fragment does not fit the row model.

The builder SHALL keep a "Developer view" disclosure holding the CEL
text input. It SHALL stand closed on open, except over source that does not
parse. It
SHALL stand under the sentence, the shape every condition site takes, with
no toggle that replaces the rows. This covers an expression the builder
cannot represent as rows. It also covers an author who wants to write CEL
directly.

<!-- antislop: allow trailing-negation -->
<!-- Why: copied byte for byte from the live requirement. -->
This requirement SHALL NOT depend on the condition builder of stage 27b
remaining a single component. A shared implementation is an internal
detail, not a contract.

This change does not touch `checkConstraints`, `evalGuard`, or
`buildGuardContext`. A rule the builder writes evaluates exactly as a
hand-written one would.

#### Scenario: An author writes a rule through the builder

- **WHEN** an author adds a row comparing "this answer" as "at least"
  `1000` on a `number` field
- **THEN** the saved body carries `validation.rule` as
  `{ lang: "cel", src: "data.amount >= 1000.0" }`, naming that field's
  own key

<!-- antislop: allow trailing-negation -->
<!-- Why: copied byte for byte from the live scenario. -->
#### Scenario: A hand-written rule opens in the builder

- **WHEN** an author opens a `rule` a person typed by hand as
  `data.amount > 0.0`
<!-- antislop: allow trailing-negation -->
- **THEN** the builder shows it as a row, not raw CEL

#### Scenario: An unbuildable rule opens in "Developer view"

- **WHEN** an author opens a `rule` the builder cannot represent as rows
- **THEN** the "Developer view" disclosure stands open and holds the raw
  CEL text
- **AND** the row builder shows no row for that fragment

#### Scenario: A rule that fails type-check reports the same as before this change

- **WHEN** an author enters a rule referencing a field the catalog does
  not declare
- **THEN** the draft's existing issue list reports it, the same as
  before this change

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


### Requirement: The rule builder's other-field picker numbers repeated labels

The "another field" operand list SHALL number a second and later field that
shares a label. It counts in catalog order, as "Name (2)". "this answer" SHALL stay
first and take no count.

#### Scenario: Two fields sharing a label stay apart

- **WHEN** the catalog declares two other fields both labelled "Name"
- **THEN** the picker offers "Name" and "Name (2)"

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

### Requirement: Rule row text and pressed controls meet AA contrast

Inside a rule row on the muted ledger ground, the `"and"` joiner SHALL read the muted text role (`colors.textMuted`). The pressed value-kind switch SHALL read the accent-on-muted role (`colors.accentOnMuted`) for its text, border, and underline. Both controls SHALL reach at least 4.5:1 contrast in light and dark schemes.

#### Scenario: Light and dark rule rows meet AA contrast

- **WHEN** an author opens a rule with two rows and a pressed value-kind button in light or dark mode
- **THEN** the `"and"` joiner reads `colors.textMuted` and reaches at least 4.5:1 contrast on the row ground
- **AND** the pressed switch reads `colors.accentOnMuted` and reaches at least 4.5:1 contrast on the row ground

### Requirement: The validation editor wraps the rule builder in a non-label container

For the `rule` validation key, the field validation editor SHALL place a `<div>` with a `<span>` caption above the rule input. It SHALL NOT wrap the rule input in a `<label>` element. Clicking the rule sentence SHALL trigger no control and SHALL move no focus. Numeric and pattern inputs SHALL keep their `<label>` wrappers.

#### Scenario: Clicking the rule sentence makes no edit

- **WHEN** an author opens a field with no rule and clicks the sentence "No rule yet: every answer passes."
- **THEN** the builder does not add a row or move focus
- **AND** the `"+ Add row"` button keeps its own accessible name without the sentence text

#### Scenario: Pattern and numeric inputs keep labels

- **WHEN** an author opens the validation editor on a string or number field
- **THEN** `pattern`, `min`, `max`, `minLength`, and `maxLength` inputs stay inside `<label>` elements

### Requirement: Removing a rule row places focus on a remaining control

Removing a rule row SHALL move keyboard focus to the remove control now at that index. When the author removes the last remaining row of several, focus SHALL move to the previous row's remove control. When the author removes the sole row, focus SHALL move to the `"+ Add row"` button. The builder SHALL keep its root element mounted across zero-row and multi-row states.

#### Scenario: Removing an earlier row focuses the next row's remove control

- **WHEN** a rule holds two rows and the author activates `"Remove row"` on the first row
- **THEN** keyboard focus lands on the remaining row's `"Remove row"` button

#### Scenario: Removing the trailing row focuses the previous row's remove control

- **WHEN** a rule holds two rows and the author activates `"Remove row"` on the second row
- **THEN** keyboard focus lands on the first row's `"Remove row"` button

#### Scenario: Removing the sole row focuses Add row

- **WHEN** a rule holds one row and the author activates `"Remove row"`
- **THEN** keyboard focus lands on the `"+ Add row"` button

### Requirement: The rule value-field picker states its role in its accessible name

When a rule row compares against another field, the value-field `<select>` SHALL carry the accessible name `"field to compare with"` (`condition.valueField.label`). Its empty placeholder option SHALL keep `"(select a field)"` (`ruleBuilder.selectValueField`).

#### Scenario: Field comparison picker announces its purpose

- **WHEN** an author switches a rule row to compare against `"another field"`
- **THEN** the second `<select>` carries `aria-label="field to compare with"`
- **AND** its empty `<option>` displays `"(select a field)"`
