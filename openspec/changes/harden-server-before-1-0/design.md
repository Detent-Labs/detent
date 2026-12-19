# Design

## Context

See proposal.md for the motivation. Three facts of today's code shape the
approach.

- `handleUploadAttachment` (`src/http/routes.ts`) checks one decoded upload
  against `MAX_ATTACHMENT_BYTES`. `uploadAttachment`
  (`src/runtime/attachments.ts`) then runs the visibility rule and the
  collaboration flag, and inserts the row with no transaction and no sum.
- The local branch of `jwtResolver` (`src/auth/jwt.ts`) builds the actor from
  the token's claims, then calls the `isActiveAccount` callback. The composition
  root (`src/http/server.ts`) wires that callback to `isLiveSession`
  (`src/auth/users.ts`). That function runs one indexed read of `auth_users`
  joined to `auth_password_state` and answers a boolean.
- `initSchema` (`src/engine/store.ts`) runs about seventy statements through
  the handle it gets. Its tail, `initInstanceAudit`, catches
  `insufficient_privilege` on several statements so a least-privileged role
  still boots. One of its steps opens its own transaction (`withTransaction`)
  for `SET LOCAL ROLE`.

## Goals / Non-Goals

**Goals:**

- One credentialed actor cannot grow an instance's attachment bytes past a
  ceiling the operator sets.
- A removed role stops admitting at the account's next request.
- Engine processes may start together on one database.

**Non-Goals:**

- A readable participant message for either attachment limit. The owner ruled
  on 2026-12-19 that it becomes an open entry in `docs/decisions.md`.
- Refreshing the web shell's roles after a role change. The shell keeps the
  roles from the login response, and four sites read them. Each can offer
  something the server now refuses. The owner ruled on 2026-12-19 that it
  becomes an open entry too.
  - the account menu's area switch (`shell/Chrome.tsx`)
  - the route guard (`shell/App.tsx`)
  - the studio area's nav (`areas/studio/root.tsx`)
  - the process list's controls (`areas/studio/screens/ProcessesScreen.tsx`)
- Dropping the `roles` claim from the issued token. The claim stays, see D5.
- A per-tenant or per-process ceiling. One deployment variable sets it.

## Decisions

### D1. The runtime owns the instance ceiling

The function `uploadAttachment` enforces the ceiling. The module
`src/runtime/attachments.ts` reads `MAX_INSTANCE_ATTACHMENT_BYTES` once at
load. A parse helper follows `parseMaxAttachmentBytes`. An unset variable means
52428800. Any value that is not a positive integer throws an error naming the
variable.

The runtime is the layer an integration calls without HTTP. A ceiling in the
route alone would leave that caller unbounded. The sum also needs the
instance's row lock, and only the runtime's transaction can hold it.

The per-file limit stays in the route. Moving it is no part of this change.

The parse helper is a third copy of the positive-integer rule, beside
`parseMaxAttachmentBytes` and `parseRetentionDays`. It stays local to the
module that reads it, as the other two do. A shared helper is a later tidy-up.

Alternative considered: the route passes the ceiling into `uploadAttachment`.
Every other runtime caller would then have to know the value, and a caller
that forgets it gets no ceiling.

The function takes the ceiling as a trailing optional argument. Its default is
the module-load value. A test passes a small value, so no test
uploads 50 MiB.

### D2. Sum and insert run under the instance row lock

After the visibility rule and the collaboration flag pass, one transaction
runs three statements:

1. `SELECT 1 FROM instances WHERE instance_id = $1 FOR UPDATE` takes the lock.
2. `SELECT COALESCE(SUM(size_bytes), 0) + ${sizeBytes} <= ${ceiling} AS fits
   FROM instance_attachments WHERE instance_id = $1` compares in SQL and
   answers a boolean.
3. The insert runs only when `fits` is true. Otherwise the function throws
   `RequestShapeError`.

The compare stays in SQL on purpose. `SUM` over an `integer` column answers a
`bigint`, and `Bun.sql` returns a `bigint` as a string. In JavaScript,
`"1000" + 5` gives `"10005"`.

The sum reads `size_bytes`. The HTTP route writes that column from the decoded
length. A runtime caller supplies `sizeBytes` itself, which the runtime-api spec
trusts. The class `RequestShapeError` already maps to `400` `request-shape`
in `src/http/errors.ts`, so the route stays as it is.

The message stays technical, in the per-file limit's style: `attachments on
instance '<id>' would exceed the <n>-byte instance limit`. The participant
screen never shows the message (Non-Goals).

For the length of one insert, the row lock serializes an upload with a
transition on the same instance. A transition already takes that lock, so no
new lock order appears.

Alternative considered: an advisory lock keyed by the instance id. It would
leave transitions alone. It would also be a second lock idiom for a row that
already has one.

### D3. The account read returns the roles

`isLiveSession` becomes `liveSessionRoles(userId, issuedAt, db)`. It runs the
same query and also selects `u.roles`. It answers a live account's roles, or
`undefined` for a dead account. The jwt config callback `isActiveAccount`
becomes `liveAccountRoles`, with the same return shape. In the local branch,
an `undefined` answer raises `ActorResolutionError` as today. An array replaces
`Actor.roles`.

A resolver with no callback keeps the token's claim. The unit tests in
`test/auth-jwt.test.ts` use that shape. The requirement "The composition root
wires the account lookup" already names it.

The cost is nil: the query reads one more column of a row it already reads.

Alternative considered: a second query for the roles. It doubles the
per-request directory reads for no gain.

### D4. A new requirement name for the reversed role rule

One base requirement reads "A role change does not reach an already-issued
token". Its scenario "A token issued before the change keeps its old roles"
states the rule.
This change reverses that scenario. A MODIFIED block cannot drop a base
scenario. The delta therefore removes the requirement and adds "A role change
reaches the account's next request".

The runbook requirement and its scenario "start one process first" take the
same route. At sync, each ADDED block moves by hand to its removed
predecessor's place.

### D5. The token keeps its `roles` claim

`issueSession` (`src/auth/login.ts`) keeps writing the claim. The login
response already carries the roles the web shell reads. A resolver with no
account lookup still reads the claim. Dropping it would change the token shape
for nothing this change needs.

### D6. A session advisory lock on a reserved connection

`initSchema` reserves one connection and takes `pg_advisory_lock` on a fixed
key there. It then runs its statements through the handle it got, as today. A
`finally` block releases the lock and the connection. A second process blocks
on the same call until the first one finishes. Postgres scopes an advisory lock
to one database, so tenant databases never wait on each other.

The key is an exported string constant that holds a decimal bigint outside the
int4 range. Every caller binds it as `${SCHEMA_LOCK_KEY}::bigint`, so no
JavaScript number rounds it. The tests import the same constant. The
per-process lock in
`createDraftSnapshot` uses `pg_advisory_xact_lock(hashtext(processId))`.
`hashtext` answers a 32-bit value, so it never reaches a constant outside the
int4 range.

The lock helper takes the run as a callback. A test can then make the run
throw and prove the next run proceeds.

Alternative considered: one transaction around the whole run, with
`pg_advisory_xact_lock`. `initInstanceAudit` catches `insufficient_privilege`
and continues. Inside a transaction, the first such error aborts it. Every
later statement then fails. Its own `withTransaction` call would also nest.
The session lock leaves both as they are.

The reserved connection sits idle while the pool runs the statements. Bun's
pool defaults to ten connections, and no caller narrows it. One reserved
connection therefore leaves nine.

### D7. Docs move with the code

- `docs/runbooks/deployment.md` gains a `MAX_INSTANCE_ATTACHMENT_BYTES` row.
  "Two variables stop the engine on a bad value" becomes three. "Running more
  than one engine process" drops the start-one-first rule.
- `docs/openapi.yaml` names the instance ceiling among the upload route's
  `400` causes.
- `docs/decisions.md` moves SEC-6, SEC-9 and the `initSchema` entry to
  `docs/decisions-archive.md` word for word. Two open entries arrive for the
  Non-Goals above.
- The comment in `src/auth/jwt.ts` that quotes the removed requirement goes.
- `docs/browser-checks.md` gains the roles editor's caveat check.

### D8. The roles editor's caveat states the new timing

The roles editor on the admin Users screen prints `users.roleCaveat`. Today it
says a role change waits for the next login. That sentence turns false with
D3, so this change rewrites it in both catalogs. The owner chose this on
2026-12-19, over leaving the screen wrong until a later shell change.

- en: "A role change takes effect at once. Pages already open for that account
  keep showing the old areas and controls until its next sign-in."
- de: "Eine Rollenänderung gilt sofort. Bereits offene Seiten dieses Kontos
  zeigen die alten Bereiche und Bedienelemente bis zur nächsten Anmeldung."

The second sentence states the shell gap from the Non-Goals, so an operator
knows what the affected person still sees. Only the text changes. The key, the
element and its style stay, so no layout decision arises and no shape pass
runs. The browser check runs `/impeccable critique` and `/impeccable audit` on
`/admin/users`, as every UI change does.

## Risks / Trade-offs

- [An operator expects a removed role to last until the token expires] →
  Nothing deployed exists to preserve (pre-1.0). No operator document ever
  promised it.
- [The web shell shows an area after a role removal. Its first call answers
  `403`] → The server refuses, so no data leaks. The open entry tracks
  the shell refresh.
- [A ceiling below `MAX_ATTACHMENT_BYTES` refuses a first upload the per-file
  check allowed] → That is the operator's setting. The runbook row says the
  ceiling bounds the total.
- [An `initSchema` caller hands in a transaction handle, which has no
  `reserve`] → No caller does. The server, the CLI, the seed script,
  provisioning and the tests all pass a pool.
- [A process holding the schema lock hangs, and the next start waits] → An
  operator stops the hung process. Its session then releases the lock. A
  timeout would let a second run race the first.
- [Two tenant provisions on a fresh cluster race on the audit owner role.
  The statement is `CREATE ROLE detent_audit_owner`. The per-database lock
  does not serialize a cluster-wide role] → The `DO` block that creates the role gains `WHEN
  unique_violation THEN NULL`. A failed run also succeeds on retry, since every
  statement is idempotent.
- One-way door: none. A later per-tenant ceiling, a role cache or a migration
  tool can replace one piece without undoing the others.

## Migration Plan

1. Deploy the new engine build. The schema stays as it is. The ceiling and the
   roles read existing columns, and the lock creates no object.
2. An operator who wants a ceiling other than 50 MiB sets
   `MAX_INSTANCE_ATTACHMENT_BYTES` first. An instance already above the ceiling
   keeps its attachments and refuses further uploads.
3. Live sessions take the account's current roles from their next request on.
4. Rollback: deploy the previous build. Nothing persists that the old build
   cannot read.

## Open Questions

None. The owner ruled on the ceiling's default and both Non-Goals on
2026-12-19.
