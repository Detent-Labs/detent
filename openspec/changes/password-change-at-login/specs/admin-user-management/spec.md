## REMOVED Requirements

<!-- antislop: allow synonym-rotation - the REMOVED heading must match the live requirement verbatim -->
### Requirement: An operator can reset a user's password over HTTP

**Reason**: This change reverses its rule that a reset leaves an issued token
valid. A password write now ends every older session of the account
(`password-lifecycle`). OpenSpec keeps a MODIFIED requirement's scenarios.
The scenario "A token issued before the reset keeps authenticating" states the
old rule.

**Migration**: "An operator can set a user's password over HTTP" carries the
route, its answers and its policy refusal. "An operator's password write ends
the account's sessions" carries the reversed rule.

## ADDED Requirements

### Requirement: An operator can set a user's password over HTTP

`POST /admin/users/:id/password` SHALL set an account's password, gated by
`system:admin`. The body SHALL hold a `password` string, non-empty after
trimming. The route SHALL answer `200` with the updated account summary, `404`
for an unknown account, and `400` for an absent or empty password. A password
the policy refuses SHALL answer `422` and leave the hash as it was.

The route SHALL NOT write `disabled`. The CLI's `set-password` keeps its email
key and the same write.

#### Scenario: Setting a password

- **WHEN** an actor holding `system:admin` requests `POST
  /admin/users/:id/password` for an existing user, with `{ "password":
  "copper meadow signal" }`
- **THEN** the response is 200, and that user's next login with
  `copper meadow signal` succeeds

#### Scenario: The old password stops working

- **WHEN** an operator sets a user's password
- **THEN** a login try with the previous password fails

#### Scenario: Setting an unknown user's password

- **WHEN** an actor requests `POST /admin/users/:id/password` for a
  `userId` absent from `auth_users`
- **THEN** the response is 404 and the route writes no row

#### Scenario: The route refuses an empty password

- **WHEN** a `POST /admin/users/:id/password` request sends `{ "password":
  "" }` or `{ "password": "   " }`
- **THEN** the response is 400 and the stored hash stays unchanged

#### Scenario: The route refuses an actor without the role

- **WHEN** an actor whose resolvable credential's `roles` omits
  `system:admin` requests `POST /admin/users/:id/password`
- **THEN** the response is 403 and the stored hash stays unchanged

#### Scenario: The route refuses a password the policy rejects

- **WHEN** the tenant's policy requires 3 character classes
- **AND** a `POST /admin/users/:id/password` request sends a lowercase-only
  password of 20 characters
- **THEN** the response is 422 with type `password-policy` and a `classes`
  entry, and the stored hash stays unchanged

### Requirement: An operator's password write ends the account's sessions

A password the route sets SHALL end every session the account held before the
write, as `password-lifecycle` states. The account's next request with an
older token SHALL answer `401`. That holds when the operator sets their own
password too.

#### Scenario: A token issued before the write stops working

- **WHEN** a user logs in, and an operator sets their password a second or
  more later
- **AND** that user presents the token issued before the write
- **THEN** the request answers `401`

#### Scenario: An operator's own write ends the operator's session

- **WHEN** an operator sets their own password through the route, a second or
  more after their login
- **THEN** that request answers `200`, and their next request with the same
  token answers `401`

### Requirement: Create and set-password take an optional must-change mark

`POST /admin/users` and `POST /admin/users/:id/password` SHALL accept an
optional boolean `mustChange`. An absent value SHALL count as `false`. A value that
is not a boolean SHALL answer `400`. The write sets or clears the mark as
`password-lifecycle` states.

A set-password with `mustChange: true` on an exempt account SHALL answer `400`
with type `password-state-conflict`. The check SHALL run before the policy
check, and the route SHALL write nothing.

#### Scenario: A new account must change its password

- **WHEN** an operator creates an account with `mustChange: true`
- **THEN** the account's first correct login answers with
  `passwordChangeRequired: true`

#### Scenario: An absent mark leaves existing callers unchanged

- **WHEN** an operator creates an account without `mustChange`
- **THEN** the account's first correct login answers with a session token

#### Scenario: An exempt account cannot get the mark with a password

- **WHEN** an operator sets an exempt account's password with
  `mustChange: true`
- **THEN** the response is `400` with type `password-state-conflict`, and the
  stored hash stays unchanged

### Requirement: An operator sets the mark and the exemption without a new password

`PATCH /admin/users/:id/password-state` SHALL set the must-change mark, the
exemption or both, gated by `system:admin`. The body SHALL hold `mustChange`,
`exempt` or both as booleans with no other key. Any other shape SHALL answer
`400`. An unknown account SHALL answer `404`.

A result carrying both SHALL answer `400` with type
`password-state-conflict`. A success SHALL answer `200` with the account
summary. The route SHALL end no session and write no password.

#### Scenario: Marking an account

- **WHEN** an operator sends `{ "mustChange": true }` for an unmarked,
  non-exempt account
- **THEN** the response is `200` with `mustChangePassword: true`

#### Scenario: Exempting a marked account fails

- **WHEN** an operator sends `{ "exempt": true }` for an account carrying the
  mark
- **THEN** the response is `400` with type `password-state-conflict`

#### Scenario: One request swaps the mark for the exemption

- **WHEN** an operator sends `{ "mustChange": false, "exempt": true }` for an
  account carrying the mark
- **THEN** the response is `200` with `mustChangePassword: false` and
  `passwordExempt: true`

#### Scenario: The route refuses an actor without the role

- **WHEN** an actor whose roles omit `system:admin` calls the route
- **THEN** the response is `403`, and the state stays as it was

### Requirement: Every account summary carries its password state

Every account summary the `/admin/users` routes answer with SHALL carry
`mustChangePassword`, `passwordExempt` and `passwordChangedAt`. An account
with no state row SHALL read `false`, `false` and `null`. The summary SHALL
still omit the password hash.

#### Scenario: The list names the state

- **WHEN** an operator lists users, and one account carries the mark
- **THEN** that account's item carries `mustChangePassword: true`

#### Scenario: A role change answers with the state

- **WHEN** an operator changes the roles of an exempt account
- **THEN** the answer carries `passwordExempt: true`
