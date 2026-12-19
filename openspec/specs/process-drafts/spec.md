# process-drafts Specification

## Purpose

The server-side draft store for the developer's product (the studio area of `packages/web`):
a dedicated `drafts` table holding one mutable, pre-publish authored process
body per process, `src/engine/drafts.ts` (get/save/list/delete, with
revision-checked optimistic concurrency on save), and the
`system:developer`-gated `/drafts` routes (`src/http/studio-routes.ts`) that
expose it over HTTP. Deliberately separate from `definitions`, which holds
the immutable published bodies the resolution and timer workers rehydrate
running instances from — a draft is never a candidate for that table. See the
`authorization` capability for the `DEVELOPER_ROLE` these routes require and
`studio-app` for the frontend that consumes them.

## Requirements

### Requirement: A process has at most one mutable draft, stored in its own table

The engine SHALL persist process drafts in a dedicated `drafts` table created
by `src/engine/store.ts::initSchema`, keyed by `process_id` as its primary key,
so a process has at most one draft. The table SHALL carry the authored body
(`body jsonb`), a layout object (`layout jsonb`, default `'{}'`), a `revision
integer` starting at 0, a nullable `base_version integer`, `updated_by text`
and `updated_at timestamptz`.

Drafts SHALL NOT be stored as rows in `definitions`. `definitions` holds the
immutable published bodies that the resolution and timer workers rehydrate
running instances from; a mutable draft body in that table would make every
read site responsible for excluding it. The `"draft"` value declared by
`src/schema/definition.ts`'s status enum remains unwritten.

#### Scenario: The drafts table is created on schema init

- **WHEN** `initSchema` runs against an empty database
- **THEN** a `drafts` table exists with `process_id` as its primary key

#### Scenario: A second draft for the same process is impossible

- **WHEN** a draft is saved twice for the same `processId`
- **THEN** exactly one `drafts` row exists for that process

#### Scenario: Publishing still writes definitions, never drafts

- **WHEN** `publishBody` publishes a process body
- **THEN** a `definitions` row is written with `status = "published"` and no
  `drafts` row is created or modified by it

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

### Requirement: Each shape issue names its kind and its path segments

Each issue of the draft shape check SHALL carry four things. They are its path
as a string, its path as segments, a kind and a message. The kind SHALL be one of `array`,
`object`, `string`, `localized-text`, `unknown-field` and `root`. The server's
refusal SHALL read the path string and the message alone.

#### Scenario: An issue names its kind and its segments

- **WHEN** the check reads a body whose third step's `paths` is an object
- **THEN** the issue's kind is `array`
- **AND** its segments are `workflow`, `steps`, `2` and `paths`

#### Scenario: A localized key with a dot keeps its segments apart

- **WHEN** the check reads a body whose `label` holds a number under the key
  `en.x`
- **THEN** the issue's segments end with `label` and `en.x`
- **AND** its kind is `string`

#### Scenario: The server's message stays as it was

- **WHEN** a save supplies a body whose `workflow.steps` is an object
- **THEN** the refusal's message reads `draft body has a malformed shape: workflow.steps must be an array if present`

### Requirement: A save may declare the published version the draft derives from

`saveDraft` SHALL accept an optional `baseVersion` in its input, and
`PUT /drafts/:processId` SHALL accept the same field in its envelope. A save
that carries it SHALL store it in the draft's `base_version` column. A save
that omits it SHALL leave the stored `base_version` unchanged. An ordinary
editing save therefore does not clear a base that a seed or a publish
stamped.

`markDraftPublished` SHALL keep stamping `base_version` after a publish. The
two writers agree on the column's meaning: the published version this draft
was last identical to.

The envelope check SHALL treat `baseVersion` as it treats `revision`. It
SHALL be a positive integer when supplied, and a violation SHALL raise
`RequestShapeError` and SHALL leave any stored draft untouched.

`saveDraft` SHALL additionally reject a `baseVersion` that names no published
version of that process, with the same error and the same guarantee. A draft
body is opaque client state. A base version is a reference into
`definitions`. An unresolvable reference would leave the Versions screen
offering a comparison it cannot make. This check reads `definitions`. It does
not relax the rule that no engine path other than `drafts.ts` reads
`drafts.body`.

#### Scenario: A save declares its base version

- **WHEN** a draft is saved with `baseVersion` naming a published version
- **THEN** the stored `base_version` is that version, and `listDrafts`
  reports it

#### Scenario: A save without the field preserves the stored base

- **WHEN** a draft with a stamped `base_version` is saved again without
  `baseVersion`
- **THEN** the stored `base_version` is unchanged

#### Scenario: An unresolvable base version is refused

- **WHEN** a save supplies a `baseVersion` for which that process has no
  published version
- **THEN** it raises `RequestShapeError` and the stored draft is unchanged

#### Scenario: A malformed base version is refused

- **WHEN** a save supplies `baseVersion` as zero, a negative number, a
  non-integer or a non-number
- **THEN** it raises `RequestShapeError` and the stored draft is unchanged

#### Scenario: Publishing still stamps the base version

- **WHEN** a draft is published
- **THEN** `base_version` is the version the publish produced, whatever the
  draft carried before

### Requirement: Layout is stored beside the body and never affects the definition hash

The `layout` column SHALL hold per-step positions as `{ [stepId]: { x, y } }`
and SHALL NOT be part of the body, so it cannot enter the JCS hash
`definitionHash` derives from. Changing only the layout of a draft SHALL
therefore produce the same `definitionHash` at the next publish as the
unchanged body would.

A layout entry keyed by a step id absent from the body SHALL be tolerated on
save and ignored on read; the write path SHALL NOT reconcile layout against the
body's step set.

#### Scenario: A layout-only change does not mint a version

- **WHEN** a draft's body is passed to `publishBody`, the draft is then saved
  again with only `layout` changed, and the re-read body is passed to
  `publishBody` again
- **THEN** the second publish returns the same `definitionHash` and the same
  version number as the first, and no new `definitions` row is created

#### Scenario: A stale layout key is tolerated

- **WHEN** a draft is saved with a `layout` entry for a step id that the body
  does not declare
- **THEN** the save succeeds and the entry round-trips unchanged

### Requirement: Saving a draft uses revision-checked optimistic concurrency

`saveDraft` SHALL take the `revision` the caller last read and SHALL apply the
update only when the stored `revision` still matches, incrementing it by one
and recording `updated_by` and `updated_at`. When the stored revision differs,
the update SHALL affect zero rows, SHALL leave the stored draft entirely
untouched, and SHALL raise a distinct conflict error.

The conflict error SHALL be its own class exported from `src/engine/drafts.ts`,
not `ConcurrencyConflict` from `src/runtime/api.ts` — that error means an
instance `transitionSeq` mismatch to every existing client. The system SHALL
NOT merge divergent drafts.

Creating the first draft for a process SHALL be an insert at `revision = 0`; a
concurrent create that loses the primary-key race SHALL be reported as the same
conflict.

#### Scenario: A save with the current revision succeeds

- **WHEN** `saveDraft` is called with the revision `getDraft` last returned
- **THEN** body and layout are persisted and `revision` is incremented by one

#### Scenario: A stale save changes nothing

- **WHEN** two callers read revision 3, the first saves successfully, and the
  second then saves with revision 3
- **THEN** the second call raises the draft conflict error and the stored row
  still holds the first caller's body, layout and `revision` 4

#### Scenario: The saving actor is recorded

- **WHEN** a save succeeds
- **THEN** `updated_by` holds the id of the actor that made it and
  `updated_at` is advanced

### Requirement: The draft module exposes get, save, list and delete

`src/engine/drafts.ts` SHALL export `getDraft`, `saveDraft`, `listDrafts` and
`deleteDraft`. Each SHALL take `db: SQL = sql` as its last parameter, to match
the other engine modules. `getDraft` SHALL return `undefined` for a process
with no draft. `listDrafts` SHALL return one summary per draft, without the
body. A summary SHALL carry at least the process id, `revision`,
`base_version`, `updated_by` and `updated_at`. `deleteDraft` SHALL delete
the row and SHALL leave every `definitions` row as it was.

A summary SHALL also carry three values out of the stored body: `key`,
`label` and `baseLocale`. The engine stores a draft body as authored. Each
value SHALL therefore read `null` where the body holds a value of another
JSON type, or none. The expected type is a string for `key` and
`baseLocale`, and an object for `label`. In the summary's `label`, an entry SHALL stay only when its value is
a string.

#### Scenario: An absent draft reads as undefined

- **WHEN** a caller calls `getDraft` for a process that never had a draft
- **THEN** it returns `undefined` rather than throwing

#### Scenario: The listing omits bodies

- **WHEN** a caller calls `listDrafts`
- **THEN** each entry carries the process id, revision, base version and
  update metadata
- **AND** no entry carries a body

#### Scenario: Discarding a draft leaves published versions intact

- **WHEN** a caller calls `deleteDraft` for a process with published versions
- **THEN** the `drafts` row is gone
- **AND** every `definitions` row for that process stays as it was

#### Scenario: The listing carries the draft's name fields

- **WHEN** a draft's body holds `key: "laptop_pool"`,
  `label: { "en": "Laptop Pool" }` and `baseLocale: "en"`
- **THEN** its summary carries those three values

#### Scenario: A malformed name field reads as null

- **WHEN** a draft's body holds `key: 7`, `label: ["x"]` and no `baseLocale`
- **THEN** its summary carries `key: null`, `label: null` and
  `baseLocale: null`

#### Scenario: A label entry that is not a string drops out

- **WHEN** a draft's body holds `label: { "en": "Pool", "de": 3 }`
- **THEN** its summary's `label` is `{ "en": "Pool" }`

<!-- antislop: allow passive-voice -->

### Requirement: Draft routes are exposed behind the developer role

`src/http/studio-routes.ts` SHALL expose four routes: `GET /drafts`,
`GET /drafts/:processId`, `PUT /drafts/:processId` and
`DELETE /drafts/:processId`. `src/http/server.ts` SHALL dispatch them together
with their CORS preflight. They SHALL stay out of `src/http/routes.ts`, so that
file stays the participant-facing surface.

Every one of these routes SHALL resolve the actor first. `ADMIN_ROLE` alone
SHALL admit all four, with no further role check. Every other actor SHALL
instead need `DEVELOPER_ROLE` or `AUTHOR_ROLE`. One named predicate SHALL
carry that second check, with no intervening policy abstraction. The
predicate SHALL name that one pair, so a later route cannot reach for it and
quietly widen itself.

Holding `DEVELOPER_ROLE` or `AUTHOR_ROLE` alone SHALL NOT admit
`GET /drafts/:processId`, `PUT /drafts/:processId` or
`DELETE /drafts/:processId` for a process that already has a draft or a
published version. The actor SHALL also appear on that process's Developer
list, per the `process-access-roles` capability. This added check does not
apply when `ADMIN_ROLE` already admitted the call, per the paragraph above.

`PUT /drafts/:processId` for a processId with no existing draft and no
published version is a process creation. It SHALL additionally need
`CREATE_ROLE`, on top of `DEVELOPER_ROLE` or `AUTHOR_ROLE`. `ADMIN_ROLE`
grants no exception here, unlike the other three routes above. The
Developer-list check above SHALL NOT apply here either. No Developer list
exists yet for a process that does not exist yet. On success
the engine SHALL add the calling actor to the new process's Developer list.
Neither the draft nor the Developer-list entry SHALL persist without the
other.

`GET /drafts` SHALL return only the drafts of the processes on the actor's
own Developer list. An actor holding `ADMIN_ROLE` SHALL see every draft.

An unresolvable credential SHALL yield 401. A resolved actor holding neither
role SHALL yield 403. The existing `src/http/errors.ts` mapping produces both
answers. An absent draft on `GET /drafts/:processId` SHALL yield 404.

A malformed envelope on a `PUT` SHALL yield 400. A stale revision on a `PUT`
SHALL yield 409. A `PUT`, a `GET` or a `DELETE` failing the Developer-list
check SHALL yield 403. The same holds for a `PUT` failing the `CREATE_ROLE`
check on a new process.

A draft holds unfinished, private work. `system:templates` SHALL still reach
no draft route.

#### Scenario: A developer creates a new process

- **WHEN** an actor holding `system:developer` and `system:create` PUTs a
  draft for a processId with no draft and no published version
- **THEN** the response is 200
- **AND** the actor is on the new process's Developer list

#### Scenario: An author creates a new process

- **WHEN** an actor holding `system:author` and `system:create` PUTs a draft
  for a processId with no draft and no published version
- **THEN** the response is 200
- **AND** the actor is on the new process's Developer list

#### Scenario: The engine refuses process creation without the create role

- **WHEN** an actor holding `system:developer` alone PUTs a draft for a
  processId with no draft and no published version
- **THEN** the response is 403
- **AND** the engine writes no draft

#### Scenario: A developer reads and writes a draft

- **WHEN** an actor holding `system:developer` and on that process's
  Developer list PUTs a draft for an existing process, then GETs it
- **THEN** both responses are 200 and the GET returns what the PUT sent

#### Scenario: An author reads and writes a draft

- **WHEN** an actor holding `system:author` and on that process's Developer
  list PUTs a draft for an existing process, then GETs it
- **THEN** both responses are 200 and the GET returns what the PUT sent

#### Scenario: The engine refuses an unlisted developer

- **WHEN** an actor holds `system:developer`
- **AND** the actor does not appear on that process's Developer list
- **AND** the actor calls `GET`, `PUT` or `DELETE /drafts/:processId` for an
  existing draft
- **THEN** the response is 403

#### Scenario: An admin reaches a draft with no Developer list

- **WHEN** an actor holding `ADMIN_ROLE` calls `GET /drafts/:processId` for a
  process whose Developer list is empty
- **THEN** the response is 200

#### Scenario: The drafts list narrows to the actor's own processes

- **WHEN** an actor holding `system:developer` and on process A's Developer
  list, but not process B's, calls `GET /drafts` while both have drafts
- **THEN** the response lists process A's draft
- **AND** the response omits process B's draft

#### Scenario: An admin sees every draft in the list

- **WHEN** an actor holding `ADMIN_ROLE` calls `GET /drafts` while drafts
  exist for processes the actor is not on the Developer list of
- **THEN** the response lists every one of those drafts

#### Scenario: The engine refuses an actor holding neither authoring role

- **WHEN** an authenticated actor holding neither `system:developer`,
  `system:author`, nor `ADMIN_ROLE` calls any of the four draft routes
- **THEN** the response is 403

#### Scenario: The engine refuses a curator

- **WHEN** an actor holding only `system:templates` calls any of the four draft
  routes
- **THEN** the response is 403

#### Scenario: The engine refuses an anonymous caller

- **WHEN** a request without a resolvable credential reaches any draft route
- **THEN** the response is 401

<!-- antislop: allow trailing-negation -->
<!-- title matches the archived requirement's scenario exactly, per OpenSpec's MODIFIED-block rule. -->
#### Scenario: A stale revision is a conflict, not a 500

- **WHEN** a `PUT /drafts/:processId` from a listed developer carries a
  revision older than the stored one
- **THEN** the response is 409 and the engine leaves the stored draft as it was

#### Scenario: A malformed envelope is a 400

- **WHEN** a `PUT /drafts/:processId` from a listed developer carries a
  non-object `body`, a non-object `layout` or a non-integer `revision`
- **THEN** the response is 400 and the engine writes no draft and changes none

#### Scenario: An absent draft is a 404

- **WHEN** a listed developer calls `GET /drafts/:processId` for a process
  with no draft and a published version
- **THEN** the response is 404

### Requirement: GET /drafts/:processId reports whether the caller may plan a migration

`GET /drafts/:processId`'s response SHALL carry one added field,
`canPlanMigration: boolean`. The engine SHALL compute this field from
`can(actor, "migrate", processId, db)` (see `authorization`), using the
resolved actor and the route's own `processId`. The Studio Versions screen
(see `studio-app`) SHALL read this field to decide whether to offer its
migration-plan control. It SHALL NOT use a role check for that decision.

#### Scenario: A developer's draft response reports true

- **WHEN** an actor holding `system:developer` calls `GET
  /drafts/:processId`
- **THEN** the response carries `canPlanMigration: true`

#### Scenario: An author with no matching grant sees false

- **WHEN** an actor holding only `system:author`, with no scoped `migrate`
  grant for that process, calls `GET /drafts/:processId`
- **THEN** the response carries `canPlanMigration: false`

#### Scenario: An author with a matching grant sees true

- **WHEN** an actor holding only `system:author`, with a scoped `migrate`
  grant for that process, calls `GET /drafts/:processId`
- **THEN** the response carries `canPlanMigration: true`

### Requirement: GET /drafts/:processId reports whether the caller may publish

The response of `GET /drafts/:processId` SHALL carry one further added field,
`canPublish: boolean`. The engine SHALL compute this field from
`can(actor, "publish", processId, db)`, using the resolved actor and the
route's own `processId`. See the `authorization` capability for that
predicate.

The `canPlanMigration` field already takes this shape on the same response.
The engine computes it the same way, for the neighbouring permission.
The studio edit screen SHALL read the new field to decide whether to offer
its Publish control. It SHALL NOT use a role check for that decision.
Neither authoring role implies the publish permission, and a scoped grant
reaches that permission without either role.

The field decides what a client renders. It SHALL NOT relax the publish
route's own gate, which stays exactly as `studio-publish` specifies.

#### Scenario: A developer holding the publish role reads true

- **WHEN** an actor holding `system:developer` and `system:publish` calls
  `GET /drafts/:processId`
- **THEN** the response carries `canPublish: true`

#### Scenario: A developer without the publish role reads false

- **WHEN** an actor holding `system:developer`, without `system:publish` and
  with no scoped `publish` grant for that process, calls
  `GET /drafts/:processId`
- **THEN** the response carries `canPublish: false`

#### Scenario: An author with no matching grant reads false

- **WHEN** an actor holding only `system:author`, with no scoped `publish`
  grant for that process, calls `GET /drafts/:processId`
- **THEN** the response carries `canPublish: false`

#### Scenario: An author with a matching grant reads true

- **WHEN** an actor holding only `system:author`, with a scoped `publish`
  grant naming that process, calls `GET /drafts/:processId`
- **THEN** the response carries `canPublish: true`

#### Scenario: That same grant reads false for another process

- **WHEN** that same actor calls `GET /drafts/:processId` for a different
  process with a saved draft
- **THEN** the response carries `canPublish: false`

### Requirement: The draft listing names the account that last saved each draft

Each entry of `GET /drafts` SHALL carry `updatedByDisplayName` beside
`updatedBy`. Its value SHALL be the display name of the local account whose
id equals `updatedBy`. That name is the account's `display_name`, or its
email while it has none. A disabled account SHALL still resolve. The value
SHALL be `null` when no local account carries that id. The route SHALL
resolve every name in one query.

#### Scenario: A named account resolves to its display name

- **WHEN** an account with the display name "Demo Superuser" saved a draft
- **AND** a listed developer calls `GET /drafts`
- **THEN** that draft's entry carries `updatedByDisplayName: "Demo Superuser"`

#### Scenario: An account without a display name resolves to its email

- **WHEN** an account with no display name and the email `dev@example.test`
  saved a draft
- **THEN** that draft's entry carries
  `updatedByDisplayName: "dev@example.test"`

#### Scenario: An id with no local account resolves to null

- **WHEN** a draft's `updatedBy` names no row in `auth_users`
- **THEN** that draft's entry carries `updatedByDisplayName: null`
- **AND** the response is still 200

### Requirement: A draft keeps named save points beside it

The engine SHALL store a draft's save points in their own table, outside the
draft's body and layout. A save point SHALL hold an opaque id, the process id and a
name. It SHALL hold a copy of the persisted body and layout. It SHALL also hold the
draft revision it copied, the creating actor and the creation time.

A save point SHALL NOT reach a published version or any `definitionHash`. Deleting
a draft SHALL delete its save points in the same transaction. A publish SHALL leave
them alone.

#### Scenario: A save point copies the persisted draft

- **WHEN** an actor creates a save point at the draft's current revision
- **THEN** the save point holds the stored body and layout
- **AND** the draft's body, layout and revision do not move

#### Scenario: A stale revision creates nothing

- **WHEN** an actor creates a save point with a revision the draft has passed
- **THEN** the call raises the draft conflict error
- **AND** the store gains no save point

#### Scenario: The list leaves out each copy

- **WHEN** an actor lists a draft's save points
- **THEN** each entry names its id, name, revision, actor and time, newest first
- **AND** no entry holds a body or a layout

#### Scenario: Discarding a draft removes its save points

- **WHEN** an actor deletes a draft that holds save points
- **THEN** the store holds none for that process

#### Scenario: A hash reads no save point

- **WHEN** a draft holding save points publishes
- **THEN** the version's hash equals the hash of the same body on a draft holding none

#### Scenario: Only the draft module reads the draft's body

- **WHEN** a save point copies or restores a draft
- **THEN** the read and the write run through `src/engine/drafts.ts`

### Requirement: A save point's name and number stay bounded

The engine SHALL trim a name and SHALL refuse an empty one. A name SHALL hold at most
200 characters, and two save points MAY share one. A draft SHALL hold at most 50 save
points. A create or a restore at that bound SHALL raise the request-shape error and
change nothing.

#### Scenario: The bound refuses the fifty-first

- **WHEN** a draft holds 50 save points and an actor creates another
- **THEN** the call raises the request-shape error
- **AND** the draft still holds 50

#### Scenario: The engine refuses an empty name

- **WHEN** an actor creates a save point whose name is empty after trimming
- **THEN** the call raises the request-shape error

### Requirement: Restoring a save point keeps the current work

A restore SHALL run in one transaction, with the draft's row locked first. The
caller SHALL name the revision it read and a name for the current work. A stale
revision SHALL raise the draft conflict error.

The engine SHALL then store the current body and layout as a new save point under
that name. It SHALL write the restored body and layout onto the draft and advance
`revision` by one. It SHALL record the actor and the time, and leave `base_version`
alone. The restored save point SHALL stay.

#### Scenario: A restore puts the old state back and keeps the new one

- **WHEN** an actor restores a save point at the draft's current revision
- **THEN** the draft holds that save point's body and layout at the next revision
- **AND** a new save point holds the body and layout the draft held before

#### Scenario: A stale restore changes nothing

- **WHEN** an actor restores with a revision the draft has passed
- **THEN** the call raises the draft conflict error
- **AND** the draft and its save points stay as they were

#### Scenario: A restore at the bound changes nothing

- **WHEN** a draft holds 50 save points and an actor restores one
- **THEN** the call raises the request-shape error
- **AND** the draft and its save points stay as they were

### Requirement: Save point routes share the draft routes' gate

`src/http/server.ts` SHALL dispatch four routes to `src/http/studio-routes.ts`.

- `GET /drafts/:processId/save-points`
- `POST /drafts/:processId/save-points`
- `POST /drafts/:processId/save-points/:savePointId/restore`
- `DELETE /drafts/:processId/save-points/:savePointId`

Each SHALL take the gate `GET /drafts/:processId` takes for an existing process.
That gate is `ADMIN_ROLE` alone, or an authoring role plus a place on the process's
Developer list.

#### Scenario: An author off the Developer list gets 403

- **WHEN** an actor holding `system:author` calls any save point route for a
  process whose Developer list does not name them
- **THEN** the answer is 403

#### Scenario: An admin passes with no list entry

- **WHEN** an actor holding `system:admin` lists a draft's save points
- **THEN** the answer is 200

### Requirement: Save point routes answer like the draft routes

The list SHALL answer `{ items, limit }`, and each item SHALL name its creating
account where a local one exists. A create SHALL read `{ name, revision }` and answer
201. A restore SHALL read `{ revision, keepName }` and answer 200 with the saved
draft. A delete SHALL answer 204.

No request SHALL carry a body or a layout. A malformed request or the bound SHALL
answer 400. An unknown draft or save point SHALL answer 404. A stale revision SHALL
answer 409.

#### Scenario: Another process's save point reads as absent

- **WHEN** an actor restores or deletes a save point id held by another process
- **THEN** the answer is 404 and neither draft moves

#### Scenario: A stale restore answers 409

- **WHEN** an actor restores with a revision the draft has passed
- **THEN** the answer is 409 with `error.type` equal to `"draft-conflict"`
