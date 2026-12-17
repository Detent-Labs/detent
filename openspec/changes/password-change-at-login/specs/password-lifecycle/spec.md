# password-lifecycle Specification

## Purpose

The life of a local account's password after the policy check. It covers when
the password last changed, the operator's must-change mark and the per-account
exemption. It also covers expiry and the change a login can demand. The change
token and the end of older sessions on every password write belong here too.

## ADDED Requirements

### Requirement: Each local account carries a password state

Each tenant database SHALL hold a table `auth_password_state` with at most one
row per local account. A row SHALL record when the password last changed, a
session cutoff, the must-change mark and the exemption. Deleting the account
SHALL delete its row.

An account with no row SHALL read as unmarked, not exempt, and never changed.
No row SHALL carry both the mark and the exemption. The database SHALL refuse
such a row.

#### Scenario: The schema step creates the table

- **WHEN** the schema step runs on an empty database
- **THEN** the database holds `auth_password_state`

#### Scenario: A deleted account takes its state along

- **WHEN** a statement deletes an `auth_users` row that has a state row
- **THEN** no state row names that account

#### Scenario: The database refuses a marked exempt account

- **WHEN** a statement sets both the mark and the exemption on one row
- **THEN** the database refuses the statement

### Requirement: A password write records the change

Every write of a local password SHALL record its time as the change
time and as the session cutoff. That covers account creation, an
operator's set-password, the CLI and the holder's own change. The write SHALL
store the engine's clock, truncated to whole seconds.

The write SHALL set the must-change mark to the caller's value. It SHALL clear
the mark when the caller passes none. The write SHALL leave the exemption as
it was. Account creation SHALL leave the session cutoff empty.

#### Scenario: A set-password clears the mark

- **WHEN** an account carries the must-change mark
- **AND** an operator sets its password without `mustChange`
- **THEN** the account no longer carries the mark

#### Scenario: A set-password keeps the exemption

- **WHEN** an exempt account gets a new password
- **THEN** the account is still exempt

#### Scenario: A creation records the change time

- **WHEN** an operator creates an account
- **THEN** its state row holds the creation time as the change time, and no
  session cutoff

### Requirement: A login records a missing password state

A successful login of an account with no state row SHALL write one. The row
SHALL hold the login time as the change time and no session cutoff. Expiry
then counts from that login. The row SHALL end no session.

#### Scenario: The first login after the upgrade starts the expiry clock

- **WHEN** an account with no state row logs in
- **THEN** a state row exists with the login time as the change time

#### Scenario: The first login leaves other sessions open

- **WHEN** an account with no state row holds an open session
- **AND** the same account logs in a second time
- **THEN** the first session still resolves

### Requirement: A login requires a password change for three reasons

After a correct password on an enabled account, the login SHALL demand a
change when any of three reasons holds. The reason `must-change` means the
account carries the mark. The reason `expired` means the policy sets an expiry
and that many days have passed since the change time.

The reason `policy` means the current policy refuses the submitted password,
with the same-as-current and history rules skipped. An exempt account SHALL
never need a change at login.

#### Scenario: The mark requires a change

- **WHEN** an account carrying the mark logs in with its correct password
- **THEN** the answer requires a change with the reason `must-change`

#### Scenario: An old password requires a change

- **WHEN** the policy sets an expiry of 30 days
- **AND** an account changed its password 31 days ago
- **THEN** its login requires a change with the reason `expired`

#### Scenario: A tightened policy requires a change

- **WHEN** an account's 16-character password met the policy when the holder chose it
- **AND** the operator then raises the minimum length to 20
- **THEN** the account's next login requires a change with the reason
  `policy`, and the answer names the `min-length` rule

#### Scenario: An exempt account signs in

- **WHEN** an exempt account whose password breaks the policy logs in
- **THEN** the answer carries a session token

#### Scenario: A wrong password stays a generic refusal

- **WHEN** an account carrying the mark logs in with a wrong password
- **THEN** the answer is the generic `401`, with no change token

### Requirement: The change answer carries a change token and no session

A login that requires a change SHALL answer `200` with
`passwordChangeRequired: true`, `changeToken`, `expiresAt`, `reasons`,
`issues` and `rules`. The answer SHALL have no session token and no actor.

`reasons` SHALL list the reasons that hold, in the order `must-change`,
`expired`, `policy`. `issues` SHALL list the rules the submitted password
breaks, and stay empty without the `policy` reason. `rules` SHALL hold the six
effective policy settings.

#### Scenario: The answer lists every reason that holds

- **WHEN** a marked account with an expired password logs in
- **THEN** `reasons` is `["must-change", "expired"]`, and `issues` is empty

#### Scenario: The answer opens no session

- **WHEN** a login answers with `passwordChangeRequired: true`
- **THEN** the answer has no `token` field

### Requirement: A change token opens the change route alone

A change token SHALL be a locally signed token with a `purpose` claim of
`password-change`. It SHALL name the account as subject, hold the tenant claim
and no roles, and live for 10 minutes. The resolver SHALL refuse every locally signed token
that carries a `purpose` claim, so every route but `POST /account/password`
answers it with `401`.

The change route SHALL refuse a change token issued at or before the account's
session cutoff. A change token therefore works for one successful change.

#### Scenario: A change token reaches no other route

- **WHEN** a caller presents a change token to `GET /account/me`
- **THEN** the response is `401`

#### Scenario: A change token works once

- **WHEN** a caller changes the password with a change token
- **AND** presents the same token to `POST /account/password` again
- **THEN** the second request answers `401`

#### Scenario: A change token expires

- **WHEN** a caller presents a change token issued 11 minutes earlier
- **THEN** `POST /account/password` answers `401`

### Requirement: A password write ends every older session of the account

The resolver SHALL refuse a locally signed session token whose issue time lies
before the account's session cutoff. A password write therefore ends every
session the account held before it. That holds for the holder's own change,
an operator's set-password and the CLI.

A token issued in the same second as the write SHALL stay valid. The session
the change route issues therefore works. Setting the mark or the exemption
SHALL end no session.

#### Scenario: An operator's set-password ends the session

- **WHEN** an account holds an open session
- **AND** an operator sets its password a second or more later
- **THEN** the next request with the old session token answers `401`

#### Scenario: The holder's own change ends the other sessions

- **WHEN** an account holds two open sessions
- **AND** it changes its password through one of them a second or more later
- **THEN** neither old token resolves, and the token the change answered
  with does

#### Scenario: Setting the mark leaves the session open

- **WHEN** an operator sets the must-change mark on an account with an open
  session
- **THEN** that session still resolves
