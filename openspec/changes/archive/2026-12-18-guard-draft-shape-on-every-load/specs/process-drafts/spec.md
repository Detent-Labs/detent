## REMOVED Requirements

<!-- antislop: allow passive-voice -->
<!-- Why: a REMOVED heading must match the base heading word for word. -->
### Requirement: A draft body is stored as authored, with only its envelope validated

**Reason**: The save now also refuses a body whose shape fails the shared draft
shape check. The heading's "only its envelope" no longer holds, and a MODIFIED
block cannot reword a heading.

**Migration**: Three ADDED requirements below carry its rules and every one of
its scenarios. They cover the authored storage, the envelope and the shape
check refusal.

## ADDED Requirements

### Requirement: The save stores a draft body as authored and never compiles it

`saveDraft` SHALL store the body as supplied, in its authored, uncompiled form.
It SHALL NOT parse the body against `processBody`, `authoredProcessBody` or any
structural refinement, since an unfinished draft breaks authoring rules on
purpose. Publish revalidates every body. The engine SHALL NOT compare a process
id in the body with the route parameter. No engine path other than `drafts.ts`
SHALL read `drafts.body`.

#### Scenario: The save stores a structurally invalid draft

- **WHEN** a caller saves a body whose only step has no outgoing path and no
  timer
- **THEN** the save succeeds and `getDraft` returns that body unchanged

#### Scenario: The save does not compile a draft body

- **WHEN** a caller saves a body and reads it back
- **THEN** it is byte-equivalent JSON to the supplied body, with no
  compile-pass-injected content

### Requirement: A draft save validates its envelope and bounds its size

The save SHALL validate the request envelope. `body` SHALL be a JSON object,
never an array, a scalar or `null`. `layout` SHALL be an object. `revision`
SHALL be a non-negative integer. The serialized size of `body` and `layout`
together SHALL stay under a declared bound, for HTTP callers and direct callers
alike. A violation SHALL raise `RequestShapeError` (HTTP 400) and SHALL leave
any stored draft untouched.

#### Scenario: The save refuses a non-object body

- **WHEN** a save supplies `body` as an array, a string, a number or `null`
- **THEN** it raises `RequestShapeError` and writes or changes no `drafts` row

#### Scenario: The save refuses a malformed revision

- **WHEN** a save supplies `revision` as a negative number, a non-integer or a
  non-number
- **THEN** it raises `RequestShapeError` and leaves the stored draft as it was

#### Scenario: The save refuses an over-size draft

- **WHEN** a save supplies a `body`/`layout` pair whose serialized size
  exceeds the declared bound
- **THEN** it raises `RequestShapeError` and leaves the stored draft as it was

#### Scenario: The bound admits a realistic draft

- **WHEN** a save supplies a draft of the size a real process definition reaches
- **THEN** the save stores it, since the bound fits the largest plausible
  draft

### Requirement: A draft save refuses a body that fails the draft shape check

After the envelope checks pass, the save SHALL run the draft shape check on the
body. A body with any issue SHALL raise `RequestShapeError`, so
`PUT /drafts/:processId` answers 400. The message SHALL name each issue's path,
up to ten, then the count of the rest. The engine SHALL write no draft and
change none. A save point restore SHALL NOT run the check.

#### Scenario: The save refuses steps typed as an object

- **WHEN** a save supplies a body whose `workflow.steps` is an object
- **THEN** it raises `RequestShapeError` naming `workflow.steps`
- **AND** it leaves the stored draft as it was

#### Scenario: The save refuses an object among the outcomes

- **WHEN** a save supplies a body whose `contract.outcomes` holds an object
- **THEN** it raises `RequestShapeError` naming `contract.outcomes[0]`

#### Scenario: A malformed body over HTTP is a 400

- **WHEN** a listed developer sends `PUT /drafts/:processId` with a body whose
  `label` holds a number under `en`
- **THEN** the response is 400 with type `request-shape`
- **AND** the engine writes no draft and changes none

#### Scenario: An unfinished body still saves

- **WHEN** a save supplies a body with well-typed containers and string leaves
  whose only step has no exit
- **THEN** the save succeeds

### Requirement: One draft shape check serves the server and the studio

One module in `src/schema/` SHALL hold the draft shape check. The engine's
exports map SHALL expose it, and the studio SHALL import it from there. It
SHALL import no database or runtime module. A table SHALL describe the
containers, the string leaves and the `LocalizedText` sites it reads. A test
SHALL compare that table with `processBody` in both directions.

#### Scenario: A table row missing for a new string key fails the test

- **WHEN** `processBody` declares a string key the table does not name
- **THEN** the schema-walking test fails and names that key's path

### Requirement: The draft shape check refuses a wrong type and passes an absent key

The check SHALL refuse a container of the wrong type, `null` included. It SHALL
refuse a string leaf whose value is no string, below a union of objects too. It
SHALL refuse a `LocalizedText` value that is no object, or holds a non-string.
It SHALL refuse a top-level key the definition contract does not declare. A
missing key SHALL pass.

#### Scenario: A localized label holding an object is an issue

- **WHEN** the check reads a body whose `label` is `{ "en": {} }`
- **THEN** it reports one issue at `label.en`

#### Scenario: A note text holding an object is an issue

- **WHEN** the check reads a body whose first step's view holds a note with
  `"text": { "en": {} }`
- **THEN** it reports one issue at `workflow.steps[0].view.fields[0].text.en`

#### Scenario: An undeclared top-level key is an issue

- **WHEN** the check reads a body that carries `"colaboration": {}`
- **THEN** it reports one issue at `colaboration`

#### Scenario: An absent leaf is no issue

- **WHEN** the check reads a body in which a field omits `key` and `label`
- **THEN** it reports no issue for that field
