# Spec Delta

## MODIFIED Requirements

<!-- antislop: allow synonym-rotation - a MODIFIED heading must match the live spec's wording exactly -->
### Requirement: An operator can create a user account over HTTP

`src/auth/users.ts` SHALL expose `createUser(email, password, roles,
displayName, db)`, which checks the password first. `POST /admin/users` SHALL expose it,
gated by `system:admin`. Every other `/admin/*` route except the data list
routes enforces that role through the same `requireRole` check.

The request body SHALL be `{ email: string, password: string, roles?:
string[] }`. `email` and `password` SHALL each be non-empty after trimming.
`email` SHALL also be a valid address after trimming, by the rule "A new
account's email is a valid address" states. The route SHALL check it before
the write.

A `roles` array the body carries SHALL pass the same bounds `PATCH
/admin/users/:id/roles` already enforces. Each entry SHALL be a non-empty
string of at most 64 characters after trimming. The array SHALL hold at most
64 entries. The route SHALL deduplicate `roles` on first occurrence.
`roles` SHALL default to an empty array when the request omits it.

A password the `password-policy` rules refuse SHALL answer 422 and write no
row.

The request body SHALL have no display name. The route SHALL store none.
`PATCH /admin/users/:id/name` is the one route that writes that column. A
second way in would be a second way to drift. The created account's
`displayName` therefore resolves to its email, the rule
`resolveDisplayName` applies everywhere else.

On success the route SHALL return 201. The body SHALL carry the created
`{ userId, email, roles, disabled, managerUserId, displayName }`.
`auth_users.email` carries a `UNIQUE NOT NULL` constraint. When that
constraint rejects the insert, the route SHALL return 409. No existence check
ahead of the insert races that constraint.

#### Scenario: Creating a user

- **WHEN** an actor holding `system:admin` requests `POST /admin/users` with
  `{ "email": "jane@co.com", "password": "lantern quarry ribbon", "roles":
  ["finance:approver"] }`
- **THEN** the response is 201, the returned user's `email` is
  `jane@co.com`, `roles` is `["finance:approver"]`, `disabled` is `false`,
  and the account can log in with that password

#### Scenario: Creating a user with no roles

- **WHEN** an actor requests `POST /admin/users` with no `roles` field
- **THEN** the response is 201 and the created user's `roles` is `[]`

#### Scenario: A created account's display name is its email

- **WHEN** an actor requests `POST /admin/users`
- **THEN** the response's `displayName` equals the submitted `email`, and
  `auth_users.display_name` holds `NULL` for that row

#### Scenario: The route refuses a duplicate email

- **WHEN** an actor requests `POST /admin/users` naming an `email` another
  `auth_users` row already holds
- **THEN** the response is 409 and the route writes no second row

#### Scenario: The route refuses a missing email or password

- **WHEN** a `POST /admin/users` request omits `email`, omits `password`, or
  sends either as an empty string after trimming
- **THEN** the response is 400 and the route writes no row

#### Scenario: The route refuses an email that is no valid address

- **WHEN** a `POST /admin/users` request carries the `email` `max.muster`, or
  an `email` with a CR and an LF in it
- **THEN** the response is 400 and the route writes no row

#### Scenario: The route refuses an out-of-bounds role set

- **WHEN** a `POST /admin/users` request carries a `roles` entry longer than
  64 characters, or more than 64 entries
- **THEN** the response is 400 and the route writes no row

#### Scenario: The route refuses an actor without the role

- **WHEN** an actor whose resolvable credential's `roles` omits
  `system:admin` requests `POST /admin/users`
- **THEN** the response is 403 and the route writes no row

#### Scenario: The route refuses a password the policy rejects

- **WHEN** a tenant has no stored policy
- **AND** a `POST /admin/users` request carries the password `temp-pw-1`
- **THEN** the response is 422 with type `password-policy` and a
  `min-length` entry, and the route writes no row

### Requirement: An operator can reset a user's password over HTTP

`src/auth/users.ts` SHALL expose `setPasswordById(userId, password, db)`,
keyed by `userId` like `setDisabled`/`setRolesById`/`setManagerById`. It
SHALL check, then hash, `password` with `Bun.password.hash` and set
`auth_users.password_hash` for the row matching `user_id = $1`. It SHALL
return the updated `{ userId, email, roles, disabled, managerUserId, displayName }`, or
`undefined` when no such `userId` exists. The existing `setPassword(email,
password, db)` SHALL keep its email key, since
`src/auth/cli.ts` calls it.

`POST /admin/users/:id/password` SHALL expose `setPasswordById`, gated by
`system:admin`. The request body SHALL be `{ password: string }`, non-empty
after trimming. A password the `password-policy` rules refuse SHALL answer
422 and leave the hash unchanged.

On success the route SHALL return 200 with the updated row. When
`setPasswordById` returns `undefined`, the route SHALL return 404. When
`password` is absent or empty after trimming, the route SHALL return 400.

Resetting a password SHALL NOT revoke a token already issued to that user. A
JWT has no password-derived claim. An outstanding token keeps
authenticating until it expires, or until an operator disables the account.
The route SHALL NOT write to `disabled`.

#### Scenario: Resetting a password

- **WHEN** an actor holding `system:admin` requests `POST
  /admin/users/:id/password` for an existing user, with `{ "password":
  "copper meadow signal" }`
- **THEN** the response is 200, and that user's next login with
  `copper meadow signal` succeeds

#### Scenario: The old password stops working

- **WHEN** an operator resets a user's password
- **THEN** a login try with the previous password fails

#### Scenario: A token issued before the reset keeps authenticating

- **WHEN** a user logs in and an operator then resets their password
- **AND** that user presents the token issued before the reset to a route it
  already authorized
- **THEN** the request succeeds, unaffected by the reset

#### Scenario: Resetting an unknown user's password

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

### Requirement: An actor cannot strip its own admin role

`PATCH /admin/users/:id/roles` SHALL return 409 and SHALL write no row under
one condition. The path's `:id` equals the resolved actor's own id, and the
submitted role set does not contain `system:admin`. This keeps the admin area
from locking out the acting holder. That actor's only recovery
would be the server shell this capability exists to replace.

The guard SHALL cover the calling actor alone. Stripping `system:admin` from
any other user SHALL succeed, including when no other holder remains.

The guard SHALL run before the route reads the row, so it decides ahead of the 404. An
actor authenticated by an external issuer may hold `system:admin` from a `sub`
that matches no `auth_users` row, which `jwt-authentication` allows. That actor
SHALL receive the 409 over the 404: the rule governs the actor alone.

The route SHALL return this 409 as an inline typed body of the existing
envelope shape. The 404 above it takes the same form. `POST
/admin/users/:id/disable` already returns its own 404 that way. The route SHALL
add no error class and no mapping entry to `src/http/errors.ts` for this 409.

<!-- antislop: allow passive-voice - a MODIFIED scenario heading must match the live spec's wording exactly -->
#### Scenario: Self-stripping the admin role is refused

- **WHEN** an actor holding `system:admin` sends `PATCH /admin/users/:id/roles`
  for its own id, with a `roles` set that omits `system:admin`
- **THEN** the response is 409 and that user's roles stay as they were

#### Scenario: An actor may change its own other roles

- **WHEN** an actor holding `["system:admin", "a"]` sends `{ "roles":
  ["system:admin", "b"] }` for its own id
- **THEN** the response is 200 and the stored set is `["system:admin", "b"]`

<!-- antislop: allow passive-voice - a MODIFIED scenario heading must match the live spec's wording exactly -->
#### Scenario: Another admin's role may be stripped

- **WHEN** an actor holding `system:admin` sends a `roles` set omitting
  `system:admin` for a different user who holds it
- **THEN** the response is 200 and that user no longer holds `system:admin`

#### Scenario: The guard decides ahead of the unknown-user 404

- **WHEN** an actor whose own id matches no `auth_users` row sends a `roles`
  set omitting `system:admin` for that same id
- **THEN** the response is 409 over the 404, and the route writes no row

#### Scenario: The refusal uses the existing error envelope

- **WHEN** the route answers 409
- **THEN** the body carries the same `{ error: { type, message } }` shape the
  disable route's 404 carries, and `src/http/errors.ts` gained no error class
  for it
