# Proposal

## Why

The final review of `close-write-path-authorization-gaps` logged `DEGRADED-1` in
`docs/decisions.md`. When a running instance cannot load its pinned body,
`submitAndTransition` throws before `requireSubmitAuthority` runs. The throw is
`NotFoundError`, `PinMismatch`, or a step lookup error. None of those belongs to
`WRITE_REFUSALS`, so `refuseToNonReader` lets it pass through. A stranger with a
valid instance id then receives a 500 naming the process id and version.

A second gap sits in `requireSubmitAuthority` itself. A corrupted test instance
(`kind: "test"`) could carry a persisted assignment naming another actor as
`claimedBy`. The claimant branch runs before checking `kind`. That non-starter
without `ADMIN_ROLE` could bypass the test-instance owner rule.

## What Changes

- Move `requireSubmitAuthority` in `submitAndTransition` to run right after
  parsing the locked instance row. It now precedes `resolveBody`, the
  `definitionHash` check, and `findStep`.
- Remove the duplicate `instance.status !== "running"` check in
  `submitAndTransition`. `requireSubmitAuthority` already enforces it first.
- Guard `kind === "test"` at the top of `requireSubmitAuthority`. Any actor who
  neither started the test instance nor holds `ADMIN_ROLE` receives the opaque
  submit refusal.
- Add DB-backed tests in `test/instance-write-reads.test.ts` covering all three
  degraded error cases and the corrupted test-instance case. Verify HTTP 403
  mapping too.
- Remove `DEGRADED-1` and its section from `docs/decisions.md`. Archive the
  record in `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `runtime-api`: submit on a degraded running instance checks caller authority
  before loading the pinned body or finding the step. A test instance also
  refuses a non-starter without `ADMIN_ROLE`.

## Impact

- Code: `src/runtime/instances.ts` (`requireSubmitAuthority` and
  `submitAndTransition`).
- Tests: `test/instance-write-reads.test.ts`.
- Docs: `docs/decisions.md` and `docs/decisions-archive.md`.
- API: a stranger calling `POST /instances/:id/submit` on a degraded running
  instance now receives HTTP 403 `authorization` instead of HTTP 500 `internal`.
  Authorized submitters keep the existing degraded load errors.
