## MODIFIED Requirements

### Requirement: POST /auth/login issues an 8-hour locally-signed token

`src/auth/login.ts` SHALL provide `POST /auth/login`. It SHALL read
`{ email, password }` and call `verifyLogin`. A rejected login SHALL return
`401`.
A successful one SHALL return `200` with `{ token, expiresAt, actor: { id, roles, displayName } }`.
The token SHALL carry `iss: "bps"`, `sub`, the
roles and an `exp` 8 hours ahead, signed with `AUTH_JWT_SECRET`.
`displayName` SHALL be the resolved value, never empty.

Where `password-lifecycle` requires a change, the success SHALL return that
capability's change answer instead. No refresh mechanism SHALL exist.

#### Scenario: A valid login returns a usable token

- **WHEN** someone calls `POST /auth/login` with a correct email and password
- **THEN** the response is `200` with a `token`, an `expiresAt` 8 hours ahead,
  and the `actor` that token resolves to, including a non-empty
  `displayName`

#### Scenario: The issued token authenticates a subsequent request

- **WHEN** a caller presents a token obtained from `/auth/login` as
  `Authorization: Bearer <token>` on another route
- **THEN** the request resolves to the same `Actor` and proceeds

#### Scenario: A wrong password returns a generic 401

- **WHEN** someone calls `POST /auth/login` with a valid email and an
  incorrect password
- **THEN** the response is `401` and discloses nothing about the account

#### Scenario: A required change replaces the token

- **WHEN** an account carrying the must-change mark logs in correctly
- **THEN** the response is `200` with `passwordChangeRequired: true` and no
  `token`

### Requirement: Account administration is reachable over HTTP, and the CLI keeps its own path

`src/auth/cli.ts` SHALL provide a command-line tool
(`bun run src/auth/cli.ts add-user …`). It SHALL create a user, set that user's
roles, change a user's password, and set that user's manager. It SHALL also set
that user's display name. Each command SHALL keep its email key. A person at a
terminal types an address and never a `user_id`.

`add-user` SHALL accept an optional trailing display-name argument. A
whitespace-only value leaves `display_name` `NULL`, the same as an omitted
argument.

The engine SHALL provide no registration flow, no password-reset flow by mail
and no MFA flow. No route SHALL let a caller create an account. Only the
account's own holder and the routes below SHALL set a password.

Nine routes SHALL administer accounts over HTTP. The `admin-user-management`
capability defines them, and `system:admin` gates each one.

- `GET /admin/users`
- `POST /admin/users`
- `POST /admin/users/:id/disable`
- `POST /admin/users/:id/enable`
- `PATCH /admin/users/:id/roles`
- `PATCH /admin/users/:id/manager`
- `PATCH /admin/users/:id/name`
- `POST /admin/users/:id/password`
- `PATCH /admin/users/:id/password-state`

The CLI SHALL stay the recovery path for a deployment where no account holds
`system:admin`. That state locks all nine routes, and a shell is what remains.

#### Scenario: The CLI creates a user

- **WHEN** the CLI's `add-user` command runs with an email, a password and roles
- **THEN** a row exists in `auth_users` with that email, those roles, and a hash
  that verifies the given password

#### Scenario: The CLI creates a user with a display name

- **WHEN** the CLI's `add-user` command runs with an email, a password, roles,
  and a display name
- **THEN** a row exists in `auth_users` holding that trimmed display name

#### Scenario: A whitespace-only display name from the CLI resolves to email

- **WHEN** the CLI's `add-user` or `set-name` command runs with a
  whitespace-only string as the display name
- **THEN** that user's `display_name` is `NULL`, not an empty string, and the
  resolved display name is that user's email

#### Scenario: The CLI sets a manager

- **WHEN** the CLI's manager command runs with a user's email and another
  account's email
- **THEN** that user's `manager_user_id` holds the second account's `user_id`

#### Scenario: The CLI sets a display name

- **WHEN** the CLI's `set-name` command runs with a user's email and a display
  name
- **THEN** that user's `display_name` holds the trimmed value

#### Scenario: No route outside the admin gate creates an account

- **WHEN** a reader walks the server's route table
- **THEN** no route creates a user outside the nine this requirement lists
- **AND** only those nine and `POST /account/password` set a password
- **AND** each of the nine refuses an actor whose roles omit `system:admin`

#### Scenario: No route registers a caller

- **WHEN** an unauthenticated caller looks for a registration route
- **THEN** the server's route table holds none

#### Scenario: The HTTP disable route stops a login

- **WHEN** `POST /admin/users/:id/disable` disables a user, and that user then
  tries to log in
- **THEN** `verifyLogin` rejects the try
- **AND** it rejects it exactly as for a user any other path disabled

#### Scenario: The CLI and the route write the same column

- **WHEN** `PATCH /admin/users/:id/roles` sets a user's roles
- **AND** the CLI or a login then reads that user's roles
- **THEN** the value read is the one the route wrote, from the same column

#### Scenario: The CLI and the route store a password the same way

- **WHEN** the CLI's `set-password` sets a password for one account
- **AND** `POST /admin/users/:id/password` sets a password for another account
- **THEN** each row holds a `Bun.password.hash` result, and a login verifies both

## ADDED Requirements

### Requirement: The CLI sets the must-change mark and the exemption

`add-user` and `set-password` SHALL accept a `--must-change` flag at any
position. With the flag, the write sets the must-change mark. Without it, the
write clears the mark.

Two commands SHALL set the state without a new password: `must-change <email>
on|off` and `exempt <email> on|off`. A refused state, an unknown email or a
value other than `on` or `off` SHALL print one line and exit non-zero.

#### Scenario: The flag marks a new account

- **WHEN** `add-user` runs with `--must-change`
- **THEN** the new account carries the must-change mark

#### Scenario: The CLI exempts an account

- **WHEN** `exempt <email> on` runs for an unmarked account
- **THEN** the account is exempt, and the command exits 0

#### Scenario: The CLI refuses to mark an exempt account

- **WHEN** `must-change <email> on` runs for an exempt account
- **THEN** the command prints one line and exits non-zero, and the account
  stays unmarked
