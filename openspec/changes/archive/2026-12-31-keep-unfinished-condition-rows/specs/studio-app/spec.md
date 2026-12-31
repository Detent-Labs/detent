# Spec Delta

## MODIFIED Requirements

### Requirement: The Fields view's effect half states usage, a condition and requiredness

<!-- The heading keeps the live spec's wording, since a MODIFIED block keeps every scenario; the effect half is now the Asked on section and More. -->
<!-- antislop: allow trailing-negation -->
<!-- Why: copied byte for byte from the live requirement. -->
"Column mapping" SHALL show inside More, under Where values come from,
only when the field's data source is mappable. The existing
`showsColumnMapping` rule decides that. Its absence draws no rule of its own. A column
mapping writes into other fields, so it stands beside the source it reads.

Asked on SHALL list every step whose view references the field, with the
marks those references set as words. "Open the form" on a row SHALL open
the step's form. "Show on the map" SHALL open the Map tab with that step
preselected.

"Only ask this when" stands under the Asked on rows. It is a third
condition-builder site, alongside the path guard and the view-override
sites `studio-condition-builder` already names. It SHALL read the `visible`
overrides of every step view that references the field.

When those views disagree, the row SHALL state that plainly. Each Asked on
row above it reads its own condition. A `visible` override is `boolean` or an
expression. The row edits expressions alone. A referencing view holding
a literal SHALL therefore count as a disagreement, and the row SHALL
name it.

When no step view references the field, the row SHALL stay out. The
section's empty state says that no step asks for it yet.

The row's operand picker SHALL withhold `child.*`. No `visible` override
admits `child`: the runtime resolves the flag with no child in scope.

Updating the condition SHALL write the same override to every
referencing view. The Asked on rows above it SHALL name every step the write
reaches, before it happens. Where a referencing view holds a literal, the
notice SHALL name that step.

An unfinished row SHALL write nothing of its own. A row never finished SHALL
leave each view's `visible` key as it stood. That holds when the views
disagree.

The row SHALL carry a "Clear on <steps>" command in the builder's footer,
beside the Developer view. It SHALL show only while some referencing view
has a `visible` key. Pressing it SHALL drop the `visible` key from every
referencing view. Its label SHALL name every step it clears, so the scope
stands before the press.

Removing the last row of a condition the views hold SHALL clear it too, on
the same terms. Removing a row the author just added, when no view holds a
condition, SHALL change nothing. The field SHALL NOT keep a field-level
condition.

The checkbox "Required on every step that asks for it" SHALL read and
write the `required` override. It reaches every step view that references
the field. The catalog declares no `required` key of its own, so this control
writes the view and never the field. That is the definition contract's own
rule, and this control does not bend it.

When those views disagree, the checkbox's note SHALL state that plainly and
name the differing step. The checkbox SHALL show indeterminate then.
Updating SHALL name the write before it happens, on the same terms the
condition row takes. A technical field SHALL show the checkbox disabled,
since `technical` already forces `required: false` on every step. A field
no step view references SHALL show no checkbox.

A group field's Asked on section SHALL keep its rows and their commands.
It SHALL show neither the checkbox nor "Only ask this when", since a group
has no value.

#### Scenario: A mappable field shows Column mapping in the effect half

- **WHEN** the developer opens the Fields view on a field whose data
  source is mappable
- **THEN** "Column mapping" shows inside More, under Where values come
  from

#### Scenario: An unmappable field shows no Column mapping zone

- **WHEN** the developer opens the Fields view on a field whose data
  source is not mappable
- **THEN** no "Column mapping" heading renders, and its neighbour draws
  no rule below it for a part that isn't there

#### Scenario: Used in lists steps and modes

- **WHEN** a field's ref appears in two step views, one with
  `required` and one with `readonly`
- **THEN** the Asked on rows name both steps, one marked Required and the
  other Read-only

#### Scenario: A condition writes every referencing view

- **WHEN** the developer sets "Only ask this when" on a field that
  two step views reference
- **THEN** both views carry the same `visible` override, and the Asked on
  rows named both steps before the write

#### Scenario: Clearing the condition names its scope

- **WHEN** the developer presses "Clear on <steps>" in "Only ask this when"
  on a field that two step views reference
- **THEN** the command's label named both steps before the press, and
  neither view carries a `visible` key afterwards

#### Scenario: Adding a row to diverging views writes nothing

- **WHEN** one referencing view carries `visible: false` and another carries
  an expression
- **AND** the developer presses "Add row" and leaves it unfinished
- **THEN** both views keep the `visible` value they carried
- **AND** removing that row leaves both views as they were

#### Scenario: The clear command shows only with something to clear

- **WHEN** no referencing view carries a `visible` key
- **THEN** the row shows no "Clear on <steps>" command
- **AND** the command shows once a view carries a `visible` key

#### Scenario: The condition row names diverging views

- **WHEN** one referencing view carries a different `visible`
  override than the others
- **THEN** the condition row says so and names the differing step

#### Scenario: A literal override counts as a disagreement

- **WHEN** one referencing view carries `visible: false` and another
  carries an expression
- **THEN** the condition row says the views disagree and names the step
  holding the literal
- **AND** the write notice names that step too

#### Scenario: The condition row offers no child operand

- **WHEN** the developer opens "Only ask this when" on a field a
  subprocess step's view references
- **THEN** the operand picker offers the catalog and the instance and
  actor context, and it offers no `child.outcome` or `child.data` entry

#### Scenario: An unreferenced field disables the condition row

- **WHEN** the developer opens "Only ask this when" on a field no step
  view references
- **THEN** the row shows disabled and states that no step asks for
  the field yet

#### Scenario: Ask for this writes every referencing view

- **WHEN** the developer checks "Required on every step that asks for it"
  on a field that two step views reference
- **THEN** both views carry `required: true`, and the Asked on rows named
  both steps before the write

#### Scenario: Ask for this names disagreeing views

<!-- antislop: allow negation-habit -->
<!-- Why: copied byte for byte from the live scenario. -->
- **WHEN** one referencing view carries `required: true` and another
  carries no `required` key
- **THEN** the checkbox's note says the views disagree and names the
  differing step

#### Scenario: A technical field disables Ask for this

- **WHEN** the developer selects a field carrying `technical: true`
- **THEN** the requiredness checkbox shows disabled, and the draft's view
  entries keep no `required` key

#### Scenario: A group's card offers neither requiredness nor a condition

- **WHEN** the developer selects a group field that two step views reference
- **THEN** Asked on lists both steps, each with "Open the form" and "Show on
  the map"
- **AND** it shows no requiredness checkbox and no "Only ask this when"
