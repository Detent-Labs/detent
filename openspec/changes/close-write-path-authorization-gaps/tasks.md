## 1. Engine: the test-instance claim and the delegate callback

- [ ] 1.1 In `claimStep` (`src/engine/transition.ts`), admit only `startedBy` and a `system:admin` holder on a test instance.
  A plain candidate there meets `NotACandidateError`. Keep the guard order of design.md decision 1, and update the doc comment.
- [ ] 1.2 Pass the locked instance to `delegateClaim`'s `validateTarget` callback as a second argument. Update its type and doc comment.
- [ ] 1.3 Flip `test/draft-test-instances.test.ts` "a plain candidate still claims a test instance's step" to a refusal.
  Add an engine test for a candidate who matches by role.
  Flip the `test/http.test.ts` claim test by a candidate who did not start a test instance to a 403.
  Drop that test's CLAIM-1 comment.
  In this group both refusals still read `NotACandidateError`. Task 2.6 turns them into `AuthorizationError`.
- [ ] 1.4 Rewrite the double-submit test in `test/instance-write-reads.test.ts` whose candidate claims a test instance.
  Its claimant becomes the starter, and the test keeps its point: the loser learns it lost.

## 2. Runtime: every write refusal passes the reader check

- [ ] 2.1 Replace `refuseUnknownInstance` and `throwToReader` with `refuseToNonReader` in `src/runtime/internal.ts`, per design.md decision 3.
  Export the list of write refusals it reads. Add the `unknownAsRefusal` option of decision 3.
  Port the `describe("throwToReader")` tests in `test/instance-write-reads.test.ts` to the new helper.
- [ ] 2.2 Wrap `claimStep`, `releaseClaim` and `delegateClaim` (`src/runtime/claims.ts`) in it, their own `InstanceNotRunningError` throw included.
- [ ] 2.3 Extend `validateTarget` with the test-instance check of design.md decision 2, after the directory check.
- [ ] 2.4 Route the catches of `submitAndTransition` and `saveInstanceDraft` (`src/runtime/instances.ts`) through the helper, with `submitRefusal`.
- [ ] 2.5 Make `canActorCancelInstance` return `false` when its `loadInstanceForActor` call throws `AuthorizationError`.
- [ ] 2.6 Update the tests that expect a typed refusal for a non-reader.
  Two known ones are `test/http.test.ts` (claim by an outsider) and `test/assignment.runtime-api.test.ts` (outsider claim, release and delegate).
  Check the actor in `test/instance-drafts.test.ts`, `test/claim-unknown-instance.test.ts` and the `not-assigned` test in `test/http.test.ts`.
  Flip `test/draft-test-instances.test.ts` "any other non-candidate stays refused on a test instance" to `AuthorizationError`.
  Flip both tests task 1.3 changed the same way.
- [ ] 2.7 Add tests in `test/instance-write-reads.test.ts`. Walk the exported refusal list for a non-reader, and assert the unknown-id text.
  Show that a reader keeps each typed refusal, and that an administrator does.
- [ ] 2.8 Add tests for the delegate target on a test instance. The starter and a directory administrator pass, and a plain candidate fails.
  Also show that an external-provider delegator reaches only the starter.
- [ ] 2.9 Add a test that a revoked starter's refused cancel reads one text, for a finished instance and a non-cancellable step.
  Move the two `/may not read instance/` cancel assertions in `test/instance-write-reads.test.ts` to the cancel text.

## 3. Runtime: a live assignment needs a running instance

- [ ] 3.1 Test the claim and the candidacy in `loadInstanceForActor` only when the instance runs.
- [ ] 3.2 Add the term `status = 'running'` to `liveAssignmentFragment` (`src/runtime/queries.ts`).
- [ ] 3.3 Set `notRevokedFor` for `scope=mine` in `handleListInstances` (`src/http/routes.ts`), for a caller without `ADMIN_ROLE`.
- [ ] 3.4 Add tests for a revoked candidate of a completed instance. The direct read, the visible scope and the mine scope refuse it.
  The same actor without a revocation keeps all three.
  When that actor also started the instance, the started scope and the record read refuse it too.
  A report over the process withholds that row from the revoked actor.

## 4. Submit answers the write result

- [ ] 4.1 Make `submitAndTransition` return `toWriteResult` of the instance its cascade leaves. Keep the `AutomaticCascadeLoop` throw.
- [ ] 4.2 Add `readWriteResult(instanceId, db)` to `src/runtime/internal.ts`, and export it through `src/runtime/api.ts`.
- [ ] 4.3 In `handleSubmit`, send the write result. On `AutomaticCascadeLoop`, send `readWriteResult`'s answer.
- [ ] 4.4 Add `submitAndLoad` in `test/helpers/`: it submits, then loads the instance through `loadInstanceForRead`.
  Switch every test call site that reads an instance member off `submitAndTransition` to it. About 50 sites read one.
- [ ] 4.5 Update the submit route tests in `test/http.test.ts`. The success body has no `data` and no `currentStepId`.
  The cascade-loop test reads a faulted write result. Point the failed-read test at the write-result load.
- [ ] 4.6 Re-point every code and test comment that quotes a removed requirement name. Run `git grep` on each of the three names.
  Update the doc comments of `InstanceWriteResult`, `notRevokedFor`, `liveAssignmentFragment` and `loadInstanceForActor`.
  Drop the CLAIM-1 and WRITE-1 references from code and test comments.

## 5. Documentation

- [ ] 5.1 Update `docs/openapi.yaml` per design.md decision 8.
- [ ] 5.2 Move CLAIM-1, WRITE-1, WRITE-2 and SUBMIT-1 word for word from `docs/decisions.md` to `docs/decisions-archive.md`, with a closing note.
  Add the accepted risk design.md decision 8 names. Remove the two emptied section headings and their intro paragraphs.
- [ ] 5.3 Add the browser check of design.md decision 8 to `docs/browser-checks.md`.
- [ ] 5.4 Update `docs/authoring-guide.md` per design.md decision 8: § 9 and the delegation paragraph.

## 6. Verification

- [ ] 6.1 Run `bun run typecheck`, `bun run build` and `bun run lint` in the devcontainer. Each exits 0.
- [ ] 6.2 Run the full suite with `DATABASE_URL` set through `scripts/test-gated.sh`. Read the verdict off named tests:
  `rtk test sh scripts/dev-exec.sh sh scripts/test-gated.sh bun test`
- [ ] 6.3 Run the prose and whitespace gates over the branch range on the host. Each reports no rise.
- [ ] 6.4 Run `openspec validate close-write-path-authorization-gaps --strict` on the host with `OPENSPEC_TELEMETRY=0`.
- [ ] 6.5 Run the e2e suite. Then run the new browser check against the worktree's pod on the production build.
