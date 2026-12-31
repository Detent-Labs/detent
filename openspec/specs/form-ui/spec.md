# form-ui

## Purpose

Shared step-form rendering (`packages/form-ui`), consumed by both
the studio area of `packages/web`'s Player and the end-user app (the app area of `packages/web`) so that what
an author previews is exactly what a participant gets. Owns everything
visible *inside* a step form: field rendering per resolved `BaseFieldType`,
groups/order/required/readonly presentation, per-field validation error
display, the path-submit buttons, and their shared stylesheet. Source-only
workspace package (an `exports` map pointing at `.tsx`, no build step),
depending on `workflow-engine` for `LocalizedText`/field types but on neither
consuming app, so the dependency direction (`app → form-ui → workflow-engine`,
`studio → form-ui`) cannot invert.

## Requirements

### Requirement: form-ui is a source-only workspace package with no build step

`packages/form-ui` SHALL be a Bun workspace package whose `exports` map points
directly at its `.tsx`/`.ts` source files, the same convention the engine
package uses for its own exports — no bundling or compilation step between
editing a source file and a consumer seeing the change. It SHALL NOT depend on
`packages/web`, so the dependency direction (`web → form-ui →
workflow-engine`) cannot be inverted.

`packages/form-ui` SHALL stay its own package. It SHALL NOT move inside
`packages/web`, because both of its consumers, the app area and the studio
area's Player, must keep importing one renderer.

#### Scenario: form-ui has no application dependency

- **WHEN** `packages/form-ui`'s `package.json` dependencies are inspected
- **THEN** `packages/web` does not appear among them

#### Scenario: A source edit is visible without a build step

- **WHEN** a `.tsx` file inside `packages/form-ui` is edited
- **THEN** a consumer importing that module via the workspace `exports` map
  sees the change on its next dev-server reload, with no intermediate build
  command required

### Requirement: Field rendering covers every BaseFieldType

`form-ui`'s field renderer SHALL render a usable input for every
`BaseFieldType`, reading `type`, `format` and `control` together.

A field carrying resolved options renders a picker, whatever its type.
The engine's `getInstanceView` resolves `options` for a static
`FieldDef.options` field and for a `dataSource`-bound field. Both therefore
reach the same picker. That
picker is a `<select>` for a `string` field, and a `<select multiple>` for a
`list` field. A `control` naming a radio group or a checkbox group replaces
it.

A field carrying no options renders by type and format. A `string` takes a
native text input. Under `format: "date"`, `"datetime"` or `"email"` it takes
the matching native input instead. A `number` takes a native number input,
stepping by one under `format: "integer"`. A `boolean` takes a checkbox.
A field of type `file`, or a `Plugin` envelope type, SHALL render as a
free-text input, since no dedicated widget exists.

#### Scenario: Every BaseFieldType renders without error

- **WHEN** `form-ui` renders a step whose view includes at least one field of
  each `BaseFieldType`
- **THEN** every field renders a corresponding input with no rendering error

#### Scenario: Every format reaches its own native input

- **WHEN** `form-ui` renders a step whose view includes one field per `format`
  member
- **THEN** the `date`, `datetime` and `email` fields render the matching native
  input types
- **AND** the `integer` field renders a number input stepping by one

#### Scenario: A dataSource-bound field renders using its resolved options

- **WHEN** a `string` or `list` field declares `field.dataSource` instead of
  `field.options`
- **THEN** the field renders a picker built from the field's resolved
  `options`, identically to a static-`options` field

### Requirement: A declared control picks the input, and an inapplicable one falls back

`form-ui`'s field renderer SHALL read `FieldDef.control` and render the input
that member names:

- `multiline` on a `string` field renders a `<textarea>`.
- `radio` on a field carrying resolved options renders one radio input per
  option, all sharing one name.
- `radio` on a `boolean` field renders a two-input radio pair, one for yes and
  one for no.
- `checkboxes` on a `list` field carrying resolved options renders one checkbox
  per option.

A `control` the field's own shape cannot draw SHALL fall back to that type's
default control. One case reaches this. A `string` field under
`control: "radio"` may carry no resolved options, because a
`dataSource`-bound field resolves its options at runtime. No publish-time check
sees them. The fallback then draws the default input rather than an empty
group.

The yes and no labels of a boolean radio pair SHALL come from `form-ui`'s own
locale record. Its issue-message catalog already resolves its text that way.
The process body SHALL NOT carry them. An author wanting other wording declares
a two-option `string` field instead.

#### Scenario: A multiline string renders a textarea

- **WHEN** the renderer renders a `{type: "string", control: "multiline"}`
  field
- **THEN** it renders a `<textarea>` wired to the field's value and `onChange`

#### Scenario: An options field under radio renders one input per option

- **WHEN** the renderer renders a `string` field with three resolved options
  and `control: "radio"`
- **THEN** it renders three radio inputs sharing one name, each labeled by its
  option's resolved label

#### Scenario: A boolean under radio renders a yes and a no

- **WHEN** the renderer renders a `{type: "boolean", control: "radio"}` field
  at locale `de`
- **THEN** it renders two radio inputs, labeled from `form-ui`'s own German
  entries, and picking one writes `true` or `false`

#### Scenario: A list under checkboxes renders one checkbox per option

- **WHEN** the renderer renders a `{type: "list", control: "checkboxes"}` field
  with three resolved options
- **THEN** it renders three checkboxes, and the value is the array of the
  checked options' values

#### Scenario: A radio control with no options falls back

- **WHEN** the renderer renders a `{type: "string", control: "radio"}` field
  whose resolved options are absent
- **THEN** it renders the plain text input, not an empty radio group

### Requirement: A grouped control carries its label as a legend

A radio group and a checkbox group SHALL render inside a `<fieldset>` whose
`<legend>` carries the field's resolved label. Neither group has one control to
label, so a single `<label>` would name one input and leave the rest unnamed.

The `<fieldset>` SHALL carry the `aria-describedby` that points at the field's
issue list. Each input inside it SHALL carry its own `<label>` naming that
option. The `<fieldset>` SHALL also carry `aria-required` and `aria-invalid`.
It is the element the group's own state describes.

#### Scenario: A radio group carries its field label as the group name

- **WHEN** a screen-reader user moves into a radio group the view marks
  required
- **THEN** the field's label names the group, and the group reads as required
- **AND** each input's own option label names that input

#### Scenario: A checkbox group with issues carries the invalid state

- **WHEN** a checkbox group has attached issues
- **THEN** the group reads as invalid, and its description names them

### Requirement: Select and multiselect share one option-list rendering

The field renderer's single-pick and multi-pick option branches SHALL build
their `<option>` elements from `field.options` through one shared expression.
Two independently-maintained copies of the same map SHALL NOT exist. Every
option's key, value, and label text SHALL match the pre-extraction editor-only
behavior.

#### Scenario: A select field renders its resolved options

- **WHEN** the renderer renders a `string` field with `field.options` set
  (statically or via a resolved `dataSource`)
- **THEN** the rendered `<select>` holds a leading blank option, plus one
  `<option>` per entry in `field.options`
- **AND** each one keys and values by `o.value`, and labels by
  `firstLocalizedText(o.label) || o.value`

#### Scenario: A multiselect field renders its resolved options

- **WHEN** the renderer renders a `list` field with `field.options` set
- **THEN** the rendered `<select multiple>` holds one `<option>` per entry in
  `field.options`, and no leading blank option
- **AND** each one keys and values by `o.value`, and labels by
  `firstLocalizedText(o.label) || o.value`

### Requirement: Free-text-fallback types share the plain text-input branch

One shared text-input branch SHALL render three cases. They are a `file`
field, a plugin envelope, and a plain `string` field declaring no `format` and
no `control`. Two independently-maintained copies of the same
`<input type="text">` SHALL NOT exist.

#### Scenario: A reference, file, or plugin-typed field renders as free text

- **WHEN** the renderer renders a field of type `file` or a `Plugin` envelope
- **THEN** it renders a plain `<input type="text">` wired to the field's
  value and `onChange`

#### Scenario: A plain string field renders the same way

- **WHEN** the renderer renders a field of type `string` declaring no `format`
  and no `control`
- **THEN** it renders the same `<input type="text">` shape as a
  free-text-fallback field, through the same code path

### Requirement: Groups nest their member fields; required and readonly are honored

A `group` field SHALL render as a container housing the fields that carry its
key in `ResolvedViewField.group`. Fields render in the order the resolved
view array carries them (declaration order) — neither `FieldDef` nor
`ResolvedViewField` carries an `order` property, so there is no per-field
sort key to render by; a step's authored field order is what determines
render order. A resolved view field with `required` set SHALL display a
visible required marker with no client-side submission enforcement
(requiredness is validated server-side). A resolved view field with
`readonly` set SHALL render its input in a disabled state.

The container houses view entries, not field entries alone. A note entry
naming the group's key renders inside it, on the same rule. It sits at the
same position the array gives it. The two sentences about `required` and
`readonly` reach field entries alone, because a note declares neither.

#### Scenario: A group field nests its member fields

- **WHEN** a step view includes a `group` field and other fields whose
  `ResolvedViewField.group` names that group's key
- **THEN** the member fields render nested within the group's container, not
  flattened alongside it

#### Scenario: A required field displays a marker with no client-side gate

- **WHEN** a resolved view field has `required` set
- **THEN** a visible marker renders on that field, and submission is not
  blocked client-side on that field being empty

#### Scenario: A readonly field's input is disabled

- **WHEN** a resolved view field has `readonly` set
- **THEN** its input renders in a disabled state

#### Scenario: A note carrying the group's key nests beside the member fields

- **WHEN** a step view includes a `group` field, a field entry and a note
  entry
- **AND** both entries name that group's key
- **THEN** both render nested within the group's container, in the order the
  resolved view array carries them

### Requirement: Per-field validation errors attach to their matching input

`form-ui`'s `FieldForm` SHALL accept a pre-partitioned `issuesByField` map
(fieldId -> issues) as a prop and attach each entry to the input for the
field it names, rendering an inline message beside that input. `form-ui`
itself has no visibility into a `SubmissionValidationError`'s raw `issues`
array and so cannot detect or surface an issue whose `fieldId` matches no
currently rendered field — that partitioning, including surfacing an
unmatched issue (e.g. in a form-level summary), is each consumer's own
responsibility.

An issue SHALL render as a **localized message**, not as its raw `kind`
discriminator. `form-ui` already takes `locale` as a prop and holds no locale
state, so the message catalog keyed by `issue.kind` lives in `form-ui` — one
message per failure for every consumer, rather than a different one per app.
A `kind` with no catalog entry SHALL fall back to rendering the raw kind, so
that forgetting an entry degrades to today's behavior rather than failing.

The issue list SHALL be a **sibling** of the field's `<label>`, not a child of
it, and SHALL carry an `id` that the control references through
`aria-describedby`. A `<ul>` inside a `<label>` is invalid markup — `label`
permits phrasing content only — and it folds the error text into the control's
accessible name, so a screen reader announces label and error together as the
control's name every time it is focused.

#### Scenario: A validation issue displays beside its field

- **WHEN** a consumer passes an `issuesByField` map with an entry for a field
  currently rendered in the form
- **THEN** that entry renders attached to that field's input

#### Scenario: An issue reads as a sentence, not an enum

- **WHEN** an issue of kind `missing-required` or `option-not-in-list` is
  rendered
- **THEN** the user sees a localized message in the form's locale, not the
  discriminator text

#### Scenario: An unknown issue kind still renders

- **WHEN** an issue's `kind` has no entry in the catalog
- **THEN** the raw kind is rendered rather than an empty message or a crash

#### Scenario: The error text is not part of the control's name

- **WHEN** a field with issues receives focus
- **THEN** its accessible name is its label, and the issues are announced as
  its description via `aria-describedby`

### Requirement: Required and invalid state are conveyed programmatically, not only visually

Every control `form-ui` renders SHALL carry `aria-required` when the resolved
view marks the field required, and `aria-invalid` when issues are attached to
it, on **every** rendering branch — every type, format and control branch and
the group members alike. The visual required marker (`*` with a `title`) SHALL
remain, but SHALL NOT be the only signal.

The native `required` attribute MAY be set where it does not introduce
browser-native submission blocking; the engine is the validator, and a native
block would prevent the submission the server is meant to judge. When in
doubt, `aria-required` alone is correct.

`form-ui` is deliberately the one renderer shared by the app area and the
studio area's Player, so this reaches every participant-facing form at once.

#### Scenario: A required field announces that it is required

- **WHEN** a screen-reader user focuses a field the current step's view marks
  required
- **THEN** it is announced as required

#### Scenario: An invalid field announces that it is invalid

- **WHEN** a field has attached issues
- **THEN** it is announced as invalid, and its description names them

#### Scenario: Every branch is covered

- **WHEN** any of the rendered field types — including a group's members, the
  three control branches and the free-text fallback branch — is required or
  invalid
- **THEN** the same attributes are present; no branch is exempt

#### Scenario: Native validation does not pre-empt the server

- **WHEN** a form with a required-but-empty field is submitted
- **THEN** the submission still reaches the engine, which is what decides
  whether it is valid

### Requirement: Path-submit buttons render from availablePaths

`form-ui` SHALL render one submit action per entry in the view's
`availablePaths`, and submitting SHALL send only the current step's visible,
non-readonly fields keyed by `field.id`. A view with no `availablePaths` (a
wait-state with no currently-matching manual path) SHALL render the form
read-only with no submit action.

#### Scenario: Available paths render as submit actions

- **WHEN** an instance's current step view includes one or more
  `availablePaths`
- **THEN** one submit action renders per available path

#### Scenario: No available paths renders no submit action

- **WHEN** an instance's current step view has no `availablePaths`
- **THEN** the form renders read-only with no submit action

#### Scenario: Readonly fields are excluded from a submission

- **WHEN** a path is submitted from a step whose view includes a `readonly`
  field
- **THEN** the submitted data does not include that field's id

### Requirement: form-ui takes locale as a prop and holds no locale state

`form-ui`'s components SHALL accept `locale` as a prop and SHALL hold no
locale state of their own. Resolving which locale is active is entirely
the calling application's responsibility. The editor's Player passes `en`.
The end-user app passes its active locale.

`FieldForm` and `FieldInput` SHALL resolve every `LocalizedText` value
through this single `locale` prop alone. Neither component SHALL accept a
separate base-locale prop. A consumer that wants a fallback locale
resolves it before it calls `form-ui`.

<!-- antislop: allow passive-voice --><!-- Title matches the existing form-ui spec word for word, so archive keeps one cross-reference. -->
#### Scenario: A consumer's locale choice is respected

- **WHEN** a consuming application renders `form-ui` with a given `locale`
  prop
- **THEN** `LocalizedText` values resolve against that locale, with no
  locale value read from any state internal to `form-ui`

#### Scenario: form-ui exposes no separate base-locale prop

- **WHEN** a consumer renders `FieldForm` or `FieldInput`
- **THEN** the component's prop type offers no `baseLocale` prop
- **AND** `locale` is the only locale value the component accepts

### Requirement: Fields render across the view's declared column count, honoring each field's span

`FieldForm` SHALL accept `columns` (`1 | 2`, default `1`) as a prop.
It lays out its root fields in a CSS grid of that width. Each root
field's `ResolvedViewField.span` (`1 | 2`, default `1`) SHALL set how
many of those columns that field occupies.

A field never exceeds its grid. `FieldForm` SHALL clamp an effective
span to `min(span, columns)`. A `span: 2` field on a one-column grid
still renders full width, rather than overflowing.

A group field's own member fields SHALL render in a grid of the same
width as the form's `columns`. A group inside a one-column form
therefore stacks its members, exactly as
`packages/form-ui/src/FieldForm.tsx` renders a group today. A group
inside a two-column form lays its members out in two columns.

A group SHALL NOT declare a column count of its own. Inheriting the
form's count keeps every already-published form rendering as it does
today. It also adds no second configurable column count.

A group's own container SHALL occupy the form's full `columns`. A
`span` declared on a group SHALL have no effect. A group is a
container, not a leaf. It holds a grid at the form's count, and two
tracks need the room two tracks take. A group at width `1` on a
two-column form would draw those two tracks inside half a track. No
requirement here asks for that.

This is the one place `span` does not read as `min(span, columns)`.
The alternative default is `1` for a group like any other field. That
would make the member-count rule above wrong, unless the author also
set `span: 2` on every group. A default that needs a second `span` to
be correct is the wrong default.

On a one-column form the form's full width IS one column. A group
there renders exactly as it does today. The form editor SHALL NOT
offer a span control on a group's card: nothing reads the value.

`FieldForm`'s existing declaration-order rule stays the render order
within the grid. A field with no `span` and no group still renders
left to right, then wraps down. It renders exactly where the array
places it.

Below a width threshold the grid SHALL collapse to one column, whatever
`columns` declares. The threshold is the form's own comfortable measure,
not a device width. It SHALL therefore come from the grid's own
available width rather than the viewport's.

The threshold lives in `form-ui`'s own stylesheet. That is what makes it
one rule both consumers get at the same point. The `studio-player`
capability's reflow requirement rests on that shared point. A collapse
changes no field's stored `span`, and widening the container restores
the declared layout.

#### Scenario: A one-column grid is the default

- **WHEN** a consumer renders `FieldForm` with no `columns` prop
- **THEN** every root field renders in a single column, matching
  today's rendering exactly

#### Scenario: A two-column grid places fields left to right, then down

- **WHEN** a consumer renders `FieldForm` with `columns: 2` and four
  root fields, each with `span: 1`
- **THEN** the first two fields render side by side. The next two
  render side by side beneath them, in the view array's own order

#### Scenario: A spanning field takes the full grid width

- **WHEN** a root field's resolved `span` is `2` and `columns` is `2`
- **THEN** that field renders across both columns, and the field after
  it starts a new row

#### Scenario: An over-wide span clamps to the grid

- **WHEN** a root field's resolved `span` is `2` but `columns` is `1`
- **THEN** that field renders at width `1`, the same as any other
  field on that grid

#### Scenario: A group in a one-column form renders as it does today

- **WHEN** a group field renders inside a `columns: 1` grid
- **THEN** the group's own member fields stack in one column, matching
  the rendering before this change

#### Scenario: A group inherits a two-column form's width

- **WHEN** a group field renders inside a `columns: 2` grid
- **THEN** the group's own container spans both columns, and its member
  fields lay out in two columns inside it

#### Scenario: A span declared on a group is not read

- **WHEN** a group field carries `span: 1` and renders inside a
  `columns: 2` grid
- **THEN** its container still spans both columns, exactly as it does
  for a group carrying no `span` at all

#### Scenario: A narrow container collapses a two-column grid

- **WHEN** a `columns: 2` form renders in a container below the
  threshold
- **THEN** every root field renders in one column, and no field's
  stored `span` changes

### Requirement: A select option shows the attributes its row carries

The renderer SHALL append an option's attribute values to the text of that
option. It SHALL do so for a single-pick field and for a multi-pick field
alike. It SHALL render them in the order the `attributes` map holds. That is
the order the operator declared.

One visible separator SHALL stand between the label and the attributes, and
between each attribute and the next.

It SHALL render a number through the locale's own number formatter. It SHALL
render a boolean as its literal value, and a string unchanged.

A boolean needs no wording of its own. An `<option>` carries one text run. No
catalog lookup and no face change reaches inside it.

An option with no attributes SHALL render exactly as it does today. The
renderer SHALL therefore need no flag and no branch on the field.

The composed text is the option's accessible name. A native `<option>` carries
text alone. A screen reader therefore reads the row as one line, and the
keyboard behavior stays what the platform gives.

A radio input's own `<label>` and a checkbox input's own `<label>` SHALL carry
the same composed text. The same rule reaches them, so an author sees one
option wording across all three renderings.

#### Scenario: An option shows its attributes
- **WHEN** a single-pick field's option carries a label and two attributes
- **THEN** the option reads as the label, a separator, and both attribute
  values in declared order

#### Scenario: A radio label shows the same composed text
- **WHEN** that same field declares `control: "radio"`
- **THEN** each radio input's label reads the same composed text the
  `<option>` would have read

#### Scenario: An option with no attributes reads as before
- **WHEN** an option carries no `attributes` key
- **THEN** the option reads as its label alone

#### Scenario: An unfilled attribute leaves no gap
- **WHEN** an option carries one attribute and its list declares two columns
- **THEN** the option reads as the label and that one value, with no empty
  segment

#### Scenario: A number prints through the locale formatter
- **WHEN** an option carries a number attribute and the locale is German
- **THEN** the value prints in that locale's own number format

#### Scenario: A boolean prints as its literal value
- **WHEN** an option carries a boolean attribute
- **THEN** the value prints as `true` or `false`, in every locale

### Requirement: A note renders as static text at its place in the view

`form-ui` SHALL render a resolved note entry as a paragraph of text, at the
position the resolved view array gives it. It SHALL resolve the note's text
through the same locale rule it applies to a field's label. The fallback is the
body's base locale.

A note SHALL render no form control, no label element and no required marker.
It is static text a participant reads, so it takes no tab stop of its own and
needs none.

A note SHALL honor `group` and `span` the way a field entry does. A note naming
a group's key renders inside that group's container. Its `span` sets how many
of the form's columns it occupies.

A note's `span` obeys the grid rules already stated. Those rules are
"Fields render across the view's declared column count, honoring each
field's span". That requirement's every clause reads over a view entry, a
note included. It covers the grid, the `min(span, columns)` clamp, and a
group's own full-width container. It needs no change of its own. A note's
`span` behaves the way a leaf field's `span` behaves.

#### Scenario: A note renders between the fields around it

- **WHEN** the resolved view carries a field entry, a note, and a second field
  entry in that order
- **THEN** the rendered form shows the note's text between the two inputs

#### Scenario: A note inside a group renders in that group's container

- **WHEN** a resolved note entry's `group` names a group field's key
- **THEN** its text renders nested within that group's container, not beside it

#### Scenario: A note renders no control and takes no tab stop

- **WHEN** a resolved view carries a note
- **THEN** the rendered note carries no input, no label element and no
  required marker
- **AND** keyboard focus moves from the field before it to the field after it

### Requirement: A submission carries no note

The value map `form-ui` builds for a submission SHALL hold keys for editable
field entries alone. A note SHALL contribute no key, wherever it sits in the
view.

This closes the defect the note exists to remove. An author who fakes a note
with a read-only string field puts a key into `data` that never held a value.

#### Scenario: Submitting a form holding a note sends the field values alone

- **WHEN** a participant submits a path from a step whose view holds two
  editable field entries and one note
- **THEN** the request body carries exactly those two field keys

### Requirement: form-ui exports the design token module

`packages/form-ui` SHALL export a token module beside its renderer. The
module SHALL declare every design token the two web packages share, as typed
variable groups. Each value SHALL alias the matching custom property in the
shell's `tokens.css`. The module SHALL follow the compiler's token-file
naming rule. A consumer's build can then resolve it across the workspace
link.

The package SHALL declare the style runtime as a peer dependency. It SHALL
stay source-only. The consumer's build compiles its styles and its
token module through the workspace link. The package needs no build step of
its own.

#### Scenario: A consumer resolves the token module

- **WHEN** `packages/web` imports the accent token from form-ui
- **THEN** the production build compiles the reference and the rendered
  element carries the accent color `tokens.css` declares

#### Scenario: form-ui still has no build step

- **WHEN** a contributor edits the token module
- **THEN** the consumer's next dev-server reload shows the change with no
  intermediate build command

#### Scenario: form-ui still depends on nothing in web

- **WHEN** a contributor opens `packages/form-ui`'s `package.json`
- **THEN** `packages/web` does not appear among its dependencies or peers

### Requirement: form-ui's field renderer and path buttons compile from StyleX

`packages/form-ui`'s field renderer (`FieldForm`, `FieldInput`, `NoteText`)
and `PathButtons` SHALL declare their styles as typed StyleX style
objects. Both read `packages/form-ui/src/tokens.stylex.ts`.
`packages/form-ui` SHALL ship no hand-written stylesheet. The studio
area's Player and the app area's Task screen are the two consumers of
these components. Both SHALL therefore render identically styled forms
with no stylesheet import of their own.

Two facts have a fixed, small set of outcomes. One is how many grid
columns a form or a group draws. The other is how wide a field spans.
Application code SHALL choose among named StyleX styles for each.

A stylesheet SHALL never read a DOM attribute to decide. `FieldForm` MAY
still render a `data-*` attribute carrying that same value, as a plain
rendering fact. A test or a future consumer can read it. No stylesheet,
compiled or hand-written, SHALL select on it.

#### Scenario: The renderer ships no CSS file

- **WHEN** a contributor inspects `packages/form-ui`'s `package.json`
  exports
- **THEN** no `./form-ui.css` (or other stylesheet) export exists

#### Scenario: Both consumers render identically without importing a stylesheet

- **WHEN** the studio area's Player and the app area's Task screen each
  render the same step's form
- **THEN** `form-ui`'s own compiled styles alone style both
- **AND** neither imports a `form-ui`-provided stylesheet

#### Scenario: A column or span choice compiles from a style, not a selector

- **WHEN** `FieldForm` renders at `columns: 2`
- **THEN** the two-column layout comes from a StyleX style the component
  selected in code
- **AND** no compiled or hand-written rule in the bundle selects on a
  `data-columns` or `data-span` attribute

### Requirement: Path-submit buttons keep their own wrapper layout

`PathButtons` SHALL draw its wrapper with the layout `form-ui` declares for
it. It SHALL take no prop that changes that layout.

Its button element SHALL keep a plain, literal class name for the shared
control style. `form-ui` SHALL NOT declare a compiled style for that class.

#### Scenario: The wrapper uses the form-ui layout

- **WHEN** a caller renders `PathButtons`
- **THEN** the wrapper carries the compiled layout `form-ui` declares, and
  no other style

#### Scenario: The button's control class stays literal

- **WHEN** `PathButtons` renders a submit button
- **THEN** the button element carries the literal `btn btn-primary` class

### Requirement: A standalone boolean checkbox renders at its intrinsic size, flush left

A `boolean` field with no `control: "radio"` SHALL render its checkbox at
its intrinsic, unstretched size. The checkbox's left edge SHALL align with
its field label's left edge. This holds regardless of the row's available
width.

#### Scenario: A boolean field's checkbox aligns with its label in a narrow row

- **WHEN** a `boolean` field with no `control` renders in a one-column form
- **THEN** the checkbox's left edge aligns with its label's left edge

#### Scenario: A boolean field's checkbox does not drift right in a wide row

- **WHEN** a `boolean` field with no `control` renders in a row wide enough
  to stretch a same-position text input
- **THEN** the checkbox still renders at its intrinsic size
- **AND** its left edge still aligns with its label's left edge, unaffected
  by the row's width

#### Scenario: A grouped boolean or list checkbox keeps its current rendering

- **WHEN** a `boolean` field under `control: "radio"`, or a `list` field
  under `control: "checkboxes"`, renders its option inputs
- **THEN** each option's checkbox or radio input renders immediately before
  its own option text, unchanged from today

### Requirement: A view declaring tabs renders as a tab strip over one panel

`FieldForm` SHALL accept three props. The `tabs` prop is an ordered list.
Each member carries a `key` and a `LocalizedText` `label`. The `activeTab`
prop names the key the consumer wants open.

The `onTabChange` prop takes a key when the participant opens a tab. An
absent or empty `tabs` SHALL render the form exactly as it renders today,
with no strip and no panel.

`FieldForm` SHALL hold no tab state. It already holds no value state and no
locale state, and the open tab joins that rule rather than breaking it. The
package uses no React hook, and this requirement adds none.

`FieldForm` SHALL derive the open tab on every render and store nothing. It
takes `activeTab` when the strip draws that tab, and the first drawn tab
otherwise. That derivation covers a hidden `activeTab`, with no effect and no
state.

Given a non-empty list, `FieldForm` SHALL draw a `role="tablist"` above the
grid, one `role="tab"` per drawn tab, in the list's own order. It SHALL draw
one `role="tabpanel"` at a time, for the open tab alone. The panel SHALL hold
the root entries whose `tab` names that tab, in view-array order. It lays them
out in the same `columns` grid the form already declares.

An entry carrying a `group` SHALL keep rendering inside its group. The
group's own entry is what places it under a tab. A group therefore draws
whole, on one tab, never split.

Each `role="tab"` SHALL carry `aria-selected`, and the drawn panel SHALL
carry `aria-labelledby` naming its own tab. The OPEN tab alone SHALL carry
`aria-controls`. Only one panel is in the DOM, so `aria-controls` on a closed
tab would name an element that is not there.

The strip SHALL follow the plain-button pattern. Each tab is its own stop in
the tab order, and `Enter` or `Space` activates the focused one. The
`spa-accessibility` capability reserves the roving-tabindex variant for a
many-tab row that scrolls sideways. Every other tab set keeps the
plain-button pattern, and a form's strip is one of those.

Arrow keys, `Home` and `End` SHALL move focus between tabs without opening
one. They are a convenience over the plain-button pattern, not the
roving-tabindex variant: every tab stays tabbable.

`form-ui` SHALL export the pure function that answers which tab index a key
moves focus to. The studio's own authoring strip answers the same four keys,
and one implementation SHALL serve both. A copy in the other package needs a
test comparing two function bodies. Such a test reds one package's suite for
a reformat in the other.

The strip SHALL compile from StyleX and read `form-ui/tokens.stylex`, the way
every other part of this package's rendering does.

Tabs SHALL change no submitted value. `editableFieldIds` and
`filterToEditable` SHALL ignore `tab`, so a value typed on one tab submits
whichever tab is open at the time.

`form-ui` SHALL export `resolveTabsLocale(tabs, locale, baseLocale)`. It is
the sibling of the `resolveFieldsLocale` its consumers already call. A tab
label sits outside `fields`, so it reaches no existing resolver. One call
then applies the same base-locale fallback.

#### Scenario: A form with no tabs renders as it does today

- **WHEN** a consumer renders `FieldForm` with no `tabs` prop
- **THEN** every root entry renders in one grid, with no tablist in the
  output

#### Scenario: A tabbed form draws one panel at a time

- **WHEN** a consumer renders `FieldForm` with two tabs, entries naming both,
  and `activeTab` naming the first
- **THEN** the first tab reports `aria-selected="true"`, its own entries
  render, and the output holds none of the second tab's entries

#### Scenario: Opening a tab calls back rather than switching

- **WHEN** the participant activates the second tab
- **THEN** `FieldForm` calls `onTabChange` with that tab's key, and the panel
  swaps once the consumer passes the new `activeTab` back in

#### Scenario: An `activeTab` naming an undrawn tab falls back

- **WHEN** `activeTab` names a tab the strip does not draw
- **THEN** the first drawn tab renders open, and `FieldForm` stores nothing

#### Scenario: Every tab is its own tab stop

- **WHEN** a keyboard user tabs through the strip
- **THEN** focus lands on each tab in turn, and no tab carries
  `tabindex="-1"`

#### Scenario: A closed tab names no panel

- **WHEN** the strip draws three tabs and one is open
- **THEN** the open tab carries `aria-controls` naming the drawn panel, and
  the two closed tabs carry none

#### Scenario: Arrow keys move focus without opening a tab

- **WHEN** focus sits on the first tab and the participant presses
  `ArrowRight`
- **THEN** focus moves to the second tab, and the first tab stays selected
  until `Enter` or `Space`

#### Scenario: A group draws whole inside its tab

- **WHEN** a group entry names the second tab, and three entries name that
  group
- **THEN** all three render inside the group's fieldset on the second tab,
  and none of them appears on the first

#### Scenario: A value typed on one tab survives a tab switch

- **WHEN** the participant types into a field on the first tab, opens the
  second, and returns
- **THEN** the field still shows the typed value, because the consumer holds
  it

### Requirement: A tab with nothing to draw hides itself

`FieldForm` SHALL draw no `role="tab"` for a tab holding no resolved entry.
A tab whose entries all resolved invisible arrives as a tab no entry names.
So does a tab the author left empty.

This is what gives an author a conditional tab. Every entry already carries
`visible`, so a tab hides when its own contents hide. The tab itself needs no separate
`visible`, and nothing reads one.

When no tab holds a drawn entry, `FieldForm` SHALL draw no tablist at all.
The form then renders its remaining output, path buttons included, with no
empty strip above it.

`form-ui` SHALL export `drawnTabs(entries, tabs)`. That pure function
answers which tabs the strip draws. `FieldForm` reads it. A consumer reads it
to keep its own `activeTab` on a tab that still exists.

#### Scenario: An empty tab draws no tab button

- **WHEN** a view declares three tabs and no entry names the third
- **THEN** the tablist holds two tabs, and the third's label is absent from
  the output

#### Scenario: A tab whose entries all hide disappears

- **WHEN** every entry naming the second tab resolves invisible
- **THEN** the tablist holds the other tabs alone

#### Scenario: Hiding the open tab moves the participant to the first drawn one

- **WHEN** `activeTab` names the second tab and a value change hides every
  entry on it
- **THEN** the first drawn tab renders open, and its entries render

#### Scenario: `drawnTabs` answers the same list the strip draws

- **WHEN** a caller passes the resolved entries and the view's tabs to
  `drawnTabs`
- **THEN** it answers the tabs the strip draws, in the strip's own order

#### Scenario: A form whose every tab is empty draws no strip

- **WHEN** a view declares two tabs and every entry naming either resolves
  invisible
- **THEN** no tablist renders, and the path buttons render as they always do

### Requirement: A helper names the first tab holding an issue, and each tab marks its own

`form-ui` SHALL export `firstTabWithIssue(entries, tabs, issuesByField)`. It
answers the first drawn tab, in the strip's own order, holding an entry that
carries an issue. It answers `undefined` when no drawn tab holds one.

A consumer SHALL call it after a submission fails and set its own `activeTab`
to the answer. A required field on an unopened tab otherwise blocks the
submission with nothing on screen to explain it.

The switch belongs to the consumer. `FieldForm` has no tab state, so it can
start no switch of its own. The helper keeps the rule in one place, and its
three call sites share one behavior.

Each drawn tab holding an entry that carries an issue SHALL report that
programmatically. Color alone SHALL NOT carry it. The tab SHALL carry text
naming how many issues its entries hold, reachable by a screen reader.

Each issue SHALL keep attaching to its own field's input, exactly as the
existing per-field requirement states. Tabs add where the form looks, never
how an issue attaches.

#### Scenario: The helper names the offending tab

- **WHEN** `issuesByField` carries an issue for a field on the second tab
- **THEN** `firstTabWithIssue` answers that tab's key

#### Scenario: Two tabs holding issues answer the earlier one

- **WHEN** `issuesByField` carries issues for a field on the second tab and a
  field on the third
- **THEN** `firstTabWithIssue` answers the second tab's key, and both tabs
  report their issue counts

#### Scenario: A clean map names no tab

- **WHEN** `issuesByField` is empty
- **THEN** `firstTabWithIssue` answers `undefined`, and the consumer leaves
  its `activeTab` alone

#### Scenario: A tab's issue count is available to a screen reader

- **WHEN** one tab's entries hold two issues
- **THEN** that tab carries text naming two issues, beyond any color or
  border it draws

#### Scenario: A tab's issue count survives a re-render

- **WHEN** the consumer re-renders with the same `issuesByField`
- **THEN** each tab reports the same issue count, and `activeTab` decides
  which panel draws

### Requirement: A cleared control reports null

`FieldForm` SHALL call `onChange` with `null` when a participant clears a control that holds one scalar value.
That covers a `number` input, a text input of any format, a multiline input and a single select's empty option.
It SHALL NOT report `undefined` or `""` for a cleared control.
A `boolean`, a `list` and a radio group keep their own values.
An unchecked box is `false`, and a `list` with nothing picked is `[]`.

#### Scenario: Clearing a number reports null

- **WHEN** a participant empties a `number` input that held 120
- **THEN** `onChange` receives `null` for that field

#### Scenario: Clearing a date reports null

- **WHEN** a participant clears a `date` input
- **THEN** `onChange` receives `null`, not `""`

#### Scenario: Choosing the empty option reports null

- **WHEN** a participant picks the empty option of a single select
- **THEN** `onChange` receives `null`

#### Scenario: A null value renders as an empty control

- **WHEN** `values` has `null` for a text, number or select field
- **THEN** the control renders empty

### Requirement: The submit filter keeps a null value

`filterToEditable` SHALL keep a `null` value in its result.
A submission and a saved form draft then carry it.
The engine reads `null` as a cleared field.

#### Scenario: A cleared value survives the submit filter

- **WHEN** the form values have `null` for an editable field
- **THEN** `filterToEditable` returns the key with `null`

### Requirement: A readonly switch makes the whole form read-only

`FieldForm` SHALL accept a `readonly` prop.
When it is true, every control renders in the disabled state that a `readonly` view field already uses, group members included.
The tab strip stays operable, because a tab is navigation and has no value.

#### Scenario: The prop disables every control

- **WHEN** `FieldForm` renders with `readonly` true and one editable field of each type
- **THEN** every control renders disabled

#### Scenario: The tab strip stays operable

- **WHEN** a tabbed form renders with `readonly` true
- **THEN** the tab buttons stay enabled

### Requirement: A helper tells a consumer when the form is read-only

`form-ui` SHALL export `formIsReadonly(view)`.
It answers true when the view has no available path, or when its `status` is not `running`.
It answers false otherwise.
A consumer passes the answer to `FieldForm` as `readonly`.

#### Scenario: A view with no path is read-only

- **WHEN** `formIsReadonly` receives a running view whose `availablePaths` is empty
- **THEN** it answers true

#### Scenario: A finished case is read-only

- **WHEN** `formIsReadonly` receives a view whose `status` is `completed`, `cancelled` or `faulted`
- **THEN** it answers true

#### Scenario: A running view with a path is editable

- **WHEN** `formIsReadonly` receives a running view with one available path
- **THEN** it answers false

### Requirement: A zoned datetime value uses the local input format

A `datetime` field's input takes the `YYYY-MM-DDTHH:mm` form that `<input type="datetime-local">` reads.
When the stored value carries a zone (`Z` or a `±HH:MM` offset), `FieldForm` SHALL convert it to the browser's local time.
It SHALL NOT rewrite the stored value until the participant edits the field.
A value that the conversion cannot parse stays as it is.

#### Scenario: A UTC value appears as local time

- **WHEN** a `datetime` field holds `2026-10-10T12:30:00Z` and the browser zone is UTC+02:00
- **THEN** the input has the value `2026-10-10T14:30`

#### Scenario: A zoneless value stays unchanged

- **WHEN** a `datetime` field holds `2026-10-10T14:30`
- **THEN** the input has the value `2026-10-10T14:30`

#### Scenario: An untouched zoned value submits unchanged

- **WHEN** a participant submits a form without an edit to a zoned `datetime` field
- **THEN** the submission carries the stored zoned value

### Requirement: A tab announcement inserts the tab label as plain text

`tabSwitchAnnouncement` SHALL insert the tab label and the field count into the caller's sentence as plain text.
A label that holds `$&`, `$$` or `{count}` SHALL appear in the sentence as written.
One pass replaces both placeholders, so no inserted value gets searched again.

#### Scenario: A label with a replacement pattern

- **WHEN** the tab label is `Kosten $&` and the sentence reads `Opened the {tab} tab. {count} fields still need an entry.`
- **THEN** the announcement reads `Opened the Kosten $& tab. 2 fields still need an entry.`

#### Scenario: A label that holds a placeholder

- **WHEN** the tab label is `{count}` and the field count is 2
- **THEN** the announcement shows the label as `{count}` and the count as `2`

### Requirement: form-ui declares the React major the product ships

`packages/form-ui` SHALL declare `react` and `react-dom` peers at `^19`, the major that `packages/web` depends on.
The form-ui tests SHALL run with that major.

#### Scenario: The peer range matches the consumer

- **WHEN** a reader compares the manifests of `packages/form-ui` and `packages/web`
- **THEN** both declare `react` and `react-dom` at `^19`

#### Scenario: The tests load React 19

- **WHEN** a form-ui test imports `react`
- **THEN** the resolved version has major 19

### Requirement: Tab issue stamps read semantic color roles

`FieldForm`'s `tabIssueStamp` style SHALL read `colors.refusal` for its
background and `colors.surface` for its foreground text. It SHALL read no
primitive color token such as `colors.refusal700` or `colors.paper50`. Light
and dark colors SHALL follow the semantic roles from `tokens.css`.

#### Scenario: Tab issue stamp uses refusal and surface roles

- **WHEN** `FieldForm` renders a tab carrying validation issues
- **THEN** `tabIssueStamp` declares `backgroundColor: colors.refusal`
- **AND** `tabIssueStamp` declares `color: colors.surface`

#### Scenario: Tab issue stamp adapts to light and dark schemes

- **WHEN** the browser switches between light and dark color schemes
- **THEN** `tabIssueStamp` follows `--color-refusal` and `--color-surface`
  from `tokens.css`
