# Proposal

## Why

The change `decide-security-findings-before-1-0` (2026-09-23) decided to close
three server gaps before 1.0. The file `docs/decisions.md` carries them under "Decided,
not yet built" as SEC-6, SEC-9 and the `initSchema` lock entry. Each one leaves
an operator without a control the engine should give:

- SEC-6: one credentialed actor can grow an instance's stored attachment bytes
  without bound.
- SEC-9: a removed role stays effective until the token expires, up to eight
  hours.
- `initSchema`: two engine processes that start together can fail on the
  schema step.

## What Changes

- **Instance attachment ceiling (SEC-6).** A new variable
  `MAX_INSTANCE_ATTACHMENT_BYTES` bounds the total bytes of one instance's
  attachments. The default is 52428800 bytes (50 MiB), as the owner ruled on
  2026-12-19. An upload that would pass the ceiling answers `400` with
  `error.type` `"request-shape"`. The per-file limit answers the same. The
  check runs under the instance's row lock, so two concurrent uploads cannot
  both pass. A malformed value stops the process at start.
- **Live roles for local tokens (SEC-9).** For a local token, the account read
  also returns the account's roles. Those roles replace
  the token's own claim. An externally issued token keeps its claim.
  **BREAKING**: a role change now reaches the account's next request. That
  reverses the rule "A role change does not reach an already-issued token".
- **A lock around the schema step.** `initSchema` holds a database advisory
  lock while it runs. Two processes that start together on one database then
  run the step one after the other. The runbook drops its rule "start one
  process first".
- **The roles editor's caveat.** The admin Users screen tells operators that a
  role change waits for the next login. The sentence now says it takes effect
  at once, in English and German. The owner chose this on 2026-12-19.
- Two open entries go into `docs/decisions.md`, as the owner ruled on
  2026-12-19. The Task screen shows a generic message for both attachment
  limits. The web shell keeps the roles from login. After a role removal, its
  menus and controls can offer an area or an action until the next login.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `runtime-api`: the upload requirement drops "no independent size check"; a
  new requirement bounds an instance's total attachment bytes.
- `http-wrapper`: an upload past the instance ceiling answers `400`
  `request-shape`.
- `jwt-authentication`: a locally issued token's `Actor.roles` comes from the
  account read. The token's claim no longer counts there.
- `admin-user-management`: "A role change does not reach an already-issued
  token" goes; its successor says a role change reaches the next request.
- `permission-grant-administration`: the grant requirement no longer contrasts
  a grant with a role change.
- `admin-app`: the roles editor's caveat states that a role change takes effect
  at once.
- `persistence`: concurrent schema runs on one database run one after the
  other.
- `deployment-runbook`: the multi-process requirement drops the "start one
  process first" rule.

## Impact

- Code:
  - `src/runtime/attachments.ts`: the ceiling, its variable, the row lock.
  - `src/auth/users.ts`: the per-request account read returns roles.
  - `src/auth/jwt.ts`: the local branch takes its roles from that read.
  - `src/http/server.ts`: the composition root wires the new callback.
  - `src/engine/store.ts`: the advisory lock around `initSchema`.
  - `packages/web/src/i18n/catalogs/admin.ts`: `users.roleCaveat` in en and
    de.
- Tests:
  - `test/attachments.runtime-api.test.ts` and
    `test/http.test.ts` for the ceiling.
  - `test/auth-jwt.test.ts`, `test/auth-server.test.ts` and
    `test/session-cutoff.test.ts` for live roles, plus a comment in
    `test/auth-resolve.test.ts`.
  - `test/schema-bootstrap.test.ts` and `test/schema-init.test.ts` for the
    lock.
- Docs:
  - `docs/runbooks/deployment.md`: the new variable row, the bad-value
    section, the multi-process section.
  - `docs/openapi.yaml`: the upload route's `400`.
  - `docs/browser-checks.md`: the roles editor's caveat.
  - `docs/decisions.md` and `docs/decisions-archive.md`: three entries move
    to the archive word for word, and two open entries arrive.
- API: no new route or field. A role change now reaches live sessions. A
  third upload `400` cause appears. One catalog sentence changes, with no
  layout change.
