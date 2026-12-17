## MODIFIED Requirements

### Requirement: Each route documents auth, schema, and errors

Each documented route SHALL state its auth requirement: a reserved role
from `authorization`, or none. Each route SHALL state its request body
schema and its response schema. Each route SHALL list the error statuses
it returns, drawn from 400, 401, 403, 409, 422, 429, 500, each with a
one-line trigger.

`POST /auth/login` draws its statuses from `src/auth/login.ts`, which
builds its own responses and bypasses `src/http/errors.ts`. Every other
route draws its statuses from `src/http/errors.ts`. No route entry SHALL
claim 404. `src/http/errors.ts` never maps a specific route to that
status. A not-found instance or process returns 500 by design.

#### Scenario: A reader checks the auth requirement for an admin-role route

- **WHEN** a reader looks up `POST /processes` in `docs/openapi.yaml`
- **THEN** the entry states the `system:publish` role requirement, matching
  `authorization`'s existing gate on that route

#### Scenario: A reader checks an error trigger

- **WHEN** a reader looks up the 409 status on `POST /instances/:id/submit`
- **THEN** the entry gives a one-line trigger consistent with the
  `runtime-api` concurrency-conflict behavior that route already has

#### Scenario: A reader checks whether any route claims 404

- **WHEN** a reader searches every route entry in `docs/openapi.yaml` for
  a documented 404 response
- **THEN** no route entry lists 404, matching `src/http/errors.ts`'s
  mapping

#### Scenario: A reader checks the login route's rate limit

- **WHEN** a reader looks up the 429 status on `POST /auth/login`
- **THEN** the entry gives a one-line trigger matching
  `checkAndRecordAttempt`'s per-email rate limit in `src/auth/login.ts`
- **AND** `POST /account/password` is the one other route that lists 429,
  for the same per-email window

## ADDED Requirements

### Requirement: The document covers the account password routes

`docs/openapi.yaml` SHALL describe `POST /account/password` and `GET
/account/password-policy`. The test that holds the document to its required
routes SHALL check both, by method and path. The entry for `POST /auth/login`
SHALL describe both of its `200` answers: the session answer and the change
answer.

#### Scenario: The test names a missing password route

- **WHEN** `POST /account/password` leaves the document
- **THEN** the route-list test fails and names that route

#### Scenario: A reader finds the change answer

- **WHEN** a reader looks up the `200` answer of `POST /auth/login`
- **THEN** the entry describes the session answer and the answer carrying
  `passwordChangeRequired: true`
