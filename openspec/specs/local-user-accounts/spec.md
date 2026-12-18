# local-user-accounts Specification

## Purpose

Project-local BPS user accounts for deployments with no external identity
provider: the `auth_users` table, argon2id password hashing/verification
(`src/auth/users.ts`, via `Bun.password` — no added dependency), the
`POST /auth/login` route and its 8-hour token issuance (signed for the
`jwt-authentication` capability's local `"bps"` issuer), the generic-401
non-disclosure rule shared by an unknown email, a wrong password and a
disabled account, a per-email, database-backed rate limiter on repeated login
attempts, and the user-management CLI (`src/auth/cli.ts`). The engine does
not become an identity provider: no registration, no self-service password
reset, no MFA, no session store, no refresh tokens and no revocation list.
Nine account-administration routes under `/admin/users` carry every
administrative write to an account. They list users, create one, toggle
`disabled`, assign roles, a manager and a display name, set a password, and
set the password state. All of them run through the `system:admin`-gated
`admin-user-management` capability. The CLI keeps its own email-keyed commands
beside them.

A signed-in account holder changes their own password through
`account-self-service`. The must-change mark, the exemption, expiry and the
change a login can demand belong to `password-lifecycle`.

## Requirements

<!-- antislop: allow passive-voice -->

### Requirement: Local users are persisted in an auth_users table from its creation

The engine SHALL create an `auth_users` table in `initSchema`
(`src/engine/store.ts`), beside the other tables:

```sql
auth_users (
  user_id         text primary key,
  email           text unique not null,
  password_hash   text not null,
  roles           text[] not null default '{}',
  disabled        boolean not null default false,
  manager_user_id text references auth_users(user_id) on delete set null,
  display_name    text,
  locale          text
)
```

#### Scenario: initSchema creates the table with a unique email

- **WHEN** `initSchema` runs against an empty database
- **THEN** `auth_users` exists with a unique constraint on `email`

#### Scenario: A second account cannot reuse an email

- **WHEN** someone creates a second user with an email that `auth_users` already holds
- **THEN** the creation fails and no second row exists afterward

### Requirement: An account's id is the actor id

`Actor.id` SHALL equal `user_id`. `assignment.candidates`, `assignment.claimedBy` and `startedBy` SHALL carry that same value. The table SHALL stay additive: an installation that never sets an auth environment variable never touches it.

#### Scenario: A local account acts under its user id

- **WHEN** a local account logs in and starts an instance
- **THEN** the actor's id and the instance's `startedBy` both equal the account's `user_id`

### Requirement: auth_users declares its optional columns at creation

The `CREATE TABLE` SHALL declare `manager_user_id`, `display_name` and `locale`. `initSchema` SHALL NOT add them to a table that exists already. The `manager-of-starter-assignment` capability defines `manager_user_id`. The `account-self-service` capability defines `locale`. A user's display name resolves as "A user's display name resolves to a non-empty value" states.

#### Scenario: A new table has the manager, display-name and locale columns

- **WHEN** `initSchema` runs against an empty database
- **THEN** `auth_users` has `manager_user_id`, `display_name` and `locale`

#### Scenario: A table that lacks those columns stays as it is

- **WHEN** `initSchema` runs against a database whose `auth_users` has none of those three columns
- **THEN** the table still has none of them

<!-- antislop: allow passive-voice -->

### Requirement: Passwords are hashed with argon2id and verified against the stored hash

`src/auth/users.ts` SHALL expose `createUser` and `verifyLogin`. `createUser`
SHALL store only an argon2id hash `Bun.password` produces, never the
plaintext password. It SHALL accept an optional display name and trim that
value. It SHALL store `NULL` when the trimmed result is empty or the caller
omits the argument. Otherwise it SHALL store the trimmed value.

`verifyLogin` SHALL verify a submitted password against the stored hash
with `Bun.password.verify`. On success it SHALL return the user's
`user_id` and `roles`. It SHALL also return the resolved display name (see
"A user's display name resolves to a non-empty value").

#### Scenario: A created user's password verifies

- **WHEN** someone creates a user with a password, then calls `verifyLogin`
  with that user's email and the same password
- **THEN** verification succeeds and returns that user's `user_id`, `roles`,
  and resolved display name

#### Scenario: A wrong password fails verification

- **WHEN** someone calls `verifyLogin` with a valid email and an incorrect
  password
- **THEN** verification fails and returns no identity

#### Scenario: The stored hash never equals the plaintext password

- **WHEN** someone creates a user
- **THEN** the stored `password_hash` is an argon2id hash, and it does not
  equal the submitted password

### Requirement: Every password write checks the policy before it hashes

The functions `createUser`, `setPassword` and `setPasswordById` SHALL check
the password before they hash it. They SHALL check it against the policy of the
database they write to, as the `password-policy` capability states. A refused
password SHALL raise the policy refusal and leave the database unchanged.

#### Scenario: A refused password writes no account

- **WHEN** `createUser` receives a password the tenant's policy refuses
- **THEN** it raises the policy refusal, and `auth_users` has no row for that
  email

#### Scenario: A refused password keeps the old hash

- **WHEN** `setPasswordById` receives a password the tenant's policy refuses
- **THEN** it raises the policy refusal, and the account's stored hash stays
  as it was

### Requirement: Hashing and verification read the normalized password

The functions `createUser`, `setPassword` and `setPasswordById` SHALL hash the
NFKC-normalized password. The function `verifyLogin` SHALL verify the
NFKC-normalized submitted password, on its dummy-hash path too. It therefore
still performs exactly one verification on every path.

#### Scenario: A composed and a decomposed umlaut verify alike

- **WHEN** `createUser` stores a password holding a composed `ä` (U+00E4)
- **AND** `verifyLogin` receives that password with `a` followed by U+0308
- **THEN** verification succeeds

#### Scenario: An unknown email still verifies once after normalization

- **WHEN** `verifyLogin` receives an unknown email and a password holding a
  decomposed umlaut
- **THEN** it performs one verification against the dummy hash and returns no
  identity

### Requirement: The CLI refuses a password the policy rejects

The CLI's `add-user` and `set-password` SHALL check the password against the
policy of the database they write to. A refused password SHALL print one line
per broken rule and exit with a non-zero status. No flag SHALL skip the check.

#### Scenario: The CLI refuses a short password

- **WHEN** the CLI's `set-password` runs with a password of 6 characters on a
  tenant with no stored policy
- **THEN** it prints the minimum-length rule, exits non-zero, and the stored
  hash stays as it was

#### Scenario: The CLI accepts a password the policy admits

- **WHEN** the CLI's `add-user` runs with a password the tenant's policy admits
- **THEN** the account exists and its password verifies

### Requirement: Unknown, wrong-password and disabled logins are indistinguishable

`verifyLogin` SHALL reject a disabled user (`disabled = true`) even when the
password is correct. An unknown email, an incorrect password and a disabled
user SHALL all produce the same generic failure, so that no caller can learn
from a login response which email addresses exist or which accounts are
disabled.

Indistinguishability SHALL hold for the response *time* as well as the
response *value*. `verifyLogin` SHALL therefore perform exactly one password
verification on every path, including the no-row path. When no row matches,
it SHALL verify the submitted password against a process-lifetime dummy
argon2id hash.

This dummy hash comes from a random value with the same cost parameters as a
stored hash. Verification then fails regardless. `verifyLogin` SHALL NOT
return before this verification. That early-return shape made an unknown
email roughly two orders of magnitude faster than a known one.

#### Scenario: A disabled user cannot log in

- **WHEN** `verifyLogin` is called with the correct password of a user whose
  `disabled` flag is true
- **THEN** verification fails

#### Scenario: An unknown email fails identically to a wrong password

- **WHEN** the login route is called with an email that exists in no row, and
  separately with an existing email and a wrong password
- **THEN** both responses are the same generic `401` with the same body

#### Scenario: An unknown email still performs a password verification

- **WHEN** `verifyLogin` is called with an email that matches no row
- **THEN** a password verification against the dummy hash is performed before
  it returns, so the unknown-email path does no less work than the
  known-email path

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

### Requirement: The login route is not reachable without a signing key

`POST /auth/login` SHALL be registered only when `AUTH_JWT_SECRET` is set. When
it is unset, the route SHALL NOT exist and SHALL respond `404`. There SHALL be
no state in which a login route is reachable without a signing key.

#### Scenario: No signing key means no login route

- **WHEN** the server runs with `AUTH_JWT_SECRET` unset and `POST /auth/login`
  is requested
- **THEN** the response is `404`

### Requirement: Repeated failed login attempts for one email are rate-limited

`handleLogin` SHALL track login tries per normalized email
(`email.trim().toLowerCase()`) in a fixed window. It SHALL record each try
before it knows the outcome. The check for a blocked email and the recording of
the new try SHALL happen as one atomic step.

After `MAX_ATTEMPTS` tries for an email within `WINDOW_MS`, further login
requests for that email within the same window SHALL return `429` with
`{ error: { type: "rate-limited", message } }`. They SHALL NOT call
`verifyLogin`. A successful login SHALL clear that email's recorded tries
entirely, so only failed tries persist as counted state. The window SHALL reset
(the count starts over) once `WINDOW_MS` has elapsed since the window began,
whatever the count reached.

The windows SHALL live in the tenant's own database. Every server process of
that tenant shares them, and a restart keeps them. A window of one tenant SHALL
NOT count, block or clear a window of another.

Normalization (trimming and lowercasing) SHALL apply only to the tracking key.
The value passed to `verifyLogin` SHALL remain the request's original,
unmodified `email` string.

`handleLogin` SHALL apply a second window, keyed on the caller's address, with
its own threshold and the same `WINDOW_MS`. A request SHALL pass both windows
to reach `verifyLogin`, and either one over its threshold SHALL return the
same `429`. The per-address threshold SHALL be high enough that an office
behind one address does not reach it in ordinary use. It bounds the
credential-stuffing case the per-email window cannot see: one password tried
against many accounts.

`handleLogin` SHALL check the address window first, before the email window
records anything. A caller past its address threshold therefore never reaches
the email window. That is what stops one caller from adding rows for many
distinct emails. The expiry requirement below rests on this ordering.

A successful login SHALL NOT clear the address window, though it clears the
email one. Clearing it would let a caller who holds one valid account reset
that window whenever they choose. That caller could then try one password
against every other account for free.

#### Scenario: A success does not reset the address window

- **WHEN** one address reaches its threshold of recorded attempts, and it
  holds one valid account. It logged in to that account inside the window
- **THEN** the next request from that address still returns `429`

The caller's address SHALL come from the connection's peer. When the deployment
sets `TRUST_PROXY` to `1`, that address SHALL come from the `X-Forwarded-For`
header instead. The proxy in front of the engine overwrites that header.
Without that variable the server SHALL ignore that header, because any caller
can send it. When the server can determine no address, the second window SHALL
NOT apply, and the per-email window SHALL still apply.

`X-Forwarded-For` holds a comma-separated list. The server SHALL read the
last entry, trimmed, and SHALL ignore every entry in front of it. A proxy
that appends rather than overwrites leaves the caller's own submitted value
in front of its own. Reading the first entry would therefore hand the bucket
key back to the caller. A header the proxy overwrites holds one entry, where
the last entry is that entry.

A request carrying no such header under `TRUST_PROXY` reached this process
without passing the proxy. Its peer is therefore the caller rather than the
proxy. The server SHALL fall back to the peer, which counts that request
rather than exempting it from the window.

<!-- antislop: allow passive-voice -->
#### Scenario: An email under the limit is unaffected

- **WHEN** `POST /auth/login` receives a wrong password for an email fewer than
  `MAX_ATTEMPTS` times within the window
- **THEN** each request still reaches `verifyLogin` and returns the existing
  generic `401`

<!-- antislop: allow passive-voice -->
#### Scenario: An email over the limit is rejected without touching verifyLogin

- **WHEN** `POST /auth/login` has already failed `MAX_ATTEMPTS` times for the
  same normalized email within the current window
- **THEN** a further request for that email returns `429` with
  `{ error: { type: "rate-limited", message } }`
- **AND** the request does not invoke `verifyLogin`

#### Scenario: A successful login resets the counter

- **WHEN** an email has some failed tries recorded (fewer than
  `MAX_ATTEMPTS`) and then logs in successfully
- **THEN** the login clears the failed-try counter for that email
- **AND** a later wrong password counts as the first failure of a new window

#### Scenario: The window rolls over

- **WHEN** an email has reached `MAX_ATTEMPTS` failed tries and `WINDOW_MS`
  has since elapsed
- **THEN** a further login try for that email reaches `verifyLogin` again,
  without a `429`, and starts a new window

<!-- antislop: allow passive-voice trailing-negation -->
#### Scenario: Rate limiting is keyed by email, not by request source

- **WHEN** the same email tries to log in `MAX_ATTEMPTS` times from different
  IP addresses within one window
- **THEN** the next try for that email returns `429`, whatever IP address it
  comes from

#### Scenario: Case and whitespace variation in the submitted email do not bypass the limit

- **WHEN** an email reaches `MAX_ATTEMPTS` failed tries
- **AND** a further request submits the same address with other letter casing
  or surrounding whitespace (for example ` Foo@Bar.com` against `foo@bar.com`)
- **THEN** the further request still returns `429`
- **AND** the email value passed to `verifyLogin` keeps its original form
- **AND** an account whose stored email has uppercase characters
  authenticates exactly as before

<!-- antislop: allow passive-voice -->
#### Scenario: One address trying many emails is limited

- **WHEN** one address submits login tries for many distinct emails, past the
  per-address threshold, inside one window
- **THEN** the next request from that address returns `429`, whatever email it
  names, and `verifyLogin` does not run for it

<!-- antislop: allow passive-voice -->
#### Scenario: A spoofed forwarding header is ignored by default

- **WHEN** `TRUST_PROXY` is unset and a caller sends a different
  `X-Forwarded-For` value on every request
- **THEN** every one of those requests counts against the same peer address

#### Scenario: A trusted proxy supplies the address

- **WHEN** `TRUST_PROXY` is `1` and the request carries an
  `X-Forwarded-For` value
- **THEN** the per-address window counts against that value and not against
  the proxy's own address

<!-- antislop: allow passive-voice -->
#### Scenario: Entries in front of the proxy's own are ignored

- **WHEN** `TRUST_PROXY` is `1` and a caller sends
  `X-Forwarded-For: <a value it picked>`, which an appending proxy turns into
  `<that value>, <the caller's real address>`
- **THEN** the per-address window counts against the last entry, so the value
  the caller picked changes nothing

#### Scenario: An email of 6000 characters is an ordinary wrong password

- **WHEN** `POST /auth/login` receives an email of 6000 characters with a wrong
  password
- **THEN** the response is the existing generic `401`
- **AND** the request counts toward that email's window like any other

#### Scenario: Two processes share one count

- **WHEN** two server processes of one tenant together receive
  `MAX_ATTEMPTS` wrong-password tries for one email inside one window
- **THEN** the next try for that email, on either process, returns `429`

#### Scenario: Concurrent attempts cannot all pass the check

- **WHEN** more than `MAX_ATTEMPTS` tries for one email arrive at the same
  moment, on one process or on several
- **THEN** at most `MAX_ATTEMPTS` of them reach `verifyLogin`, and the rest
  return `429`

#### Scenario: A restart keeps the windows

- **WHEN** an email has reached `MAX_ATTEMPTS` failed tries and the server
  process restarts inside the window
- **THEN** the next try for that email returns `429`

#### Scenario: Two tenants share one email and one address

- **WHEN** tenants `acme` and `beta` each hold an account with the same email
- **AND** `MAX_ATTEMPTS` wrong-password tries for that email arrive on
  `beta`'s host
- **THEN** a login on `acme`'s host for that email still reaches `verifyLogin`
- **AND** a successful login on `acme`'s host leaves `beta`'s window alone
- **AND** the next wrong-password try on `beta`'s host returns `429`

### Requirement: The rate-limit table drops expired rows

Each login request SHALL delete every row whose window has ended, before it
checks a window. An ended row has no information, since its next use would
start a new window.

#### Scenario: An ended window leaves no row behind

- **WHEN** a window has ended, and a login try for another email arrives
- **THEN** the ended window's row no longer exists after that try

#### Scenario: A flood of distinct emails shrinks once it stops

- **WHEN** a caller submits many distinct emails and then stops
- **THEN** after `WINDOW_MS` and one further login try, none of those rows
  remains

### Requirement: A failure of the rate-limit check refuses the login

`handleLogin` SHALL NOT call `verifyLogin` when it cannot read or write a
window. The request SHALL fail with the existing `500` response. The check
SHALL NOT lapse.

#### Scenario: The database is unavailable

- **WHEN** a login arrives and the database refuses the rate-limit query
- **THEN** the response is `500` and `verifyLogin` is not invoked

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

### Requirement: A user's display name resolves to a non-empty value

`src/auth/users.ts` SHALL resolve every user's displayable name from one
place, as `COALESCE(display_name, email)`. Every caller reading a
displayable name, `verifyLogin`, `listUsers`, and any later function for the
same purpose alike, SHALL use that one resolution. None SHALL compute a
resolution of its own. The resolved value SHALL never be `NULL` or an empty
string.

#### Scenario: A user with no display name resolves to their email

- **WHEN** a caller resolves the displayable name of a user whose
  `display_name` is `NULL`
- **THEN** the resolved value equals that user's `email`

#### Scenario: A user with a display name resolves to it

- **WHEN** a caller resolves the displayable name of a user whose
  `display_name` holds a non-null string
- **THEN** the resolved value equals that string, not the email

### Requirement: Every write path bounds the display name at 200 characters

`src/auth/users.ts` SHALL normalize a display name from one place. That
place SHALL trim the value. It SHALL also refuse a trimmed value longer than
200 characters. Every write path SHALL use it. That covers `createUser`, the
two setters below, and the self-service account write.

A refusal SHALL raise an error the `src/auth` layer declares, not an HTTP
error type. The two routes that accept a display name SHALL check the bound
before they write. Each therefore answers `400`, and neither reaches that
error. The CLI SHALL report the error message and exit non-zero.

#### Scenario: The CLI refuses a display name past the bound

- **WHEN** someone runs the CLI's `set-name` command with a display name
  longer than 200 characters
- **THEN** the command reports the refusal, exits non-zero, and that user's
  `display_name` holds the value it held before

#### Scenario: A display name of exactly 200 characters reaches the column

- **WHEN** someone sets a display name of exactly 200 characters
- **THEN** the column holds that value

### Requirement: Addresses resolve from a set of user ids in one lookup

The account store SHALL answer a set of `user_id` values with the email
address each one holds. The answer SHALL carry no entry for an id matching no
row. It SHALL carry no entry for a disabled account either.

A disabled account is one nobody may act under. An address that reaches nobody
who can answer is worse than no address: it looks delivered and is not.

The lookup SHALL take one round trip whatever the size of the set. A caller
resolving a candidate list would otherwise send one query per candidate.

The lookup SHALL accept the empty set and answer with nothing. Every caller
holds a list whose length it did not choose. The empty case is therefore
ordinary, not a fault.

#### Scenario: Two ids resolve to two addresses

- **WHEN** a caller asks for the addresses of two enabled accounts
- **THEN** the answer carries both addresses

#### Scenario: An unknown id contributes nothing

- **WHEN** a caller asks for the addresses of one enabled account and one id
  matching no row
- **THEN** the answer carries the enabled account's address alone

#### Scenario: A disabled account contributes nothing

- **WHEN** a caller asks for the addresses of one enabled and one disabled
  account
- **THEN** the answer carries the enabled account's address alone

#### Scenario: The empty set answers with nothing

- **WHEN** a caller asks for the addresses of no ids
- **THEN** the answer is empty, and the store is not queried

### Requirement: Login resolves which tenant to authenticate against

`POST /auth/login` is the one request holding no token yet, so it SHALL resolve
its tenant from the request host.

The login SHALL verify the password against that tenant's own `auth_users`, and
SHALL mint that tenant into the token it issues.

A host naming no listed tenant SHALL answer the way an unknown email answers.
The two SHALL stay indistinguishable, so a caller cannot enumerate tenants by
probing hosts.

With SaaS mode off the login SHALL disregard the host. It SHALL run against
the process database, as it does today.

#### Scenario: The host picks the directory

- **WHEN** a login arrives on `acme`'s host
- **THEN** the password verifies against `acme`'s `auth_users`

#### Scenario: An unknown host is indistinguishable from a wrong password

- **WHEN** a login arrives on a host naming no listed tenant
- **THEN** the answer matches the answer a wrong password gets
- **AND** it costs the same work

#### Scenario: A single-tenant login ignores the host

- **WHEN** the server runs with SaaS mode off
- **THEN** a login on any host authenticates against the process database

### Requirement: A login email with a NUL byte is a request error

`POST /auth/login` SHALL answer `400` with `error.type` equal to
`"request-shape"` when `email` has a NUL character. The check SHALL run
before either rate-limit window records a try and before any database query.
A refused request is not a try, so it adds nothing to either count.

#### Scenario: A NUL byte in the email

- **WHEN** an anonymous caller sends `POST /auth/login` with the email
  `a\u0000b@x.ch`
- **THEN** the response is `400` with `Content-Type` `application/json` and
  `error.type` equal to `"request-shape"`
- **AND** no database query runs

#### Scenario: The refused request leaves the count unchanged

- **WHEN** a caller sends that request more often than the per-email limit
- **THEN** every response is `400` and none is `429`

### Requirement: A new account's email is a valid address

`createUser` SHALL refuse an email that the `to` entries of a
`notification.email` config would refuse. The refusal SHALL leave no row. It
SHALL cover an address with a CR, an LF, a space, `<` or `>`. It SHALL also
cover an address with no domain. The check SHALL run before the password hash.
`src/auth/cli.ts` SHALL report the refusal and exit non-zero.

Every notification reads this column as an SMTP address. Only the writer can
keep a line break or a typo out of it.

#### Scenario: The CLI refuses an address with no domain

- **WHEN** the CLI's `add-user` command runs with the email `max.muster`
- **THEN** the command reports the refusal and exits non-zero
- **AND** no row in `auth_users` holds that email

#### Scenario: An address with a line break creates no row

- **WHEN** `createUser` receives the email `a@x.ch>` followed by CR, LF and
  `RCPT TO:<leak@evil.example`
- **THEN** it refuses, and no row in `auth_users` holds that text

#### Scenario: A plain address still creates an account

- **WHEN** `createUser` receives the email `jane@co.com`
- **THEN** the account exists and can log in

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
