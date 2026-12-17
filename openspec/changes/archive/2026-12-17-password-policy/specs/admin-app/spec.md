# Spec Delta

## ADDED Requirements

### Requirement: The Users screen holds an Accounts view and a Password policy view

The Users screen SHALL carry a sub-row with two views, Accounts and Password
policy. Accounts SHALL stand at `/users` and hold everything the screen held
before. Password policy SHALL stand at `/users/password-policy`. The admin area
nav SHALL keep its eight entries, and its Users entry SHALL stay current on
both views. The sub-row SHALL be the component the studio's views use.

#### Scenario: The policy view has its own address

- **WHEN** an operator opens `/admin/users/password-policy`
- **THEN** the Password policy view is open, and the sub-row marks it open

#### Scenario: The nav keeps eight entries

- **WHEN** an operator opens the Password policy view
- **THEN** the admin area nav holds eight entries, and Users is current

#### Scenario: The sub-row works by keyboard

- **WHEN** focus stands on the sub-row's Accounts entry and the operator
  presses the right arrow key
- **THEN** focus moves to the Password policy entry

### Requirement: The Password policy view edits the tenant's policy

The view SHALL show the six settings as labelled controls, each with its
bounds and its NIST default beside it. Expiry SHALL be a checkbox with a days
input that only the checked state enables. One Save action SHALL write the
whole policy. A Restore defaults action SHALL fill the controls with the
defaults and SHALL store nothing until Save. The view SHALL name who last
saved the policy and when, or say that the defaults apply.

#### Scenario: A fresh tenant shows the defaults

- **WHEN** an operator opens the view on a tenant with no stored policy
- **THEN** the controls hold the NIST defaults, and the view says the
  defaults apply

#### Scenario: Saving stores the policy

- **WHEN** an operator sets the minimum length to 20 and saves
- **THEN** `GET /admin/password-policy` returns a minimum length of 20, and the
  view names that operator and the time

#### Scenario: Restore defaults needs a save

- **WHEN** an operator presses Restore defaults on a stored policy and leaves
  without saving
- **THEN** the stored policy stays as it was

#### Scenario: A refused save shows in place

- **WHEN** the server refuses a save
- **THEN** the view shows the refusal next to the controls, and keeps the
  operator's input

### Requirement: The Password policy view asks before a switch drops unsaved input

The view can hold input that differs from the stored policy. A switch to the
Accounts view SHALL then ask before it discards that input. Declining SHALL
keep the view and its input. The admin area nav and a browser Back stay as
UISTR-2 in `docs/decisions.md` records them, for every admin editor at once.

#### Scenario: Switching views asks first

- **WHEN** an operator changes the minimum length without saving
- **AND** presses the Accounts entry
- **THEN** the screen asks before it leaves, and declining keeps the input

### Requirement: A password input names the policy's rules and each refusal

The Users screen has a password input on account creation and on a password
reset. Each SHALL state the effective rules under the input. A refused write
SHALL list each broken rule next to that input, in the interface language, with
its parameter. The list SHALL sit as a sibling of the label, and the input SHALL
reference it as its description.

#### Scenario: The rules show before typing

- **WHEN** an operator opens the create-account row on a tenant with no stored
  policy
- **THEN** the password input's hint says the password needs at least 15
  characters

#### Scenario: A policy save updates the hint at once

- **WHEN** an operator saves a minimum length of 20 on the Password policy view
- **AND** switches to the Accounts view and opens the create-account row
- **THEN** the password input's hint says at least 20 characters, with no
  reload

#### Scenario: The row lists each broken rule

- **WHEN** an operator submits a password that breaks the minimum-length rule
  and the class rule
- **THEN** both rules appear next to the password input, each with its number
- **AND** the row stays open with its input

#### Scenario: The refusal reads in German

- **WHEN** the interface language is German and a reset breaks the history
  rule
- **THEN** the refusal names the history rule in German
