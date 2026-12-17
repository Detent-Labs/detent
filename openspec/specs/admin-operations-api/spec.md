<!-- antislop: allow-file all -->
<!-- Every requirement in this corpus uses the same fixed SHALL/WHEN/THEN
     Gherkin grammar, established before antislop existed in this repo.
     Rewriting the prose here would touch content from many prior changes
     for a purely stylistic reason, unrelated to any change this file
     documents. -->

# admin-operations-api Specification

## Purpose

The operator-facing server surface stage 10's first change adds:
`system:admin` gating (defined by, and shared with, the `authorization`
capability), `src/engine/admin-queries.ts` (outbox rows by status, outbox
counts, pending timers, and the two outbox dead-letter repairs — requeue and
discard), and the `/admin/*` routes in their own file,
`src/http/admin-routes.ts`, that expose them. Kept separate from
`src/http/routes.ts`, which stays the participant-facing surface routed by the
`http-wrapper` capability. See the `admin-app` capability for the frontend
that consumes these routes.

## Requirements

### Requirement: A third reserved role gates every operator-facing route

The engine SHALL define `ADMIN_ROLE = "system:admin"` in
`src/auth/authorize.ts`, alongside `PUBLISH_ROLE` and `CANCEL_ANY_ROLE`. It
SHALL check it with the same direct `requireRole` call. There is no policy
engine, no role hierarchy and no extension point. Every `/admin/*` route
SHALL need it, except the data list routes. The `authorization` capability's
`system:datalists` requirement gates those.

The check SHALL run after the actor resolves and before the route reads or
writes anything. An unresolvable credential therefore still gets a 401, and
an insufficient one a 403.

Holding `system:admin` SHALL NOT imply `system:publish` or
`system:cancel-any`; the three roles are independent strings on `Actor.roles`.

<!-- antislop: allow passive-voice - OpenSpec matches a MODIFIED block's scenario names against the live spec, so this heading keeps its wording -->
#### Scenario: An authenticated actor without the role is refused

- **WHEN** a caller requests an `/admin/*` route other than a data list route
- **AND** its credential resolves, and its `roles` lack `"system:admin"`
- **THEN** the response is 403 with a typed error body, and the route runs no
  query and no update

<!-- antislop: allow passive-voice - OpenSpec matches a MODIFIED block's scenario names against the live spec, so this heading keeps its wording -->
#### Scenario: An unresolvable credential is refused before the role is considered

- **WHEN** a caller requests an `/admin/*` route with no resolvable credential
- **THEN** the response is 401

#### Scenario: The role does not imply the other two

- **WHEN** an actor holding only `"system:admin"` requests `POST /processes`
- **THEN** the response is 403, unchanged by this capability

### Requirement: Outbox rows are readable by status

`src/engine/admin-queries.ts` SHALL expose `listOutbox(filter, page, db)`
returning a `Page` of outbox rows, filterable by a set of `status` values and
by `instanceId`, ordered newest-first and keyset-paged on
`(created_at, idempotency_key)` with the same opaque cursor encoding
`listInstances` uses. Absent filters SHALL mean "unfiltered", never an error.

Each row SHALL carry `idempotencyKey`, `instanceId`, `transitionSeq`,
`actionId`, the action's `type`, `status`, `attempts`, `nextAttemptAt`,
`createdAt`, `claimedAt` and `lastError`. The action's `config` SHALL NOT be
included — it may hold credentials, and no operator screen needs it.

The read SHALL be exposed as `GET /admin/outbox`, translating `status`
(repeatable), `instanceId`, `limit` and `cursor` query parameters, rejecting a
`limit` that is not a positive integer as a request error.

#### Scenario: Listing dead letters

- **WHEN** `GET /admin/outbox?status=dead-letter` is requested by an actor
  holding `system:admin`
- **THEN** the response is 200 and carries only rows whose status is
  `dead-letter`

#### Scenario: Repeating the status parameter widens the filter

- **WHEN** `GET /admin/outbox?status=pending&status=dead-letter` is requested
  by an actor holding `system:admin`
- **THEN** rows of both statuses are returned

#### Scenario: Handler config is never returned

- **WHEN** an outbox row whose action carries a `config` is listed
- **THEN** the returned row carries the action's `type` and no `config`

#### Scenario: Paging

- **WHEN** `GET /admin/outbox?limit=2` is requested and more than two rows match
- **THEN** the response carries two rows and a cursor, and requesting the same
  route with that cursor carries the following rows

#### Scenario: Two rows created within the same millisecond page correctly

- **WHEN** two outbox rows were created within the same millisecond of each
  other
- **AND** the read is called with `limit: 1`, returning the newer one and a
  cursor
- **THEN** the older row is returned on the second page, not dropped from the
  walk

### Requirement: Outbox rows are countable by status

`admin-queries.ts` SHALL expose `countOutboxByStatus(db)` returning a count per
distinct `status` value present in the table, so the outbox screen can show the
backlog without paging through it. A status with no rows SHALL simply be absent
from the result rather than reported as zero.

The counts SHALL be carried on the `GET /admin/outbox` response alongside the
page.

#### Scenario: Counts reflect the table

- **WHEN** the outbox holds three `pending` rows and one `dead-letter` row and
  `countOutboxByStatus` is called
- **THEN** it reports `pending: 3` and `dead-letter: 1`

### Requirement: A failing delivery records its error on the outbox row

<!-- antislop: allow synonym-rotation sentence-length em-dash -->
The `outbox` table SHALL carry a nullable `last_error text` column, declared
in its `CREATE TABLE` in `initSchema` with `claimed_at`, `event_id`
and `field_version`. `drainOutbox` SHALL write the failure message onto the row
in both failure branches — the dead-letter branch and the retry branch — and
SHALL clear it to `NULL` on a successful delivery, so the column always
describes the row's current state rather than a historical one.

This SHALL NOT replace or duplicate the `ActionOutcome` written to the record
that enqueued the action. It is a denormalized copy that makes an outbox
listing self-sufficient.

#### Scenario: A transient failure records the error and keeps retrying

- **WHEN** a delivery fails transiently and the row returns to `pending`
- **THEN** the row's `last_error` carries the failure message

#### Scenario: A dead-lettered row carries the error that killed it

- **WHEN** a delivery fails permanently, or exhausts its attempts
- **THEN** the row's status is `dead-letter` and its `last_error` carries the
  failure message

#### Scenario: A successful delivery clears a previous error

<!-- antislop: allow passive-voice long-words -->
- **WHEN** a row that had failed at least once is subsequently delivered
- **THEN** its status is `delivered` and its `last_error` is null

### Requirement: A dead letter can be requeued

`admin-queries.ts` SHALL expose `requeueOutboxRow(idempotencyKey, db)`, which
SHALL set the row's `status` to `pending`, `attempts` to `0`, `next_attempt_at`
to now and `claimed_at` to null, guarded by `WHERE idempotency_key = $1 AND
status = 'dead-letter'`. It SHALL report whether a row was affected.

Resetting `attempts` is required: the row dead-lettered because it reached
`MAX_ATTEMPTS`, so requeueing without the reset would dead-letter again on the
next drain. The `idempotency_key` SHALL be preserved, so a handler that honours
it deduplicates a side effect that already partly happened.

The operation SHALL be exposed as `POST /admin/outbox/:idempotencyKey/retry`,
returning 200 with the updated row, 404 when no such row exists, and 409 when
the row exists but is not a dead letter.

#### Scenario: Requeueing a dead letter

- **WHEN** `POST /admin/outbox/:key/retry` is requested for a `dead-letter` row
  by an actor holding `system:admin`
- **THEN** the row's status is `pending`, its `attempts` is 0, its
  `next_attempt_at` is not in the future, and the next drain pass claims it

#### Scenario: Requeueing a row that is not a dead letter

- **WHEN** `POST /admin/outbox/:key/retry` is requested for a `delivered` row
- **THEN** the response is 409 and the row is unchanged

#### Scenario: Requeueing an unknown row

- **WHEN** `POST /admin/outbox/:key/retry` is requested for an
  `idempotencyKey` that does not exist
- **THEN** the response is 404

### Requirement: A dead letter can be discarded without deleting the row

`admin-queries.ts` SHALL expose `discardOutboxRow(idempotencyKey, db)`, which
SHALL set the row's `status` to `discarded`, guarded by `WHERE idempotency_key
= $1 AND status = 'dead-letter'`, and SHALL report whether a row was affected.
The row SHALL NOT be deleted: `idempotency_key` is the primary key and the
deduplication anchor, so removing it would let a replayed transition re-enqueue
the same action, turning a deliberate discard into a redelivery.

`discarded` SHALL be inert to every existing consumer without a change to it:
`drainOutbox` claims only a due `pending` row or a lease-expired `claimed` row,
and `migrateInstances` locks and remaps every non-`delivered` row of an
instance in `field_version` lock-step while skipping an instance only for a
*live-claimed* row.

The operation SHALL be exposed as `POST /admin/outbox/:idempotencyKey/discard`
with the same 200/404/409 mapping as retry.

#### Scenario: Discarding a dead letter

- **WHEN** `POST /admin/outbox/:key/discard` is requested for a `dead-letter`
  row by an actor holding `system:admin`
- **THEN** the row's status is `discarded` and the row still exists

#### Scenario: A discarded row is never delivered

- **WHEN** the outbox drain runs after a row was discarded
- **THEN** the row is not claimed and its status stays `discarded`

#### Scenario: A discarded row does not block or break a migration

- **WHEN** an instance holding a `discarded` outbox row is migrated
- **THEN** the instance migrates rather than being skipped `pending-actions`,
  and the discarded row's `field_version` is bumped with the rest

### Requirement: Pending timers are readable

`admin-queries.ts` SHALL expose `listPendingTimers(page, db)` returning
running instances whose `next_timer_at` is set, ordered by `next_timer_at`
ascending so the most overdue comes first, keyset-paged. Each entry SHALL carry
`instanceId`, `processId`, `version`, `currentStepId` and `nextTimerAt`.

The read SHALL be available as `GET /admin/timers`, accepting `limit`, `cursor`
and `instanceId`. With `instanceId`, the read SHALL return only that
instance's entry. It SHALL return no entry when the instance is not running or
has no armed timer. The filter SHALL apply before the page limit.

#### Scenario: Overdue timers come first

- **WHEN** `GET /admin/timers` is requested by an actor holding `system:admin`
  and two running instances have `next_timer_at` values in the past and the
  future respectively
- **THEN** the past one is listed before the future one

#### Scenario: Instances with no armed timer are absent

- **WHEN** a running instance has a null `next_timer_at`
- **THEN** it does not appear in the listing

#### Scenario: A non-running instance is absent

- **WHEN** a completed or cancelled instance still carries a `next_timer_at`
- **THEN** it does not appear in the listing

#### Scenario: Two timers armed within the same millisecond page correctly

- **WHEN** two running instances have `next_timer_at` values within the same
  millisecond of each other
- **AND** the read is called with `limit: 1`, returning the more-overdue one
  and a cursor
- **THEN** the other instance is returned on the second page, not duplicated
  from the first

#### Scenario: Filtering by instance finds a timer past the first page

- **WHEN** more running instances with armed timers exist than the `limit`
  allows
- **AND** the instance named by `instanceId` sorts after them all
- **THEN** `GET /admin/timers?instanceId=<id>&limit=1` returns that
  instance's entry

#### Scenario: Filtering by an instance with no armed timer

- **WHEN** `instanceId` names a running instance with a null `next_timer_at`
- **OR** it names a non-running instance
- **OR** it names an unknown id
- **THEN** the response returns an empty item list and no cursor

### Requirement: The operator routes live in their own file

The `/admin/*` handlers SHALL live in `src/http/admin-routes.ts`, separate from
`src/http/routes.ts`, which stays the participant-facing surface. They SHALL
use the same framework-agnostic handler shape (`handleX(...): Promise<HttpResult>`).
They SHALL use the same error-to-status mapping from `src/http/errors.ts`.
The server SHALL dispatch them from `src/http/server.ts` like every other
route. A new error type SHALL join that mapping. No new envelope or CORS
mechanism SHALL exist.

#### Scenario: Errors map through the existing mapping

- **WHEN** an `/admin/*` handler raises `AuthorizationError`
- **THEN** the response is 403 with the same typed error body shape publish
  already produces

#### Scenario: The participant route file gains no admin handler

- **WHEN** a reader opens `src/http/routes.ts`
- **THEN** it contains no `/admin/*` handler

#### Scenario: A policy refusal maps through the same mapping

- **WHEN** an `/admin/*` handler raises the password policy refusal
- **THEN** the response is 422 with type `password-policy` and the `issues`
  list, in the envelope the other issue-bearing refusals use

### Requirement: A registered migration plan can be run from the admin area

`src/http/admin-routes.ts` SHALL expose `POST /admin/migrations/run`. It
SHALL be gated by `system:admin`, like every other `/admin/*` route. It
SHALL accept a JSON body `{ processId, fromVersion, toVersion }`.

The handler SHALL call the existing
`migrateInstances(processId, fromVersion, toVersion, db)`
(`src/engine/migration.ts`) unchanged. It SHALL return that call's
`MigrationResult` (`migrated`/`skipped`/`conflicted`/`failed` instance-id
arrays) as the response body, with status 200.

`fromVersion` and `toVersion` SHALL be coerced to integers with the same
rejection rule `parseVersion` already applies to path segments in
`studio-routes.ts`. A non-integer value SHALL raise `RequestShapeError`,
mapped to a request error. It SHALL NOT be silently coerced or defaulted.

The handler SHALL introduce no new engine logic. Every error
`migrateInstances` raises SHALL pass through the existing `mapError` mapping
unchanged, including `MigrationPlanError` for an unregistered or
unpublished `fromVersion`/`toVersion` pair.

#### Scenario: Running a registered plan

- **WHEN** `POST /admin/migrations/run` is requested by an actor holding
  `system:admin`, naming a `processId`/`fromVersion`/`toVersion` plan
  already registered and frozen (by a prior run, or by
  `PUT /migration-plans/...`)
- **THEN** the response is 200 and its body is the `MigrationResult`
  `migrateInstances` returned, with instance ids grouped
  `migrated`/`skipped`/`conflicted`/`failed`

#### Scenario: No plan registered for the pair

- **WHEN** `POST /admin/migrations/run` is requested for a `processId`/
  `fromVersion`/`toVersion` with no registered migration plan
- **THEN** the response is 409, the same `migration-plan` error type
  `PUT /migration-plans/...` already returns for a `MigrationPlanError`

#### Scenario: A non-integer version is rejected

- **WHEN** `POST /admin/migrations/run` is requested with a `fromVersion` or
  `toVersion` that is not an integer
- **THEN** the response is a request error and `migrateInstances` is not
  called

#### Scenario: An actor without the admin role is refused

- **WHEN** `POST /admin/migrations/run` is requested by an actor whose roles
  do not include `system:admin`
- **THEN** the response is 403 and no instance is migrated

### Requirement: An instance's personal data can be redacted from the admin area

`src/http/admin-routes.ts` SHALL expose `POST
/admin/instances/:id/redact`. It SHALL be gated by `system:admin`, like
every other `/admin/*` route. The handler SHALL call the existing
`redactInstance(instanceId, db, { actor: actor.id })`
(`src/engine/retention.ts`). The actor it passes is the requesting actor
the route already resolves. The audit log's `redact` entries then name
who asked for the redaction.

On success, the response SHALL be status 200 with the redacted instance
summary as its body. A `running` instance SHALL be refused with status
409, type `instance-running`, the `InstanceRunningError` mapping added
to `http/errors.ts`.

#### Scenario: Redacting a completed instance

- **WHEN** `POST /admin/instances/:id/redact` is requested by an actor
  holding `system:admin`, naming a `completed` instance
- **THEN** the response is 200, and the instance's `data` is cleared and
  its comments/attachments are deleted

#### Scenario: Redacting a running instance is refused

- **WHEN** `POST /admin/instances/:id/redact` is requested naming a
  `running` instance
- **THEN** the response is 409 with type `instance-running`, and the
  instance is unchanged

#### Scenario: Redacting twice is idempotent

- **WHEN** `POST /admin/instances/:id/redact` is requested twice for the
  same instance
- **THEN** both responses are 200, and the second call changes nothing

#### Scenario: The redaction names the requesting actor

- **WHEN** an actor holding `system:admin` redacts a completed instance
- **THEN** the audit log's `redact` entries carry that actor's id

#### Scenario: An actor without the admin role is refused

- **WHEN** `POST /admin/instances/:id/redact` is requested by an actor
  whose roles do not include `system:admin`
- **THEN** the response is 403 and `redactInstance` is not called

### Requirement: An instance's audit log is readable from the admin area

`src/http/admin-routes.ts` SHALL expose `GET
/admin/instances/:id/audit`. It SHALL be gated by `system:admin`, like
every other `/admin/*` route. The handler SHALL call the audit-log read
the `instance-audit-log` capability now exposes. It SHALL support the
same `limit`/`cursor` paging query parameters `GET
/instances/:id/record` already accepts.

On success the response SHALL be status 200, its body an `items`/`cursor`
page of audit entries as `instance-audit-log` defines them.

#### Scenario: An admin reads an instance's audit entries

- **WHEN** `GET /admin/instances/:id/audit` is requested by an actor
  holding `system:admin`, naming an instance whose log holds entries
- **THEN** the response is 200 with those entries in `seq` order

#### Scenario: An actor without the admin role is refused

- **WHEN** `GET /admin/instances/:id/audit` is requested by an actor
  whose roles do not include `system:admin`
- **THEN** the response is 403 and no entries are returned

#### Scenario: Paging follows the same cursor convention as the record read

- **WHEN** a page of entries is requested with a `cursor` from a prior
  response
- **THEN** the next page starts immediately after the entry that cursor
  names, with no gap and no repeat

### Requirement: An instance's chain verification is reachable from the admin area

`src/http/admin-routes.ts` SHALL expose `GET
/admin/instances/:id/audit/verify`, gated by `system:admin`. The handler
SHALL call the existing `verifyInstanceChain`
(`src/engine/admin-queries.ts:259`) and SHALL NOT recompute a digest of
its own. The response body SHALL carry `ok` and `failedSeq` exactly as
`verifyInstanceChain` returns them.

This is a separate route from the entry listing above. Paging through
entries this way never triggers a full-chain verification. Verifying
the chain never requires paging through every entry's value.

#### Scenario: An intact chain verifies through the route

- **WHEN** `GET /admin/instances/:id/audit/verify` is requested for an
  instance whose chain is unaltered
- **THEN** the response is 200 with `ok: true` and `failedSeq: null`

#### Scenario: A tampered chain is reported through the route

- **WHEN** `GET /admin/instances/:id/audit/verify` is requested for an
  instance whose audit log was altered outside the application
- **THEN** the response is 200 with `ok: false` and `failedSeq` naming
  the first failing entry

#### Scenario: An actor without the admin role is refused

- **WHEN** `GET /admin/instances/:id/audit/verify` is requested by an
  actor whose roles do not include `system:admin`
- **THEN** the response is 403 and `verifyInstanceChain` is not called
