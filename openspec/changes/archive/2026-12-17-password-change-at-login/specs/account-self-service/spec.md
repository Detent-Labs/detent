## ADDED Requirements

### Requirement: An account holder can change their own password

The engine SHALL expose `POST /account/password` whenever `AUTH_JWT_SECRET`
has a value. Under a session token the body SHALL be exactly
`{ currentPassword, newPassword }`. Under a change token it SHALL be exactly `{ newPassword }`.
Any other shape SHALL answer `400`.

The full policy check SHALL run, history included, and a refusal SHALL answer
the policy's `422`. A success SHALL clear the must-change mark and answer
`200` with the login's body: `{ token, expiresAt, actor }`.

#### Scenario: A holder changes the password in a session

- **WHEN** a signed-in account sends its correct current password and a new
  one the policy admits
- **THEN** the response is `200` with a new `token`, and a login with the new
  password succeeds

#### Scenario: A change token completes a required change

- **WHEN** a caller sends a new password the policy admits under a change
  token
- **THEN** the response is `200` with a session `token`, and the account no
  longer carries the must-change mark

#### Scenario: The route refuses a refused password

- **WHEN** the new password breaks the policy
- **THEN** the response is `422` with type `password-policy`, and the stored
  hash stays unchanged

#### Scenario: A change token refuses a current password field

- **WHEN** a caller sends `currentPassword` under a change token
- **THEN** the response is `400`

### Requirement: A wrong current password answers a refusal and keeps the session

Under a session token, the route SHALL verify `currentPassword` against the
stored hash. A mismatch SHALL answer `422` with type `current-password`, never
`401`. The web app reads a `401` as the end of the session.

Each try SHALL count in the login's per-email window. A try past the limit
SHALL answer `429` before any verify. A success SHALL clear that window. An
actor with no local account SHALL get `403`.

#### Scenario: A wrong current password

- **WHEN** a signed-in account sends a wrong current password
- **THEN** the response is `422` with type `current-password`, and the
  session still resolves

#### Scenario: Guessing hits the login's limit

- **WHEN** a session sends five wrong current passwords in one window
- **THEN** the sixth try answers `429`
- **AND** a login for that account's email in the same window answers `429`
  too

#### Scenario: A federated actor has no password here

- **WHEN** an actor with no `auth_users` row calls the route under a session
- **THEN** the response is `403`

### Requirement: A signed-in user can read the effective password rules

The engine SHALL expose `GET /account/password-policy` to any resolvable
session. It SHALL answer `200` with the six effective policy settings alone.
It SHALL have no `isDefault`, `updatedAt` or `updatedBy`.

#### Scenario: A participant reads the rules

- **WHEN** a signed-in account without `system:admin` requests the route
- **THEN** the response is `200` with `minLength`, `requiredClasses`,
  `historyCount`, `blockCommon`, `blockName` and `expiryDays`
