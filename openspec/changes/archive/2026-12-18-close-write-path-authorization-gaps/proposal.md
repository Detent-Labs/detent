# Proposal

## Why

Four open entries in `docs/decisions.md` show the write routes giving away
what the read rule withholds. A candidate claims a test instance it cannot
open (CLAIM-1). Typed refusals tell a caller who may not read that an
instance exists and whether it runs (WRITE-1). A leftover assignment on a
finished instance outranks a revocation (WRITE-2). The submit route returns
the whole `Instance` to a writer who may not read it (SUBMIT-1). The owner
ruled on all four on 2026-12-18.

## What Changes

- On a test instance, a claim admits only the starter and a `system:admin`
  holder. The engine refuses a plain candidate. A delegation on a test instance names
  the starter or a known `system:admin` account. Any other target gets 403
  `authorization`, and the claim stays where it is.
- Every write refusal passes the reader check first. Claim, release, delegate,
  submit and form-draft save refuse a caller who may not read the instance
  with the opaque 403 `authorization`. A reader keeps the typed answer:
  `instance-not-running`, `not-assigned`, `not-a-candidate`,
  `already-claimed`, `not-claimed`, `not-claimant` and `unknown-delegate`. The
  order stays: the status check comes before the claimant guard.
- A refused cancel by the starter path carries one text. The instance may have
  finished, or its step may not be cancellable.
- An assignment counts as live only while the instance runs. The direct read,
  the visible scope, the started scope and a report's rows follow that rule. A
  revocation now also holds on the mine scope, so the list and the direct read
  agree.
- `submitAndTransition` and `POST /instances/:id/submit` answer the write
  result `{instanceId, status, transitionSeq, assignment}`. A cascade loop
  after the commit answers the write result with status `faulted`. The change
  is **BREAKING** for a caller that read `data` or `currentStepId` from the
  submit answer. No web client does.
- `docs/openapi.yaml` documents the submit answer and the changed 403 texts.
  `docs/decisions.md` moves CLAIM-1, WRITE-1, WRITE-2 and SUBMIT-1 to the
  archive.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `runtime-api`: submit joins the write-result calls. Claim, release and
  delegate report a non-running instance to readers only.
- `http-wrapper`: the submit route answers the write result, and so does its
  cascade-loop branch.
- `http-route-handling-consolidation`: the submit route's cascade-loop branch
  reads the write result instead of the view.
- `instance-visibility-set`: a live assignment needs a running instance. A
  typed write refusal reaches readers only. A revocation holds on the mine
  scope.
- `authorization`: the live read grounds need a running instance. A refusal
  to a non-reader is opaque. A test instance's claim admits only its starter
  and an administrator.
- `draft-test-instances`: a plain candidate may not claim a test instance,
  and a delegation names only an actor the instance admits.
- `assignment-claim-enforcement`: a test instance's claim admits no
  candidate. The delegate requirement names the two checks a target meets.
- `instance-query`: the mine scope honors a revocation.
- `studio-player`: a test instance's claim admits only its starter and an
  administrator.

## Impact

- Code: `src/runtime/internal.ts`, `claims.ts`, `instances.ts`, `queries.ts`,
  `api.ts`, `src/engine/transition.ts` (claim admission and the delegate
  callback) and `src/http/routes.ts`.
- Tests: about 50 test call sites read `.data` or `.currentStepId` off
  `submitAndTransition`. They move to a new helper under `test/helpers/` that
  submits and then loads the instance. About ten tests change their
  expectation. They assert a typed refusal to a non-reader, a candidate's
  claim on a test instance, or the old cancel text.
- API: the submit body shrinks to the write result. Five routes answer 403
  `authorization` where a non-reader got a typed refusal.
- Docs: `docs/openapi.yaml`, `docs/decisions.md`,
  `docs/decisions-archive.md`, `docs/browser-checks.md` and
  `docs/authoring-guide.md`.
- Web: no source change. `submitPath` already discards the body. A reader on
  the task screen and the Player keeps every typed refusal those screens read.
