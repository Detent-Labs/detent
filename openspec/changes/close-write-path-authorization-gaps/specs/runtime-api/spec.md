<!-- antislop: allow-file em-dash long-words negation-habit paragraph-length passive-voice run-ons sentence-length synonym-rotation trailing-negation -->
<!-- Why: MODIFIED and REMOVED blocks repeat live-spec text and headings verbatim; OpenSpec matches them by exact wording. The text this change adds carries none of these findings. -->

## MODIFIED Requirements

### Requirement: Resolve a display-ready view of an instance

`getInstanceView(instanceId, actor, registry, db?)` SHALL return an
`InstanceView` describing the instance's current step, its resolved
fields, and its currently available manual paths, for an instance in
any status. This read uses the ordinary (unlocked) rehydrate path. A
view is read-only, so there is no concurrent writeback for it to race.
`getInstanceView` SHALL take a required `registry: DataSourceRegistry`
parameter, threaded into the `resolveFields` call that resolves the
current step's view.

`getInstanceView` SHALL authorize `actor` against the loaded instance
before returning anything, per the `authorization` capability's
relationship rule, throwing `AuthorizationError` otherwise. That rule
admits `ADMIN_ROLE`, the current claimant, and an eligible candidate
on the current step. It also admits a participant who holds no
revocation. That is the starter, or an actor the instance's principal
set names by id, role or group. On a running instance, a claim or a
candidacy on the current step outranks a revocation.

The `actor` is load-bearing twice: as the authorization subject, and as
the CEL guard context `resolveFields`/`resolveAvailablePaths` evaluate
against. For a caller
without `ADMIN_ROLE`, a failure to load the instance SHALL surface as
that same `AuthorizationError`, so an unrelated caller cannot
distinguish a nonexistent instance from one they may not read. A
caller holding `ADMIN_ROLE` SHALL see the ordinary not-found failure.

When the loaded instance is a test instance (`kind: "test"`, per the
`draft-test-instances` capability), the relationship rule narrows. The
rule SHALL authorize a non-administrative actor only as that test
instance's own `startedBy`. For an ordinary instance, the current step's
claimant or an eligible assignment candidate can read it directly. A test
instance's non-administrative actor SHALL NOT rely on that standing
alone.

This narrowing lets the actor who created a test instance view and drive
it. The `draft-test-instances` capability's studio-only creation route
stamps `startedBy` from the authenticated actor. The caller cannot
supply it. A different actor who merely holds a claim or candidacy on
the test instance cannot read it. That same standing would grant access
to an ordinary instance's real assignment holder. The `ADMIN_ROLE` role
continues to authorize access to a test instance exactly as it does to
an ordinary one.

`fields` SHALL contain exactly the current step's view entries whose
resolved `visible` (literal `boolean`, used as-is, or CEL, evaluated
with total semantics, default `true`) is `true` against
`buildGuardContext(body, instance, actor)`. A field entry carries its
resolved `required`, `readonly`, `span`, and `options`, per the
`data-source-resolution` capability. That capability names three sources
for `options`. Static `FieldDef.options` carries through unchanged. A
`dataSource`-bound field resolves its own at runtime. A field declaring
`format: "person"` and neither of those resolves the body's own
`allowedGroups` expansion. A field resolving invisible SHALL be
omitted entirely, not included with a flag. `span` SHALL be the
matching `ViewField.span`, or `1` when the view declares none.

A view entry is a field entry or a note entry, per the
`definition-contract` capability. Every rule in this requirement that
names a `ViewField` reaches a field entry. A note entry resolves under
the same `visible` rule and carries `kind`, `text`, `group` and `span`
alone.
The "View resolution emits a note in place and withholds a hidden one"
requirement states the rest.

`InstanceView` SHALL also carry `columns`: the current step's
`view.columns`, or `1` when the view declares none. `columns` reports
regardless of `status`, the same way `step` itself does, since it
describes the step's declared layout rather than instance state.

`InstanceView` SHALL also carry `kind` (`"published"` or `"test"`),
mirroring the underlying instance's own `kind`. A caller then renders a
test instance distinctly with no separate lookup.

A `ViewField` whose `ref` resolves to a `FieldDef` of `type: "group"`
(a container, never a leaf value in `instance.data`) SHALL still
appear in `fields` when visible, so a caller can render its
label/grouping, but its `value` SHALL always be `undefined` and its
resolved `required` and `readonly` SHALL always be reported as `false`
regardless of the view's own declaration. It is never part of the
visible-and-required set the required check enforces, nor of the
visible-and-editable set `submitAndTransition` accepts.

A `ViewField` may resolve to a `FieldDef` declaring `technical: true`.
Such a `ViewField` SHALL always resolve `required` as `false` and
`readonly` as `true`, regardless of the view entry's declaration. The
definition contract already forbids a technical field's view entry from
declaring either key. This rule therefore only restates what the
resolved body already means.

Where a body declares `technical: true` on a `type: "group"` field, the
group rule wins: both flags resolve `false`. The compile pass rejects
that pair, so only an uncompiled body reaches it. Type alone keeps a
group ref out of the editable set, whatever `readonly` resolves to.

Such a `ViewField` is never part of the visible-and-required set. It is
also never part of the visible-and-editable set `submitAndTransition`
accepts.

`availablePaths` SHALL contain exactly the manual paths on the current
step whose guard currently holds against `buildGuardContext(body,
instance, actor)`. Paths that don't match are omitted, not flagged. A
guardless manual path is always included (`evalGuard` treats no guard
as satisfied). `availablePaths` SHALL be empty when the instance is
not `running`, when the current step has no manual paths, or when
every manual path's guard is false. `status` is always present, so a
caller can distinguish these cases.

#### Scenario: An unrelated actor is refused before any field resolves

- **WHEN** an authenticated actor with no relationship to the instance
  and no `ADMIN_ROLE` calls `getInstanceView`
- **THEN** it throws `AuthorizationError`, and no data source is
  resolved and no field value is read out

#### Scenario: A related actor reads the view unchanged

- **WHEN** the caller is the instance's starter, its current claimant,
  an eligible candidate on the current step, or holds `ADMIN_ROLE`
- **THEN** the view resolves exactly as it did before this requirement
  changed: same `fields`, same `availablePaths`

#### Scenario: An invisible field is omitted

- **WHEN** a step's view marks a field's `visible` expression false
  against the instance's current data
- **THEN** that field is absent from `fields`

#### Scenario: A group-container field never reports as required

- **WHEN** a step's view references a `FieldDef` of `type: "group"`
  and marks it `required: true`
- **THEN** the resolved field's `required` is `false` and its `value`
  is `undefined`, regardless of the view's declaration

#### Scenario: A technical field never reports as editable

- **WHEN** `getInstanceView` resolves a step's view entry naming a
  `FieldDef` declaring `technical: true`
- **THEN** the resolved field's `required` is `false` and its
  `readonly` is `true`

#### Scenario: A guarded manual path that fails its guard is omitted

- **WHEN** a manual path's guard evaluates false against the instance's
  current data
- **THEN** that path is absent from `availablePaths`

#### Scenario: A guardless manual path is always available

- **WHEN** a manual path on the current step carries no guard
- **THEN** it is present in `availablePaths` regardless of instance data

#### Scenario: View on a non-running instance still resolves

- **WHEN** `getInstanceView` is called for a `completed` or `cancelled`
  instance by an actor with a relationship to it
- **THEN** it returns the instance's `status` and its terminal step's
  resolved `fields`, with `availablePaths` empty

#### Scenario: View on a subprocess wait-state has no available paths

- **WHEN** `getInstanceView` is called for a `running` instance parked on
  a `subprocess` step
- **THEN** `status` is `"running"` and `availablePaths` is empty, since a
  subprocess step's paths are schema-enforced to be automatic, never
  manual

#### Scenario: A dataSource-bound field's view carries its resolved options

- **WHEN** `getInstanceView` is called for an instance parked on a step
  whose visible fields include one bound to a `dataSource`
- **THEN** that field's resolved `options` reflects the data source's
  resolved result, not an empty or undefined list

#### Scenario: A bare person field's view carries its allowedGroups-resolved options

- **WHEN** `getInstanceView` is called for an instance parked on a step
  whose visible fields include one declaring `format: "person"` and neither
  `options` nor `dataSource`
- **THEN** that field's resolved `options` reflects the body's own
  `allowedGroups` expansion, per the `data-source-resolution` capability

#### Scenario: A field's span defaults to 1

- **WHEN** a step's view references a field whose `ViewField` declares
  no `span`
- **THEN** the resolved field's `span` is `1`

#### Scenario: A view's columns default to 1

- **WHEN** a step's view declares no `columns`
- **THEN** `InstanceView.columns` is `1`

#### Scenario: A declared span and column count both resolve

- **WHEN** a step's view declares `columns: 2` and a field's
  `ViewField` declares `span: 2`
- **THEN** `InstanceView.columns` is `2` and that field's resolved
  `span` is `2`

#### Scenario: A test instance's view carries kind "test"

- **WHEN** `getInstanceView` resolves an instance whose `kind` is `"test"`
- **THEN** the returned `InstanceView.kind` is `"test"`

#### Scenario: A published instance's view carries kind "published"

- **WHEN** `getInstanceView` resolves an instance whose `kind` is
  `"published"`
- **THEN** the returned `InstanceView.kind` is `"published"`

#### Scenario: A test instance's own creator retains access

- **WHEN** the caller is a test instance's `startedBy` actor, holding no
  `ADMIN_ROLE`
- **THEN** `getInstanceView` resolves the view exactly as it would for
  that same actor on an ordinary instance they started

#### Scenario: A claimant who is not the creator is refused a test instance

- **WHEN** the caller is a test instance's current step's claimant or an
  eligible assignment candidate
- **AND** the caller is not that test instance's `startedBy` and holds no
  `ADMIN_ROLE`
- **THEN** `getInstanceView` throws `AuthorizationError`, the same
  refusal a caller with no relationship to the instance at all receives

#### Scenario: Administrative access to a test instance is unaffected

- **WHEN** the caller holds `ADMIN_ROLE`
- **THEN** `getInstanceView` resolves a test instance's view exactly as
  it resolves an ordinary instance's

### Requirement: Submit data and trigger a manual transition atomically under a row lock

`submitAndTransition(instanceId, pathId, data, actor, registry, db?)` SHALL,
inside one transaction, read the instance row with a row lock (`SELECT ...
FOR UPDATE`), resolve and hash-verify its pinned `ProcessBody`, and — if the
current step has a declared (non-unset) `instance.assignment` — require
`actor.id === instance.assignment.claimedBy`, throwing `NotClaimedError`
when `claimedBy` is unset and `NotClaimantError` when it is set to a
different actor, before any submission validation runs. A caller who may not
read the instance meets `AuthorizationError` in place of either, as the
`instance-visibility-set` requirement "A typed write refusal reaches readers only" states.

A step with **no** declared `assignment` SHALL NOT thereby be open to every
authenticated actor: the caller must be the instance's starter
(`instance.startedBy === actor.id`) or carry `ADMIN_ROLE`, and SHALL be
rejected with `AuthorizationError` otherwise, before any submission
validation runs. This floor is deliberately weaker than the claimant rule —
starter or operator are the only relationships an assignment-less step
defines — and exists so that omitting one optional authoring key cannot make
a step writable by an actor with no relationship to the instance at all.

Once this check passes, it SHALL validate
`data` against the current step's resolved view (using the required
`registry: DataSourceRegistry` parameter to resolve `dataSource`-bound
fields' options, per the `data-source-resolution` capability) and against
`FieldValidation`, and — on success — commit the data write and the manual
transition on `pathId` atomically via `commitManualTransition`. The row lock
is held for exactly this one commit, not for any subsequent automatic-path
cascade. The call SHALL return the write result that "Submit answers the state
its cascade leaves" states, never the instance.

The row lock exists because a wholesale `data` patch is not protected by the
`transitionSeq` optimistic-concurrency predicate: a concurrent `Action.output`
writeback (`outbox.ts`) patches a single field of `data` without advancing or
checking `transitionSeq`, so a wholesale patch computed from an unlocked read
taken before such a writeback lands, but committed after, would silently
discard it. `submitAndTransition` SHALL NOT use an unlocked read (such as
`store.ts::rehydrate` alone) for the read its commit is based on.

`submitAndTransition` SHALL take `instanceId`, never a caller-supplied
`Instance` snapshot, so the whole read-validate-commit sequence stays inside
one call and one transaction.

Every key in `data` SHALL lie within the current step's visible-and-editable
field set (`visible && !readonly`, excluding any `ViewField` resolving to a
group-container ref, resolved the same way `getInstanceView` resolves
`fields`, against the pre-submission committed data). A key outside that set
SHALL be rejected as `unknown-field` (not present in the resolved view) or
`readonly-field` (present but not editable) without touching the instance.
`submitAndTransition` SHALL reject a key naming a `technical` field the
current step's view resolves visible as `readonly-field`, since that
resolution always reports it `readonly: true`. A technical field the
current step's view does not resolve at all falls under the
`unknown-field` rule above, unchanged.

All located validation issues SHALL be collected into one thrown
`SubmissionValidationError` rather than failing on the first found. Only
once every submitted field passes SHALL the target path's guard be evaluated
against the merged (data applied, not yet committed) instance; a guard that
evaluates false SHALL throw the existing `GuardRefused`, leaving the instance
uncommitted.

After the commit's transaction completes, `submitAndTransition` SHALL run the
resulting instance through `resolveAutomatic` using the ordinary (unlocked)
`db`, matching the transactional granularity every other automatic-cascade
caller already uses. If this cascade raises the engine's existing
`AutomaticCascadeLoop`, the submitted data and the manual transition have
already committed — this is not a rejected submission, and the instance is
left `faulted`.

#### Scenario: A field outside the current view is rejected
- **WHEN** `data` includes a key for a field not visible on the instance's
  current step
- **THEN** it throws `SubmissionValidationError` with an `unknown-field`
  issue for that key, and the instance is uncommitted

#### Scenario: A field marked readonly on the current view is rejected
- **WHEN** `data` includes a key for a field the current step's view marks
  `readonly`
- **THEN** it throws `SubmissionValidationError` with a `readonly-field`
  issue for that key, and the instance is uncommitted

#### Scenario: A group-container field is never an accepted submission key
- **WHEN** `data` includes a key for a `FieldDef` of `type: "group"`, even
  one the current step's view marks visible
- **THEN** it throws `SubmissionValidationError` with an `unknown-field`
  issue for that key

#### Scenario: A technical field is never an accepted submission key
- **WHEN** `data` includes a key for a `FieldDef` declaring
  `technical: true`, even on a step whose view marks it visible
- **THEN** it throws `SubmissionValidationError` with a `readonly-field`
  issue for that key, and the instance is uncommitted

#### Scenario: Multiple validation issues are all reported together
- **WHEN** a submission violates more than one validation rule at once (for
  example, one field fails a type check and another is missing a
  required value)
- **THEN** the thrown `SubmissionValidationError` carries an issue for each
  violation, not only the first

#### Scenario: A valid submission commits data and transition atomically, preserving unrelated fields
- **WHEN** `data` passes every validation rule and the target path's guard
  holds against the merged instance, and the instance's existing `data`
  carries fields not included in this submission
- **THEN** the submitted data is written, every other previously stored field
  remains present, and the manual transition on `pathId` commits in the same
  atomic operation. A read through `getInstanceView` reflects both, and the
  call returns the write result with the new `transitionSeq`

#### Scenario: A submission whose merged guard fails is rejected without commit
- **WHEN** `data` passes every validation rule but the target path's guard
  evaluates false against the merged instance
- **THEN** it throws the existing `GuardRefused` and neither the data nor the
  transition is committed

#### Scenario: Two concurrent submissions serialize rather than racing into a concurrency conflict
- **WHEN** two `submitAndTransition` calls target the same instance concurrently
- **THEN** the row lock serializes them — the second's read blocks until the
  first's transaction commits and then observes the already-committed state,
  so it either succeeds against that new state or fails with whatever
  ordinary error applies to it, not `ConcurrencyConflict`

#### Scenario: An unlocked engine-level commit racing submitAndTransition surfaces a concurrency conflict
- **WHEN** a direct, unlocked engine call (e.g. `executeManualTransition` or
  `fireTimer` holding a stale in-memory `Instance`) commits against the same
  instance concurrently with a `submitAndTransition` call, and
  `submitAndTransition`'s commit lands first
- **THEN** the unlocked call's own commit throws the engine's existing
  `ConcurrencyConflict` when it discovers `transitionSeq` moved out from
  under it

#### Scenario: A concurrent action writeback is not lost
- **WHEN** an `Action.output` writeback into a field outside a submission
  lands on the instance between `submitAndTransition`'s locked read and its
  commit
- **THEN** the writeback's value is present in the instance's `data` after
  the submission commits — the row lock serializes the writeback's own commit
  either fully before or fully after `submitAndTransition`'s transaction, so
  neither can read a state the other is mid-writing

#### Scenario: A cascade loop after a successful submission is not a rejected submission
- **WHEN** `submitAndTransition`'s commit succeeds and the subsequent
  automatic cascade re-enters a step already seen in the same advance
- **THEN** it throws the engine's existing `AutomaticCascadeLoop`, the
  submitted data and manual transition remain committed, and the instance's
  status is `faulted`

#### Scenario: A submission to an unclaimed assigned step is rejected before validation
- **WHEN** the current step has a declared `assignment` with `claimedBy`
  unset, and an actor who may read the instance calls `submitAndTransition`
- **THEN** it throws `NotClaimedError` before any field validation runs, and
  the instance is uncommitted

#### Scenario: A submission by a non-claimant to a claimed step is rejected
- **WHEN** the current step has a declared `assignment` with `claimedBy`
  set to a different actor's id, and the calling actor's id does not match
- **AND** the calling actor may read the instance
- **THEN** it throws `NotClaimantError` before any field validation runs,
  and the instance is uncommitted

#### Scenario: The claimant may submit
- **WHEN** the current step has a declared `assignment` with `claimedBy`
  set to the calling actor's id
- **THEN** the enforcement check passes and submission proceeds to field
  validation as normal

#### Scenario: The starter may submit a step with no declared assignment
- **WHEN** the current step has no `assignment` field and the calling actor
  started the instance
- **THEN** no claim check applies and submission proceeds to field
  validation as normal

#### Scenario: An operator may submit a step with no declared assignment
- **WHEN** the current step has no `assignment` field and the calling actor
  carries `ADMIN_ROLE` without having started the instance
- **THEN** submission proceeds to field validation as normal

#### Scenario: An unrelated actor may not submit a step with no declared assignment
- **WHEN** the current step has no `assignment` field and the calling actor
  neither started the instance nor carries `ADMIN_ROLE`
- **THEN** it throws `AuthorizationError` before any field validation runs,
  and the instance is uncommitted

### Requirement: Save an instance form draft through the runtime API

`saveInstanceDraft(instanceId, data, actor, db?)` SHALL persist the
participant's unfinished form input for a running instance. The input goes into
the per-instance draft of the `instance-form-drafts` capability. It SHALL
authorize the actor by the same relationship rule `submitAndTransition`
enforces. On a step with an assignment, the current claimant alone may save. On
a step without one, the instance starter or an `ADMIN_ROLE` holder may save.
A caller who may not read the instance meets `AuthorizationError` in place of
`NotClaimedError` or `NotClaimantError`, as the `instance-visibility-set` requirement "A typed write refusal reaches readers only" states.

It SHALL reject a non-running instance with `InstanceNotRunningError`, but only
for a caller who may read the instance. Any other caller gets
`AuthorizationError`, as "A write call reveals a finished instance only to a
reader" states. It SHALL store the data leniently, with no field validation,
and record the instance's current step as the draft's step.

#### Scenario: The claimant saves a draft

- **WHEN** the current claimant calls `saveInstanceDraft` on a running,
  assignment-bearing instance
- **THEN** the engine stores the draft with the instance's current step and
  the supplied data

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A non-claimant is refused

- **WHEN** an actor who may read the instance and does not hold the claim
  calls `saveInstanceDraft` on a running, assignment-bearing instance
- **THEN** it throws `NotClaimedError` or `NotClaimantError` and stores
  nothing

#### Scenario: A starter on an assignment-less step saves

- **WHEN** the instance starter calls `saveInstanceDraft` on a running
  instance whose current step declares no assignment
- **THEN** the engine stores the draft

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A non-running instance is refused

- **WHEN** the instance starter, whom no revocation names, calls
  `saveInstanceDraft` on a completed, cancelled, or faulted instance
- **THEN** it throws `InstanceNotRunningError` and stores nothing

#### Scenario: A caller who may not read the instance learns no status

- **WHEN** an actor who may not read a completed instance calls
  `saveInstanceDraft` on it
- **THEN** it throws `AuthorizationError` and stores nothing

### Requirement: Claim the current step of a running instance

`claimStep(instanceId, actor, db?)` SHALL row-lock the instance. When
`status === "running"`, it SHALL require that the current step has a declared
`instance.assignment`. It SHALL require that the actor is an eligible
candidate: `actor.id` or any of `actor.roles` appears in
`assignment.candidates`. It SHALL require that `claimedBy` is unset.

On success it SHALL set `claimedBy = actor.id` and `claimedAt` to the current
time. It SHALL append an `assignment.claimed` `InstanceEvent`. It SHALL return
the write result that "Every write call answers a write result, never the
instance" states.

It SHALL throw `NotAssignedError` when the current step has no declared
`assignment`. It SHALL throw `NotACandidateError` when the actor is not
eligible. It SHALL throw `AlreadyClaimedError` when `claimedBy` is already set.
At the runtime boundary, a caller who may not read the instance meets
`AuthorizationError` in place of each typed error, as the
`instance-visibility-set` requirement "A typed write refusal reaches readers only" states.

At the runtime boundary, a non-running instance throws
`InstanceNotRunningError`, as "An operation targeting a non-running instance is
rejected at the boundary" states. Only the engine function of the same name
returns the instance unchanged, a silent no-op (see
`assignment-claim-release-consolidation`).

The candidate requirement above does not apply to an instance whose `kind` is
`"test"`. There, `claimStep` SHALL admit the instance's `startedBy` actor and
any `system:admin` holder, and nobody else. The `draft-test-instances`
capability states that rule. `NotACandidateError` there means the actor is
neither of those two. A plain candidate who meets it may not read the
instance, so the boundary answers `AuthorizationError` in its place.

#### Scenario: An eligible candidate claims successfully
- **WHEN** an eligible candidate calls `claimStep` on a running instance's
  unclaimed, assignment-bearing current step
- **THEN** it returns the write result with `assignment.claimedBy`
  set to the actor's id

#### Scenario: A non-running instance is a no-op
- **WHEN** the engine's `claimStep` targets an instance whose `status` is not
  `"running"`
- **THEN** it returns the instance unchanged, throws no error and appends no
  `assignment.claimed` event

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A step with no declared assignment cannot be claimed
- **WHEN** a caller who may read the instance calls `claimStep` on it, and its
  current step has no declared `assignment`
- **THEN** it throws `NotAssignedError`

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A non-candidate is rejected
- **WHEN** a non-candidate actor who may read a published instance, such as
  its starter or a past participant, calls `claimStep` on it
- **THEN** it throws `NotACandidateError` and leaves the instance as it was

#### Scenario: A test instance's starter claims without candidacy
- **WHEN** a test instance's starter, matching no candidate, calls
  `claimStep` on its unclaimed, assignment-bearing current step
- **THEN** it returns the write result with `assignment.claimedBy`
  set to that actor's id

#### Scenario: A plain candidate on a test instance gets the opaque refusal
- **WHEN** an eligible candidate who neither started a test instance nor
  holds `system:admin` calls `claimStep` on its current step
- **THEN** it throws `AuthorizationError`, and the assignment stays as it was

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: An already-claimed step is rejected
- **WHEN** a caller who may read the instance calls `claimStep` on a step
  whose `assignment.claimedBy` is already set
- **THEN** it throws `AlreadyClaimedError` and leaves the existing claim as it
  was

### Requirement: Release a claim on the current step of a running instance

`releaseClaim(instanceId, actor, db?)` SHALL row-lock the instance. When
`status === "running"`, it SHALL require `assignment.claimedBy === actor.id`.
On success it SHALL clear `claimedBy` and `claimedAt`, append an
`assignment.released` `InstanceEvent`, and return the write result that "Every
write call answers a write result, never the instance" states.

It SHALL throw `NotClaimantError` when the calling actor does not hold the
claim. A caller who may not read the instance meets `AuthorizationError` in
its place, as the `instance-visibility-set` requirement "A typed write refusal reaches readers only" states. At the runtime boundary, a non-running instance throws
`InstanceNotRunningError`, as "An operation targeting a non-running instance is
rejected at the boundary" states. Only the engine function of the same name
returns the instance unchanged, a silent no-op (see
`assignment-claim-release-consolidation`).

#### Scenario: The claimant releases successfully
- **WHEN** the actor holding the claim calls `releaseClaim`
- **THEN** it returns the write result with `assignment.claimedBy`
  and `assignment.claimedAt` cleared

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A non-claimant is rejected
- **WHEN** an actor who may read the instance and does not hold the current
  claim calls `releaseClaim`
- **THEN** it throws `NotClaimantError` and leaves the existing claim as it was

### Requirement: Delegate the claim on the current step of a running instance

`delegateClaim(instanceId, actor, toActorId, db?)` SHALL row-lock the instance
and check that `assignment.claimedBy === actor.id`. On success it SHALL set
`claimedBy = toActorId` and refresh `claimedAt`. It SHALL append an
`assignment.delegated` `InstanceEvent` and return the write result that "Every
write call answers a write result, never the instance" states.

It SHALL throw `NotClaimantError` when the calling actor does not hold the
claim, the same error `releaseClaim` throws for the same reason. A caller who
may not read the instance meets `AuthorizationError` in place of
`NotClaimantError` or `UnknownDelegateError`, as the
`instance-visibility-set` requirement "A typed write refusal reaches readers only" states. No check validates `toActorId` against
`assignment.candidates`.

`delegateClaim` SHALL check `toActorId` against the local account directory,
but only when the calling actor's own id resolves there. A target the directory
does not hold SHALL raise `UnknownDelegateError`, naming the target. The claim
SHALL stay where it is. A deployment on an external identity provider has no
directory entry for its own actors. The check finds no delegator there and runs
no target check. That condition keeps this rule from rejecting every delegation
in such a deployment.

On an instance whose `kind` is `"test"`, a second check SHALL follow. The
target passes when it is the instance's `startedBy` actor. It also passes when
the local account directory holds it with `system:admin`. Any other target
SHALL raise `AuthorizationError`, and the claim SHALL stay where it is. The
`draft-test-instances` capability states the reason.

Both target checks SHALL run under the same row lock as the claimant check,
and only after it. A caller who does not hold the claim SHALL therefore meet
`NotClaimantError`, whatever target it names. The other order would make this
route answer whether an arbitrary `user_id` exists. Any actor holding a claim
on any instance could ask, one try at a time.

#### Scenario: The claimant delegates successfully

- **WHEN** the actor holding the current claim calls `delegateClaim` and names
  a target actor id
- **THEN** it returns the write result with `assignment.claimedBy`
  set to the target actor's id and `assignment.claimedAt` refreshed

#### Scenario: A non-claimant cannot delegate

- **WHEN** an actor who may read the instance and does not hold the current
  claim calls `delegateClaim`
- **THEN** it throws `NotClaimantError` and leaves the existing claim as it was

#### Scenario: A delegate target need not be an eligible candidate

- **WHEN** `delegateClaim` names a target actor id absent from
  `assignment.candidates` on an ordinary instance
- **THEN** the call still succeeds, and that actor becomes the claimant

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A target outside the directory is rejected

- **WHEN** the calling actor's id resolves in the local account directory,
  and `delegateClaim` names a target id that does not
- **THEN** it throws `UnknownDelegateError`, the claim stays with the calling
  actor, and the engine appends no `assignment.delegated` event

#### Scenario: A non-claimant learns nothing about the target

- **WHEN** an actor who may read the instance and does not hold the current
  claim calls `delegateClaim` with a target id absent from the directory
- **THEN** it throws `NotClaimantError`, the same error it throws for a
  target the directory does hold

#### Scenario: A deployment with no local accounts delegates as before

- **WHEN** the calling actor's id does not resolve in the local account
  directory
- **AND** `delegateClaim` names any target id on an ordinary instance
- **THEN** the call succeeds, exactly as it does today

#### Scenario: A test instance's claim goes only to its starter or an administrator

- **WHEN** the claimant of a test instance's step calls `delegateClaim`
- **AND** the target is neither the instance's starter nor a directory account
  holding `system:admin`
- **THEN** it throws `AuthorizationError`, the claim stays with the calling
  actor, and the engine appends no `assignment.delegated` event

#### Scenario: A test instance's claim goes back to its starter

- **WHEN** an administrator holds the claim on a test instance's step
- **AND** calls `delegateClaim` naming the instance's starter
- **THEN** it returns the write result with `assignment.claimedBy` set to the
  starter's id

### Requirement: An operation targeting a non-running instance is rejected at the boundary

`submitAndTransition`, `claimStep`, `releaseClaim`, and `delegateClaim` SHALL
throw `InstanceNotRunningError` when the target instance's status is not
`running`. The error carries the instance id and the observed status. The check
SHALL run after the call loads the instance under its row lock and before the
engine commits any work. The rejection is therefore exact, and no optimistic
check races it.

Each of the four SHALL report that error to a caller who may read the
instance. Any other caller gets `AuthorizationError`, as "A write call reveals
a finished instance only to a reader" states. The order stays as above. The
status check comes before any claimant guard, and the reader check runs on
the refusal alone.

The engine-level no-op SHALL remain. `commitManualTransition` and
`updateAssignment` keep returning the instance unchanged for a non-running
instance. Internal idempotent re-entry must not throw, for example a timer
firing against an instance a cascade already completed. The runtime boundary
tells only a *caller-initiated* operation.

This rule stops an operation that did nothing from reporting success. Without
the check, a submission against a `cancelled`, `completed` or `faulted`
instance row-locks it and hash-checks its body. The call enforces the claim and
validates the data. It then calls the engine, which returns the untouched
instance. The call commits zero writes and answers a normal `200`, and the
submitted data vanishes. The permanent case is a `faulted` instance, where every
later submission answers success forever.

The concurrent case is the same mistake with a race in front of it. Of two
submissions to the same instance, the loser's data vanishes once the winner's
transition leaves the step. Without the check, the loser hears that it
succeeded. With the check, a loser who may read the instance receives
`InstanceNotRunningError` if the instance no longer runs. Any other loser meets
an ordinary error: a claim error, a validation error, a guard refusal or
`AuthorizationError`. No outcome keeps the loser's data, because the instance
has left the step the data belonged to.

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A submission to a cancelled instance is rejected

- **WHEN** the instance starter, whom no revocation names, calls
  `submitAndTransition` on an instance whose status is `cancelled`
- **THEN** it throws `InstanceNotRunningError` naming that status, and writes
  no data

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A submission to a faulted instance is rejected every time

- **WHEN** the cascade's loop guard parks an instance as `faulted` and the
  starter, whom no revocation names, retries a submission
- **THEN** each retry throws `InstanceNotRunningError` rather than
  answering success

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: Claim and release are rejected the same way

- **WHEN** a caller who may read a non-running instance calls `claimStep` or
  `releaseClaim` on it
- **THEN** it throws `InstanceNotRunningError`, rather than returning the
  instance unchanged

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: Delegate is rejected the same way claim and release are

- **WHEN** a caller who may read a non-running instance calls `delegateClaim`
  on it
- **THEN** it throws `InstanceNotRunningError`. The call runs no claimant
  guard, writes nothing and appends no event

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: The engine-level no-op is unchanged

- **WHEN** an internal caller re-enters `commitManualTransition` or
  `updateAssignment` for a non-running instance
- **THEN** it returns the instance unchanged, as today. The rejection lives
  at the runtime-API boundary and nowhere in the engine

#### Scenario: Of two concurrent submissions, the loser learns it lost

- **WHEN** two `submitAndTransition` calls by a caller who may read the
  instance race, and the winner's transition leaves it non-running
- **THEN** exactly one fulfils and the other rejects with
  `InstanceNotRunningError`, rather than both fulfilling

#### Scenario: A caller who may not read the instance learns no status

- **WHEN** an actor who may not read a cancelled instance calls
  `submitAndTransition` on it
- **THEN** it throws `AuthorizationError` and never `InstanceNotRunningError`

#### Scenario: A non-reader claiming a finished instance learns no status

- **WHEN** an actor who may not read a completed instance calls `claimStep`,
  `releaseClaim` or `delegateClaim` on it
- **THEN** each call throws `AuthorizationError` and never
  `InstanceNotRunningError`

## REMOVED Requirements

### Requirement: A write call answers a write result, never the instance

**Reason**: Submit joins the calls that answer a write result. One base
scenario, "A candidate on a test instance claims and reads no data", states a
claim that `draft-test-instances` now refuses. A MODIFIED block cannot drop
that scenario.

**Migration**: Three requirements replace it and keep every other scenario:

- "Every write call answers a write result, never the instance"
- "A write call authorizes no read"
- "Submit answers the state its cascade leaves"

## ADDED Requirements

### Requirement: Every write call answers a write result, never the instance

`submitAndTransition`, `cancelInstance`, `claimStep`, `releaseClaim` and
`delegateClaim` SHALL return a write result. It SHALL carry `instanceId`,
`status` and `transitionSeq`, plus `assignment` while the instance runs and has
one. It SHALL have no other member of the instance, and no stored `null`
assignment.

A caller who needs the instance reads it through `getInstanceView`, which
applies the read rule.

#### Scenario: Cancel returns no instance data

- **WHEN** a holder of `system:cancel-any` cancels a running instance
- **THEN** the result carries `instanceId`, `status` `cancelled` and
  `transitionSeq`
- **AND** the result has no `data` member and no `startedBy` member

#### Scenario: Release and delegate answer the same shape

- **WHEN** the claimant releases the claim, or delegates it
- **THEN** each call returns the write result with the new `assignment`
- **AND** neither result has a `data` member

### Requirement: A write call authorizes no read

A write call SHALL authorize the actor to change an instance, never to read it.
Three callers write without a read right: a `system:cancel-any` holder, a
stored `cancel` grant's holder, and a revoked starter. The
write result gives each of them what the call changed and nothing else.

#### Scenario: Cancelling a completed instance returns no data

- **WHEN** a holder of `system:cancel-any`, who may not read the instance,
  cancels a completed instance
- **THEN** the call returns the write result with `status` `completed`
- **AND** the result has no `assignment` member
- **AND** the engine changes nothing on the instance

### Requirement: Submit answers the state its cascade leaves

`submitAndTransition` SHALL return the write result for the state its
automatic cascade leaves. When that cascade raises `AutomaticCascadeLoop`, the
call SHALL still throw it, and the transition SHALL stay committed.

#### Scenario: Submit answers the write result

- **WHEN** the claimant submits data that moves the instance to its next step
- **THEN** the call returns `instanceId`, `status` and the new
  `transitionSeq`
- **AND** the result carries the next step's `assignment` when that step
  declares one
- **AND** the result has no `data` member and no `currentStepId` member

#### Scenario: A submission that completes the instance answers no assignment

- **WHEN** a submission moves the instance onto a terminal step that declares
  an assignment
- **THEN** the result carries `status` `completed` and no `assignment` member
