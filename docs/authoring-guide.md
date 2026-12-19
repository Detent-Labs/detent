# Process authoring guide

This guide is for the person who builds a process. It explains the vocabulary
Detent uses, and the order in which to assemble a process from it.

Every example comes from `examples/expense-approval.json`, a process that
lives in this repository and that the test suite covers.

## Orientation

Detent runs business processes that involve forms and approvals. A process
is a finite state machine. Steps are the states, and Paths are the transitions
between them. This is not a BPMN token flow, and there is no token.

Exactly one Step is active per running process. That single rule explains most
of what follows.

The browser application has four areas. You build processes in one of them and
watch the result in the other three.

| Area | Role you need | Who works here | What happens here |
|---|---|---|---|
| Tasks | none, a login is enough | participant | complete tasks, start a process |
| Studio | `system:author`, `system:developer` or `system:templates` | **author** | build, test and publish processes |
| Operations | `system:admin` or `system:datalists` | operator | instances, outbox, timers, users, migrations, data lists |
| Reports | `system:reports` | process owner | cycle time, bottlenecks, SLA |

Entry to an area is the weaker gate. Any one role in the cell opens the door.
Each screen inside keeps its own check. The Templates screen wants
`system:templates`, and the data list screens want `system:datalists`.

After you log in, Detent sends you to the first role-gated area you may
enter. An actor with no reserved role lands in Tasks.

The three areas outside Studio matter to you, because your published process
shows up in all of them. A Step that needs a person becomes a task in Tasks. A
running process becomes a row in Operations. An operator reads its history
there, along with its pending timers and its queued actions. Its duration
becomes a number in Reports.

## Vocabulary

Thirteen terms, in an order that lets you read them top to bottom. No term needs
a term below it.

### Process

One process definition. It has a `key` for people, a `label` for screens, and
a `baseLocale` that every piece of display text must carry.

The example has key `expense_approval`, label `Expense Approval`, and
`baseLocale` `en`.

A process may declare `cancellable: false` to prevent participant-initiated
cancellation of running instances. Where absent, the default is `true`. This
blocks only participants. An actor holding `system:cancel-any`, or a `cancel`
grant over the process, can still cancel.

Publishing adds a hidden final step that receives cancellations, so write the
body without one. A body that carries such a step other than the exact one
publish adds fails publish. An edited JSON copy of a published body, such as a
promotion file, can trip this.

### Version

You publish a process, and that publication is a version. A published version
never changes again. Its hash covers the process body, so republishing an
identical body does nothing at all.

A running process pins the process id, the version and the hash it started on.
It reads that exact frozen body for its whole life.

### Field catalog

Every field of the process, declared once. A field has a key, a type and a
label. The stored payload is one flat object, and a field id is its key.

The example declares four fields. `amount` is a number, `reason` is a string,
`review_note` is a string, and `booking_status` is a string carrying options.

A field key must match `/^[a-z_][a-z0-9_]*$/`, because a guard reads it as
`data.<key>`.

#### Type, format and control

Three keys describe a field. Each one has its own reader.

| Key | What it says | Who reads it |
|---|---|---|
| `type` | the value form | CEL, the submission check, a reporting column |
| `format` | the meaning of the value | validation and the publish-time check |
| `control` | the input form | the renderer alone |

`type` takes one of six values: `string`, `number`, `boolean`, `list`, `file`
and `group`. A `list` holds strings.

A picker is not a type. What makes a field a picker is `options` or a
`dataSource`. The cardinality is the type: one pick is a `string`, several
picks are a `list`.

`format` is optional. It takes `date`, `datetime`, `integer`, `email` or
`person`. The
format narrows the values the field accepts. A `format: "date"` field takes
`2026-02-28`. It refuses `2026-02-30` and `banane` alike. A literal `default`
faces the same check at publish time.

`control` is optional. It takes `multiline`, `radio` or `checkboxes`. The
control changes the widget alone. Omit it and the field renders the default
control for its type. That is a checkbox for a boolean, a dropdown for a field
with options, and a single-line input otherwise.

A type admits only some formats and some controls. Publishing rejects the rest.

| `type` | `format` | `control` |
|---|---|---|
| `string` | `date`, `datetime`, `email`, `person` | `multiline`, `radio` |
| `number` | `integer` | none |
| `boolean` | none | `radio` |
| `list` | `person` | `checkboxes` |
| `file` | none | none |
| `group` | none | none |

A field whose meaning no `format` member covers declares a plugin type instead,
the `{type, config}` envelope. That field takes neither key.

#### A group of booleans, or one list

Two shapes hide behind a list of checkboxes. One question separates them. Do
the entries need separate CEL access and separate requiredness?

Yes means several `boolean` fields inside a `group`. Each one carries its own
key. A guard reads `data.hat_zustimmung` on its own, and a view marks one of
them required without touching the others.

No means one `list` field with options and `control: "checkboxes"`. That is one
question with several answers. A guard reads the whole answer,
`'express' in data.versandarten`. Requiredness applies to the question rather
than to an entry.

#### An integer field and CEL

A `number` field is a CEL `double`. Marking it `format: "integer"` makes it a
CEL `int`, so `data.prioritaet == 3` and `data.anzahl % 2 == 0` type-check.
Both fail without the format. A bare `3` is an `int`, and the library holds no
overload against a `double`.

Two consequences follow, and the studio reports each one at publish time.

Division between two integers truncates. `7 / 2` is `3`, never `3.5`. A guard
comparing a computed average therefore reads lower than you expect.

An expression mixing an integer field with a decimal field finds no overload
and fails the check. Say `anzahl` carries the format and `stueckpreis` does
not. Then `data.anzahl * data.stueckpreis` does not publish. Mark both fields,
or neither.

#### A person field

`format: "person"` marks a field that holds people. On a `{type: "string"}`
field it holds one person. On a `{type: "list"}` field it holds several. That
is the same single-versus-several split every other picker takes from its
`type`.

The field stores a bare id and nothing else. `"user_7f3a"` is the whole
value. The engine writes no name beside it. A screen resolves the display
name when it draws the field, so a rename reaches every screen at once.

Two prefixes are legal. `user_` names one account, and `group_` names a whole
group. A literal `default` in any other shape fails at publish. A submitted
value in any other shape fails the same check.

**Where the candidates come from.** A person field declaring neither `options`
nor `dataSource` reads the process's own `allowedGroups` list. Each declared
group yields one entry, labelled with the group's name. Each member account of
those groups yields one entry too. The group entries come first, in the order
`allowedGroups` declares them.

A body declaring no `allowedGroups` offers nobody at all. The field resolves to
an empty list. That is deliberate. The alternative is offering every account
the deployment holds, and no process asked for that.

**What the list binds.** The resolved candidates bind the submission, exactly
as an inline `options` list does. An id the process never offered draws
`invalid-option`. So a participant cannot route a step to an account outside
`allowedGroups`.

One value escapes that bound. A value the instance already holds stays
submittable after its account leaves the group. Without that, a participant
could not resubmit a form they never touched.

An empty list binds nothing, because there is nothing to check against. A
person field on a body with no `allowedGroups` therefore takes any well-formed
id. The prefix rule above is the only rule left standing.

A person field naming a `dataSource` reads that source instead, unchanged.
The `allowedGroups` list is the fallback, never an override.

For a worked body, read `examples/access-request.json`. It declares one group,
one single-person field and one multi-person field. The seed script writes that
group and publishes the body, so the example runs as it stands.

### Default value

A field can declare `default`, a literal value or a CEL expression. Creating
an instance seeds an open slot from it. `booking_status`'s own `"pending"`
default is one such literal. An explicitly submitted value always wins over
a default on the same field.

A literal writes directly. An expression evaluates over the seed already in
progress. A later field's default can therefore read an earlier field's
resolved value, through `data.<key>`. That only works when the catalog
lists the earlier field first. A default cannot read a field listed later
in the catalog. That read raises for the missing key, the same total-CEL
rule a guard follows everywhere else.

A raising default leaves its own field unset. It does not fail the
creation.

This seeding runs once, only inside instance creation. It runs only for a
top-level instance created directly. A subprocess spawn seeds its own new
instance from the parent's own mapping instead. A `process.start` chain
seeds its own new instance from the caller's own mapping instead. Neither
one reads the started process's own catalog defaults.
`submitAndTransition` never applies a default at a later transition. It
never re-checks one already seeded at creation.

A `group` field's own default is never read. A group carries no slot of
its own in the flat data payload. Only its children's defaults seed.

### Validation

A field can declare `min`, `max`, `minLength`, `maxLength`, `pattern` or
`rule`. The engine checks these when a participant submits a value, never in
the browser. A negative `amount` waits until the participant sends the form.

`rule` is a CEL expression. It sees the same data every guard sees, so it can
compare a field against another: `data.amount <= data.approved_amount`.
A rule must infer to `bool`. Publishing rejects `data.status` alone and
accepts `data.status == "ok"`.

A step can override any of these per field. See View, below.

A condition can test text with `matches`, for example
`data.reference.matches("^[A-Z]{3}-[0-9]+$")`. The pattern must be a string
literal, never a field or a built string. Publishing rejects a literal that
does not compile as a JavaScript `RegExp`. The length bound of 4,000
characters does not stop backtracking. A pattern such as `^(a+)+$` can still
run slowly on a long value, as a field's `pattern` can.

### Data source

Where a field gets its options. A field carries its options inline, or
it names a data source, never both. The engine resolves a data source when a
participant opens the form.

The example uses no data source. Its `dataSources` array is empty, and
`booking_status` carries its options inline.

The studio derives a choice's stored value from its name until a published
version holds that choice. A field's key follows its label the same way.

Two types ship. Pick the type from the picker, then between the two by who
owns the values.

`static` holds its options in the body:

```json
{ "id": "ds_status", "key": "status", "type": "static",
  "config": { "options": [{ "value": "open", "label": { "en": "Open" } }] } }
```

The body is immutable, so one changed value costs a new published version and a
migration for every running instance. Use `static` for a list the process
itself defines, such as a decision with three outcomes. Its options list stays
raw JSON in the studio. Nesting a label per option is beyond what a generated
form covers today.

`db.list` holds its options in the engine's own tables, keyed by a list key:

```json
{ "id": "ds_centres", "key": "centres", "type": "db.list",
  "config": { "listKey": "cost_centres" } }
```

Set the key from the studio's own list-key picker below the type, not a
generated form. It already offers the real, known keys, and it warns about
one that isn't. An operator maintains the values on the Data lists screen of
the admin area.
Changing one takes effect on the next form a participant opens. No publish, no
new version, no migration. Use `db.list` for a list that business staff own,
such as cost centres or departments.

Three rules follow from that split.

Publishing does not read the tables. A body naming a list that does not exist
publishes. The studio warns about the unknown key instead, and the field's
options stay empty until an operator creates the list.

A value an operator retires stays visible to the instances that already hold
it. Their forms keep rendering its label, and resubmitting the step keeps
working. The engine offers it to nobody else.

A list offers at most 500 values. Past that the engine raises rather than
resolving a short list. A truncated list would reject a value a participant
legitimately holds. A retired value a running instance holds sits on top of
that count. A full list therefore keeps working for its holders.

`instance.query` holds its options in another process's own running
instances:

```json
{ "id": "ds_devices", "key": "devices", "type": "instance.query",
  "config": {
    "processId": "proc_laptop_inventory",
    "stepIds": ["step_shelf"],
    "labelFieldId": "field_asset_tag"
  } }
```

`processId` names the target process. `stepIds` narrows to the instance's
current step. An absent or empty list means every step. The step carries this
filter, never `statuses`. Every circulating instance is `running` regardless
of which step it stands on. Only the step can say "on the shelf"; `statuses`
cannot.

The config's `statuses` key defaults to `["running"]` alone. The schema
rejects an explicit empty list rather than reading it as "every status".
Widening it admits a completed or cancelled instance. A picker almost never
wants those.
`labelFieldId` names the field the picker shows. A source instance holding no
value there falls back to showing the instance's own id. So does a source
instance holding a non-scalar value there, such as a `list` or a `group`.

<!-- antislop: allow synonym-rotation -->
<!-- Why: "surface" here names the raw JSON editing screen
     (`.claude/rules/ui-glossary.md`'s "JSON surface"), not a rotated
     synonym for the picker label the paragraph above "shows". -->
The studio form draws `stepIds`, `labelFieldId`, a comparison's target field,
and an attribute's target field from the target process's own published
catalog. An author picks these, never types them. The raw JSON surface stays
reachable for anything the form does not cover.

An option's `value` is always the source instance's id, never a business key.
Renaming the source instance's own label field afterward leaves every
reference to it intact.

A source targeting the author's own process excludes the reading instance
itself. An instance never offers itself as one of its own options.

`where` narrows further, by the target instances' own field values:

```json
{ "config": {
    "processId": "proc_laptop_inventory",
    "labelFieldId": "field_asset_tag",
    "where": [{ "fieldId": "field_location", "operator": "eq",
                "valueFromField": "field_wanted_location" }]
} }
```

Each entry names a target field and an operator: `eq`, `ne`, or `in`. Each
entry also carries exactly one right side. `value` is a literal.
`valueFromField` names a field of the author's own process instead. A
`valueFromField` entry reads the value that field held when the reading
instance entered its current step. It never reads a value the same step
fills later. Put the field on an earlier step if the picker needs to react to
it.

`eq` and `ne` take a scalar `value`. `in` takes a non-empty list `value` and
never pairs with `valueFromField`. It always resolves to a scalar field, and
a scalar field can never satisfy a membership comparison. The config rejects
the mismatched pairing outright rather than let it fail at runtime.

A literal must have the type its compared field declares. A `number` field
takes `5` and rejects the string `"5"`. A `boolean` field takes `true` and
rejects `"true"`. The engine compares stored values by type. Under `eq`, a
literal of another type matches nothing. Under `ne`, every instance that holds
the field matches.

Publish rejects a comparison when no live version of the target admits its
literal. For `in`, the check reads each list member. A version admits a literal
when it declares the field. The literal must also pass the type check a
participant's submission faces. That check includes `format`, so `"foo"` fails
on an `email` field.

One admitting live version is enough, so a field retyped between two live
versions stays publishable. A `null` literal is exempt. So is a
`valueFromField` entry, which has no literal. A `file` field admits any
literal, and so does a plugin-typed field. The check reads only the versions of
the target that hold a running instance.

`attributes` copies more than the label onto the option, for a
`columnMapping` to pick up:

```json
{ "id": "field_device", "key": "device", "type": "string",
  "dataSource": "ds_devices",
  "columnMapping": { "serial": "field_serial" } }
```

An author writes the column key here by hand, the same as a `db.list`
column. It never comes from the source field's own `key`. A field `key` is a
mutable slug. See Columns on a data list, below, for
the mapping rules themselves. They apply the same way whichever data source
type fills the columns.

`instance.transition` closes the write half of the pattern `instance.query`
opens. `instance.query` only reads another process's instances. This action
moves the one a participant picked.

Take a plain text field in the place of the picker. A participant could type
the id of any laptop in `proc_laptop_inventory`. That includes one on a shelf
the author never meant to offer. The action would move it. A field bound to
`ds_devices` lets the participant submit only an id the source offers.

The field and the action together:

```json
{ "id": "field_device", "key": "device", "type": "string",
  "dataSource": "ds_devices" }
```

```json
{ "id": "action_issue", "type": "instance.transition",
  "config": {
    "processId": "proc_laptop_inventory",
    "instanceIdField": "field_device",
    "pathId": "path_issue"
  } }
```

`processId` names the target process, the same one `ds_devices` above reads.
`instanceIdField` names a field of THIS process holding the picked
instance's id. That is `field_device` above. An option's value is always
the source instance's id. `pathId` names a manual path on the target's own
current step. The action drives the target along it, as the system actor.
A guard on that path sees the system actor, never the participant whose
submission triggered the action.

The `instanceIdField` field must carry an `instance.query` data source over
the action's own `processId`. Publish rejects any other field. A field with
no data source fails, and so does one with a fixed option list. A field bound
to another source type fails too, as does a query over another process.

Put the action where the pick takes effect. Use `onEntry` of the step the
picker's own path leads to, or `onPath` of that path itself. The device
leaves the shelf the moment the participant who picked it moves on.

The target moves at most once per submission. A redelivered outbox row
finds its own prior move already recorded and does nothing further.

Two participants who pick the same device race for it. The first moves it.
The second dead-letters immediately, naming the step the device already
stands on. It does not retry five times first. A target already off the
path's source step dead-letters the same way. So does one already not
running, or one refusing the path's own guard.

The source does not filter by the participant's visibility. The action
therefore moves any instance the source offers, even one the participant
cannot see. Bound the offered set with the source's `statuses`, `stepIds` and
`where`. Publish does not demand `stepIds`.

Publishing a body with this action needs `migrate` on the target process, on
top of `read`. The global developer role or a stored grant supplies it. A
Reader or Developer list entry does not. A target that is the publishing
process itself needs `migrate` too.

An acting instance moves a target of its own kind only. A test instance never
moves a published instance, and the reverse. The source lists published
instances alone, so a test run's action dead-letters.

### Columns on a data list

A `db.list` row can carry more than a value and a label. An operator declares
columns on the Data lists screen. Each column has a key, a heading and a type:
text, number, or yes-or-no. Each value then fills one entry per column.

The picker shows those entries beside the option's label, in the order the
operator declared them. That part needs nothing from you.

The other part does. A field that binds the list maps a column onto another
field of your catalog:

```json
{ "id": "field_product", "key": "product", "type": "string",
  "dataSource": "ds_products",
  "columnMapping": { "unit_price": "field_price" } }
```

Picking a row writes the mapped fields before the transition commits. A guard
on the path out of that step therefore reads `data.price` as it reads any other
field. Nothing about CEL changes: the value is an ordinary field value by the
time a guard sees it.

Seven rules bound a mapping.

A column key matches `/^[a-z_][a-z0-9_]*$/`, the same grammar a field key
takes, and stays under the same length bound. Publishing rejects a key that
does not.

The field must name a `dataSource`, and its type must be `string`. A `list`
picks several rows, and one target field takes one value.

A target must be another field of this process. It cannot be the mapping field
itself, and it cannot be a group.

Two columns cannot write one field. That would leave the write no order.

Publishing does not read the tables here either. A key naming a column the list
does not declare publishes, and writes nothing.

The mapped value wins. One submission may carry both the picker and a value for
a mapped target. The list's value is the one that lands.

The natural shape marks the target readonly in the view. A participant then
reads what the pick produced, rather than typing over it.

A catalog-level `technical` marker is the stronger form of the same intent.
`readonly` on one step leaves the target editable on another. A submission
there can still carry a value for the target. The engine writes the mapped
value and discards the submission's own value without complaint. The
`technical` key forbids the target on every step at once. The same
submission then fails as a `readonly-field` rejection before the mapping
runs. The "mapped value wins" rule never engages for it.

The engine drops an entry whose type does not match its target field, and the
submission still succeeds. The instance record names the drop. That mismatch
comes from operator data, and the participant can do nothing about it.

The field catalog builds a mapping in its effect half, the half that says
where a field acts. The "Column mapping" zone there shows one row per mapped
column. The first control picks a column key the bound list declares. The
second picks the catalog field it writes. A row whose key the list no longer
declares carries a mark.

The editor appears for a `string` field bound to a `db.list` source. For any
other source type, write the mapping as JSON in the studio's raw definition
view.

### Step

One state. Exactly one step is active per running process.

A step ends the process or it does not. An end step has no outgoing path,
and it closes the case. Every other step needs at least one exit.

The JSON marks such a step with `terminal: true`. Studio calls it an end, and
prints that word wherever it names the step's kind. This guide names the
property and the word the same way.

The example has seven steps. `capture` is the initial step. `booked` and
`rejected` are the ends.

A step may declare `cancellable` to override the process-wide default for that
step alone. A step that declares nothing inherits the process's value. A
step may be more permissive (step `true` on a process `false`) or more
restrictive (step `false` on a process `true`). This governs participant
cancellation only. An actor holding `system:cancel-any`, or a `cancel` grant
over the process, can still cancel.

### View

What a step shows. A view entry either names a catalog field or stands alone
as a note. A field entry overrides how this step presents that field:
visible, required, readonly, its span. Its `group` works differently. A note
picks any group freely. A field entry must name its own catalog parent
instead.

Requiredness lives in the view, never in the catalog. One step can demand a
field that the next step only displays.

A catalog field can carry one fact of its own: `technical`. It marks a field
the engine writes and a participant never edits, on every step at once. The
engine resolves such a field `required: false` and `readonly: true`
regardless of what any step's view says. A view entry naming it may not
declare `required` or `readonly` at all. That refines the rule above; it does
not break it. Ordinary requiredness still lives only in the view.

A catalog field can also carry `redactable: true`. It marks the field's
historical values eligible for future erasure. Redaction clears the field's
audit-log values across its whole history. A field the catalog does not mark
`redactable` keeps its history intact.

`redactable` carries no runtime behavior of its own. It changes no CEL
type-check, no view resolution, and no requiredness. Only redaction reads it.

A `group` field must not declare `redactable: true`, the same restriction
`technical` carries. A group holds fields and carries no value of its own to
redact.

`redactable` and `technical` are independent. A field may declare either,
both, or neither. A `technical` field's value comes from the engine, not the
participant. It can still hold data an author wants erasable.

Redaction always reads the field's `redactable` flag from the instance's
currently published version, at the moment of redaction. It never reads the
flag a version held when a participant wrote a particular value. A later
republish that adds or drops the flag never touches a value from before.

A view entry that declares `required: true` and `readonly: true` together
locks a field a participant can never fill. Publishing rejects that pair
unless some other source in the body writes the field first. The write must
land before the participant reaches the entry's own step. That source can be
an action's output or a subprocess `outputMapping`, on a step that dominates
the entry's own step. Dominates means every path from the process's start
necessarily passes through that step first.

A `columnMapping` target also
counts when its mapping field is editable on a dominating step. So does a
`contract` input field, a literal catalog `default`, or an editable entry on
a dominating step. A step reachable only after the entry's own step does not
count. Neither does a step reachable only via a different branch. Nothing
guarantees either one ran first.

Publishing also lets the pair through on a step whose paths are all
automatic, or on an end step. The required check never runs there, so
the field can never strand anyone. A CEL `required` or `readonly` publishes
too. Only a literal `true` on both flags trips the rule. A hidden entry
(`visible: false`) publishes as well, since the engine never resolves
`required` or `readonly` for a field nobody sees.

A `visible`, `required` or `readonly` expression must infer to `bool`.
Publishing rejects `data.amount` alone and accepts `data.amount > 1000.0`.

A step can also override a field's validation, in one of two modes. The
default mode is `merge`. It keeps every catalog bound the step does not name,
and replaces only the ones it does. The `replace` mode drops the catalog's
bounds entirely, so only what the step names is in force.

A small-request step can narrow `amount`'s `max` under `merge`. A step whose
own `rule` should stand alone, without the catalog's, uses `replace` instead.

The view also sets `columns`, either 1 or 2. That is how many columns the
step's form lays its fields out in. A field's own `span`, also 1 or 2, is how
many of those columns it fills.

Both keys are optional and both mean 1 when absent. A view that names neither
shows one column with every field full width. That is what every view showed
before the two keys existed.

A field never draws wider than the form around it. A `span` of 2 on a
one-column form draws at width 1, and the stored value stays 2. Widen the form
again and the field widens with it. Below a narrow measure the form drops to
one column, whatever it declares. The stored values again stay as they are.

A group takes the form's own column count. It declares none of its own, and
it always fills the form's width. A `span` on a group is not read: two columns
inside the group need the room two columns take.

#### Note, readonly field, or group

Three ways to put text a participant does not change onto a step, and each
answers a different question.

A **readonly field** names a catalog field. It holds a value, one written
somewhere else and only displayed here. Use it when the text on screen is
data: an amount from an earlier step, a status the engine set.

A **group** also names a catalog field, one that holds child fields. Use it
to organize related inputs under one heading, not to display static text.

The catalog decides which group a field belongs to. The example nests
`quantity` inside the `line_item` group in `purchase-requisition.json`.
Every step's view entry for `quantity` must set its `group` to `line_item`.
Naming a different group, or naming none, fails to publish.

A field the catalog holds at the top level takes the opposite rule. Its
view entry must have no `group`, or an empty one.

These two rules still bind every group entry, and publish enforces both. A
member entry's `group` holds the group field's `key`, never its label. The
same view also carries a `ref` entry for the group field itself. Miss either
one and the renderer draws neither the container nor its members, so the
step comes up blank.

The catalog may leave a group field childless, and a step need not place
every child it has. The `line_item` group holds four fields. One step can
place two of them. A later step can place the other two. What no step can
do is place a child under a group the catalog does not give it.

A **note** names no field at all. It carries `text` (a `LocalizedText`, the
same shape a field's `label` uses) and nothing to submit. Use it for
instructional or explanatory copy that exists only on this step's form. A
warning above a decision. A reminder of what a value means. A line no field
in the catalog should carry as its label.

A note takes the same `visible` and `span` a field entry takes. It
can sit inside a group. Unlike a field entry, its `group` names no catalog
parent: a note may sit in any group the same view carries.

A note can hide behind a guard exactly as a field does. It never takes
`required`, `readonly`, `validation` or `validationMode`: there is no field
underneath for any of those to describe. Its `text` needs a non-empty entry
for the process's `baseLocale`, the rule every `LocalizedText` follows.

#### Tabs

A view with a long form can split its root entries across a strip of tabs.
The view declares `tabs`, an ordered list of `{ key, label }`. Each root
entry then names one tab by its `key`, in a `tab` field it carries the same
way it already carries `group`.

A tab has no fields of its own. It is a label an entry points at, the way
a group's `key` is a label an entry points at. Nothing outside the view
addresses a tab: it has no `id`, and no CEL, guard or submission check
ever reaches it. A tab is layout, exactly like `columns` and `span`.

Once a view declares at least one tab, five rules bind every entry in it.

1. No two tabs in one view share a `key`.
2. An entry's `tab` must name a `key` that view's `tabs` declares.
3. Every root entry, one declaring no `group`, must declare a `tab`.
4. An entry declaring `group` must not also declare `tab`. Its group already
   sits under a tab, so the group's own entry is what places it there. A
   group never draws part of itself under one tab and the rest under
   another.
5. On a view declaring no tabs, no entry declares one either.

An entry inside a group therefore never names a tab directly. A view naming
no tabs at all still parses exactly as it always did. A tab holding no entry
still publishes. The form draws it empty, and hides it once every entry it
holds resolves invisible.

A tab's `label` follows the same base-locale rule a field's `label` and a
note's `text` follow: a non-empty entry for the process's `baseLocale`.

<!-- antislop: allow synonym-rotation -->
<!-- Why: "Remove" here is a tab's own action, distinct from the "Discard
     draft" area-nav control this guide names elsewhere. The rule reads them
     as one concept. -->
Add the first tab and every existing root entry needs a `tab` added beside
it. Remove the last tab and every `tab` on that view comes out with it,
`tabs` included. The studio's form editor does both sweeps for the author,
so a tabbed draft is never left half-migrated.

### Path

One transition from one step to another. A path is `manual` or `automatic`. A
single step must not mix the two.

Every path needs a non-empty `key` and a non-empty `label`, whether manual
or automatic. The studio derives both for you at creation time, from the
source and target step's own names. You can rename either afterward. A
manual path's `label` is not a name for Studio alone. It is the text on the
button a participant clicks to take it.

A manual path waits for a person. The example gives `review` three of them:
`approve`, `reject` and `escalate`.

A manual path can carry a guard too. The participant sees its button only
while the guard holds. A manual path with an empty guard always shows its
button. The step page offers the "Only if" editor for both kinds of path.

An automatic path fires by itself when its guard matches, except on a
subprocess step. A guard is a CEL expression. Two or more automatic paths on
one step need a `priority` each, and the engine tries the lowest number first.

The example gives `book` two automatic paths. `booked` has priority 1 and the
guard `data.booking_status == 'booked'`. `booking-failed` has priority 2 and
the guard `data.booking_status == 'failed'`.

A guard must infer to `bool`. Publishing rejects `data.booking_status` alone
and accepts `data.booking_status == 'booked'`.

A guard never throws. A guard that fails, because a field holds no value yet,
is not a match. If no automatic path matches, the process waits on the step.
That is the wait-state idiom, and it is how you model a step that waits for an
answer from outside.

An automatic path without a guard is the default. It must carry the highest
priority number, so the engine tries it last.

A subprocess step works differently. Its paths wait for the child. The
engine tries none of them when the process enters the step, even a default.
The child's return starts the evaluation, and each guard can then read
`child.outcome`. In `examples/subprocess-loan-parent.json`, `check` has the
guards `child.outcome == "approved"` and `child.outcome == "rejected"`.

A default stays allowed on a subprocess step. It takes the outcome that no
guard matches, such as `cancelled` from a child that someone cancelled.
Without a default, an unmatched outcome leaves the process waiting on the
step. The engine then records a `subprocess.outcome-unmatched` event. A guard
that ignores `child` also waits for the return.

The studio writes a guard for you. Its condition builder offers the catalog
fields and emits the CEL. So this section tells you what the text means, not
what you must type. The builder reads the guard back as a sentence. The CEL
text input stands in the builder's Developer view. A guard you write by hand
opens in the builder afterwards.

Every CEL expression, including a guard, stays under a structural bound. It
holds at most 2,000 AST nodes and a parse depth of at most 64. It nests at
most two comprehension macros (`all`, `exists`, `exists_one`, `map`,
`filter`) inside one another.

A third nested comprehension multiplies cost. One loop over an n-row list
costs n steps; two nested loops cost n²; three cost n³. Publishing rejects
an expression that crosses any of the three limits. The studio's live
validation flags the same violation. Evaluation itself runs exactly as
before, without a separate timer.

### Action

Something the engine does, written as a handler reference: a type and a
config. An action is never inline code.

The engine commits the state first and dispatches the action after, through an
outbox. Delivery happens at least once, so a handler must tolerate a repeat.
Actions run in a fixed order. First `onExit` of the step you leave, then
`onPath` of the path you take, then `onEntry` of the step you enter.

The example runs `http.request` on entry to `book`, posting the booking
outcome to an outside system. The devcontainer's own target echoes back
whatever it receives. The demo's booking always succeeds; a real accounting
system would decide instead. `review`'s reminder timer sends
`notification.email`. On entry to `escalated_review` the example runs both
`http.request` and `notification.email`.

An action runs async only. Omit `execution` or write `"async"`; the value
`"blocking"` fails to parse. The engine derives each delivery's idempotency key,
and an action cannot set one.

An action may declare a retry policy. Its `maxAttempts` is a whole number from
1 to 20. A body outside that range fails to parse. An action with no retry
policy gets the default: 5 attempts with an exponential delay from one second.

An exponential delay grows with each try and stops at one hour. A base delay
above one hour stays as you wrote it. An action that keeps failing ends in the
dead letters, where an operator can requeue it.

An action can write its result back into the payload. The engine verifies the
value against the target field's declared type first. A value of the wrong
type never lands.

#### Who a notification reaches

`notification.email` names its recipients two ways, and you may use both at
once.

`to` holds literal addresses. It reaches a team or a manager mailbox, whoever
holds the step.

`toActors` holds roles rather than addresses. It takes three words:

- `candidate` names every actor the step's assignment resolved to.
- `claimant` names the actor holding the claim, if one holds it.
- `starter` names the actor that started the case.

The engine turns each into the address on that person's account. An account
that carries no such person, or one an operator disabled, receives nothing.
Every candidate receives the message: they are all eligible to do the work.

Name at least one recipient across the two lists. An action naming none is a
publish error.

A long recipient list sends as several messages. Each message reaches at most
100 recipients and names only its own recipients in `To:`. An account whose
stored address is not a valid address receives nothing. The engine skips it
with a warning, and the other recipients still get the message.

An action that resolves to no address at all sends nothing and counts as done.
That happens when a step resolved to no candidate, which the case record
already reports as an unresolved assignment. It also happens when every
resolved account holds an invalid address, which the engine logs per account.
Fix the assignment or the accounts, and leave the notification alone.

The engine reads the actors as they stood when it queued the action. It does
not read them as they stand when the message goes out. So a case that has moved
on since still notifies the people the step named.

The `http.request` type reaches only a host the deployment permits. That list
lives in the deployment's own environment, not in your process. A target
outside it never opens a connection, and the action dead-letters with the host
named in the message. Ask your operator to add the host, or pick one already
on the list. The devcontainer's own entry is `localhost:8080`, the
in-container webhook sink the example's `book` and `escalated_review` steps
both target. Try the example against it before asking for a new host
anywhere else.

Two more rules follow from the same place. The target uses `https`, unless the
deployment opted into plain HTTP. And the handler does not follow a redirect:
a target that answers `301` or `302` dead-letters with that status. Point the
action at the final address instead.

A header may need a credential. Do not type it into the process. A definition
is immutable once published, and every outbox row copies the action. Write a
reference in its place:

```json
{
  "type": "http.request",
  "config": {
    "url": "https://api.example.com/bookings",
    "method": "POST",
    "headers": {
      "Authorization": { "env": "PARTNER_API_TOKEN" }
    }
  }
}
```

The reference replaces the whole header value. Your operator stores the full
value in that variable, `Bearer ` prefix included, and lists the name in the
deployment. You never see or store the value. A rotation keeps the same version.

A name outside the list dead-letters the action. So does a variable that is
unset, empty, or holds a character a header cannot carry. The message names the
variable. Ask your operator to fix it.

The reference works in header values only. A `url` or a `body` takes no
reference. A `{ "env": ... }` object inside a `body` is plain data and goes out
as written.

### Timer

A clock on a step. It carries a `duration` or a `deadline`, never both. The
engine computes the fire time when the process enters the step, and stores it.

A timer that names a target path forces that transition when it fires. It
ignores the guard on that path. A timer without a target path is a reminder.
It runs its actions and the process stays where it is.

The example puts one reminder on `review`, at `P7D`. Beside it at `P14D` sits
a forcing timer that takes the `escalate` path, and `book` carries one at `P1D`
that takes `booking-failed`.

A duration uses weeks, days, hours, minutes and seconds. Months and years are
not allowed, because their length depends on the calendar. A day is exactly 24
hours and a week exactly 168. Across a daylight-saving switch, a `P1D` timer
therefore fires one hour off the wall-clock time it started at.

Studio words a `duration` as a **Time limit**. That control reads a number and
a unit, over hours, days and weeks. It writes the ISO-8601 string the body
carries. A written duration the pair cannot state stays exactly as it is.

### Assignment

Who may act on a step. A step that needs a person carries an assignment with a
list of candidates. One of them claims the step, and the claim is visible to
everybody else.

The example assigns `capture` to `employee`. It assigns `review` and
`booking_error` to `finance-approver`, and `escalated_review` to
`finance-manager`. The steps `book`, `booked` and `rejected` carry no
assignment, because no person acts on them.

### Collaboration

Whether a step accepts comments and file attachments while it runs. A
process sets a `collaboration` default with two keys, `comments` and
`attachments`. Any step may declare the same two keys to override either
one on its own. An override is independent per key.

A step's own value always wins over the process default. A step may
disable what the process enables. A step may just as well enable what the
process disables. A key set nowhere reads as `true`. That is the behavior
every process had before this key existed.

Neither key hides what is already there. A step that later disables
attachments still shows every attachment a participant added earlier.
Only the control that adds a new one disappears.

The example declares no `collaboration` anywhere. Every one of its steps
keeps both comments and attachments enabled, exactly as before this key
existed.

In Studio, the process default is two checkboxes on the Settings tab's Process view.
A step's own override is a three-way choice per key. Each key picks
Default, On or Off. Picking Default shows the currently resolved value
below the control.

### Instance

One run of one process. It holds the payload, the active step, the claim, the
pending timers and the full history.

The history is append-only. Every entry records the version that was active,
so a step id still resolves after a migration.

### Contract

What a process promises, when another process calls it. A contract names input
fields, output fields and a list of outcomes. Every end step of the process
binds to one of those outcomes.

The example declares the outcomes `booked` and `rejected`. Its two end steps
carry exactly those.

A caller uses a subprocess step, which is a wait-state. The caller guards on
`child.outcome`, never on a step id inside the child. That is the whole point
of the contract. The child can change its steps freely, and the caller does
not care.

The process waits on that step while the child runs. Only the child's return,
a timer, a migration or a cancel moves it off. A timer that names a target
path forces that transition and cancels the running child. The child's
`onCancel` actions run, and its own children cancel the same way. A timer
path that leads back to the same step cancels the old child and starts a new
one. A reminder timer moves nothing and cancels nothing.

A migration that would move the process off the step skips the instance
while the child runs, with the reason `child-in-flight`. It never cancels a
running child. Keeping the step id but changing its type counts as moving
off. A later migration run moves the process once the child settles. A
queued spawn does not hold the migration back. The late spawn creates
nothing.

Publishing rejects `child` in a view entry's `visible`, `required` or
`readonly` condition, also on a subprocess step. The form has no `child` in
scope when it renders. A path guard and an `outputMapping` can read it. The
studio's condition builder offers `child` operands in path guards only.

A call bound to the newest matching version takes the newest version with the stored
contract signature. The signature covers each contract field's key, type,
format and choice values, and the outcomes. A new version keeps the signature
when it changes steps, labels, descriptions or the order of choices.

A child version that renames a contract field's key or changes a choice value
gets a new signature. Callers keep the older version, so nothing breaks. Such
a call stays on that version until its author moves it.

To move it, open the call's step. Read the line under "Which version it
calls". Press "Call the newest version". The studio rewrites the `child.data`
keys the step's conditions read. It never rewrites a choice value. A condition
that compares a value the child dropped shows as a Worth a look check.

For a worked pair, read `examples/subprocess-loan-parent.json` and
`examples/subprocess-credit-check-child.json`.

A `process.start` action is the fire-and-forget alternative. It starts
another process from the current one's data. It does not wait for it: no
wait-state, no outcome, no contract. Use it when one process's end step
should start an unrelated process, not call one and park for its
result.

The mapping values of a `process.start` action are CEL over the current
instance's data. They read `data`, `instance` and `actor`. Here `actor` is
the system actor, because no person starts the chained instance. Publish
checks each value like a guard: it parses the source and checks the types.
It bans time functions and bounds the nesting, the node count and the length.

A subprocess reference must not form a cycle. A process may not call
itself, directly or through other processes it calls. Publishing rejects a
body that would close such a cycle, whichever version closes it.

A `process.start` chain is exempt. It is fire-and-forget. A loop there
causes no runaway, because `process.start` is not a subprocess reference.
The cycle check does not follow it. A yearly renewal that starts next
year's instance is one legitimate loop.

A subprocess spawn also has a hard depth limit. An instance nested 16
subprocess levels deep refuses to spawn another child. The spawn fails
where an operator can see it. The limit is a backstop: the publish-time
check above should already prevent a cycle from forming.

## Building a process

Ten steps, in the order the model forces. A path needs two steps before you
can draw it. A guard needs a field before it can read one. Follow the order
and you never have to go back.

Everything here happens in Studio, on a draft. A draft is private and
changeable. Nothing you do to a draft affects a running process.

### 1. Open a draft

Studio lists your processes. Open one, or start a new one.

**+ New process** asks what to start from. **Empty process** gives you a blank
draft. A template gives you a prepared body to change. A template is a
snapshot taken when somebody created it. Editing the template later changes
nothing you already started from it.

A new draft opens with no warning. Its Checks tab says where to add the first
step. Publish opens that tab until the draft holds one. It does the same while
a check blocks publishing.

Your installation may list no template. Somebody holding `system:templates`
creates them on Studio's **Templates** screen, from a published version of a
process.

Studio's own header bar carries **Test**, **Publish** and a **⋮** menu. They
stand there whatever you have open. The header bar has no Save button: Studio
saves the draft for you.

The draft's state stands beside its name. It reads **Saving…** while a change
waits for the save, and **Saved just now** once the save lands. After a
minute it reads **Saved at** and the time. It reads **Unsaved changes** in
four cases.

- A save failed. A banner says Studio keeps your changes in the tab, and
  **Try again** sends them at once. If the server refused them, trying again may
  not help. To keep them, choose **JSON** in the `⋮` menu and copy the text. Until
  that save lands, **Save this point**, **Restore** and **Publish** each wait and
  say so.
- Somebody else changed the draft. A banner says so, and **Reload** loads the
  stored draft. Reload drops the changes you made since your last save, so copy
  any you want to keep first.
- A notice offers a copy of earlier unsaved work. Studio saves nothing until
  you answer the notice.
- You typed JSON that you have not applied. See the JSON passage below.

Studio saves about a second after you stop typing. Opening a draft saves
nothing. Publish waits for the save before it publishes. When you leave the
draft, Studio saves first and moves on. If that save fails, a dialog asks
before you lose the change.

<!-- antislop: allow synonym-rotation -->
<!-- Why: "Discard draft" and the Save points view's "Remove" are two control labels the UI prints. -->
The menu holds **Save points** and **Discard draft**.

A draft opens on one screen. A tab row over the body holds six tabs: Map,
Steps, Fields, Forms, Checks and Settings. Map draws the process on a canvas.
Fields holds three views: **Catalog**, **Where fields appear** and **Where
values come from**. Settings holds four: **Process**, **What it takes in and
gives back**, **Access** and **Save points**. The Access view manages who
holds standing on the process, a `process-access-roles` concern outside what this guide teaches.

On the Map, double-click a step to open it on the Steps tab. Double-click a
way out to open its step with **Ways out** unfolded. To add a way out, drag
from the dot on a step's right edge to another step. Drop it on empty space
and Studio draws a dashed step there that asks its name first. Type the name and
press Enter to add the step and its way out. Esc adds nothing.

From the keyboard, focus a step and press `C`. The menu "Way out to …" lists the steps,
then "A new step". Press Enter on a step to add the way out. On "A new step",
Enter asks the name first, as a drop does. The keys `+`, `-` and `0` zoom the
map and fit it.

Checks reads as a plain count, like any other tab, until something blocks a
publish. Then the count itself turns red. Open the tab to see what Studio
found.

The tab lists each open check under Steps, Fields or Before publishing. A row
opens with Must fix or Worth a look. One sentence follows, naming the step or
field and what to do. The **Fix** control opens the place the sentence
names. A closed Developer view under the sentence holds the check's raw
message. A line under Before publishing says what Studio has not checked yet.

The `⋮` menu holds three entries under Views. The **JSON** entry prints the
same draft as raw text. That helps when you want to read the whole body at
once. The **Versions** and **Player** entries open their own screens.

Text you type on the JSON surface reaches the draft only when you press
**Apply**. Until then the header bar reads "Unsaved changes". Each way off the
surface asks first, because the text goes with it. The Publish dialog says that
the text stays out of that publish.

#### Save points

Autosave keeps the latest state of the draft. It keeps no earlier one. A save
point keeps an earlier one. Open the **Save points** view on the Settings tab,
or choose **Save points** in the `⋮` menu. Name the point, and press **Save this
point**. Name one before a risky change, such as a large rewrite.

Each row shows the name, who saved it and when. **Restore** puts a point back
as the draft. Studio first keeps your current work as a new point, named
"Before restoring" and the old name. A point that already carries such a name
hands it on, so two rows can share one. A restore is therefore reversible: restore
that new point. **Remove** deletes a point for good.

A draft holds fifty save points. At that bound, remove one to name another or
to restore one. A save point is no version. Publishing leaves the points alone,
and discarding the draft takes them with it.

### 2. Define the field catalog

Open the **Fields** tab and declare every field the process needs. Do this
first, because a view, a guard and an action output all reference a field.

Give each field a key that matches `/^[a-z_][a-z0-9_]*$/`. A guard reads it as
`data.<key>`, and the key must survive that.

The key follows the label until the field's first publish. After that, the
key stays when the label changes. The key sits in the field's Developer view,
under "What this field asks". A key change there rewrites every condition
that reads it, and the studio says how many. A label change before the first
publish does the same.

Does a field take its options from somewhere else? Declare that source on
the **Fields** tab, in its **Where values come from** view. Then point the
field at it.

### 3. Add the steps

Open the **Steps** tab. A numbered rail lists every step, and one wide page
edits the step you pick. Add one step per state. Mark the initial step. Mark
the ends.

Name states, not activities. `Review` is a state. `Send the email` is not, and
it belongs in an action.

### 4. Compose the view for each step

Pick a step on the Steps tab and look at its **Form** section. It prints the
form's size, such as `3 fields, 1 required`, or `No fields yet`. Its control
reads **Open the form**, or **Start the form** while the form is empty. That
opens the form editor over that step's view.

The editor stands under the tab row. A breadcrumb at its top names the tab it
came from, the step, then Form. Press the first crumb to return to that tab.
Press the second to open the step's page. The **Forms** tab reaches the same
editor from a card, one per step that already declares a form. The editor then
stands under Forms.

The editor has four parts. On the left, a palette lists every catalog field
this step's view does not yet name. A second palette section mints a new
field by kind. In the middle, a canvas draws the form's layout. Below the
canvas, a strip edits whichever card you select.

The palette offers sixteen kinds, each by name:

- Text, Long text and One choice.
- Date, Date and time, Email address and Person.
- Number, Whole number, Yes/no and Yes/no buttons.
- Several choices, Checkboxes, People, File and Group.

Press a kind, or drag it. The new field lands on the canvas. A kind that
offers choices starts with two, named Choice 1 and Choice 2.

A new card takes its name on the card, in an input that has the focus. The
input holds the kind's name, selected, so the first keystroke replaces it. The
key follows the label until the field's first publish, and a rename rewrites
the conditions that read it. Press Enter to accept the name, and the focus
moves to the card. A Group kind takes its name on its legend. To rename a
field later, use the strip's **Name** control or the Fields tab.

A derived key writes ä, ö, ü as ae, oe, ue and ß as ss. It drops other
accents, so "Prüfung" keys `pruefung`.

Drag a field from the palette onto the canvas to add it. Drag a card to
another position to reorder the view. Each card also carries move-up and
move-down buttons, which make the same change without a pointer. Take a card
off the canvas and its field returns to the palette.

A group draws as a box, with its placed members inside. A group nested in
another group draws inside that box too. A member's drag and its move buttons
stay inside its own group. Drop a group's field from the palette, and it lands
inside that group. A form lacking the group's box gains that box as well.
Take a group's box off the canvas and every field inside it returns to the
palette.

A toggle above the canvas sets the form to one column or two. Select a card
and the strip sets that field's name, visible, required, readonly and span.
The strip's first control is **Name**. Its **Width** reads **One column** or
**Both columns**. Each of visible, required and readonly takes `true`,
`false`, or a CEL expression. A card marks a field **Required**, **Read-only**
or **Condition** where the view sets one.

A field's `group` no longer sits in the strip. It follows the field's
catalog parent, and moving a field between groups happens in the field
catalog. A move there updates every form carrying the field, and adds the
group's box where a form lacks it. A note is the exception. Its own strip
keeps a `group` select, since a note has no catalog parent to follow.

For a field marked `technical` in the field catalog, the strip omits the
required and readonly controls. The definition contract forbids declaring
either on that field's view entry. The strip therefore offers no path to a
rejected publish.

On the right stands **What a participant meets**. That pane mounts the same
renderer the Player mounts and the Tasks area mounts. It follows the view's
own column count, and it answers no click. Under the fields it draws one
control per manual path, so you read the buttons a participant will press.

The editor writes into the draft as you work. It has no Save button of its
own, and the header bar has none. Studio saves the draft for you, and Publish
governs what you release. Discard draft, in the `⋮` menu, drops the whole
draft.

An end step usually shows a readonly summary. A step early in the process
usually demands the fields it collects.

### 5. Draw the paths

Pick a step on the Steps tab and open its **Ways out** section. Add one path
per exit, and pick its target step.

Decide manual or automatic for the whole step at once, because a step must not
mix them. Choose manual when a person decides. Choose automatic when the data
decides.

Write the guard of an automatic path as a CEL expression over `data`. Give
every automatic path on the step a distinct priority, and remember that the
lowest number goes first. If you want a default, leave its guard empty and
give it the highest number.

Do you want the process to wait for an answer from outside? Give the step one
automatic path per answer, and no default. Nothing matches until the answer
arrives, so the process waits.

### 6. Attach actions and timers

Add actions where the engine should do something. An action sits on entry to a
step, on exit from it, or on a path. Pick the type from the picker, which
lists the registered handlers. Fill in the form the studio generates for that
type. A type with no generated form still takes a raw JSON config, the same
as before. For a type that does have a form, switch to JSON instead with the
JSON button, if you prefer it.

Remember the order. `onExit` runs first, then `onPath`, then `onEntry`.

Add timers in the **Time limit** section of a step. A timer with a target
path forces that transition. A timer without one is a reminder, and it only
runs its actions.

Never leave a wait-state without a timer. A step that waits for an answer that
never arrives waits forever.

### 7. Set assignment

For every step a person must act on, open its **Who acts** section and pick
a strategy. The picker opens on "Nobody in particular", which removes the
assignment. An empty section shows the picker alone.

The strategy is a plugin, like an action or a data source. It carries a `type`
and a `config`. The picker lists the strategies your deployment registers,
under the plain name each one takes. A `type` nobody registered is a publish
error, not a surprise at run time. The studio checks a strategy's config keys
and value kinds before publish. Actions and data sources stay verified at
publish.

Four strategies ship. The section prints a plain name and a short note for
each. The step's Developer view carries the registry `type` beside it.

**A fixed list of people** is `static`. Studio shows one list captioned
"People or roles, one per line", `finance-approver` for example. Enter and
spaces stay in the text as you type. The list matches roles as well as people.
The engine uses it unchanged.

**The starter's manager** is `org.manager-of-starter`. It resolves the manager
of whoever started the instance. It takes no config, so its form is empty. Use it for the approval
every process needs and no role name can express. One leave request routes to
Anna's manager, the next to Bernd's, from the same definition.

An operator records the manager on the admin Users screen. The strategy reads
one hop: the starter's manager, never their manager's manager, and never the
manager of whoever acted last.

The list the strategy produces is frozen when the instance enters the step. A
manager who changes afterwards does not change an instance already waiting.
Use delegation for the one-off case.

**Everyone in a group** is `org.group-members`. It resolves the current
member list of one group, an operator administers on the admin Groups screen.
Its config carries one key, `groupId`. The section picks the group by name.

Like the two strategies above, this list resolves at step entry. A
membership change reaches the next entry with no republish. An instance
already waiting keeps the list it entered with. For a one-off change, use
delegation or send the instance through the step again. The
`group-based-assignment` capability states the rule.

Declare the group's id in the process's own `allowedGroups` list too. A
`groupId` a step references that is missing from `allowedGroups` fails at
publish, naming the step and the group id. That same list is what a person
field's picker offers, so one entry serves both readers.

The picker keeps `allowedGroups` for you. Choosing a group adds its id. Leaving
a group drops the entry when no other step names it and no bare person field
reads the list. The section notes when a people picker offers the group too.

Raw JSON leaves the list alone. A hand-author still declares it. Publish
still enforces the rule above.

**The person a field names** is `org.actor-from-field`. It routes the step to
whoever the instance's own data names. Its config carries one key, `fieldId`.
Use it for the approver a requester picks, which no fixed list and no group
can express.

The section picks a single-person field by label. "Add a person field" adds one
in place and puts it on no form. A note warns while nothing in the process
writes the field before this step.

The field's value decides, read fresh at every step entry. A `user_` value
makes that account the sole candidate. A `group_` value expands to that
group's current members, the same live path `org.group-members` takes.

The named field must declare `format: "person"`. A `fieldId` naming any other
field fails at publish, naming the step and the field id.

Point it at a single-person field. A multi-person `{type: "list"}` field
publishes, but the strategy reads no candidate out of an array.

An unwritten field resolves to nobody. The step then waits where anyone can
see it, the same stall any empty resolution leaves.

Whoever holds the claim delegates it. The target need not be a candidate.
Delegation is the escape hatch from a frozen list. A rule tying it to that
same list would defeat it.
On a test case, the target must be its starter or an administrator.

The target must name an account the deployment knows. On a deployment
running local accounts, the engine refuses a target its directory does not
hold. The claim stays where it is. A mistyped id no longer parks the task
on an identity that will never claim it. A deployment on an external identity
provider has no directory to read, so it accepts any target.

When a strategy finds nobody, the step commits with no candidates and the
instance waits where anyone can see it. The admin record carries an
`assignment.unresolved` entry naming the step and the reason. The engine
substitutes no stand-in approver: routing to the wrong person silently is
worse than a visible stall.

Assign by role, not by person, whenever a role fits. A person leaves the
company, and the process outlives them. The starter's manager is not an
exception to that rule. It names a relationship, and the relationship
outlives whoever holds it.

### 8. Declare a contract, if another process will call this one

Open the **Settings** tab and its **What it takes in and gives back** view.
Name the input fields, the output fields and the outcomes. Then bind every end step to an outcome.

Skip this step when nothing calls your process.

### 9. Run it in the Player

The Player runs your draft. Open it with **Test** in the header bar. It opens
with two buttons. **Test this draft** is the filled one. It starts a case on
your draft. Studio saves the draft before the Player opens.

The outlined button, **Start a case from the published version**, starts a
case on the version you published last.

Fill in the forms as a participant would, and walk the process to an end step.
Walk it again down a different path. A test case is a real case, and its
actions run.

A test case belongs to the author who started it. Only that author and an
administrator can claim its steps.

Find the mistakes here, where a fix costs one change. After you publish, a fix
costs a new version and a migration.

### 10. Publish

Press **Publish**. While a check blocks publishing, Publish draws outlined and
the press opens the Checks tab. Fix what the tab lists, and Publish takes the
accent fill again. Studio verifies the whole body first. It refuses anything
that breaks a rule. Four examples:

- a guard that does not parse
- an outcome no end step binds
- an unknown action type
- a step with no exit

If the server refuses, the dialog stays open and lists one sentence per
reason. The server's own text stands in a closed Developer view.

The publish dialog counts the changes since the base version and lists each
one on request. A publication is immutable. Read the next chapter before you press it.

## After publish

Publishing freezes the body. The version, its hash and every rule inside it
never change. A running process rehydrates against exactly that body for the
rest of its life. Nobody can pull the ground out from under a process that is
already halfway through.

That is why a change produces a new version. Open a fresh draft, change it,
publish it. The old version stays, because processes still running on it still
need it. It survives as long as a single process points at it.

A new version moves nothing. Every running process stays pinned to the version
it started on. Moving them is a migration, and a migration is a deliberate
act. One rule applies to every process on one version. There is no per-process
editing, and there is no accidental upgrade.

Watch the result in Operations. It lists the running processes, and shows four
things for each one:

- the active step
- the history
- the timers waiting to fire
- the actions queued in the outbox

When something goes wrong, that is where you see it.

## What this guide is not

This guide teaches one thing: how to think about a process, and how to build
one. Three other documents cover the rest.

- `docs/current-state.md` describes each subsystem of the engine.
- `docs/openapi.yaml` documents the HTTP API.
- `src/schema/definition.ts` is the contract itself, as Zod schemas.
