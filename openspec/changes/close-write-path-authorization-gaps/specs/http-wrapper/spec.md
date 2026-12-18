<!-- antislop: allow-file em-dash long-words negation-habit passive-voice run-ons sentence-length synonym-rotation trailing-negation -->
<!-- Why: MODIFIED and REMOVED blocks repeat live-spec text and headings verbatim; OpenSpec matches them by exact wording. The text this change adds carries none of these findings. -->

## MODIFIED Requirements

### Requirement: A non-claimant's delegation try maps to 403

`NotClaimantError` thrown by `delegateClaim` SHALL map to `403` with
`error.type` equal to `"not-claimant"`, the same mapping `/release`
already uses for the same error. A caller who may not read the instance gets
`403` with `error.type` equal to `"authorization"` instead.

#### Scenario: A non-claimant's delegation try maps to 403

- **WHEN** a caller who may read the instance and does not hold the current
  claim calls `POST /instances/:instanceId/delegate`
- **THEN** the response is `403` with `error.type` equal to
  `"not-claimant"`

### Requirement: An operation against a non-running instance maps to 409

A delegation try against an instance whose status is not `running` SHALL
map to `409`, with `error.type` equal to `"instance-not-running"`. This
matches submit, claim, and release. The `409` reaches a caller who may read
the instance. Any other caller gets `403` with `error.type` equal to
`"authorization"`.

#### Scenario: A delegation against a non-running instance maps to 409

- **WHEN** a caller who may read the instance calls
  `POST /instances/:instanceId/delegate` on an instance whose status is not
  `running`
- **THEN** the response is `409` with `error.type` equal to
  `"instance-not-running"`

### Requirement: A delegation to an unknown target maps to 422

`UnknownDelegateError` thrown by `delegateClaim` SHALL map to `422` with
`error.type` equal to `"unknown-delegate"`. The response SHALL carry the
error's message, which names the target id.

Every typed Runtime API Layer error has a status in `src/http/errors.ts`. An
error with no entry there falls to `500` with a message-free body. That body
tells an operator nothing about a target they mistyped.

`422` is the status this wrapper already gives a request whose shape is
right. The engine refuses its content, not its shape.

The browser package (`packages/web/src/api`) SHALL carry the same type. The
screen offering delegation then prints the message. It does not print a
generic internal error.

#### Scenario: An unknown delegate target maps to 422

- **WHEN** the claimant calls `POST /instances/:instanceId/delegate` from a
  deployment whose own actor ids resolve in the local account directory
- **AND** the `toActorId` it names does not resolve there
- **THEN** the response is `422` with `error.type` equal to
  `"unknown-delegate"`, and the body carries a message naming the target

#### Scenario: A non-claimant still gets 403

- **WHEN** a caller who may read the instance and does not hold the claim
  calls `POST /instances/:instanceId/delegate` with a `toActorId` the
  directory does not hold
- **THEN** the response is `403` with `error.type` equal to
  `"not-claimant"`, unchanged by the target

### Requirement: List instances over HTTP

The HTTP wrapper SHALL expose the instance listing read as `GET /instances`. It
SHALL translate query parameters to the read's filters. The parameters are
`processId`, `status` (repeatable, one value per accepted status),
`currentStepId`, `startedBy`, `claimedBy`, `assignedTo`, `version`,
`excludeInstanceId`, `createdAfter` and `createdBefore`, plus `limit` and
`cursor`. An absent parameter SHALL mean "unfiltered", never an error.

The route SHALL reject a malformed parameter as a request error rather than
ignoring it. That covers a `limit` or a `version` that is not a positive
integer. It covers a `status` value that is not an instance status. It also
covers a `createdAfter` or a `createdBefore` that is not an ISO-8601 instant.

The route SHALL reject a `version` parameter carrying no `processId` as a
request error. The `instance-query` capability requires that pairing. The route
enforces it before the read runs.

The route SHALL expose no `dataWhere` parameter. The `instance-data-query`
capability's comparisons reach the Runtime API Layer reads in process. The
route that carries them over HTTP arrives with the consumer that reads them.

It SHALL first resolve the actor through the injected `ActorResolver`, like
every other route. See "Every route rejects a missing or invalid bearer token
when the JWT resolver is active".

The route SHALL additionally accept a `scope` query parameter. Its recognized
values are `"mine"`, `"started"` and `"all"`. The route SHALL reject any other
value as a request error. An omitted `scope` SHALL resolve to `"all"`. That is
what an omitted `scope` has always meant, so an existing request's meaning
never narrows silently.

`scope=all`, explicit or by omission, SHALL rest on the process-scoped
`"read"` gate rather than on a flat role test.

Where the request names a `processId`, the route SHALL call
`requirePermission` with `"read"` over that process, before applying the
filter. An actor holding `ADMIN_ROLE` passes by the reserved-role
short-circuit, reading no grant row. An actor holding a `"read"` grant over
that process passes by the grant. Any other authenticated actor receives 403.

Where the request names no `processId`, the route SHALL keep requiring
`ADMIN_ROLE` through `requireRole`. A process-scoped grant cannot answer a
query naming no process. This capability adds no result-set predicate over
the processes an actor holds a grant over. A grant holder therefore names the
process it holds.

This stays a **BREAKING** tightening of a route once open to every
authenticated actor. It takes no answer away from an account that had one.
Every account reaching the unfiltered listing holds `ADMIN_ROLE`, which
short-circuits the gate. The other filters do not affect the check: narrowing
an unfiltered listing does not make it a participant's own listing.

Under `scope=mine` the route SHALL need no role. It SHALL derive
`assignedTo` from the resolved actor rather than from a query parameter. It
SHALL derive that actor's roles the same way, for `instance-query`'s
role-matching half of the inbox predicate. It SHALL reject a request combining
`scope=mine` with an explicit `assignedTo` value as a request error. The two
are alternatives, never combined.

`scope=started` needs no role either. The route SHALL derive `startedBy` from
the resolved actor rather than from a query parameter. It SHALL reject a
request combining `scope=started` with an explicit `startedBy` value as a
request error. That is the rule `scope=mine` already carries for `assignedTo`.

Under `scope=mine` the route SHALL also withhold an instance from a caller
whom a revocation names on it. A live assignment on a running instance keeps
the row. The route sets that term for non-administrators only, per "A
revocation holds on the mine scope" in `instance-visibility-set`.

Under `scope=started` the route SHALL withhold an instance from its starter
while a revocation names that starter. On a running instance, a claim the
actor holds, or a candidacy on an unclaimed step, outranks the revocation. The route sets that term for
non-administrators only, so an `ADMIN_ROLE` holder keeps every instance they
started. Beyond it the scope does not add an assignment predicate, per "A
revocation holds on the started scope" in `instance-visibility-set`. So the
scope lists what a `GET /instances/:id` would answer for.

An explicit `assignedTo` SHALL still narrow the page conjunctively, as it does
under `scope=all`. It reaches nothing outside what the caller started, so it
needs no role of its own.

The response SHALL carry the page of summaries and the next cursor. The cursor
is absent on the last page.

`scope=all` SHALL set `instance-query`'s `includeDegraded` filter, since that
scope already passes the `"read"` gate. An instance whose summary the read cannot
produce then comes back as a degraded item, per that capability's own
requirement. Neither `scope=mine` nor `scope=started` SHALL set it. Under
either of those the page omits such an instance instead. No degraded item
represents it, and the response still carries no error over it.

#### Scenario: Listing with no query parameters

- **WHEN** a caller requests `GET /instances` with a resolvable credential
  holding `system:admin`
- **THEN** the response is 200 and carries every instance summary, subject to
  the default limit

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: An omitted scope without the admin role is refused

- **WHEN** a caller requests `GET /instances` with a resolvable credential that
  does not hold `system:admin`
- **THEN** the response is 403 and the route performs no listing read

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: scope=all without the admin role is refused

- **WHEN** a caller requests `GET /instances?scope=all` with a resolvable
  credential that does not hold `system:admin`
- **THEN** the response is 403

#### Scenario: A read grant admits scope=all over the named process

- **WHEN** `GET /instances?scope=all&processId=P` is requested with a
  resolvable credential that does not hold `system:admin`
- **AND** the store holds a `"read"` grant over P to one of that actor's roles
- **THEN** the response is 200 and carries that process's instance summaries

#### Scenario: A read grant over another process does not admit this one

- **WHEN** `GET /instances?scope=all&processId=P` is requested with a
  resolvable credential that does not hold `system:admin`
- **AND** the store holds a `"read"` grant over Q alone to that actor's roles
- **THEN** the response is 403

#### Scenario: A grant holder still names the process

- **WHEN** `GET /instances?scope=all` with no `processId` is requested with a
  resolvable credential that does not hold `system:admin`
- **AND** the store holds a `"read"` grant over P to one of that actor's roles
- **THEN** the response is 403

#### Scenario: scope=mine needs no role

- **WHEN** a caller requests `GET /instances?scope=mine` with a resolvable
  credential holding no reserved role
- **THEN** the response is 200 and carries that actor's assignments

#### Scenario: Listing an actor's inbox

- **WHEN** a caller requests `GET /instances?assignedTo=user-1&status=running`
  with a resolvable credential holding `system:admin`
- **THEN** the response carries the running instances `user-1` holds or can
  claim, and no others

#### Scenario: An unrecognized scope value is a request error

- **WHEN** a caller requests `GET /instances?scope=sideways` with a resolvable
  credential
- **THEN** the response is 400 with a typed error body

#### Scenario: scope=mine rejects an explicit assignedTo

- **WHEN** a caller requests `GET /instances?scope=mine&assignedTo=user-1` with
  a resolvable credential
- **THEN** the response is a request error, and the route applies neither value

#### Scenario: Repeating the status parameter widens the filter

- **WHEN** a caller requests `GET /instances?status=running&status=cancelled`
  with a resolvable credential holding `system:admin`
- **THEN** the response carries instances of both statuses

#### Scenario: Paging over HTTP

- **WHEN** a caller requests `GET /instances?limit=2` with a resolvable
  credential holding `system:admin`, and more than two instances exist
- **THEN** the response carries two summaries and a cursor
- **AND** the same route with that cursor carries the following summaries

#### Scenario: An unparseable limit is a request error

- **WHEN** a caller requests `GET /instances?limit=abc` with a resolvable
  credential
- **THEN** the response is 400 with a typed error body

#### Scenario: An unknown status value is a request error

- **WHEN** a caller requests `GET /instances?status=sideways` with a resolvable
  credential
- **THEN** the response is 400 with a typed error body

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: An unresolvable credential is rejected before the filter is even parsed

- **WHEN** a caller requests `GET /instances`, with or without query
  parameters, and carries no resolvable credential
- **THEN** the response is 401 and the route performs no listing read

#### Scenario: An admin-scoped listing surfaces a degraded item

- **WHEN** a caller requests `GET /instances`, or `?scope=all`, with a
  resolvable credential holding `system:admin`
- **AND** the read cannot produce one matched instance's summary
- **THEN** the response is 200
- **AND** that instance's item is a degraded summary
- **AND** every other instance in the page returns as a normal summary

#### Scenario: A scope=mine listing never surfaces a degraded item

- **WHEN** a caller requests `GET /instances?scope=mine` with a resolvable
  credential
- **AND** the read cannot produce the summary of one instance among that
  actor's own assignments
- **THEN** the response is 200
- **AND** the page omits that instance
- **AND** no item in the page is a degraded summary

#### Scenario: scope=started needs no role

- **WHEN** a caller requests `GET /instances?scope=started` with a resolvable
  credential holding no reserved role
- **THEN** the response is 200 and carries the instances that actor started

#### Scenario: scope=started rejects an explicit startedBy

- **WHEN** a caller requests `GET /instances?scope=started&startedBy=user-1`
  with a resolvable credential
- **THEN** the response is a request error, and the route applies neither value

#### Scenario: scope=started ignores the assignment

- **WHEN** an actor started an instance whose current step names another actor
  as its only candidate
- **AND** that actor requests `GET /instances?scope=started`
- **THEN** the page carries that instance

#### Scenario: scope=started carries a finished case

- **WHEN** an actor started an instance that has since completed, and another
  that an operator has since cancelled
- **AND** that actor requests `GET /instances?scope=started`
- **THEN** the page carries both

#### Scenario: scope=started never carries another actor's case

- **WHEN** two actors have each started an instance
- **AND** one of them requests `GET /instances?scope=started`
- **THEN** the page carries that actor's own instance alone

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A degraded summary is absent under scope=started

- **WHEN** a caller requests `GET /instances?scope=started` with a resolvable
  credential
- **AND** the read cannot produce the summary of one instance that actor
  started
- **THEN** the response is 200
- **AND** the page omits that instance
- **AND** no item in the page is a degraded summary

#### Scenario: Filtering by version over HTTP

- **WHEN** a caller requests `GET /instances?processId=p1&version=2` with a
  resolvable credential holding `system:admin`
- **THEN** the response carries the instances of `p1` pinned to version 2
- **AND** it omits an instance of `p1` pinned to version 1

#### Scenario: An unparseable version is a request error

- **WHEN** a caller requests `GET /instances?processId=p1&version=abc` with a
  resolvable credential
- **THEN** the response is 400 with a typed error body

#### Scenario: A dataWhere query parameter reaches no filter

- **WHEN** a caller requests `GET /instances` with a `dataWhere` query
  parameter, holding `system:admin`
- **THEN** the route passes no `dataWhere` to the read

#### Scenario: A version parameter with no processId is a request error

- **WHEN** a caller requests `GET /instances?version=2` with a resolvable
  credential holding `system:admin`
- **THEN** the response is 400 with a typed error body

#### Scenario: Excluding one instance by id over HTTP

- **WHEN** a caller requests `GET /instances?excludeInstanceId=inst-1` with a
  resolvable credential holding `system:admin`
- **THEN** the page omits `inst-1`
- **AND** it carries every other matching instance

#### Scenario: Bounding by creation time over HTTP

- **WHEN** a caller passes `createdAfter` and `createdBefore` as ISO-8601
  instants
- **THEN** the page carries the instances created inside that window

#### Scenario: A malformed creation bound is a request error

- **WHEN** a caller requests `GET /instances?createdAfter=yesterday` with a
  resolvable credential
- **THEN** the response is 400 with a typed error body

### Requirement: Typed Runtime API Layer errors map to specific HTTP statuses

The HTTP layer SHALL map each of the following errors thrown by the Runtime
API Layer to the given HTTP status and body shape.

Any other thrown value SHALL map to `500` with `{ error: { type: "internal" } }`
and **no** `message`, and SHALL be logged server-side with its message, its
stack, and the request's method and path. An unrecognized throw carries text
the engine did not choose to expose — a `Bun.sql` error names relations,
columns and constraints; a plugin handler's error names whatever it likes — so
the client learns the request failed and the operator learns why. The
message-free body is the shape `ConcurrencyConflict` already uses.

The Runtime API Layer's not-found conditions ("instance not found", "no
published body for process ...") SHALL be thrown as a typed `NotFoundError`
rather than as plain `Error`s, and SHALL keep mapping to `500` with a message
— unchanged behavior, now pinned to the engine's intent instead of to the
absence of a mapping.

| Thrown | Status | Body |
|---|---|---|
| `SubmissionValidationError` | `422` | `{ error: { type: "validation", issues } }` |
| `GuardRefused` | `409` | `{ error: { type: "guard-refused", message } }` |
| `ConcurrencyConflict` | `409` | `{ error: { type: "concurrency-conflict" } }` |
| `InstanceNotRunningError` | `409` | `{ error: { type: "instance-not-running", message } }` |
| `NotFoundError` | `500` | `{ error: { type: "internal", message } }` |
| `PinMismatch` | `500` | `{ error: { type: "internal", message } }` |
| `RequestShapeError` | `400` | `{ error: { type: "request-shape", message } }` |
| `ActorResolutionError` | `401` | `{ error: { type: "actor-resolution", message } }` |
| `AuthorizationError` | `403` | `{ error: { type: "authorization", message } }` |
| `NotAssignedError` | `403` | `{ error: { type: "not-assigned", message } }` |
| `NotACandidateError` | `403` | `{ error: { type: "not-a-candidate", message } }` |
| `AlreadyClaimedError` | `403` | `{ error: { type: "already-claimed", message } }` |
| `NotClaimedError` | `403` | `{ error: { type: "not-claimed", message } }` |
| `NotClaimantError` | `403` | `{ error: { type: "not-claimant", message } }` |

The Runtime API Layer throws `InstanceNotRunningError` and the five claim
errors above to a caller who may read the instance. A caller who may not read
it gets `AuthorizationError` instead, per the `instance-visibility-set`
requirement "A typed write refusal reaches readers only". The mapping itself
does not change.

#### Scenario: A submission validation failure maps to 422
- **WHEN** `POST /instances/:instanceId/submit` data fails field validation
- **THEN** the response is `422` with `error.type` equal to `"validation"`
  and `error.issues` carrying the located issues

#### Scenario: A guard refusal maps to 409
- **WHEN** a submission's target path guard evaluates false against the
  merged data
- **THEN** the response is `409` with `error.type` equal to
  `"guard-refused"`

#### Scenario: A concurrency conflict maps to 409
- **WHEN** a submission's underlying commit raises `ConcurrencyConflict`
- **THEN** the response is `409` with `error.type` equal to
  `"concurrency-conflict"`

#### Scenario: A typed "not found" error maps to 500, not 404
- **WHEN** a request targets an `instanceId` or `processId` that resolves
  to no stored instance or published definition, which the Runtime API
  Layer signals as `NotFoundError`
- **THEN** the response is `500` with `error.type` equal to `"internal"`
  and `error.message` carrying the error text — not `404`

#### Scenario: An unexpected internal failure discloses nothing and is logged
- **WHEN** a route raises a value that matches no mapping — a database error,
  a plugin handler's throw, a programming fault
- **THEN** the response is `500` with `error.type` equal to `"internal"` and
  **no** `error.message`, and the server logs the error, its stack, and the
  request's method and path

#### Scenario: An operation against a non-running instance maps to 409
- **WHEN** a caller who may read an instance whose status is not `running`
  submits to it, claims its step or releases its claim
- **THEN** the response is `409` with `error.type` equal to
  `"instance-not-running"`, and nothing is written

#### Scenario: An unresolvable credential maps to 401
- **WHEN** a request's credential cannot be resolved by the injected
  `ActorResolver`
- **THEN** the response is `401` with `error.type` equal to
  `"actor-resolution"`

#### Scenario: A resolved actor lacking a required role maps to 403
- **WHEN** a request's resolved `Actor` does not carry the role a route
  requires (`system:publish` for publish, `system:cancel-any` for cancel)
- **THEN** the response is `403` with `error.type` equal to `"authorization"`

#### Scenario: A claim attempt on a step with no declared assignment maps to 403
- **WHEN** a caller who may read the instance calls
  `POST /instances/:instanceId/claim` on a step with no declared `assignment`
- **THEN** the response is `403` with `error.type` equal to `"not-assigned"`

#### Scenario: A claim attempt by a non-candidate maps to 403
- **WHEN** `POST /instances/:instanceId/claim` on a published instance is
  called by an actor who is not an eligible candidate
- **AND** that actor may read the instance, as its starter or a past
  participant
- **THEN** the response is `403` with `error.type` equal to
  `"not-a-candidate"`

#### Scenario: A claim attempt on an already-claimed step maps to 403
- **WHEN** a caller who may read the instance calls
  `POST /instances/:instanceId/claim` on a step another actor already claimed
- **THEN** the response is `403` with `error.type` equal to
  `"already-claimed"`

#### Scenario: A submission to an unclaimed assigned step maps to 403
- **WHEN** a caller who may read the instance calls
  `POST /instances/:instanceId/submit` on a step with a declared assignment
  and no current claim
- **THEN** the response is `403` with `error.type` equal to `"not-claimed"`

#### Scenario: A submission by a non-claimant maps to 403
- **WHEN** a caller who may read the instance calls
  `POST /instances/:instanceId/submit` on a step another actor claimed
- **THEN** the response is `403` with `error.type` equal to
  `"not-claimant"`

#### Scenario: A release attempt by a non-claimant maps to 403
- **WHEN** `POST /instances/:instanceId/release` is called by an actor who
  may read the instance and does not hold the current claim
- **THEN** the response is `403` with `error.type` equal to
  `"not-claimant"`

#### Scenario: A stranger's claim maps to the opaque 403
- **WHEN** an actor who may not read a running instance calls
  `POST /instances/:instanceId/claim` on its assignment-bearing current step
- **THEN** the response is `403` with `error.type` equal to `"authorization"`,
  not `"not-a-candidate"`

#### Scenario: A stranger's claim on a finished instance maps to the opaque 403
- **WHEN** an actor who may not read a completed instance calls
  `POST /instances/:instanceId/claim` on it
- **THEN** the response is `403` with `error.type` equal to `"authorization"`,
  not `409`

## REMOVED Requirements

### Requirement: Submit data and trigger a manual transition over HTTP

**Reason**: The route now answers the write result. The base scenario "A
valid submission commits and returns the updated instance" states the old
body. A MODIFIED block cannot drop it.

**Migration**: "Submit over HTTP answers the write result" replaces it.

### Requirement: A cascade loop after a committed submission returns the resulting faulted view, not an error

**Reason**: The cascade-loop branch now answers the write result. The
requirement's name and its one scenario both state the view.

**Migration**: "A cascade loop after a committed submission answers the faulted write result" replaces it.

## ADDED Requirements

### Requirement: Submit over HTTP answers the write result

`POST /instances/:instanceId/submit` SHALL call `submitAndTransition` with
the resolved actor, the body's `pathId` and `data`, and the injected
`DataSourceRegistry`. On success it SHALL return `200 OK` with the write
result as the JSON body, with no envelope.

The write result is the `runtime-api` shape, and it has no `data`. A
caller who needs the instance reads `GET /instances/:instanceId`, which
applies the read rule.

#### Scenario: A valid submission commits and answers the write result
- **WHEN** a `POST /instances/:instanceId/submit` request carries `data`
  that passes validation and a `pathId` whose guard holds
- **THEN** the response is `200` and the body carries `instanceId`, `status`
  and the new `transitionSeq`
- **AND** the body has no `data` member and no `currentStepId` member

### Requirement: A cascade loop after a committed submission answers the faulted write result

When the post-commit cascade of `submitAndTransition` raises
`AutomaticCascadeLoop`, the submit route SHALL NOT answer an error. The
transition has committed. The route SHALL load the instance's state and return
`200 OK` with its write result, whose `status` reads `"faulted"`.

That load applies no read rule. A failure of the load SHALL map through the
ordinary error mapping.

#### Scenario: A cascade loop surfaces as a 200 with a faulted write result
- **WHEN** a submission commits, and the automatic cascade after it
  re-enters a step it already passed, raising `AutomaticCascadeLoop`
- **THEN** the response is `200`, and the body is the write result with
  `status` equal to `"faulted"`
- **AND** the body has no `data` member
