## MODIFIED Requirements

### Requirement: A session change in another tab ends this tab's session

The shell SHALL watch the stored session for changes another tab makes. A tab holding a session SHALL end it at once when the stored session disappears or names another actor. A new token for the same actor SHALL replace the held one, and the tab keeps its screen. The same token SHALL change nothing.

The shell SHALL NOT write a session to storage that it held before such a change. Ending the session is client-side only and calls no API route.

#### Scenario: A logout in one tab signs the other tab out

- **GIVEN** two tabs signed in with the same session
- **WHEN** the actor logs out in tab A
- **THEN** tab B shows its login screen without any action in tab B
- **AND** tab B writes no session to storage afterwards

#### Scenario: A foreign login in one tab signs the other tab out

- **GIVEN** tab B holds the session of actor X
- **WHEN** a login in tab A stores the session of actor Y
- **THEN** tab B shows its login screen
- **AND** the stored session stays the one of actor Y, even after tab B changes its language

#### Scenario: A rewrite of the same token changes nothing

- **WHEN** another tab stores the same token with a hydrated `displayName` or `locale`
- **THEN** this tab keeps its session and its screen

#### Scenario: A signed-out tab ignores a stored session

- **GIVEN** a tab that shows its login screen
- **WHEN** another tab stores a session
- **THEN** the login screen stays as it is

#### Scenario: A password change in one tab carries the other tab along

- **GIVEN** two tabs signed in with the same session of actor X
- **WHEN** actor X changes the password in tab A, which stores a new token
- **THEN** tab B keeps its screen and sends its next request with the new token

### Requirement: One session carries the token, actor and roles

The shell SHALL persist one session under one storage key. It SHALL hold
the bearer token, the actor id, and the actor's roles. It SHALL also hold
the actor's `displayName` and `locale` once hydrated.

The token, actor id, and roles SHALL come from a session answer:
`{token, expiresAt, actor: {id, roles}}`. Both `POST /auth/login` and
`POST /account/password` send one.

The shell SHALL NOT
store the response's `expiresAt`. The shell SHALL hydrate `displayName` and
`locale` separately, with a call to `GET /account/me` made once a session
exists. Login SHALL NOT block on that call. The shell SHALL treat the
session as established as soon as the login response arrives. It SHALL
fill in `displayName`/`locale` when the hydration call resolves.

A stored session that carries neither `displayName` nor `locale` SHALL
stay valid. The shell SHALL hydrate the two missing fields on next use,
rather than discard the session as malformed.

The shell SHALL NOT track the token's expiry client-side, in storage or
otherwise. A `401` from any API call stays the sole signal that a session
has ended.

The shell SHALL NOT read the four previous per-package storage keys. The
shell SHALL provide no session migration.

#### Scenario: Logging in once reaches every permitted area

- **WHEN** an actor holding `system:admin` and `system:developer` logs in
  once
- **THEN** both `/admin` and `/studio` are reachable without logging in
  again

#### Scenario: A stored expiry gates nothing

- **WHEN** a persisted token is past the lifetime the login response's
  `expiresAt` named
- **THEN** the shell still uses the token, and the session ends only when
  an API call answers `401`

#### Scenario: The shell discards a malformed stored session

- **WHEN** the stored value is not parseable, or lacks the token, actor id
  or roles
- **THEN** the shell treats the actor as signed out

#### Scenario: A session hydrates its name and locale after login

- **WHEN** an actor logs in
- **THEN** the shell establishes the session at once from the login
  response
- **AND** it then calls `GET /account/me` and fills in `displayName` and
  `locale` once that call resolves

#### Scenario: A pre-existing session without a name or locale stays valid

- **WHEN** the shell loads a pre-existing stored session with no
  `displayName` or `locale`
- **THEN** the shell treats the actor as signed in, not malformed, and
  hydrates the missing fields on next use

### Requirement: The account menu links to a profile page

The account menu SHALL carry an entry to a dedicated profile page. The
page SHALL live under the shell, outside the four role-gated areas. Identity applies to every signed-in actor.

The page's path SHALL be `/profile`. It SHALL differ from the path of any
API route. The engine matches its route table before static serving. A page on an API route's path would answer a
browser navigation with JSON. The page calls `GET` and `PATCH /account/me`,
`GET /account/password-policy` and `POST /account/password`.

The shell SHALL present the page inside `Chrome`, so the account menu and
the area switcher stay reachable from it.

The page SHALL present the fields `GET /account/me` returns as read-only:
`email`, `roles`, `managerUserId`. It SHALL let the actor change
`displayName` and `locale` through `PATCH /account/me`.

For a federated actor, whose `GET /account/me` response carries
`editable: false`, the page SHALL present the actor's `id` and `roles`
and SHALL present no editable field.

#### Scenario: A signed-in actor opens the profile page from the account menu

- **WHEN** an actor holding any role opens the account menu and selects
  the profile entry
- **THEN** the shell navigates to the profile page
- **AND** the page presents that actor's `email`, `roles`,
  `managerUserId`, `displayName`, and `locale`

#### Scenario: A federated actor sees an identity-only profile page

- **WHEN** a federated actor, whose `GET /account/me` response carries
  `editable: false`, opens the profile page
- **THEN** the page presents that actor's `id` and `roles`
- **AND** the page presents no field the actor can change

## ADDED Requirements

### Requirement: The login screen asks for a new password when the login requires one

When the login answers with `passwordChangeRequired: true`, the login screen
SHALL replace its form with a change step. The step SHALL name each reason in
one sentence and list the rules the current password breaks. It SHALL also
state the effective rules. It SHALL hold a new-password field and a repeat field.
A success SHALL sign the actor in with the session the change route answers.

The step SHALL keep the change token in memory alone, never in storage.

#### Scenario: The step names the reason

- **WHEN** an account carrying the must-change mark signs in
- **THEN** the screen shows the change step with the sentence for that reason,
  and focus sits on the step's heading

#### Scenario: A mismatched repeat sends nothing

- **WHEN** the two new-password fields differ, and the actor submits
- **THEN** the step names the mismatch and sends no request

#### Scenario: A refused password keeps the step open

- **WHEN** the change route answers `422` with type `password-policy`
- **THEN** the step lists each broken rule under the new-password field, and
  both fields keep their values

#### Scenario: An expired change token returns to the sign-in form

- **WHEN** the change route answers `401`
- **THEN** the screen shows the sign-in form with a line saying the time to
  choose a new password ran out

### Requirement: The profile page changes the account's own password

The profile page SHALL hold a password section for a local account, and none
for a federated one. It SHALL hold fields for the current password, the new
one and its repeat, with the effective rules from
`GET /account/password-policy`. Its submit control SHALL be secondary.

A success SHALL store the route's session, empty the three fields and
say the other sessions have ended. A wrong current password, a
policy refusal and a rate limit SHALL each present their own line.

#### Scenario: A holder changes the password on the profile page

- **WHEN** a local account submits its current password and an admitted new one
- **THEN** the page stores the new session, empties the fields, and says that
  the other sessions have ended

#### Scenario: A wrong current password keeps the session

- **WHEN** the route answers `422` with type `current-password`
- **THEN** the page names the wrong current password, and the actor stays
  signed in

#### Scenario: A federated account sees no password section

- **WHEN** an account with `editable: false` opens the profile page
- **THEN** the page shows no password section
