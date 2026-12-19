# Tasks

## 1. The instance attachment ceiling

- [ ] 1.1 Add `parseMaxInstanceAttachmentBytes` to `src/runtime/attachments.ts`, modelled on `parseMaxAttachmentBytes`. Read it once at module load (design D1). Verify with tests: unset gives 52428800, while `"50MB"`, `"0"` and `"-1"` each throw a message naming `MAX_INSTANCE_ATTACHMENT_BYTES`.
- [ ] 1.2 Give `uploadAttachment` a trailing optional ceiling argument, defaulting to the module-load value. Run the lock, the sum and the insert in one transaction, as design D2 orders them. Compare in SQL as D2 states, with no JavaScript arithmetic on the sum. Refuse with `RequestShapeError` past the ceiling. Rewrite its doc comment to match.
- [ ] 1.3 In `test/attachments.runtime-api.test.ts`, cover the two scenarios of "An instance's attachments stay under a total byte ceiling" with a small injected ceiling. One byte past the ceiling throws `RequestShapeError` and inserts nothing. An upload that reaches it exactly inserts its row.
- [ ] 1.4 In the same suite, run two uploads at once with `Promise.all`; each alone fits, both together do not. Verify exactly one row lands and the other call rejects with `RequestShapeError`. Verify an actor with no relation gets `AuthorizationError` at a full instance.
- [ ] 1.5 In `test/http.test.ts`, insert an `instance_attachments` row whose `size_bytes` equals 52428800 straight through SQL. Then post a one-byte attachment and verify `400` `request-shape` with the row count unchanged.
- [ ] 1.6 Add the `MAX_INSTANCE_ATTACHMENT_BYTES` row to `docs/runbooks/deployment.md`, stating that it bounds one instance's total. Turn "Two variables stop the engine on a bad value" into three. Verify by reading both sections.
- [ ] 1.7 Name the instance ceiling among the `400` causes of `POST /instances/{instanceId}/attachments` in `docs/openapi.yaml`. Verify `test/openapi-exclusions.test.ts` stays green in the full run.

## 2. Live roles for locally issued tokens

- [ ] 2.1 Rename `isLiveSession` in `src/auth/users.ts` to `liveSessionRoles`. It selects `u.roles` and answers the roles, or `undefined` for a dead account (design D3). Rewrite its doc comment.
- [ ] 2.2 Rename the `jwtResolver` config callback `isActiveAccount` to `liveAccountRoles` in `src/auth/jwt.ts`. In the local branch, `undefined` raises `ActorResolutionError` and an array replaces `Actor.roles`. Drop the comment quoting the removed requirement.
- [ ] 2.3 Wire `liveAccountRoles` to `liveSessionRoles` in `resolveAuthResolver` (`src/http/server.ts`). Verify with `rg -n 'isLiveSession|isActiveAccount' src test` printing nothing after the tests move.
- [ ] 2.4 Move `test/session-cutoff.test.ts` to `liveSessionRoles`. Each boolean assertion becomes an `undefined` or a roles check, and one case asserts the stored roles come back.
- [ ] 2.5 In `test/auth-jwt.test.ts`, verify the callback's array replaces the token's claim and `undefined` raises `ActorResolutionError`. Verify a resolver with no callback keeps the claim, and an external token never calls the callback. Rename `isActiveAccount` in the header comment of `test/auth-resolve.test.ts`.
- [ ] 2.6 Replace the old-roles test in `test/auth-server.test.ts` with three cases. A removal after login answers `403`. A grant after login admits the old token. The next login's claim holds the granted role.

## 3. The schema lock

- [ ] 3.1 Add a lock helper to `src/engine/store.ts` that reserves one connection and takes `pg_advisory_lock` there. It runs a callback, then unlocks and releases in `finally` (design D6). The key is an exported string constant `SCHEMA_LOCK_KEY`, bound as `${SCHEMA_LOCK_KEY}::bigint`.
- [ ] 3.2 Run `initSchema`'s statements inside that helper, through the handle it receives, as today. Add `WHEN unique_violation THEN NULL` to the `DO` block that creates `detent_audit_owner`. Verify the existing `test/schema-bootstrap.test.ts` cases still pass in the full suite.
- [ ] 3.3 In `test/schema-bootstrap.test.ts`, hold the key on a reserved connection, start `initSchema`, and verify it stays pending. Release the key and verify it resolves.
- [ ] 3.4 In the same suite, make the helper's callback throw. Verify the next `initSchema` acquires the lock and completes.
- [ ] 3.5 In `test/schema-init.test.ts`, inside `withScratchDatabase`, run two `initSchema(scratch)` calls with `Promise.all`. Verify both resolve, and that `catalog(scratch)` equals a second scratch database's catalog after a single run.
- [ ] 3.6 In `test/schema-init.test.ts`, hold the key on a connection to the cluster's `postgres` database through `urlFor("postgres")`. Verify an `initSchema` against the test database resolves without waiting.
- [ ] 3.7 Rewrite "Running more than one engine process" in `docs/runbooks/deployment.md`: processes may start together, since the schema step runs under a lock. Verify no "start one process" rule remains.

## 4. The roles editor's caveat

- [ ] 4.1 Rewrite `users.roleCaveat` in `packages/web/src/i18n/catalogs/admin.ts`, en and de, with the two sentences design D8 gives. Verify the full suite keeps the catalog parity tests green.
- [ ] 4.2 Add a `docs/browser-checks.md` entry for `/admin/users`. The roles editor shows the new caveat in en and de. A role removal answers `403` on the affected account's next request.
- [ ] 4.3 Run that browser check on the production build, with `/impeccable critique` and `/impeccable audit` on `/admin/users`. Record each result in the PR description.

## 5. Decision records

- [ ] 5.1 Move the SEC-6, SEC-9 and `initSchema` entries from `docs/decisions.md` to `docs/decisions-archive.md`, word for word. Add a line naming this change as the one that built them.
- [ ] 5.2 Add two open entries to `docs/decisions.md` under a section "Open from harden-server-before-1-0". The first: the Task screen prints a generic message for both attachment limits. The second: the web shell keeps login-time roles at the four sites design.md's Non-Goals names.
- [ ] 5.3 Run `rg -n 'A role change does not reach' -- src test docs openspec/specs` and verify only the live spec still names it.

## 6. Verification

- [ ] 6.1 Run `bun run typecheck`, `bun run lint` and `bun run build` in the devcontainer. Verify each exits 0.
- [ ] 6.2 Run the full `bun test` suite with `DATABASE_URL` set, in the foreground, and verify 0 fail with no skip-floor or pass-floor breach.
- [ ] 6.3 Run the prose, whitespace and machine-paths gates on the host over `origin/main..HEAD`, and verify each exits 0.
- [ ] 6.4 Run `OPENSPEC_TELEMETRY=0 openspec validate harden-server-before-1-0 --strict` on the host. Verify its only warnings are the inherited lengths of the three MODIFIED blocks.

## Workflow follow-up

- Verify the change, then sync and archive it. At sync, move each ADDED successor to its removed predecessor's place.
- Push, open the PR, merge on green CI, then clean up the worktree and the pod.
