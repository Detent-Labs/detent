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
policy refusal and a rate limit SHALL each show their own line.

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
