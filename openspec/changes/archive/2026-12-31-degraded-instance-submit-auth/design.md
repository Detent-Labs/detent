# Design

## Context

`submitAndTransition` in `src/runtime/instances.ts` runs inside
`refuseToNonReader`. Its row-locked transaction first checks
`instance.status !== "running"`. It then resolves the pinned `ProcessBody`,
verifies `definitionHash`, and calls `findStep`. Only after that does it call
`requireSubmitAuthority`.

When the database holds a degraded running instance, one of three errors throws
before authority runs. A missing published body throws `NotFoundError`. A hash
mismatch throws `PinMismatch`. An unknown `currentStepId` throws a plain `Error`
from `findStep`.

None of these sits in `WRITE_REFUSALS`, so `refuseToNonReader` propagates them
unchanged. Over HTTP, `mapError` maps all three to status 500. A stranger then
learns that the instance exists along with its process id and version.

`requireSubmitAuthority` also checks `instance.assignment` without checking
`instance.kind === "test"` first. Under normal execution, `claimStep` and
`delegateClaim` admit only `startedBy` or an administrator on a test instance.
If stored data carries a foreign `claimedBy`, the claimant branch would still
admit that actor.

## Goals / Non-Goals

**Goals:**

- Refuse an unauthorized caller on a degraded running instance with
  `AuthorizationError` (HTTP 403) before touching `definitions` or step lookup.
- Keep existing degraded load errors (`NotFoundError`, `PinMismatch`, step
  `Error`) intact for authorized submitters.
- Ensure a test instance never admits a non-starter without `ADMIN_ROLE`, even
  when stored assignment state carries a foreign `claimedBy`.

**Non-Goals:**

- Changing `WRITE_REFUSALS` or routing `NotFoundError` and `PinMismatch` through
  `loadInstanceForActor`. Moving `requireSubmitAuthority` ahead of the body load
  prevents the leak without changing reader-check error classes.
- Altering `saveInstanceDraft`. It calls `requireSubmitAuthority` right after
  parsing the row and never loads the body. It inherits the `kind: "test"` guard
  from the shared helper.
- Changing HTTP error mappings in `src/http/errors.ts`. `AuthorizationError`
  already maps to 403 `authorization`.

## Decisions

### 1. Run `requireSubmitAuthority` before loading the pinned body

`requireSubmitAuthority(instance, actor, instanceId)` reads only `instance` and
`actor`. It needs nothing from `ProcessBody` or `step`. Moving it right after
`parseInstance(rows[0].body)` checks status and authority before
`store.resolveBody`, `definitionHash`, or `findStep` runs.

On an unassigned running step, a stranger receives `submitRefusal`
(`AuthorizationError`). On an assigned running step, a stranger receives
`NotClaimedError` or `NotClaimantError`. Both sit in `WRITE_REFUSALS`, so
`refuseToNonReader` calls `loadInstanceForActor`. For a non-admin caller,
`loadInstanceForActor` turns any degraded load error into `AuthorizationError`.
`refuseToNonReader` then throws `submitRefusal` (403).

An authorized submitter passes `requireSubmitAuthority`. Execution then reaches
`resolveBody`, `definitionHash`, and `findStep`. That preserves `NotFoundError`,
`PinMismatch`, and the unknown-step `Error`.

`requireSubmitAuthority` checks `instance.status !== "running"` on its first
line. The separate status check inside `submitAndTransition` becomes redundant
and leaves cleanly.

### 2. Guard `kind === "test"` at the top of `requireSubmitAuthority`

Add a guard right before the status and assignment checks:

```ts
if (instance.kind === "test" && instance.startedBy !== actor.id && !actor.roles.includes(ADMIN_ROLE)) {
  throw submitRefusal(actor, instanceId);
}
```

Placing this guard at the top handles every test-instance row. A non-starter
without `ADMIN_ROLE` always receives `submitRefusal`. That holds even when the
row carries a corrupted `assignment.claimedBy` or a non-running status. Both
`submitAndTransition` and `saveInstanceDraft` inherit this protection.

## Risks / Trade-offs

- [Non-starter on a finished test instance gets `AuthorizationError` directly] ->
  Both paths throw the exact same `submitRefusal(actor, instanceId)` text for
  that caller.
- [Reader on a degraded assigned step gets `submitRefusal`] ->
  `loadInstanceForActor` cannot verify reader status without loading the body.
  Collapsing to `submitRefusal` for non-admins matches the documented
  degraded-instance rule of `refuseToNonReader`.

## Migration Plan

No schema or data migration runs. The change reorders runtime checks in one
module. Rollback reverts the commits cleanly.

## Open Questions

None. `DEGRADED-1` in `docs/decisions.md` specifies the exact upgrade path.
