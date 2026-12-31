<!-- antislop: allow-file passive-voice synonym-rotation -->
<!-- Why passive-voice: a scenario states an outcome, and the actor is the
     system under test. Why synonym-rotation: "change" and "edit" name two
     different things here. A change is an OpenSpec artifact; an edit is the
     keystroke an author makes in a panel. -->
# studio-condition-builder Specification

## Purpose

A row builder over CEL at the studio's three condition sites. A business
analyst can then author a path guard, a view override, or a field's
cross-step `visible` condition without writing CEL. The builder reads an
existing condition back by parsing it. A hand-written guard and a built
one therefore stay one artifact.

## Requirements

<!-- antislop: allow synonym-rotation -->
<!-- Why: the heading repeats the live spec's wording, which a MODIFIED block must match. -->

### Requirement: The builder is the default surface at every condition site

The studio SHALL offer a row builder as the default editor for a path guard.
It SHALL offer the same builder for `visible`, `required` and `readonly`,
wherever the studio edits one. That includes the field card's
"Only ask this when" row, which sits in its Asked on section. That
row edits a field's `visible` override across every step view that references
the field.

Below the rows the builder SHALL show the condition as a sentence. The
requirement "The builder reads the condition as a sentence" states it.

That row's operand picker SHALL withhold `child.outcome` and
`child.data`. It writes one expression across steps of mixed type. The
requirement "A subprocess step's path guards offer the child's contract as
operands" scopes those operands. Only a path guard on the subprocess step
itself offers them. The row keeps its CEL in the same Developer view every
site takes.

A timer deadline is not a condition and keeps its text input.

#### Scenario: A path guard opens on the builder

- **WHEN** a developer opens a path's guard editor
- **THEN** the row builder appears, with its sentence below it

#### Scenario: A view override opens on the builder

- **WHEN** a developer opens the `visible`, `required` or `readonly` override of
  a view field
- **THEN** the same row builder appears at that site

#### Scenario: The field catalog's condition row opens on the builder

- **WHEN** a developer opens "Only ask this when" in the field card's
  Asked on section
- **THEN** the same row builder appears, editing the `visible` override the
  row writes to every referencing step view

#### Scenario: A timer deadline keeps its text input

- **WHEN** a developer opens a timer's deadline expression
- **THEN** the plain CEL text input appears, unchanged

### Requirement: The builder reads the condition as a sentence

Under the rows the builder SHALL print the condition in words, in place of its CEL. Each complete comparison row SHALL read as one clause of its operand's label, the operator's words and the value. A list row puts the value first. The joiner SHALL read "and" or "or".

A closed list's value SHALL print as its label, and a
boolean's as "yes" or "no". A number's SHALL print as a formatted number, and
a date's as a formatted date. Free text SHALL stand in curly quotes. A field
value SHALL print as that field's label.

A list clause SHALL read "{value} is one of {field}" or "{value} is not one
of {field}". A group of two SHALL read "either A or B" or "both A and B". Three or more SHALL read "any of A, B or C" or "all of A, B and C". A group clause with a clause after it SHALL end in a comma. With no row
and no stored condition, the
sentence SHALL say that the condition always matches.

#### Scenario: A two-row guard reads as one sentence

- **WHEN** a guard reads `data.amount > 1000.0 && data.status == "approved"`
- **AND** `status` offers the option "approved" labeled "Approved"
<!-- antislop: allow passive-voice -->
<!-- Why: the quoted sentence is the builder's own output, and "is Approved" names a value. -->
- **THEN** the sentence reads "Amount is greater than 1,000 and Status is
  Approved."
- **AND** the builder site prints no CEL outside its Developer view

#### Scenario: A boolean row reads yes or no

- **WHEN** a guard reads `data.approved == false`
- **THEN** the sentence reads "Approved is no."

#### Scenario: Free text stands in quotes

- **WHEN** a guard reads `data.city == "Bern"` on a text field labeled "City"
- **THEN** the sentence reads "City is “Bern”."

#### Scenario: An empty site says it always matches

- **WHEN** a condition site has no expression and no row
- **THEN** the sentence reads "No condition yet: this always matches."

#### Scenario: The Fields tab's divergent state says the steps disagree

- **WHEN** the steps that ask a field hold different `visible` overrides
- **AND** a developer opens "Only ask this when" on the Fields tab
- **THEN** the sentence reads "The steps hold different conditions. Build
  one here to set it on every step."
- **AND** it does not read "this always matches"

#### Scenario: A list clause names the value first

- **WHEN** a guard reads `"manager" in actor.roles`
- **THEN** the sentence reads "“manager” is one of the person's roles."

#### Scenario: A negated list clause names the value first

- **WHEN** a guard reads `!("manager" in actor.roles)`
- **THEN** the sentence reads "“manager” is not one of the person's roles."

#### Scenario: A group of two reads as either or

- **WHEN** a guard reads
  `data.amount > 1000.0 && (data.department == "sales" || data.department == "marketing")`
- **AND** `department` labels its options "Sales" and "Marketing"
- **THEN** the sentence reads "Amount is greater than 1,000 and either
  Department is Sales or Department is Marketing."

#### Scenario: A group of three reads as any of

- **WHEN** a guard reads
  `data.amount > 1000.0 && (data.department == "sales" || data.department == "marketing" || "manager" in actor.roles)`
<!-- antislop: allow sentence-length -->
<!-- Why: the bullet quotes the builder's own three-clause sentence whole. -->
- **THEN** the sentence reads "Amount is greater than 1,000 and any of
  Department is Sales, Department is Marketing or “manager” is one of the
  person's roles."

#### Scenario: An and-group of two reads as both

- **WHEN** a guard reads `data.a == "x" || data.b == "y" && data.c > 1.0`
- **AND** the fields carry the labels "A", "B" and "C"
- **THEN** the sentence reads "A is “x” or both B is “y” and C is greater
  than 1."

#### Scenario: A date value prints as a date

- **WHEN** a guard reads `data.due_date <= "2026-12-31"` over a date field
  labeled "Due date"
- **THEN** the sentence reads "Due date is on or before Dec 31, 2026."

### Requirement: The CEL surface stays reachable from every builder site

Every builder site SHALL carry a CEL text input holding the same expression,
inside the site's Developer view. Editing that text SHALL re-read the rows.
Whether the Developer view stands open SHALL NOT persist to the draft or to
the published body.

#### Scenario: An author switches to CEL and back

- **WHEN** a developer opens the Developer view at a condition site
- **THEN** its text input holds the same expression the rows produced
- **AND** a parseable edit of that text shows as rows above it

#### Scenario: The mode is not stored

- **WHEN** a developer opens a condition site's Developer view and reloads
  the draft
- **THEN** the Developer view stands closed again, and no part of the draft
  records the earlier state

### Requirement: An existing condition reads back into the builder

The builder SHALL derive its rows by parsing the stored CEL. It SHALL NOT
store a record of how an author built a condition. That holds for the
process body and for the draft alike.

A top-level `&&` or `||` becomes the joiner. The chain of that same operator
flattens into one row per operand, on either side. A conjunct of the other
operator becomes a group. An expression with neither operator at the top
reads as a single row.

#### Scenario: A hand-written guard opens in the builder

- **WHEN** a developer opens a guard that a person typed by hand as CEL
- **THEN** the builder shows it as rows, and no stored record of the build
  exists

#### Scenario: A mixed-operator chain keeps its meaning

- **WHEN** a guard reads `a && b || c`
- **THEN** the joiner is `||`, and the rows are a group holding `a` and `b`
  on the left and `c` on the right

### Requirement: A fragment the builder cannot represent survives as a raw row

A conjunct may not match a comparison the builder can show. The builder
SHALL then keep it as a raw row holding the exact source text of that
fragment. It SHALL NOT drop the fragment. It SHALL NOT push the whole
condition out of the builder. A `&&` or `||` node inside a group is such a fragment. So is a comparison whose operator the operand does not offer.

A raw row SHALL gain parentheses when its level holds a second row.

#### Scenario: A macro becomes one raw row beside the rest

- **WHEN** a guard reads `data.tags.exists(t, t == "vip") && data.amount > 1000.0`
- **THEN** the builder shows a raw row holding `data.tags.exists(t, t == "vip")`
  and a comparison row for the amount

#### Scenario: A guard on a deleted field stays intact

- **WHEN** a guard names an operand the catalog no longer declares
- **THEN** the builder shows it as a raw row with its text unchanged
- **AND** the existing validation reports the unknown variable as it does today

#### Scenario: An ordering on a text field reads as a raw row

- **WHEN** a guard reads `data.city > "Bern"` on a text field
- **THEN** the builder shows one raw row with that text
- **AND** `data.due_date > "2026-01-01"` on a date field still reads as a comparison row

#### Scenario: A group inside a group reads as a raw row

- **WHEN** a guard reads
  `(data.department == "sales" || (data.region == "eu" && data.tier == "gold")) && data.amount > 1000.0`
- **THEN** the builder shows a group holding a comparison row and a raw row
  whose text reads `data.region == "eu" && data.tier == "gold"`
- **AND** the sentence reads "Either Department is Sales or a hand-written rule, and Amount is greater than 1,000."

### Requirement: Source that does not parse opens the Developer view

The stored source may not parse. The site SHALL then open with its Developer
view open on the CEL text input. A line in place of the rows and the sentence
SHALL say that the condition cannot show as rows. It SHALL say where to fix
it, as a status message.

Once the source parses, the rows and the sentence SHALL return. The Developer
view SHALL stay open.

#### Scenario: An unparseable guard opens on the Developer view

- **WHEN** a developer opens a condition whose source does not parse
- **THEN** the Developer view stands open, with the CEL text input holding the
  source
- **AND** the site says the condition cannot show as rows and points to the
  Developer view

#### Scenario: Fixing the syntax brings the rows back

- **WHEN** the developer corrects the source so it parses
- **THEN** the rows and the sentence appear above the Developer view
- **AND** the Developer view stays open

### Requirement: Only an authoring action writes the expression

The builder SHALL write the expression only when the author changes a row, an
operator, a value or the joiner. Mounting the site, reading the condition and
switching the mode SHALL NOT write.

#### Scenario: Opening a condition leaves it byte for byte

- **WHEN** a developer opens a guard in the builder, reads it, and navigates away
  without touching a row
- **THEN** the stored `src` stands character for character

### Requirement: The builder re-reads when its source or operand set changes

The builder holds its rows while the author works. It SHALL re-read them from
the source whenever the source text or the operand set changes. A resolving
child process changes the operand set and leaves the text as it stands.

The operand set counts as changed when a path or its CEL type changes. A label
alone SHALL NOT count. A label change that moves a key changes a path. Every
open builder then drops its unfinished row.

#### Scenario: A resolving child converts a raw row in place

- **WHEN** a developer opens a guard reading `child.outcome == "approved"` on a
  subprocess step whose child has not resolved
- **AND** the developer then resolves that child
- **THEN** the raw row becomes a comparison row against `child.outcome`
- **AND** the stored source is unchanged, since reading is not an authoring
  action

#### Scenario: A rewritten guard re-reads on the new key

- **WHEN** a guard reading `data.amount > 1000.0` is open
- **AND** the field's key changes to `total`
- **THEN** the row reads as a comparison on that field
- **AND** the stored source reads `data.total > 1000.0`

#### Scenario: A label change that moves no key keeps an unfinished row

- **WHEN** a field's label changes while a row sits incomplete
- **AND** no key changes
- **THEN** the incomplete row is still there, with its operand and operator

### Requirement: A view override keeps the arm the author chose

A view override is `boolean` or an expression, and the author picks which. That
choice SHALL survive the builder writing no expression.

The builder writes none for as long as its only row is incomplete. An override
reading that absence as "the author wants a boolean" would collapse to its
checkbox on the first click. It would discard the row.

An expression or a boolean present SHALL win over the remembered choice. A
change made through the JSON surface therefore still shows.

#### Scenario: The first row survives being added

- **WHEN** a developer switches a view override to the expression arm
- **AND** adds a row, which stays incomplete until it carries a value
- **THEN** the override still shows the builder, and the row is still there

#### Scenario: A present value decides the arm

- **WHEN** the stored override holds an expression, or holds a boolean
- **THEN** the override shows the matching arm, whatever the author last chose

### Requirement: The operand picker offers the catalog and the curated context

The picker SHALL offer every leaf field of the draft's catalog as `data.<key>`.
A group therefore contributes its leaves and not itself. Each entry SHALL show
the field's label and no key. A field with no label SHALL read "(unnamed
field)". Where two fields share a label, the second and later SHALL add a
count, such as "Name (2)".

Beyond the catalog the picker SHALL read the engine's declared instance and
actor context. It SHALL hide four entries: `instance.id`,
`instance.currentStepId`, `instance.transitionSeq` and `actor.id`. None of the
four can express a guard that means anything at a condition site.

The context entries SHALL read in the author's words: "The case's status" for
`instance.status` and "The person's roles" for `actor.roles`. The case's
status SHALL offer its four values as words.

The picker SHALL list the catalog's fields first. The called process's
entries follow where the site offers them, then the case, then the person. Each list
SHALL stand under its own heading, and a list with no entry SHALL draw none.

The picker is a suggestion list and no permission gate. The CEL surface SHALL
still reach every variable the engine registers.

#### Scenario: A grouped field contributes its leaves

- **WHEN** the catalog declares a group holding two fields
- **THEN** the picker offers the two leaf fields and not the group itself

#### Scenario: The four hidden entries do not appear

- **WHEN** a developer opens the operand picker
- **THEN** "The case's status" and "The person's roles" appear
- **AND** `instance.id`, `instance.currentStepId`, `instance.transitionSeq` and
  `actor.id` do not

#### Scenario: The CEL surface still reaches a hidden variable

- **WHEN** a developer types `actor.id == "usr_x"` in the Developer view's CEL
  input
- **THEN** the expression stays valid exactly as it is today

#### Scenario: A field entry shows its label alone

- **WHEN** the catalog declares a field labeled "Amount" with the key `amount`
- **THEN** the picker's entry reads "Amount", with no key beside it

#### Scenario: Two fields sharing a label stay apart

- **WHEN** the catalog declares two fields both labeled "Name"
- **THEN** the picker offers "Name" and "Name (2)", in catalog order

#### Scenario: The case and the person come last

- **WHEN** a developer opens the operand picker on a draft with two fields
- **THEN** the two fields stand first, under the heading "Fields"
- **AND** "The case's status" follows under "The case", and "The person's
  roles" under "The person"

### Requirement: A subprocess step's path guards offer the child's contract as operands

A path guard on a subprocess step whose child resolved SHALL offer
`child.outcome`, carrying the child contract's declared outcomes as its values.
It SHALL also offer `child.data.<key>`, over the child contract's
`outputFields` alone. The authoring check types `child.data` against those
fields, so a key outside them would author a publish error.

The view overrides on that step (`visible`, `required` and `readonly`)
SHALL NOT offer these operands. The authoring check withholds `child` there,
because the runtime resolves a view flag with no child in scope.

When the child does not resolve, `child.outcome` SHALL fall back to a free-text
value at the path guard. No `child.data.<key>` operand SHALL appear then.

#### Scenario: A resolved child gives an outcome picker

- **WHEN** a developer authors a guard on a path leaving a subprocess step whose
  child resolved
- **THEN** `child.outcome` offers exactly the outcomes the child contract
  declares

#### Scenario: A view override on a subprocess step offers no child operand

- **WHEN** a developer opens a view field's `visible`, `required` or `readonly`
  override on that same subprocess step
- **OR** the developer opens a note's `visible` override
- **THEN** the picker offers neither `child.outcome` nor `child.data.<key>`

#### Scenario: Only the contract's output fields appear

- **WHEN** the child declares a field its contract omits from `outputFields`
- **THEN** no `child.data` operand names that field

#### Scenario: An unresolved child falls back to text

- **WHEN** the subprocess step's child did not resolve
- **THEN** `child.outcome` takes a free-text value at the path guard, and no
  `child.data` operand appears

### Requirement: Operators and value editors follow the operand type

The operators a row offers SHALL follow the operand's CEL type and format. A
number offers six: is, is not, is less than, is at most, is greater than, is
at least. A date offers six: is, is not, is before, is on or before, is after, is on or after. A date-time offers is and is not.

Other text and a boolean offer is and is not. A list offers includes and
does not include. No operator prints a CEL symbol.

The value editor SHALL follow the operand's type and the field's own declared `format`. A field declaring options in the body SHALL show those options by label and write the option value. A boolean SHALL offer yes, no and an empty choice. A row on a boolean operand starts on the empty choice. It stays incomplete until the author picks yes or no. Picking "No" from the empty choice SHALL write the row.

A number SHALL use a native number input, and a `format: "date"` or `format: "datetime"` field SHALL use the matching native input. `instance.status` SHALL offer the engine's instance statuses. A field bound to a data source and `actor.roles` SHALL take free text, since no studio route resolves those values. A field value takes the field picker in place of the editor.

#### Scenario: A number operand offers ordering operators

- **WHEN** a developer picks a `number` field as the operand
- **THEN** the row offers equality, inequality and the four ordering operators

#### Scenario: An integer operand offers the same operators

- **WHEN** a developer picks a `{type: "number", format: "integer"}` field as
  the operand
- **THEN** the row offers the same six operators a `double` operand offers

#### Scenario: A select operand offers its declared options

- **WHEN** a developer picks a `string` field that declares options in the body
- **THEN** the value editor lists the option labels and writes the option value

#### Scenario: A date operand uses a native date input

- **WHEN** a developer picks a `{type: "string", format: "date"}` field
- **THEN** the value editor is a native date input

<!-- The heading keeps the live wording, which a MODIFIED block must match; the operator now reads "includes". -->
#### Scenario: A list operand offers contains

- **WHEN** a developer picks `actor.roles` as the operand
- **THEN** the row offers "includes" and "does not include"
- **AND** "includes" emits `"manager" in actor.roles`

#### Scenario: A data-source-bound field takes free text

- **WHEN** a developer picks a `string` field bound to a data source
- **THEN** the value editor takes free text

#### Scenario: A new boolean row starts empty

- **WHEN** a developer adds a row on a boolean operand
- **THEN** the value select shows the empty choice
- **AND** the row shows the incomplete mark

#### Scenario: Choosing No on a new boolean row writes the row

- **WHEN** a developer picks "No" in the value select of that new row
- **THEN** the builder writes `data.approved == false`

#### Scenario: The operator select reads words

- **WHEN** a developer picks a `number` field as the operand
- **THEN** the operator select lists six options in words, from "is" to "is
  at least"
- **AND** no option prints `==`, `!=`, `<`, `<=`, `>` or `>=`

#### Scenario: A date operand offers date words

- **WHEN** a developer picks a `{type: "string", format: "date"}` field
<!-- antislop: allow sentence-length -->
<!-- Why: the bullet lists the six operator words whole. -->
- **THEN** the operator select lists "is", "is not", "is before", "is on or
  before", "is after" and "is on or after"
- **AND** "is on or before" writes `<=`

#### Scenario: A date-time operand offers equality only

- **WHEN** a developer picks a `{type: "string", format: "datetime"}` field
- **THEN** the row offers "is" and "is not" and no ordering operator

#### Scenario: A person field offers equality only

- **WHEN** a developer picks a `{type: "string", format: "person"}` field
- **THEN** the row offers "is" and "is not" and no ordering operator

### Requirement: The builder's rows print no CEL

The joiner control SHALL read "and" or "or", and flipping it SHALL keep its
behavior. A raw row SHALL print a sentence in place of its fragment's text.
That sentence SHALL point to the Developer view. The row SHALL keep the
fragment unchanged in the written expression, and its remove control SHALL
stay. In the condition's sentence, a raw row SHALL read "a hand-written
rule". The canvas way out's sentence and the form preview's note read a raw
row the same way, per `studio-canvas`.

#### Scenario: The joiner reads a word

- **WHEN** a guard holds two rows joined by `||`
- **THEN** the joiner control reads "or"
- **AND** pressing it makes the joiner read "and" and writes `&&`

#### Scenario: A raw row reads as a sentence

- **WHEN** a guard reads `data.tags.exists(t, t == "vip") && data.amount > 1000.0`
- **THEN** the raw row reads "A hand-written rule. The Developer view holds
  its text."
- **AND** the page shows `data.tags.exists(t, t == "vip")` only inside the
  Developer view
- **AND** the sentence reads "A hand-written rule and Amount is greater than
  1,000."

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

### Requirement: The builder reads back every literal it writes

The builder SHALL read each literal it writes back as a comparison row. A
condition then survives a remount as the same row.

The parser returns an integer literal as a `bigint`. The reader SHALL accept it
and SHALL turn it into a number while the value stays a safe integer. It SHALL
fold a unary minus over a numeric literal into a negative number. That holds
for an integer and a double. A literal outside the safe range stays a raw row,
and so does any other node.

The rule builder for `validation.rule` shares these readers and SHALL meet the
same rule.

#### Scenario: An integer literal reads back as a row

- **WHEN** a guard reads `data.prioritaet > 3` and `prioritaet` is a
  `{type: "number", format: "integer"}` field
- **THEN** the builder shows one comparison row with the value `3`

#### Scenario: A negative literal reads back as a row

- **WHEN** a guard reads `data.amount > -5.0` and `amount` is a `number` field
- **THEN** the builder shows one comparison row with the value `-5`

#### Scenario: Every written literal reads back

- **WHEN** the builder writes a literal for a `string`, `bool`, `int` or
  `double` operand, including a negative number and a double with an exponent
- **THEN** reading the written text yields a comparison row with the same
  operand, operator and value

#### Scenario: An unsafe integer stays a raw row

- **WHEN** a guard reads `data.prioritaet == 9007199254740993`
- **THEN** the builder shows that comparison as one raw row

#### Scenario: A validation rule reads back the same literals

- **WHEN** a field's `validation.rule` reads `data.prioritaet > -3`
- **THEN** the rule builder shows one comparison row

### Requirement: A path's guard reads as a sentence on its canvas way out

The canvas SHALL read a path's guard in the builder's clause words, on the
way out's line. That holds for an automatic path and for a manual path. The
words SHALL come from the same `Condition`/`Row` model the builder computes,
a group's clause included. A condition with no readable row SHALL read "a
hand-written rule holds". A complete comparison row inside a group counts
as readable. The line SHALL NOT print CEL source. `studio-canvas` states the
sentence around the condition.

#### Scenario: A single-row guard reads in words

- **WHEN** an automatic path's guard reads `data.status == "approved"`, and
  the builder shows it as one row
- **THEN** the path's line carries the row's clause in words

#### Scenario: An unbuildable guard reads as a hand-written rule

- **WHEN** a path's guard reads `size(data.amount) > 3`
- **THEN** the path's line reads "Only if a hand-written rule holds"
- **AND** the guard's source text appears nowhere on the canvas

#### Scenario: A manual path's guard draws its sentence and no number

- **WHEN** a manual path's guard reads `data.amount > 1000.0`
- **THEN** the path's line reads "Only if Amount is greater than 1,000"
- **AND** no number draws on the line

#### Scenario: A grouped guard reads its group on the line

- **WHEN** a path's guard reads
  `data.amount > 1000.0 && (data.department == "sales" || data.department == "marketing")`
- **THEN** the path's line reads "Only if Amount is greater than 1,000 and
  either Department is Sales or Department is Marketing"

### Requirement: A way out's row shows a "How it is taken" control

A way out's row SHALL render the path's existing `trigger` field as a
two-option segmented control, labeled "How it is taken". The options are "A
person chooses" (`trigger: "manual"`) and "Happens by itself"
(`trigger: "automatic"`). This SHALL set the same field the row set before.
Choosing "A person chooses" SHALL drop the path's `priority` and SHALL keep
its guard. Choosing "Happens by itself" SHALL keep a guard the path already
carries.

#### Scenario: Choosing "Happens by itself" makes the path automatic

- **WHEN** the developer selects "Happens by itself" in a way out's "How it
  is taken" control
- **THEN** the path's `trigger` becomes `automatic`

#### Scenario: Switching to a person's choice drops the priority and keeps the guard

- **WHEN** an automatic way out carries a priority and a guard
- **AND** the developer selects "A person chooses"
- **THEN** the path has no `priority` key
- **AND** its guard stays as it was

### Requirement: A way out's guard stands under "Only if" for either trigger

The row SHALL render the existing `ConditionBuilder` row UI under an "Only if"
heading for both triggers. On an automatic way out the guard decides whether
the engine takes it. On a manual way out the guard decides whether the person
gets the button. The row SHALL say so beside the guard. The `priority` input
SHALL render for an automatic way out alone.

#### Scenario: An automatic way out shows the guard under "Only if"

- **WHEN** a way out's `trigger` is `automatic`
- **THEN** the existing `ConditionBuilder` row UI renders under an "Only if"
  heading
- **AND** a `priority` input renders beside it

#### Scenario: A manual way out shows its guard editor

- **WHEN** the developer opens a manual way out
- **THEN** the "Only if" heading and the `ConditionBuilder` row UI render
- **AND** no `priority` input renders

### Requirement: Every condition site keeps its CEL in a Developer view

Every condition site SHALL hold its CEL in a disclosure labeled "Developer
view" under the builder. The disclosure SHALL stand closed on open, except
over source that does not parse. The rows and the sentence SHALL stay
visible while it stands open. Other specs name this disclosure the site's
CEL toggle.

One site already stands inside a Developer view: the form editor's flag
override. It SHALL show the CEL text input with no second disclosure.

#### Scenario: A way out's guard holds its CEL in a Developer view

- **WHEN** a developer opens a way out's "Only if" on the Steps tab
- **THEN** a closed "Developer view" disclosure stands under the sentence
- **AND** opening it shows the CEL text input, with the rows still above it

#### Scenario: The field catalog's condition row holds its CEL in a Developer view

- **WHEN** a developer opens "Only ask this when" on the Fields tab
- **THEN** a closed "Developer view" disclosure stands under the sentence
- **AND** no "Edit as CEL" control appears

#### Scenario: The form editor's override shows no second disclosure

- **WHEN** a developer opens a flag's Developer view in the form editor and
  picks CEL
- **THEN** the builder, the sentence and the CEL text input appear, with no
  second "Developer view" disclosure

### Requirement: A default value's expression stands in a Developer view

A field's Default value SHALL hold its CEL input in a closed "Developer
view" disclosure under the literal input. No "Edit as CEL" control SHALL
print. While the default is an expression, the note "A rule computes this
default." SHALL replace the literal input. The disclosure SHALL stand open
then. Clearing the CEL text SHALL drop the `default` key and bring
the literal input back.

#### Scenario: A literal default keeps the disclosure closed

- **WHEN** a `number` field carries `default: 100`
- **THEN** the value input reads 100 and a closed Developer view stands
  under it

#### Scenario: An expression default opens the disclosure

- **WHEN** a field carries `default: { lang: "cel", src: "data.a * 2.0" }`
- **THEN** the note "A rule computes this default." stands where the value
  input would
- **AND** the Developer view stands open with that source

#### Scenario: The value picker prints choice names

- **WHEN** a field carries the choices `open` and `closed`, named Open and
  Closed, and one choice with no name
- **THEN** the Default value picker offers "Open", "Closed" and "(unnamed
  choice)"
- **AND** no option prints `open` or `closed` as its text

#### Scenario: Clearing the expression restores the value input

- **WHEN** an author empties the Developer view's CEL input
- **THEN** the draft's field has no `default` key
- **AND** the value input returns

### Requirement: A field rename rewrites CEL source through the parsed tree

The studio SHALL rewrite one CEL source for a field key change from `from`
to `to`. It SHALL parse the source and visit every node. A member read of
the identifier `data` with the name `from` SHALL take the name `to`. The
rewrite SHALL replace only the name's own characters, which end where the
node's range ends. Every other character SHALL stay as written, spaces and
parentheses included. A read inside a macro or a call SHALL change like any
other.

#### Scenario: A comparison takes the new key

- **WHEN** a guard reads `data.amount > 1000.0 && data.status == "open"`
- **AND** the field `amount` takes the key `total`
- **THEN** the guard reads `data.total > 1000.0 && data.status == "open"`

#### Scenario: The rest of the text stays as written

- **WHEN** a guard reads `( data . amount  >  5.0 )`
- **AND** the field `amount` takes the key `total`
- **THEN** the guard reads `( data . total  >  5.0 )`

#### Scenario: A read inside a macro or a call changes

- **WHEN** a guard reads `has(data.amount) && size(data.amount) > 0`
- **AND** the field `amount` takes the key `total`
- **THEN** the guard reads `has(data.total) && size(data.total) > 0`

### Requirement: A field rename leaves what is not a field read

A string literal SHALL stay. So SHALL an index read such as `data["from"]`,
a read under `child.data`, and a longer name that starts with `from`.

#### Scenario: A string literal, an index read and a child read stay

- **WHEN** a guard reads
  `"data.amount" == data.note && data["amount"] > 1.0 && child.data.amount > 1.0`
- **AND** the field `amount` takes the key `total`
- **THEN** the guard reads exactly as before

#### Scenario: A longer key that shares the start stays

- **WHEN** a guard reads `data.amount_2 > 1.0`
- **AND** the field `amount` takes the key `total`
- **THEN** the guard still reads `data.amount_2 > 1.0`

### Requirement: Source that does not parse changes by text

Source that does not parse SHALL change by text. Each `data.<from>` on word
boundaries, with no identifier character or dot before `data`, SHALL read
`data.<to>`. The reader count uses that same match, so the rewrite changes
exactly the sources the count counts.

#### Scenario: Source that does not parse changes by text

- **WHEN** a guard reads `data.amount >` and does not parse
- **AND** the field `amount` takes the key `total`
- **THEN** the guard reads `data.total >`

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

### Requirement: A group holds rows of its own, one level deep

The builder SHALL offer a group row. A group holds comparison rows and raw
rows, with no group inside it. A control on its head says how they combine:
"any of these" or "all of these". The builder SHALL offer "+ Add group"
beside "+ Add row", and "+ Add row to this group" inside a group.

A new group SHALL start with one fresh row, on the joiner opposite to its parent's. The gutter inside a group SHALL print the group's joiner as a word and no control. The head's control alone sets it.

#### Scenario: A group's remove control names the group

- **WHEN** an author reads a group's remove control
- **THEN** it reads "Remove group"

#### Scenario: Removing a group's last row removes the group

- **WHEN** an author removes the one row of a group
- **THEN** the group goes too

#### Scenario: A new group starts with one row on the opposite joiner

- **WHEN** an author presses "+ Add group" under a condition joined by "and"
- **THEN** a group appears with one empty row and its control reads "any of
  these"

#### Scenario: The group's control sets the group's joiner

- **WHEN** an author sets a group's control to "all of these"
- **THEN** the group's rows join by `&&`, whatever the condition's joiner

#### Scenario: A group offers no group inside it

- **WHEN** an author opens a group
- **THEN** the group offers "+ Add row to this group" and no add-group
  command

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

### Requirement: A row compares against another field

A comparison row SHALL compare against a typed value or another field. One
command under the value editor swaps the two and empties the value. It reads
"Compare with a field instead" over a value and "Type a value instead" over a
field.

The field picker SHALL list the field and called-process operands of the row's operand's CEL type and `format`. The operand itself stays out. A list operand, and an
operand with no candidate, SHALL offer no command.

#### Scenario: A date compares against another date field

- **WHEN** an author picks "End date", "is after", presses "Compare with a
  field instead" and picks "Start date"
- **THEN** the builder writes `data.end_date > data.start_date`
- **AND** the sentence reads "End date is after Start date."

#### Scenario: A field comparison reads back as a row

- **WHEN** a guard reads `data.approver == data.requester` over two person
  fields
- **THEN** the builder shows one comparison row whose value side is the field
  picker set to the requester field

#### Scenario: The picker offers fields of the operand's type only

- **WHEN** an author presses "Compare with a field instead" on a number row
- **THEN** the picker lists the other number fields of the same CEL type
- **AND** it lists no text, date, list or context operand

#### Scenario: A date row's picker lists date fields alone

- **WHEN** an author presses "Compare with a field instead" on a date row
- **THEN** the picker lists the other date fields and no text or date-time field

#### Scenario: A context operand on the right stays a raw row

- **WHEN** a guard reads `data.status == instance.status`
- **THEN** the builder shows one raw row

#### Scenario: A key change follows the right side too

- **WHEN** a guard reads `data.end_date > data.start_date`
- **AND** the author changes the key `start_date` to `begin`
- **THEN** the guard reads `data.end_date > data.begin`

### Requirement: A negated list membership reads and writes as one row

The builder SHALL write "does not include" as `!(<literal> in <operand>)`.
It SHALL read a `!` node over an `in` node back as that row. It SHALL read a
`!` node over a bare boolean operand as a comparison against `false`. That
is the twin of the bare operand's reading as `true`. Any other `!` node stays a raw
row.

#### Scenario: Does not include writes a negated membership

- **WHEN** an author picks "The person's roles", "does not include" and
  types `manager`
- **THEN** the builder writes `!("manager" in actor.roles)`

#### Scenario: A negated membership reads back

- **WHEN** a guard reads `!("manager" in actor.roles)`
- **THEN** the builder shows one row on "The person's roles" with the
  operator "does not include" and the value `manager`

#### Scenario: A negated boolean reads as no

- **WHEN** a guard reads `!data.approved` over a boolean field
- **THEN** the builder shows one row reading "Approved is no"

#### Scenario: A negated comparison stays raw

- **WHEN** a guard reads `!(data.amount > 1000.0)`
- **THEN** the builder shows one raw row

### Requirement: A choice rename rewrites comparison literals through the parsed tree

The studio SHALL rewrite a comparison of a field with a choice's old value to
its new value. A comparison SHALL take one of four shapes. Each joins
`data.<key>` and a string literal: `==`, `!=`, a list literal after `in`, or a literal before `in`
on a list field. Either side may hold the literal for `==` and `!=`.

Two sibling requirements state how the rewrite edits a source and when it
edits none.

#### Scenario: An equality guard follows the rename

- **WHEN** a guard reads `data.status == 'open'`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `data.status == 'opened'`

#### Scenario: A reversed equality guard follows the rename

- **WHEN** a guard reads `"open" == data.status`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `"opened" == data.status`

#### Scenario: A list member follows the rename

- **WHEN** a guard reads `data.status in ["open", "held"]`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `data.status in ["opened", "held"]`

#### Scenario: A membership on a list field follows the rename

- **WHEN** a guard reads `!("open" in data.tags)`
- **AND** the choice `open` of `tags` moves to `opened`
- **THEN** the guard reads `!("opened" in data.tags)`

#### Scenario: A look-alike string stays

- **WHEN** a guard reads `data.note.matches("open")`
- **AND** the choice `open` of the field `status` moves to `opened`
- **THEN** the guard stays as written

#### Scenario: Another field's comparison stays

- **WHEN** a guard reads `data.priority == "open"`
- **AND** the choice `open` of the field `status` moves to `opened`
- **THEN** the guard stays as written

### Requirement: A comparison rewrite edits only the literal

The rewrite SHALL find comparisons in the parsed tree and edit each literal by
its range. It SHALL keep the literal's quote character. It SHALL edit only a
literal whose text equals the old value exactly. A literal with an escape, and
a raw, triple-quoted or bytes literal, SHALL stay. Source that fails to parse
SHALL stay as written.

#### Scenario: A single-quoted literal keeps its quotes

- **WHEN** a guard reads `data.status != 'open'`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `data.status != 'opened'`

#### Scenario: A raw literal stays

- **WHEN** a guard reads `data.status == r"open"`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard stays as written

#### Scenario: Source that fails to parse stays

- **WHEN** an expression's source fails to parse and holds `data.status == "open"`
- **AND** the choice `open` moves to `opened`
- **THEN** that source stays as written

### Requirement: A value move leaves comparisons another holder may own

A value move SHALL rewrite no comparison while a sibling choice stores the
old value or the new one. It SHALL rewrite none while another
field carries the field's key. The comparisons may belong to that choice or
that field. The key rewrite holds the same two refusals.

#### Scenario: A shared old value keeps its comparisons

- **WHEN** two choices of `status` store `open`
- **AND** one of them moves to `opened`
- **THEN** a guard reading `data.status == "open"` stays as written

#### Scenario: A move onto a sibling's value keeps its comparisons

- **WHEN** the choices of `status` store `open` and `opened`
- **AND** the developer commits `opened` as the first choice's stored value
- **THEN** a guard reading `data.status == "open"` stays as written

#### Scenario: A shared key keeps its comparisons

- **WHEN** two fields carry the key `status`
- **AND** the choice `open` of one of them moves to `opened`
- **THEN** a guard reading `data.status == "open"` stays as written
