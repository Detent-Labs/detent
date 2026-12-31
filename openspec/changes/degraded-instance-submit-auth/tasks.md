## 1. Runtime authority ordering and test-instance guard

- [x] 1.1 Guard `kind === "test"` at the top of `requireSubmitAuthority` in `src/runtime/instances.ts` so a non-starter without `ADMIN_ROLE` receives `submitRefusal`.
- [x] 1.2 Move `requireSubmitAuthority(instance, actor, instanceId)` in `submitAndTransition` right after `parseInstance(rows[0].body)` and before body resolution, hash verification, and step lookup. Remove the duplicate `instance.status !== "running"` check.

## 2. Tests and decision log

- [x] 2.1 Add DB-backed tests in `test/instance-write-reads.test.ts` covering missing published body (`NotFoundError`), hash mismatch (`PinMismatch`), and unknown step (`Error`) on both unassigned and assigned/claimed steps. Assert `AuthorizationError` with exact refusal text and HTTP 403 mapping for a stranger, and the underlying load error for authorized submitters.
- [x] 2.2 Add a DB-backed test in `test/instance-write-reads.test.ts` verifying that a corrupted `kind: "test"` instance carrying a foreign `claimedBy` still refuses that non-starter non-admin.
- [x] 2.3 Remove the `Open from close-write-path-authorization-gaps` / `DEGRADED-1` section from `docs/decisions.md`. Record the closed entry in `docs/decisions-archive.md`.

## 3. Verification

- [x] 3.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. Confirm each exits 0.
- [x] 3.2 Run the full gated test suite with `DATABASE_URL` set via `rtk test sh scripts/dev-exec.sh sh scripts/test-gated.sh bun test`. Run `bun run test:tz`.
- [x] 3.3 Run the host gates (`whitespace.sh`, `prose.sh`, `machine-paths.sh`). Confirm zero regressions.
- [x] 3.4 Plain-language checklist (`.claude/rules/plain-language.md`): not applicable because this change adds or rewrites no reader-facing documentation or UI copy.
