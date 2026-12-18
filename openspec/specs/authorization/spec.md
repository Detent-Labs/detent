# authorization Specification

## Purpose

Gates the process-admin, operator-facing, and studio HTTP operations that
carry no permission check of their own behind a reserved role on the
already-resolved `Actor`: publishing a process definition, cancelling an
arbitrary instance, the unfiltered instance listing, an instance's merged
record, every `/admin/*` route, and every studio route. Cancelling one's
*own* instance, and a developer reading the record of an instance they
started through Studio's Player, are each a separate, narrower path this
capability does not gate — see "An instance's starter may cancel it without
the reserved role" and "A developer may read the record of an instance they
started, without the reserved role" below.
Built on top of `actor-resolution`/`jwt-authentication`/`local-user-accounts`:
those capabilities establish *who* the caller is; this one decides whether
that identity may perform an administrative, operator-facing, or authoring
operation. Deliberately minimal — a fixed set of reserved role strings,
checked directly at each call site that needs one, with no policy engine,
role hierarchy, or pluggable extension point. See the `http-wrapper`
capability for how the resulting `403` surfaces over HTTP.

## Requirements

### Requirement: Reserved role constants gate process-admin operations

The engine SHALL define ten reserved role strings in `src/auth/authorize.ts`:

- `PUBLISH_ROLE = "system:publish"`
- `CANCEL_ANY_ROLE = "system:cancel-any"`
- `ADMIN_ROLE = "system:admin"`
- `DEVELOPER_ROLE = "system:developer"`
- `REPORTS_ROLE = "system:reports"`
- `DATALISTS_ROLE = "system:datalists"`
- `TEMPLATES_ROLE = "system:templates"`
- `AUTHOR_ROLE = "system:author"`
- `CREATE_ROLE = "system:create"`
- `OWNER_ROLE = "system:owner"`

These SHALL be the only roles this capability defines. No role hierarchy,
wildcard or general permission model SHALL exist. In particular no one of them
SHALL imply any other.

The `system:` prefix is a naming convention only. It marks these
engine-reserved roles off from the free-form business roles a deployment
assigns for `Step.assignment`, such as `"finance-approver"`. Nothing enforces
the prefix structurally, since `Actor.roles` and `auth_users.roles` stay plain
`string[]`.

`CREATE_ROLE` gates creating a brand-new process, alongside `DEVELOPER_ROLE`
or `AUTHOR_ROLE`. The `process-drafts` capability states that rule. `OWNER_ROLE`
is the eligibility rule for a process's Owner list. The `process-access-roles`
capability states that rule. Neither role reaches any other gated operation.

#### Scenario: The module exports the reserved role constants

- **WHEN** a reader inspects `src/auth/authorize.ts` for its exports
- **THEN** it exports `PUBLISH_ROLE` with value `"system:publish"`,
  `CANCEL_ANY_ROLE` with value `"system:cancel-any"`, `ADMIN_ROLE` with value
  `"system:admin"`, `DEVELOPER_ROLE` with value `"system:developer"`,
  `REPORTS_ROLE` with value `"system:reports"`, `DATALISTS_ROLE` with value
  `"system:datalists"`, `TEMPLATES_ROLE` with value `"system:templates"`,
  `AUTHOR_ROLE` with value `"system:author"`, `CREATE_ROLE` with value
  `"system:create"` and `OWNER_ROLE` with value `"system:owner"`

#### Scenario: The admin role implies nothing

- **WHEN** `requireRole(actor, PUBLISH_ROLE)` runs for an actor whose
  `roles` is exactly `["system:admin"]`
- **THEN** it throws `AuthorizationError`

#### Scenario: The developer role implies nothing

- **WHEN** `requireRole(actor, PUBLISH_ROLE)` or `requireRole(actor,
  ADMIN_ROLE)` runs for an actor whose `roles` is exactly
  `["system:developer"]`
- **THEN** it throws `AuthorizationError`

#### Scenario: The reports role implies nothing

- **WHEN** `requireRole(actor, PUBLISH_ROLE)`, `requireRole(actor, ADMIN_ROLE)`
  or `requireRole(actor, DEVELOPER_ROLE)` runs for an actor whose `roles`
  is exactly `["system:reports"]`
- **THEN** it throws `AuthorizationError`

#### Scenario: No other reserved role implies the reports role

- **WHEN** `requireRole(actor, REPORTS_ROLE)` runs for an actor whose
  `roles` is exactly `["system:admin"]`, exactly `["system:developer"]`,
  exactly `["system:publish"]` or exactly `["system:cancel-any"]`
- **THEN** it throws `AuthorizationError` in each case

#### Scenario: The data list role implies nothing

- **WHEN** `requireRole(actor, ADMIN_ROLE)`, `requireRole(actor,
  DEVELOPER_ROLE)` or `requireRole(actor, CANCEL_ANY_ROLE)` runs for an
  actor whose `roles` is exactly `["system:datalists"]`
- **THEN** it throws `AuthorizationError` in each case

#### Scenario: No other reserved role implies the data list role

- **WHEN** `requireRole(actor, DATALISTS_ROLE)` runs for an actor whose
  `roles` is exactly `["system:admin"]` or exactly `["system:developer"]`
- **THEN** it throws `AuthorizationError` in both cases

#### Scenario: The template role implies nothing

- **WHEN** an actor whose `roles` is exactly `["system:templates"]` reaches
  `requireRole(actor, ADMIN_ROLE)`, `requireRole(actor, DEVELOPER_ROLE)` or
  `requireRole(actor, PUBLISH_ROLE)`
- **THEN** it throws `AuthorizationError` in each case

#### Scenario: No other reserved role implies the template role

- **WHEN** an actor whose `roles` is exactly `["system:admin"]`, exactly
  `["system:developer"]` or exactly `["system:datalists"]` reaches
  `requireRole(actor, TEMPLATES_ROLE)`
- **THEN** it throws `AuthorizationError` in each case

#### Scenario: The create role implies nothing

- **WHEN** `requireRole(actor, ADMIN_ROLE)` or `requireRole(actor,
  DEVELOPER_ROLE)` runs for an actor whose `roles` is exactly
  `["system:create"]`
- **THEN** it throws `AuthorizationError` in each case

#### Scenario: No other reserved role implies the create role

- **WHEN** `requireRole(actor, CREATE_ROLE)` runs for an actor whose `roles`
  is exactly `["system:admin"]`, exactly `["system:developer"]` or exactly
  `["system:author"]`
- **THEN** it throws `AuthorizationError` in each case

#### Scenario: The owner role implies nothing

- **WHEN** `requireRole(actor, ADMIN_ROLE)` or `requireRole(actor,
  DEVELOPER_ROLE)` runs for an actor whose `roles` is exactly
  `["system:owner"]`
- **THEN** it throws `AuthorizationError` in each case

#### Scenario: No other reserved role implies the owner role

- **WHEN** `requireRole(actor, OWNER_ROLE)` runs for an actor whose `roles`
  is exactly `["system:admin"]`, exactly `["system:developer"]` or exactly
  `["system:author"]`
- **THEN** it throws `AuthorizationError` in each case

### Requirement: requireRole throws a distinct error when the actor lacks the role

The engine SHALL expose `requireRole(actor: Actor, role: string): void` in
`src/auth/authorize.ts`. It SHALL throw `AuthorizationError` when `role` is
not present in `actor.roles`, and SHALL return without effect when it is
present. `AuthorizationError` SHALL be a distinct `Error` subclass, never
reused for or conflated with `ActorResolutionError` (which signals "no valid
identity" rather than "valid identity, insufficient permission").

#### Scenario: An actor carrying the required role passes

- **WHEN** `requireRole(actor, PUBLISH_ROLE)` is called for an actor whose
  `roles` includes `"system:publish"`
- **THEN** it returns without throwing

#### Scenario: An actor missing the required role is rejected

- **WHEN** `requireRole(actor, PUBLISH_ROLE)` is called for an actor whose
  `roles` does not include `"system:publish"`
- **THEN** it throws `AuthorizationError`

#### Scenario: An actor with no roles at all is rejected

- **WHEN** `requireRole(actor, CANCEL_ANY_ROLE)` is called for an actor
  whose `roles` is an empty array
- **THEN** it throws `AuthorizationError`

### Requirement: A process-scoped gate asks one function over two tests

Ten gated operations name one process. The engine SHALL route each one
through a single pair of functions in `src/auth/authorize.ts`. Grant storage
lives behind that pair, so no call site reads a grant.

The engine SHALL define a `Permission` type of exactly five string values:
`"publish"`, `"cancel"`, `"migrate"`, `"read"` and `"visibility"`. These SHALL
be the only permissions this capability defines. A permission names an operation whose
target is one process. It is not a role, and no deployment grants one to an
actor.

The engine SHALL expose `can(actor: Actor, permission: Permission, processId:
ProcessId, db: SQL): Promise<boolean>`. It SHALL answer one question: may
`actor` carry out `permission` on the process `processId` names? A
`PERMISSION_ROLE` map holds the reserved role each permission takes:

- `"publish"` takes `PUBLISH_ROLE`
- `"cancel"` takes `CANCEL_ANY_ROLE`
- `"migrate"` takes `DEVELOPER_ROLE`
- `"read"` takes `ADMIN_ROLE`
- `"visibility"` takes `ADMIN_ROLE`

`"read"` SHALL take `ADMIN_ROLE` rather than `REPORTS_ROLE`. `REPORTS_ROLE`
answers whether an actor may reach the reporting area at all. That is a
different question from which process's data an actor may see. One role
answering both would leave an installation no way to narrow the second.

`"visibility"` gates changing who may see one instance, per the
`instance-visibility-set` capability. It takes `ADMIN_ROLE` too, so today only
an operator performs it.

It exists as a permission rather than a bare role check for one reason. An
installation may later want a per-process administrator who manages visibility
on their own process and nothing else. Writing a grant of `"visibility"` over
that process admits exactly that actor. No code changes, and no role string
carries a scope.

`can` SHALL answer true where any of `permission`'s own tests passes. Every
permission runs these two tests, in this order:

1. **The global role.** `actor.roles` holds the mapped reserved role. This test
   SHALL run first and SHALL short-circuit. Where it passes, `can` SHALL read
   no row. An installation that writes no grant therefore pays nothing.
2. **A stored grant.** The grant store holds a matching row. Its permission
   equals `permission`, its role appears in `actor.roles`, and its scope
   resolves to `processId`.

`"read"` alone SHALL run one further test, third in order:

3. **The process's Reader list.** The `process-access-roles` capability's
   Reader list for `processId` names a principal. A principal is the
   actor's id, or one of the actor's groups. This test SHALL run only for
   `"read"`. It SHALL NOT run for `"publish"`, `"cancel"`, `"migrate"` or
   `"visibility"`.

The engine SHALL NOT read a scope out of a role string. A role string is a
principal the identity provider names. The grant rows are the one place a
scope lives. The engine therefore treats `system:publish@proc_…` in
`actor.roles` as a role like any other. It matches no grant unless an operator
writes a row naming that exact string.

`can` SHALL answer false where every one of `permission`'s tests fails. It
SHALL NOT throw on an unresolvable `processId`. A caller may pass a value
naming no stored process. The publish route reads its target out of an
unvalidated request body.

`processId` therefore changes the answer. Two calls differing only in
`processId` MAY disagree. They SHALL disagree where a grant names one of the
two.

The engine SHALL expose `requirePermission(actor: Actor, permission:
Permission, processId: ProcessId, db: SQL): Promise<void>`. It SHALL throw the
existing `AuthorizationError` where `can` answers false. It SHALL return with no
effect where `can` answers true. It SHALL NOT define a second error type.

The `PERMISSION_ROLE` map SHALL stay private to its module. No caller outside
`src/auth/authorize.ts` SHALL read it or replace it.

Nine gates SHALL await `requirePermission` in place of a bare `requireRole`:

- `handlePublish` and `handlePublishDraft`, with `"publish"`
- `handleGetMigrationPlan` and `handlePutMigrationPlan`, with `"migrate"`
- `handleGetOrphanKeys`, with `"migrate"`
- the `scope=all` instance listing, with `"read"`
- the three instance-visibility routes, with `"visibility"`

Those three sit under `/instances/:instanceId/visibility*`, beside
`handleCancel`, not under `/admin/*`. An `/admin/*` route calls `requireRole`
with a fixed role, and the rule below keeps that true.

The tenth site is `cancelInstance`. It awaits `can` where it holds a loaded
instance. The requirement named "An instance's starter may cancel it without
the reserved role" states that placement.

Every operation whose target is not one process SHALL keep the gate it has:

- every `/admin/*` route calls `requireRole` with `ADMIN_ROLE`, except the
  data list routes, which the `system:datalists` requirement below gates
- every `/reporting/*` route calls `requireRole` with `REPORTS_ROLE`
- the two template writes call `requireRole` with `TEMPLATES_ROLE`
- the four draft routes call `requireAuthoring`, the two-role helper in
  `src/http/studio-routes.ts`, and the template reads call `requireStudioRead`

A draft carries its `proc_` id from its first save. `drafts.process_id` is
the table's key, and `PUT /drafts/:processId` names it. The
`process-access-roles` capability's Developer list scopes the four draft
routes, the two publish routes and the drafts list instead. The two publish
routes still await `requirePermission` with `"publish"`, and the list check
follows it. That list works alongside this seam's
`Permission` value, not through it. A grant in this seam names a role. A
Developer list names an actor or a group, so the two mechanisms stay
separate. `requireRole` SHALL stay exported and SHALL stay synchronous.

#### Scenario: The module exports the permission seam

- **WHEN** a reader reads the exports of `src/auth/authorize.ts`
- **THEN** it exports `can` and `requirePermission`
- **AND** the `Permission` type admits `"publish"`, `"cancel"`, `"migrate"`,
  `"read"` and `"visibility"`
- **AND** the `Permission` type admits no sixth value

#### Scenario: A global role holder passes

- **WHEN** `can(actor, "publish", processId, db)` runs for an actor whose
  `roles` includes `"system:publish"`
- **THEN** it answers true

#### Scenario: An actor holding neither role nor grant gets false

- **WHEN** `can(actor, "publish", processId, db)` runs for an actor whose
  `roles` omits `"system:publish"`, over a store holding no grant
- **THEN** it answers false

#### Scenario: Each permission takes its own role

- **WHEN** `can` runs for an actor holding `"system:developer"` alone, over a
  store holding no grant
- **THEN** `"migrate"` answers true
- **AND** `"publish"` answers false
- **AND** `"cancel"` answers false
- **AND** `"read"` answers false

#### Scenario: The operator role carries the read permission

- **WHEN** `can(actor, "read", processId, db)` runs for an actor holding
  `"system:admin"` alone, over a store holding no grant
- **THEN** it answers true without reading the grant store

#### Scenario: The reports role does not carry the read permission

- **WHEN** `can(actor, "read", processId, db)` runs for an actor holding
  `"system:reports"` alone, over a store holding no grant
- **THEN** it answers false

#### Scenario: A read grant admits one process and not another

- **WHEN** the store holds a grant of `"read"` to the role `"hr-reporting"`
  over process A
- **AND** `can` runs for an actor whose `roles` is exactly `["hr-reporting"]`
- **THEN** `"read"` answers true for process A
- **AND** `"read"` answers false for process B
- **AND** `"cancel"` answers false for process A

#### Scenario: A grant admits one process and not another

- **WHEN** the store holds a grant of `"publish"` to the role
  `"finance-authors"` over process A
- **AND** `can` runs for an actor whose `roles` is exactly `["finance-authors"]`
- **THEN** it answers true for process A
- **AND** it answers false for process B

#### Scenario: A grant admits one permission and not another

- **WHEN** that same actor and that same grant reach `can` with `"cancel"` over
  process A
- **THEN** it answers false

<!-- antislop: allow negation-habit -->
<!-- title matches the archived requirement's scenario exactly, per OpenSpec's MODIFIED-block rule. -->
#### Scenario: A role string carries no scope

- **WHEN** `can(actor, "publish", processId, db)` runs for an actor whose
  `roles` is exactly `["system:publish@" + processId]`, over a store holding no
  grant
- **THEN** it answers false

#### Scenario: The global role short-circuits the store

- **WHEN** `can(actor, "publish", processId, db)` runs for an actor holding
  `"system:publish"`
- **THEN** it answers true without reading the grant store

#### Scenario: An unresolvable process id answers rather than throwing

- **WHEN** `can(actor, "publish", processId, db)` runs with a `processId` that
  names no stored process
- **THEN** it answers, and does not throw

#### Scenario: requirePermission throws where can answers false

- **WHEN** `requirePermission(actor, "cancel", processId, db)` runs for an actor
  whose `roles` is an empty array
- **THEN** it rejects with `AuthorizationError`

#### Scenario: requirePermission returns where can answers true

- **WHEN** `requirePermission(actor, "migrate", processId, db)` runs for an
  actor whose `roles` includes `"system:developer"`
- **THEN** it resolves without throwing

#### Scenario: An installation with no grants keeps today's answers

- **WHEN** an actor calls any of the ten gated operations, over a store
  holding no grant row
- **AND** the process carries an empty Reader list
- **THEN** the operation admits the actors it admitted before this change
- **AND** it refuses the actors it refused before this change

#### Scenario: The visibility permission answers for an operator

- **WHEN** `can(actor, "visibility", processId, db)` runs for an actor holding
  `"system:admin"`
- **THEN** it answers true, reading no grant row

#### Scenario: A visibility grant narrows to one process

- **WHEN** the store holds a grant of `"visibility"` to the role
  `"hr-process-admin"` over process A
- **AND** an actor holding that role calls `can` for each process
- **THEN** `"visibility"` answers true for process A
- **AND** `"visibility"` answers false for process B

#### Scenario: A process's Reader list satisfies the read permission

- **WHEN** `can(actor, "read", processId, db)` runs for an actor whose id
  or group appears on that process's Reader list
- **AND** the store has no matching `"read"` grant
- **AND** the actor has no reserved role
- **THEN** it answers true

#### Scenario: A Reader-list match satisfies no other permission

- **WHEN** `can(actor, "cancel", processId, db)` runs for that same actor
  and process
- **THEN** it answers false

#### Scenario: A publish grant does not stand in for a Developer list entry

- **WHEN** an actor holds a stored grant of `"publish"` scoped to one process
- **AND** the actor holds `system:author` but is not on that process's Developer
  list
- **THEN** `can(actor, "publish", processId, db)` answers true
- **AND** the two publish routes still refuse the actor with 403

### Requirement: A grant scope carries the plugin envelope

A grant's scope SHALL take the `{ type, config }` shape the definition contract
gives actions, data sources and assignment strategies. The engine SHALL define
exactly one type in this version: `{ type: "process", config: { processId } }`.
It matches the one process its `processId` names, and no other.

The engine SHALL reject a scope carrying an unknown `type`, at the write path
rather than at read time. A stored grant SHALL stay readable after a later
version adds a second type.

A later scope type SHALL enumerate to a finite set of process ids from the
store alone. The reasoning sits in `design.md`. The `scope=all` listing and the
reporting aggregates turn this gate into a filter. A filter needs the set
rather than a per-id answer.

A scope SHALL carry the opaque process `id`, never the `key`. The definition
contract lets a `key` change and lets it reference nothing. A key-scoped grant
would therefore follow a rename to the wrong process, or to none.

The engine SHALL NOT check that a scope's `processId` resolves to a stored
process. A grant is a row about a role. An operator writes it before or after
the process exists.

A draft carries its `proc_` id from its first save. An operator reads the id
off the draft and writes the grant ahead of the first publish. Take a process
id nobody has published, that no grant names. A first publish under that id
therefore still needs the global `system:publish`.

#### Scenario: The store accepts the process scope type

- **WHEN** an operator writes a grant whose scope is `{ type: "process",
  config: { processId } }`
- **THEN** the store accepts it

#### Scenario: The engine refuses an unknown scope type on write

- **WHEN** an operator writes a grant whose scope `type` is not `"process"`
- **THEN** the engine refuses the write
- **AND** the store holds no row for it

#### Scenario: A grant may name a process that does not exist yet

- **WHEN** an operator writes a grant scoped to a `processId` no stored process
  carries
- **THEN** the store accepts it
- **AND** `can` answers true for that process once somebody publishes it under
  that id

#### Scenario: A first publish without a grant needs the global role

- **WHEN** an actor holding no `system:publish` publishes a process id that no
  stored process and no grant names
- **THEN** the engine refuses with `AuthorizationError`

### Requirement: A grant names a role, never an individual account

A grant SHALL map a role string to a permission and a scope. It SHALL NOT name
one account. One row therefore covers every holder of that role. The holder may
get the role from `auth_users.roles` or from an external issuer's claim.

The identity provider stays the authority on who someone is and which groups
they hold. The installation stays the authority on what a group may do inside
it. `Actor.roles` SHALL keep its `string[]` shape, and `auth_users.roles` SHALL
keep its `TEXT[]` shape. A sync from Active Directory or Entra ID therefore
does not need a new field.

A grant's role SHALL be free text. The engine SHALL NOT need the `system:`
prefix on it. It SHALL NOT need any account to hold that role today. A grant
written ahead of the directory sync that creates the group is valid and inert.

An external issuer's claim value reaches `actor.roles` verbatim, through
`claimToRoles` in `src/auth/jwt.ts`. Entra ID's `groups` claim emits object
ids by default. A grant to such a group therefore names the object id, and
the listing shows that id. That is a concern for a later operator screen.
The store makes no rule of it.

The reserved `system:*` roles SHALL keep their exact meaning. They serve the cases
that are genuinely installation-wide. Account administration, the outbox and
the timer views stay behind `system:admin`. A scoped grant is a second and
narrower
thing beside them. It SHALL NOT replace one, and no migration SHALL rewrite a
role anybody already holds.

#### Scenario: One grant covers every holder of a role

- **WHEN** the store holds one grant of `"publish"` to `"finance-authors"`
  scoped to a process, and two accounts hold `"finance-authors"`
- **THEN** `can` answers true for both, over that process

#### Scenario: A business role takes a grant

- **WHEN** an operator writes a grant whose role is `"finance-authors"`, with
  no `system:` prefix
- **THEN** the store accepts it

#### Scenario: A grant for a role nobody holds admits nobody

- **WHEN** the store holds a grant to a role no account and no token claim
  carries
- **THEN** `can` answers false for every actor

#### Scenario: A grant grants no installation-wide access

- **WHEN** an actor's only permission comes from a grant of `"publish"` scoped
  to one process
- **THEN** every `/admin/*` route, every `/reporting/*` route and every studio
  route answers `403` for that actor, unchanged

<!-- Why: the header below has to match the requirement heading in the live
     spec, byte for byte. Its wording predates the permission seam. -->
<!-- antislop: allow passive-voice trailing-negation -->

### Requirement: Authorization is checked directly at each gated operation, not through an extension point

This capability gates six kinds of operation:

- publishing a process body
- cancelling an arbitrary instance
- reading the unfiltered instance listing
- reading an instance's record
- every `/admin/*` route
- every studio route

No plugin envelope, registry, or
configurable policy SHALL exist for authorization. Each gated operation calls
`requireRole` or `requirePermission` directly. Each passes its own fixed role
constant or permission. The engine already follows that pattern for the single
`"static"` check on `Step.assignment.strategy.type`.

`requirePermission` SHALL NOT weaken that rule. It reads the same
`Actor.roles`, in the same module, and one table of stored rows beside them. It
resolves five fixed permissions through one compile-time map. It reaches no
registry. It loads no code. A caller SHALL NOT be able to add a permission,
replace the map, or supply a policy.

A grant is plain data. It names a role, one of the five
fixed permissions, and a scope. It has no expression, no ordering, no priority
and no deny form. Two grants over one process combine by answering true, which
is what a set of independent tests already does.

#### Scenario: No authorization plugin registry exists

- **WHEN** a reader reads the engine's `Registry`, `DataSourceRegistry` and
  `AssignmentRegistry` extension points
- **THEN** no authorization or permission registry stands alongside them

#### Scenario: Each admin route calls requireRole directly

- **WHEN** a reader reads `src/http/admin-routes.ts`
- **THEN** each handler calls `requireRole` itself, with no policy abstraction
  between them
- **AND** each handler passes `ADMIN_ROLE`, except the data list handlers,
  which pass `DATALISTS_ROLE`
- **AND** a data list read admits either authoring role before that call

#### Scenario: Each studio route calls requireRole directly

- **WHEN** a reader reads `src/http/studio-routes.ts`
- **THEN** each role-gated handler calls `requireRole` or `requirePermission`
  itself, with no policy abstraction between them
- **AND** the two template writes call `requireRole` with `TEMPLATES_ROLE`,
  while the four draft routes call the `requireAuthoring` helper beside it
- **AND** the publish route, the two migration-plan routes and the orphan-key
  route await `requirePermission` with their fixed permission
- **AND** the three `/processes/:processId/access` routes and
  `GET /processes/access/mine` take no role gate
- **AND** `src/auth/process-access.ts` authorizes the two access writes, and
  the access read checks `ADMIN_ROLE` or the Developer list inline

#### Scenario: The permission map does not extend

- **WHEN** a reader reads the `PERMISSION_ROLE` map
- **THEN** it is a module constant covering exactly five permissions
- **AND** no exported function adds an entry to it

<!-- antislop: allow negation-habit - OpenSpec matches a MODIFIED block's scenario names against the live spec, so this heading keeps its wording -->
#### Scenario: A grant carries no policy

- **WHEN** an operator writes a grant
- **THEN** it names a role, a permission and a scope, and nothing else
- **AND** no grant denies a permission the global role already admits

### Requirement: Authorization is orthogonal to assignment/claim enforcement

Where a step declares an `assignment`, `submitAndTransition`, `claimStep`, and
`releaseClaim` SHALL remain gated exclusively by the existing assignment/claim
mechanism (`NotAssignedError`, `NotACandidateError`, `AlreadyClaimedError`,
`NotClaimedError`, `NotClaimantError`), unrelated to `system:publish` /
`system:cancel-any`, save for the three exceptions this requirement names. An
actor may hold neither reserved role and still fully
participate in process instances it is assigned to. (The first exception is the
starter-or-operator floor `submitAndTransition` applies to a step that declares
**no** assignment, where the assignment/claim mechanism defines no relationship
to enforce — see the `runtime-api` capability.)

A second exception covers `claimStep` on a test instance. There, the claim
admits the instance's starter and any `system:admin` holder, and no candidate,
per the `draft-test-instances` capability. On an instance whose `kind` is
`"published"`, holding a reserved role admits no claim beyond the candidate
check.

A third exception covers what a refused caller learns. A caller who may not
read the instance gets `AuthorizationError` in place of the typed refusal. The
`instance-visibility-set` requirement "A typed write refusal reaches readers
only" states it. The mechanism still decides who may write.

#### Scenario: An actor with no reserved roles can still submit an assigned step

- **WHEN** an actor whose `roles` includes neither `system:publish` nor
  `system:cancel-any`, but who is a claimed candidate on the instance's
  current step, submits data via `submitAndTransition`
- **THEN** the submission is processed normally, unaffected by this
  capability

#### Scenario: A reserved role admits no claim on a published instance

- **WHEN** an actor holding `system:admin`, and no candidacy, claims the
  current step of an instance whose `kind` is `"published"`
- **THEN** the claim fails with `NotACandidateError`

#### Scenario: A refused stranger learns no assignment state

- **WHEN** an actor with no relationship to a running instance claims its
  assignment-bearing current step
- **THEN** the claim fails with `AuthorizationError`
- **AND** the response names no assignment state

### Requirement: An instance's starter may cancel it without the reserved role

`cancelInstance` (`src/runtime/api.ts`) SHALL first try `requireRole(actor,
CANCEL_ANY_ROLE)`, before any instance lookup. Where that throws
`AuthorizationError`, `cancelInstance` SHALL NOT pass the rejection on. It
SHALL load the instance instead, and SHALL permit the cancellation where
either test passes:

- `await can(actor, "cancel", instance.processId, db)` answers true
- `instance.startedBy === actor.id`, AND the instance's current step resolves
  `cancellable` to `true` under the `cancellation` capability's
  process/step-default rule

An actor who started an instance may cancel it without holding
`system:cancel-any`, as long as the instance's current step is cancellable. An
abandoned start therefore does not strand an unassigned running instance. That
holds unless the process owner deliberately set that step's, or the whole
process's, `cancellable` to `false`. There, only the two role and grant tests
above still admit the cancellation. That bypass SHALL stay specific to
`cancelInstance`. It SHALL NOT become a reserved role of its own, or a general
"owner" permission model. It SHALL NOT extend to publish. It SHALL NOT let a
starter cancel an instance they did not start.

The `cancellable` gate SHALL apply to the starter test alone. It SHALL NOT
apply to `CANCEL_ANY_ROLE` or to a stored `cancel` grant. An operator holding
either MUST remain able to cancel any running instance, whatever its process
or step declares. This is deliberate. Without it, a process owner declaring a
step not participant-cancellable could produce a running instance no one can
cancel. This capability treats that outcome as strictly worse than the
narrower authorization the gate otherwise adds.

The `can` test sits in the loaded branch for one reason. A scoped grant names a
process, and the process id arrives with the instance. The load-free fast path
therefore keeps asking the global question alone. A grant holder pays one
instance load that a `system:cancel-any` holder does not. The two tests SHALL
stay independent, so that neither one masks the other.

On a non-running instance, the starter test SHALL pass only while the starter
may read the instance. A starter whom a revocation names meets
`AuthorizationError`, unless a live assignment applies. "A write call reveals a
finished instance only to a reader" in `instance-visibility-set` states that
rule. The role test and the grant test sit outside it.

#### Scenario: A starter without the reserved role cancels their own instance

- **WHEN** an actor who lacks `system:cancel-any`, but whose id matches the
  instance's `startedBy`, calls `cancelInstance` for an instance resting on a
  cancellable step
- **THEN** the cancellation succeeds

#### Scenario: A grant holder cancels an instance they did not start

- **WHEN** the store holds a grant of `"cancel"` over the instance's process,
  to a role the actor holds
- **AND** that actor lacks `system:cancel-any` and did not start the instance
- **THEN** the cancellation succeeds

#### Scenario: A grant for another process does not cancel this instance

- **WHEN** that same actor's only grant names a different process
- **THEN** it throws `AuthorizationError`

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A non-starter without the reserved role is still rejected

- **WHEN** an actor who lacks `system:cancel-any`, has no grant over the
  instance's process, and did not start the instance calls `cancelInstance`
- **THEN** it throws `AuthorizationError`

#### Scenario: A refusal still discloses no instance

- **WHEN** an actor who lacks `system:cancel-any` calls `cancelInstance` over
  an instance id that resolves to nothing
- **THEN** it throws `AuthorizationError`
- **AND** that error matches the one it throws over an instance that exists,
  and that the actor did not start

#### Scenario: The fast path stays load-free

- **WHEN** an actor holding `system:cancel-any` calls `cancelInstance`
- **THEN** the role test passes before any instance lookup runs

#### Scenario: The gate refuses a starter at a non-cancellable step

- **WHEN** an actor who lacks `system:cancel-any` and has no `"cancel"`
  grant, but whose id matches the instance's `startedBy`, calls
  `cancelInstance` for an instance resting on a step whose effective
  `cancellable` resolves to `false`
- **THEN** it throws `AuthorizationError`

#### Scenario: An operator still cancels at a non-cancellable step

- **WHEN** an actor holding `system:cancel-any`, or holding a stored
  `"cancel"` grant over the instance's process, calls `cancelInstance` for an
  instance resting on a step whose effective `cancellable` resolves to
  `false`, and that actor did not start the instance
- **THEN** the cancellation succeeds

#### Scenario: An admin-role-only starter faces the same gate as any other starter

- **WHEN** an actor holding only `system:admin`, with neither
  `system:cancel-any` nor a stored `"cancel"` grant, calls `cancelInstance`
  for an instance they themselves started. That instance rests on a step
  whose effective `cancellable` resolves to `false`
- **THEN** it throws `AuthorizationError`, the same as any other starter
  receives. The `system:admin` role alone does not imply `system:cancel-any`,
  and this capability's roles imply nothing else

#### Scenario: A revoked starter cannot cancel a finished instance

- **WHEN** an administrator revoked the starter of a completed instance
- **AND** the starter has no claim and no candidacy on its current step
- **AND** the starter calls `cancelInstance` for that instance
- **THEN** it throws `AuthorizationError`

### Requirement: The operator role gates the operator-facing reads and routes

`ADMIN_ROLE` SHALL gate every `/admin/*` route except the data list routes,
and, additionally, `GET /instances/:instanceId/record`. The
`system:datalists` requirement below gates the data list routes. The
`scope=mine` listing SHALL remain open to
every authenticated actor. An actor holding no reserved role therefore still
participates fully in the instances it is a candidate for.

The unfiltered instance listing (`GET /instances` with `scope=all` or with
`scope` omitted) SHALL NOT rest on a flat `ADMIN_ROLE` test. It SHALL rest on
the process-scoped gate with the `"read"` permission, which takes `ADMIN_ROLE`
as its reserved role. An actor holding `ADMIN_ROLE` therefore reaches that
listing exactly as before, without a grant and without a named process. The
`http-wrapper` capability states what an actor lacking that role SHALL send.

This is a **BREAKING** tightening. An account that read a record without
holding `system:admin` loses that read. An operator restores it with the
existing `src/auth/cli.ts set-roles`.

#### Scenario: A participant can still see their own work

- **WHEN** an actor holding no reserved role requests `GET /instances?scope=mine`
- **THEN** the response is 200 and carries their assignments

#### Scenario: The same participant cannot see everything

- **WHEN** that actor requests `GET /instances?scope=all` or `GET /instances`
  with no `scope`
- **THEN** the response is 403

#### Scenario: The operator still sees everything without a grant

- **WHEN** an actor holding `system:admin` requests `GET /instances?scope=all`
  over a store holding no grant row
- **THEN** the response is 200 and carries every instance summary

#### Scenario: The same participant cannot read a record

- **WHEN** that actor requests `GET /instances/:id/record`, including for an
  instance they started
- **THEN** the response is 403

### Requirement: A developer may read the record of an instance they started, without the reserved role

`getInstanceRecord` (`src/runtime/api.ts`) SHALL first try
`requireRole(actor, ADMIN_ROLE)`. When that throws `AuthorizationError`,
`getInstanceRecord` SHALL NOT propagate the rejection. It SHALL load the
instance instead. It SHALL permit the read when `instance.startedBy ===
actor.id` and `actor.roles` includes `DEVELOPER_ROLE` or `AUTHOR_ROLE`. A
revocation that refuses the starter overrides that permit. Either authoring role therefore reads the
record of an instance created through its own Studio Player session, without
holding `system:admin`. The Player renders that record beside the form, and
both roles reach the Player.

The revocation rule is the direct-read rule of `instance-visibility-set`. A
live assignment outranks the revocation. A test instance admits its starter
whatever a revocation says. The Player reads the record of a test instance, so
that case must keep working.

This bypass SHALL be `getInstanceRecord`-specific, mirroring `cancelInstance`'s
existing starter bypass for `system:cancel-any`. It SHALL NOT extend to any
other operator-facing read or route. It SHALL NOT let either authoring role
read the record of an instance it did not start.

A caller satisfying neither `ADMIN_ROLE` nor the authoring-and-starter pair
SHALL learn nothing about the target instance from a failed try. Two cases
SHALL collapse to the same `AuthorizationError`. One is an unresolvable
instance id. The other is a resolvable instance that is neither theirs nor
readable by role.

That preserves the guarantee this capability already holds for
`cancelInstance`. The engine rejects a role-less caller before any instance
state becomes observable to it.

This addition leaves untouched the requirement that gates `GET
/instances/:id/record` behind `system:admin`. An actor holding none of
`system:admin`, `system:developer` and `system:author` still gets
`AuthorizationError`, even for an instance they themselves started. The "same
participant cannot read a record" scenario stays true, since that actor holds
no authoring role either.

#### Scenario: A developer reads the record of an instance they started

- **WHEN** an actor holding `system:developer` but not `system:admin` calls
  `getInstanceRecord` for an instance whose `startedBy` matches their id
- **THEN** the call succeeds and returns the merged record

#### Scenario: An author reads the record of an instance they started

- **WHEN** an actor holding `system:author` but not `system:admin` calls
  `getInstanceRecord` for an instance whose `startedBy` matches their id
- **THEN** the call succeeds and returns the merged record

#### Scenario: A developer cannot read a record of an instance they did not start

- **WHEN** an actor holding `system:developer` but not `system:admin` calls
  `getInstanceRecord` for an instance whose `startedBy` does not match their
  id
- **THEN** it throws `AuthorizationError`

#### Scenario: An author cannot read a record of an instance they did not start

- **WHEN** an actor holding `system:author` but not `system:admin` calls
  `getInstanceRecord` for an instance whose `startedBy` does not match their
  id
- **THEN** it throws `AuthorizationError`

<!-- antislop: allow passive-voice - the scenario title must match the live spec verbatim, or archive drops it -->
#### Scenario: A participant with no authoring role is still refused, even for their own instance

- **WHEN** an actor holding none of `system:admin`, `system:developer` and
  `system:author` calls `getInstanceRecord` for an instance they themselves
  started
- **THEN** it throws `AuthorizationError`, as this capability already
  required

#### Scenario: A revoked author cannot read the record

- **WHEN** an actor holding `system:author` but not `system:admin` started an
  instance
- **AND** an administrator revoked that actor from it
- **AND** the actor has no claim and no candidacy on its current step
- **AND** the actor calls `getInstanceRecord` for that instance
- **THEN** it throws `AuthorizationError`

### Requirement: Reading one instance is authorized by relationship to it

`getInstanceView` SHALL authorize the caller against the instance before
returning it. An actor MAY read an ordinary instance when at least one of the
following holds. The first three evaluate against the instance's currently
committed state. The fourth evaluates against its principal set and its
revocations:

- the actor carries `ADMIN_ROLE`;
- the instance runs, and the actor holds the current step's claim
  (`instance.assignment.claimedBy === actor.id`);
- the instance runs, and the actor is an eligible candidate on the current
  step's assignment. The same `isEligibleCandidate` predicate `claimStep` uses
  decides this, an id or role match against one flat candidate namespace;
- the actor took part, and holds no revocation on the instance. Taking part
  means one of two things. `instance.startedBy` equals the actor's id. Or the
  instance's principal set holds the actor's id, a role of theirs, or a group
  of theirs. The `instance-visibility-set` capability defines that set.

The second and third grounds are the live grounds. A revocation SHALL NOT
remove them, and it never reaches `ADMIN_ROLE`. The engine never hands an actor a task they cannot open. The
revocation stays stored, so it applies again once the assignment ends. The
`scope=visible` list already follows that rule. The direct read SHALL agree
with the list on every instance.

A finished instance can keep its last step's assignment. That assignment
assigns no task, so neither live ground holds there.

An actor satisfying none of them SHALL be rejected with `AuthorizationError`
(403, `type: "authorization"`). The instance SHALL NOT be read out to them in
any form. A revoked actor gets that same refusal.

The set accumulates. Step entry added every candidate as a principal. A
candidate on an earlier step therefore keeps the read after the instance
advances. At that moment the `scope=mine` list drops the instance. The
`scope=visible` list keeps it. The direct read follows the visible list.

A test instance (`kind: "test"`) keeps the narrower rule the `runtime-api`
capability states. A non-administrative actor reads it only as its own
`startedBy`. Its principal set is not consulted.

The check SHALL live in the runtime API (`getInstanceView`), not in the HTTP
route handler. An in-process caller of the documented library seam then
cannot bypass it. `cancelInstance` already uses that placement.

An integration account that reads unrelated instances needs `system:admin`,
granted via `src/auth/cli.ts set-roles`.

#### Scenario: The instance's starter reads it

- **WHEN** the actor that created an instance requests `GET /instances/:id`
- **THEN** the response is 200 and carries the resolved view

#### Scenario: The current claimant reads it

- **WHEN** the actor holding the current step's claim requests the view
- **THEN** the response is 200

#### Scenario: A candidate on the current step reads it

- **WHEN** an actor eligible by id or by role on the current step's
  unclaimed assignment requests the view
- **AND** that actor holds no other relationship
- **THEN** the response is 200

#### Scenario: An unrelated authenticated actor is refused

- **WHEN** an authenticated actor without `system:admin` requests the view
- **AND** that actor did not start the instance and holds no claim
- **AND** that actor is no candidate on the current step and matches no
  principal of the instance
- **THEN** the response is 403 with `type: "authorization"`, and no part of
  the instance is disclosed

#### Scenario: A past candidate loses the read when the instance moves on

- **WHEN** an actor was an eligible candidate on a step the instance has
  since left
- **AND** that actor is not a candidate on the current step
- **AND** an administrator has revoked that actor from the instance
- **THEN** the response is 403

#### Scenario: A past candidate keeps the read when the instance moves on

- **WHEN** an actor was an eligible candidate on a step the instance has
  since left
- **AND** that actor never claimed it, did not start it, and is not a
  candidate on the current step
- **THEN** the response is 200

#### Scenario: A past participant matched by group reads it

- **WHEN** an instance holds group G as a principal
- **AND** a member of G with no live assignment requests the view
- **THEN** the response is 200

#### Scenario: A revoked participant is refused

- **WHEN** an administrator has revoked an actor from an instance
- **AND** that actor holds no claim and no candidacy on the current step
- **THEN** the response is 403 with `type: "authorization"`, the same one an
  unrelated actor gets

#### Scenario: A revoked starter is refused

- **WHEN** an administrator has revoked the instance's starter
- **AND** the starter holds no claim and no candidacy on the current step
- **THEN** the response is 403 with `type: "authorization"`

#### Scenario: A revoked claimant reads it while the claim lasts

- **WHEN** a revoked actor holds the current step's claim, or is an eligible
  candidate on it
- **THEN** the response is 200
- **AND** the revocation is still stored

#### Scenario: A granted actor reads it

- **WHEN** an administrator has granted an actor an instance they never took
  part in
- **THEN** that actor's request for the view returns 200

#### Scenario: An operator reads any instance

- **WHEN** an actor holding `system:admin` requests the view for an instance
  they have no other relationship to
- **THEN** the response is 200, consistent with the same role's access to
  `scope=all` and to the record route

#### Scenario: A refusal discloses nothing about existence

- **WHEN** an actor with no relationship and no `system:admin` requests the
  view for an instance id that does not exist
- **THEN** the response is the same 403 `authorization` an existing but
  unrelated instance produces. The caller cannot tell the two cases apart

#### Scenario: A finished instance turns its revoked candidate away

- **WHEN** an instance completed on a terminal step whose assignment names
  an actor as a candidate
- **AND** an administrator has revoked that actor from the instance
- **THEN** the response is 403 with `type: "authorization"`

### Requirement: The developer role gates the authoring surface

`DEVELOPER_ROLE` SHALL admit every studio route except five. The
`system:templates` requirement below gates the two template writes. The
`process-access-roles` lists gate the three `/processes/:processId/access`
routes.

The `process-access-roles` Developer list narrows seven more routes: the four
draft routes, the two publish routes and the drafts list. The rule takes
hold once a process has a draft or a published version. From then on, a
non-admin caller on one of the six process routes SHALL stand on its
Developer list. The drafts list SHALL return to a non-admin only the drafts
whose Developer list names them.

Of the reserved roles, only `DEVELOPER_ROLE` SHALL admit the two
migration-plan routes and the orphan-key scan. A stored `migrate` grant
admits a caller there too. Every other studio route that `DEVELOPER_ROLE`
admits SHALL admit `system:author` as well. The three studio reads the
`system:templates` requirement below names SHALL admit that role too.

`DEVELOPER_ROLE` SHALL NOT grant any operation the other reserved roles gate.
Publishing a process body SHALL keep its separate need for `system:publish`.
The operator reads and the `/admin/*` routes other than the data list routes
SHALL keep their need for `system:admin`.

An operator grants studio access through the existing
`src/auth/cli.ts set-roles`.

#### Scenario: A developer reaches the authoring surface

- **WHEN** an actor holding `system:developer` calls a studio route
- **AND** the actor stands on the Developer list of the process the route names
- **THEN** the engine authorizes the request

<!-- antislop: allow long-words - OpenSpec matches a MODIFIED block's scenario names against the live spec, so this heading keeps its wording -->
#### Scenario: A developer does not thereby gain publish or admin rights

- **WHEN** an actor holding only `system:developer` calls `POST /processes` or
  an `/admin/*` route other than a data list read
- **THEN** the response is 403

#### Scenario: The developer role alone reaches the migration routes

- **WHEN** an actor holding `system:developer` calls either migration-plan
  route or the orphan-key scan
- **THEN** the engine authorizes the request
- **AND** the engine refuses the same call from an actor holding only
  `system:author`

#### Scenario: No existing caller loses a route

- **WHEN** an account holding `system:developer` calls a studio route whose
  only gate is a role `system:developer` satisfies, such as `GET /registry`,
  `GET /templates` or a migration-plan route
- **THEN** the engine authorizes the request, whatever list the account
  stands on

### Requirement: The reports role gates every reporting route

Every route under the `/reporting/*` prefix SHALL need `REPORTS_ROLE` on the
resolved `Actor`, before any query runs. The check uses the same direct
`requireRole` call every other role-gated route surface uses.

An actor lacking the role SHALL receive `403` and no result body, whether or
not the requested process exists. The check SHALL precede process
resolution. A caller without the role therefore cannot probe which process
ids exist.

The three process-scoped aggregate views SHALL need a second, independent
check. Each of `handleReportingCycleTime`, `handleReportingBottleneck` and
`handleReportingSla` SHALL await `requirePermission(actor, "read",
processId, db)`. This second check SHALL run after the `REPORTS_ROLE` check
passes. `REPORTS_ROLE` alone SHALL NOT satisfy the `read` check. A `read`
grant or `ADMIN_ROLE` alone SHALL NOT satisfy the `REPORTS_ROLE` check.
Neither check SHALL imply the other.

The other nine `/reporting/*` routes SHALL keep exactly the gate each has
today. The process listing names no process. Neither do the five
saved-report CRUD routes. Both therefore need no `read` check.
`handleExecuteReport`, `handlePreviewReport` and
`handleReportColumnChoices` already check `read` themselves, inside the
Runtime API Layer.

This was a **BREAKING** tightening of the three aggregate routes, landed
2026-08-30 as `reporting-aggregate-read-permission`. An actor holding
`REPORTS_ROLE` alone, with no `read` grant and no `ADMIN_ROLE`, lost the
read access it had. An operator restores it with a `read` grant scoped to
the process, or with `ADMIN_ROLE`.

#### Scenario: An actor without the reports role is rejected

- **WHEN** an actor whose `roles` does not include `"system:reports"` calls
  any `/reporting/*` route
- **THEN** the response is `403` and carries no reporting data

#### Scenario: An actor with the reports role is admitted

- **WHEN** an actor whose `roles` includes `"system:reports"` calls `GET
  /reporting/processes`
- **THEN** the role check passes, and the route returns its result

#### Scenario: The role check precedes process resolution

- **WHEN** an actor whose `roles` does not include `"system:reports"` calls a
  `/reporting/*` route naming a process id that does not exist
- **THEN** the response is `403`, not `404`

#### Scenario: The reports role grants no operator or authoring access

- **WHEN** an actor whose `roles` is exactly `["system:reports"]` calls any
  `/admin/*` route or any studio route
- **THEN** the engine rejects the call with `AuthorizationError` / `403`

#### Scenario: The reports role does not bypass instance ownership

- **WHEN** an actor whose `roles` is exactly `["system:reports"]` calls
  `publishBody`, or calls `cancelInstance` for an instance they did not
  start
- **THEN** the engine rejects the call with `AuthorizationError` / `403`

#### Scenario: The reports role alone does not admit an aggregate view

- **WHEN** an actor whose `roles` is exactly `["system:reports"]` calls one
  of the three aggregate routes
- **AND** the store holds no `read` grant matching that actor's roles over
  the requested process
- **THEN** the response is `403`

#### Scenario: An admin reaches every aggregate view through the reports role

- **WHEN** an actor whose `roles` includes both `"system:reports"` and
  `"system:admin"` calls one of the three aggregate routes for an existing
  process
- **THEN** the role check and the `read` check both pass
- **AND** the route returns its result

#### Scenario: A read grant admits the aggregate view alongside the reports role

- **WHEN** an actor holds `"system:reports"` and, through a stored grant,
  `read` over the requested process
- **AND** that actor holds no other reserved role
- **THEN** the aggregate route returns its result

#### Scenario: The read check does not reach the non-aggregate reporting routes

- **WHEN** an actor whose `roles` is exactly `["system:reports"]`, holding no
  `read` grant over any process, calls `GET /reporting/processes` or `GET
  /reporting/reports`
- **THEN** each route returns its result
- **AND** neither route evaluates the `read` permission

### Requirement: A system:datalists role gates data list maintenance

`system:datalists` SHALL gate every data list write route. It SHALL admit the
data list reads together with the two authoring roles. Those are
`system:developer` and `system:author`, so the studio can offer the existing
keys as a choice.

The narrow grant is the point. Staff who maintain value lists must not gain
the power to cancel instances or to publish a process.

#### Scenario: The role gates a data list write
- **WHEN** an actor holding `system:datalists` writes a data list
- **THEN** the route accepts it

#### Scenario: An admin does not inherit data list write access
- **WHEN** an actor holding only `system:admin` writes a data list
- **THEN** the route answers with an authorization error

### Requirement: A system:templates role gates template maintenance

`system:templates` SHALL gate both template write routes, `PUT /templates/:key`
and `DELETE /templates/:key`. It SHALL admit both template read routes, `GET
/templates` and `GET /templates/:key`, together with `system:developer` and
`system:author`. Those two roles read a template so that every author can seed
a process from one.

The narrow grant is the point. Staff who curate a template must not gain the
power to publish a process. They must not gain the power to cancel an instance
or to administer an account.

`system:templates` SHALL also admit `GET
/processes/:processId/versions/:version`, the published body a curator creates
a template from, together with `system:developer` and `system:author`. It SHALL
NOT admit any draft route. A draft holds unfinished, private work. A published
body is the one every participant already runs.

The role mirrors `system:datalists`, including the read asymmetry. It implies
nothing, and no other reserved role implies it.

#### Scenario: The role gates a template write
- **WHEN** an actor holding `system:templates` writes a template
- **THEN** the route accepts the write

#### Scenario: A developer does not inherit template write access
- **WHEN** an actor holding only `system:developer` writes a template
- **THEN** the route answers with an authorization error

#### Scenario: An admin does not inherit template write access
- **WHEN** an actor holding only `system:admin` deletes a template
- **THEN** the route answers with an authorization error

#### Scenario: A developer reads the template list
- **WHEN** an actor holding only `system:developer` calls `GET /templates`
- **THEN** the route returns the list

#### Scenario: An author reads the template list
- **WHEN** an actor holding only `system:author` calls `GET /templates`
- **THEN** the route returns the list

#### Scenario: A curator reads one template
- **WHEN** an actor holding only `system:templates` calls `GET /templates/:key`
- **THEN** the route returns that template

#### Scenario: The role opens no other route surface
- **WHEN** an actor whose `roles` is exactly `["system:templates"]` calls `POST
  /processes`, any `/admin/*` route, or any `/reporting/*` route
- **THEN** the response is `403` in each case

#### Scenario: The role reads a published version's body
- **WHEN** an actor holding only `system:templates` calls `GET
  /processes/:processId/versions/:version`
- **THEN** the route returns the body

#### Scenario: The role opens no other studio route
- **WHEN** that same actor calls a studio route outside the four template
  routes and the published version body
- **THEN** the response is `403`

### Requirement: A system:author role gates the no-code authoring subset

`AUTHOR_ROLE = "system:author"` SHALL admit every route a person needs to build
a process without a developer. Those are the four draft routes, the publish
route beside `system:publish`, `GET /registry`, the two template reads and the
published version body.

Three routes outside the studio prefix join that set, because the studio
screens call them:

- `GET /admin/data-lists`, which fills the `"db.list"` picker in the data-source
  panel. It already admits `system:developer` for that one reason.
- `GET /instances/:id/record` for an instance the actor started, which the
  Player renders beside the form. The requirement below carries that rule.
- `GET /processes/:processId/versions`, which needs a session and no reserved
  role, so it admits this role already.

`GET /registry` belongs in the set on purpose. Two callers read it. One is the
Tools screen. The other is the studio inspector's plugin-config form, which
turns a registered type's config schema into a form. An author who cannot
call that route falls back to raw JSON for every action config. Avoiding that
fallback is why the role exists.

`system:author` SHALL NOT admit the two migration-plan routes or the orphan-key
scan. Those three stay behind `system:developer` alone. An analyst authors a
process. That work must not carry the power to rewrite the state of every
running instance on a version.

`system:author` SHALL NOT admit any data list write, nor any other `/admin/*`
route. The read is the whole grant there, matching what `system:developer`
already holds.

The role SHALL imply nothing else, and no other reserved role SHALL imply it.
An actor holding `system:author` alone SHALL NOT publish, cancel an instance,
administer an account or write a template.

The grant widens. No route this role reaches becomes closed to any role that
reached it before.

#### Scenario: An author reads and writes a draft

- **WHEN** an actor holding only `system:author` PUTs a draft and then GETs it
- **THEN** the engine authorizes both requests

#### Scenario: An author reads the registry

- **WHEN** an actor holding only `system:author` calls `GET /registry`
- **THEN** the engine authorizes the request and answers with the
  config-schema descriptions

#### Scenario: An author reaches no migration route

- **WHEN** an actor holding only `system:author` calls either migration-plan
  route or the orphan-key scan
- **THEN** the response is `403` in each case

#### Scenario: The author role implies nothing

- **WHEN** an actor whose `roles` is exactly `["system:author"]` reaches
  `requireRole(actor, PUBLISH_ROLE)`, `requireRole(actor, ADMIN_ROLE)`,
  `requireRole(actor, DEVELOPER_ROLE)` or `requireRole(actor, TEMPLATES_ROLE)`
- **THEN** it throws `AuthorizationError` in each case

#### Scenario: No other reserved role implies the author role

- **WHEN** `requireRole(actor, AUTHOR_ROLE)` runs for an actor whose
  `roles` is exactly `["system:admin"]`, exactly `["system:developer"]` or
  exactly `["system:templates"]`
- **THEN** it throws `AuthorizationError` in each case

#### Scenario: An author seeds a draft from a template

- **WHEN** an actor holding only `system:author` calls `GET /templates`, `GET
  /templates/:key` or `GET /processes/:processId/versions/:version`
- **THEN** the engine authorizes each request

#### Scenario: An author writes no template

- **WHEN** an actor holding only `system:author` calls `PUT /templates/:key` or
  `DELETE /templates/:key`
- **THEN** the response is `403` in both cases

#### Scenario: An author publishes only with the publish role

- **WHEN** an actor holding only `system:author` calls `POST
  /drafts/:processId/publish`
- **THEN** the response is `403`
- **AND** the engine authorizes that same actor once they also hold
  `system:publish`

#### Scenario: An author reads the data list keys

- **WHEN** an actor holding only `system:author` calls `GET /admin/data-lists`
- **THEN** the engine authorizes the request

#### Scenario: An author writes no data list

- **WHEN** that same actor calls a data list write route
- **THEN** the response is `403`

#### Scenario: An author reads the record of an instance they started

- **WHEN** an actor holding only `system:author` calls `GET
  /instances/:id/record` for an instance whose `startedBy` matches their id
- **THEN** the engine authorizes the request

#### Scenario: An author reads no record of an instance they did not start

- **WHEN** that same actor calls the record route for an instance whose
  `startedBy` names somebody else
- **THEN** the engine throws `AuthorizationError`

### Requirement: The assignable-groups route takes the draft read's gate

`GET /drafts/:processId/assignable-groups` SHALL admit exactly the actors `GET /drafts/:processId` admits. On a process with a draft or a published version, an operator holding `system:admin` passes. Any other actor needs an authoring role and a place on its Developer list. On a process with neither, an authoring role alone admits. The route joins the no-code authoring subset and the routes the Developer list narrows.

#### Scenario: An author on the Developer list reads the groups

- **WHEN** an actor holding `system:author` stands on the process's Developer list and calls the route
- **THEN** the engine authorizes the request

#### Scenario: The route refuses an author outside the Developer list

- **WHEN** an actor holding `system:author` stands outside the process's Developer list and calls the route
- **THEN** the response is `403`

#### Scenario: An operator reads the groups

- **WHEN** an actor holding `system:admin` calls the route for a process with a draft
- **THEN** the engine authorizes the request

#### Scenario: The route refuses an operator alone on a process with neither

- **WHEN** an actor holding only `system:admin` calls the route for a process with no draft and no version
- **THEN** the response is `403`

#### Scenario: The route refuses a participant

- **WHEN** an actor holding no authoring role and not `system:admin` calls the route
- **THEN** the response is `403`
