# Design

## Context

`loadInstanceForActor` (`src/runtime/internal.ts`) holds the read rule. Its
order is: administrator, test-instance starter, live assignment, then
participation unless a revocation names the actor. `close-instance-reads-on-write-paths`
(2026-10-11) narrowed four write answers to the write result. It left four
gaps, which `docs/decisions.md` records as CLAIM-1, WRITE-1, WRITE-2 and
SUBMIT-1. See `proposal.md` for the motivation.

The code today:

- `claimStep` in `src/engine/transition.ts` admits an eligible candidate on a
  test instance. It also admits the starter and a `system:admin` holder. The
  read rule admits only the last two.
- `delegateClaim` checks the claimant and, through the runtime's
  `validateTarget` callback, the local account directory. Nothing checks
  whether the target may open a test instance.
- `refuseUnknownInstance` (`src/runtime/claims.ts`) turns an unknown id into
  the opaque 403 for a non-administrator. Every typed refusal of claim,
  release and delegate still reaches a non-reader.
- `throwToReader` (`internal.ts`) gives `InstanceNotRunningError` to readers
  only. Submit and form-draft save call it. `NotClaimedError` and
  `NotClaimantError` still reach a non-reader there.
- `canActorCancelInstance` (`src/runtime/instances.ts`) lets the read refusal
  of `loadInstanceForActor` escape for a starter on a finished instance. Its
  text says "may not read". A running step that is not cancellable gives
  "may not cancel".
- The assignment branch of `loadInstanceForActor` and the SQL fragment
  `liveAssignmentFragment` (`src/runtime/queries.ts`) ignore the status. A
  finished instance keeps its terminal step's assignment, because a step
  entry writes `next.assignment ?? null`.
- `submitAndTransition` returns the `Instance`. `handleSubmit`
  (`src/http/routes.ts`) sends it as the body. On `AutomaticCascadeLoop` it
  reads `getInstanceView` and sends that.

The owner ruled on 2026-12-18. A test instance's claim admits its starter and
an administrator only. Every write refusal passes the reader check, and the
status-before-authority order stays. Submit answers the write result. An
assignment counts as live only while the instance runs. The mine scope honors
a revocation, so the inbox and the direct read agree.

## Goals / Non-Goals

**Goals:**

- No write call hands an actor a task the actor cannot open.
- A write refusal tells a non-reader nothing about the instance.
- A finished instance's leftover assignment grants no read past a revocation.
- No write call returns a member of the instance beyond the write result.

**Non-Goals:**

- The order of checks. Claim, release, delegate and submit keep the status
  check before the claimant guard. The owner ruled on 2026-10-11 to keep it,
  and the ruling of 2026-12-18 keeps it too.
- A revoked starter's write authority on a running instance. The
  `instance-visibility-set` spec says a revocation narrows reads alone. A
  revoked starter's cancel or assignment-less submit therefore succeeds on a
  running instance and fails on a finished one. That pair of answers tells
  whether the instance runs. `docs/decisions.md` records it as an accepted
  risk.
- `SubmissionValidationError`, `GuardRefused` and `ConcurrencyConflict` on
  submit. Each fires only after the authority check passed. The caller then
  holds the claim, or started an instance whose step has no assignment.
- The `assignedTo` and `claimedBy` list filters as such. An administrator or
  a report may still ask for a finished instance by its leftover assignment.
  Decision 5 adds the revocation term to `scope=mine` alone.
- A web source change. Decision 7 gives the reasons.

## Decisions

### 1. A test instance's claim admits its starter and an administrator only

In `claimStep`, the guard reads the instance kind first. On a test instance it
admits `startedBy` and a `system:admin` holder. A plain eligible candidate
meets `NotACandidateError`. An ordinary instance keeps the candidate check
alone. The guard keeps its order: `NotAssignedError`, then
`AlreadyClaimedError`, then the admission.

Decision 3 then turns that `NotACandidateError` into the opaque 403. A
candidate on a test instance is no reader, so the candidate learns nothing.

Alternative: admit the read instead. The owner refused it. Draft test data
would reach every candidate the draft resolves.

### 2. A delegation on a test instance names an actor the instance admits

The runtime's `validateTarget` callback gains a second argument: the locked
instance. `updateAssignment` already hands its guard the instance, so
`delegateClaim` passes it on. The callback keeps its place: under the row
lock, after the claimant check.

The callback runs two checks in order. The first is today's directory check,
which raises `UnknownDelegateError`. The second applies to a test instance
alone. The target passes when it equals `startedBy`. It also passes when
`getUserSummary` (`src/auth/users.ts`) finds the account and its roles hold
`system:admin`. Any other target raises `AuthorizationError` with the text
`test instance '<id>' admits only its starter or an administrator, not '<target>'`.

An `AuthorizationError` maps to 403 `authorization`, a type the web client
already passes through. A new error type would need a web change and a new
`http-wrapper` mapping for a refusal no screen can reach. The Player offers no
delegation, and the task screen never opens a test instance for anyone but
its starter.

Alternative: refuse every delegation on a test instance. It is simpler, but
the owner named an administrator as a valid target.

### 3. One helper sends every write refusal through the reader check

`internal.ts` replaces `refuseUnknownInstance` and `throwToReader` with one
function, `refuseToNonReader(instanceId, actor, refusal, db, call, options)`. It
awaits `call()`. It catches three cases:

- `NotFoundError` for an actor without `ADMIN_ROLE`, when `options` sets
  `unknownAsRefusal`: it throws `refusal`.
- A write refusal: it calls `loadInstanceForActor`. A load that throws
  `AuthorizationError` makes it throw `refusal`. A load that passes makes it
  rethrow the original error.
- Anything else: it rethrows unchanged.

The write refusals are `InstanceNotRunningError`, `NotAssignedError`,
`NotACandidateError`, `AlreadyClaimedError`, `NotClaimedError`,
`NotClaimantError` and `UnknownDelegateError`. One exported list names them,
so a test can walk it.

The reader check runs after `call()` settles. The engine's transaction has
then ended, so the extra read waits on no row lock. A successful write pays
nothing.

Claim, release and delegate wrap their engine call and their own
`InstanceNotRunningError` throw. Their `refusal` is the text
`refuseUnknownInstance` uses today: `actor '<a>' may not act on instance '<i>'`.
An unknown id and an unreadable instance therefore read the same.

Claim, release and delegate set `unknownAsRefusal`. Submit wraps its
transaction, and form-draft save wraps its load and authority check. Their
`refusal` stays `submitRefusal(actor, instanceId)`. Neither sets
`unknownAsRefusal`. Their unknown-id branch keeps its own
`unknownInstanceError`, which already answers the same text. A reader's
missing-body `NotFoundError` on submit therefore stays a 500.

An administrator always passes `loadInstanceForActor`, so an administrator
keeps every typed answer. So does a claimant, a candidate on a running
instance, and an unrevoked participant.

Alternative: move the status check after the authority check. The owner
refused it twice. The loser of a double submission would also see a 403
where it sees a 409 today.

### 4. A refused cancel says one thing

`canActorCancelInstance` catches the `AuthorizationError` of its
`loadInstanceForActor` call and returns `false`. `cancelInstance` then throws
its own text, `actor '<a>' may not cancel instance '<i>'`. A revoked starter
reads that text for a finished instance and for a running step that is not
cancellable. Two tests in `test/instance-write-reads.test.ts` assert the read
text today, and they move to the cancel text.

### 5. An assignment counts as live only while the instance runs

`loadInstanceForActor` tests the claim and the candidacy only when
`instance.status === "running"`. A finished instance's leftover assignment
then falls through to the participation ground. A past candidate is a
principal, so an unrevoked one keeps the read. A revoked one loses it. The
record read (`getInstanceRecord`) calls `loadInstanceForActor`, so it follows
the rule unchanged.

`liveAssignmentFragment` gains the term `status = 'running'`. `status` is a
generated column of `instances`, which the fragment's relation already holds.
The visible scope, the started scope and a report's row narrowing
(`runReportQuery` in `src/runtime/reports.ts`) call the fragment. Each then
follows the direct read.

`handleListInstances` sets `notRevokedFor` for `scope=mine` too, for a caller
without `ADMIN_ROLE`. The principals are `[actor.id, ...actor.roles]`, as for
`scope=started`. A revoked actor then loses a finished instance's row from the
mine scope. The row would otherwise list an instance that refuses to open.
A running instance's row stays, because its assignment is live. The owner
chose this term on 2026-12-18.

### 6. Submit answers the write result

`submitAndTransition` returns `toWriteResult` of the instance its cascade
leaves. `handleSubmit` sends that result. The function still throws
`AutomaticCascadeLoop`, because two runtime tests and the `runtime-api` spec
rely on the throw.

On that throw, `handleSubmit` calls a new runtime function,
`readWriteResult(instanceId, db)`. It loads the row through
`loadInstanceForRead` and returns `toWriteResult`. It applies no read rule.
The caller has just committed a transition, and the result names only the
status and the sequence. An error of that read maps through `mapError`, as
the view read did.

About 50 test call sites read `.data`, `.currentStepId` or `.history` off
`submitAndTransition`. A helper in `test/helpers/` submits and then loads the
instance through `loadInstanceForRead`. Those call sites switch to it.
`typecheck` finds every site the switch misses, because the write result has
no `data` member.

Alternative: narrow in `handleSubmit` alone and keep `Instance` in the
runtime. The test diff would shrink to three files. It would leave the leak
open for a library caller. The predecessor change rejected that shape for
the same reason.

### 7. The web stays as it is

`submitPath` (`packages/web/src/api/client.ts`) types its result
`Promise<void>`. The task screen and the Player read `not-claimed`,
`not-claimant` and `already-claimed`. Their users are readers: the claimant,
a candidate on a running instance, or a test instance's starter. They keep
those types. The browser check confirms both screens.

### 8. Documentation

`docs/openapi.yaml`:

- points the submit 200 at `InstanceWriteResult` and rewrites its cascade-loop
  text;
- adds submit to that schema's description;
- states in the 403 texts of claim, release, delegate, submit and draft save
  that a non-reader gets `authorization`;
- qualifies the 409 of claim, release and delegate: it reaches a reader, and
  anyone else gets the 403;
- adds to the delegate 403 that a test-instance target outside the starter
  and the administrators gets `authorization`;
- drops the claim text that admits a test instance's candidates;
- adds the mine-scope revocation term to the `GET /instances` text, and
  "on a running instance" to each live-assignment phrase there and on
  `/record`.

`docs/decisions.md` moves CLAIM-1, WRITE-1, WRITE-2 and SUBMIT-1 word for
word to `docs/decisions-archive.md`, with a closing note. It also gains one
accepted risk. A revoked starter's write on a running instance succeeds where
the same write on a finished one fails. The two sections those entries leave
empty lose their headings and intro paragraphs.

`docs/authoring-guide.md` states two rules this change alters. Its § 9 gains
one sentence. A test case belongs to its starter, and only the starter and an
administrator claim its steps. Its delegation paragraph gains the test-case
target rule.

`docs/browser-checks.md` gains one entry. The task screen claims, releases and
submits. The Player claims and submits on a test instance.

## Risks / Trade-offs

- [A caller read `data` or `currentStepId` from the submit answer] → The
  change is **BREAKING**, and the proposal says so. No repo caller outside
  the tests reads either member.
- [The test switch misses a call site] → `typecheck` fails on every site
  that reads `data` or `currentStepId`. A site that reads `assignment` still
  compiles, and the full suite catches it.
- [An external identity provider names no administrator as a test-instance
  delegate] → No directory holds that
  account's roles. The starter stays a valid target. A test instance belongs
  to one author, so the loss is small.
- [The extra read on a refused write is measurable] → A refusal on a known
  instance runs one more query. Submit already pays that
  cost. The ids are random UUIDv4, so a timing probe needs a valid id first.
- [The new status term moves a measured plan] → `test/instance-visibility.test.ts`
  guards the visible-scope plan. Run it in the full suite. The term reads one
  generated column of the row already in hand.
- [A candidate holds a claim on a test instance from before this change] → No
  deployment exists. A test instance is throwaway data in a dev database.

## Migration Plan

No stored data changes. The change does not add a table, a column or an index. A
deployment takes the new code. Rollback reverts the commit. The submit body
is the one wire change, and the web client ignores it.

## Open Questions

None. The owner ruled on all four entries on 2026-12-18.
