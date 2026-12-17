# password-policy Specification

## Purpose

Each tenant's operator sets the rules a local account's password must meet.
The engine stores the rules per tenant and checks every password write against
them. Its refusal names each broken rule.

## Requirements

### Requirement: Each tenant database stores at most one password policy

The `password_policy` table SHALL hold at most one row in a tenant's database.
The row SHALL hold the six rule settings, `updated_at` and `updated_by`. The
schema step SHALL create the table. Each tenant reads and writes only its own
database, so one tenant's policy never reaches another tenant.

#### Scenario: Two tenants keep separate policies

- **WHEN** an operator of tenant `alpha` stores a minimum length of 20
- **AND** tenant `beta` stores no policy
- **THEN** a password write in `beta` checks a minimum length of 15

#### Scenario: A second write replaces the row

- **WHEN** an operator stores a policy twice
- **THEN** the table holds one row, with the second write's values

### Requirement: A tenant with no stored policy gets the NIST defaults

When no row exists, the effective policy SHALL set a minimum length of 15,
zero required character classes and history 0. It SHALL turn the
common-password blocklist and the name rule on, and SHALL set no expiry. These
follow NIST SP 800-63B. The engine SHALL read the defaults from one place in
code.

#### Scenario: A fresh tenant refuses a 14-character password

- **WHEN** a tenant has no stored policy
- **AND** an operator creates an account with a password of 14 characters
- **THEN** the engine refuses the write and names the minimum-length rule with
  `min` 15

#### Scenario: A fresh tenant accepts a long lowercase password

- **WHEN** a tenant has no stored policy
- **AND** an operator creates an account with the password
  `lantern quarry ribbon`
- **THEN** the engine creates the account

### Requirement: Each policy setting stays within its bounds

A stored policy SHALL keep the minimum length between 8 and 64 and the required
classes between 0 and 4. It SHALL keep the history count between 0 and 24. The
expiry SHALL be absent or a whole number of days between 1 and 3650. The two
switches SHALL be booleans. The engine SHALL refuse a write outside these
bounds and SHALL leave the stored row as it was.

#### Scenario: The engine refuses a minimum length of 7

- **WHEN** an operator stores a policy with a minimum length of 7
- **THEN** the response is 400, and the stored policy stays as it was

#### Scenario: The engine refuses a history count of 25

- **WHEN** an operator stores a policy with a history count of 25
- **THEN** the response is 400, and the stored policy stays as it was

#### Scenario: The engine refuses an expiry of zero days

- **WHEN** an operator stores a policy with an expiry of 0 days
- **THEN** the response is 400, and the stored policy stays as it was

### Requirement: The engine normalizes a password before any check or hash

The engine SHALL apply Unicode NFKC normalization to a password before it
checks a rule and before it hashes it. It SHALL also normalize a password
before it verifies it at login. Two inputs that differ only in composition
SHALL therefore count, hash and verify as one password.

#### Scenario: A decomposed umlaut logs in to a composed one

- **WHEN** an operator set an account's password with a composed `ä` (U+00E4)
- **AND** a login submits the same password with `a` followed by U+0308
- **THEN** the login succeeds

### Requirement: The length rule counts code points under a fixed maximum

The minimum-length rule SHALL count Unicode code points of the normalized
password. A password SHALL hold at most 128 code points whatever the policy
says. No setting SHALL change that maximum.

#### Scenario: An emoji counts as one character

- **WHEN** the minimum length is 8
- **AND** a password holds seven letters and one emoji outside the Basic
  Multilingual Plane
- **THEN** the length rule passes

#### Scenario: The engine refuses a password of 129 characters

- **WHEN** a write submits a password of 129 code points
- **THEN** the engine refuses the write and names the maximum-length rule with
  `max` 128

### Requirement: The class rule counts four character classes

The class rule SHALL count how many of four classes a password holds. The
classes are an uppercase letter, a lowercase letter, a digit, and any other
character. A letter with no case SHALL count toward no class. The
engine SHALL accept every character in a password. A password SHALL pass when
it holds at least the required number of classes.

#### Scenario: Three classes pass a policy that requires three

- **WHEN** the policy requires 3 classes
- **AND** a long enough password holds lowercase letters, digits and `{`
- **THEN** the class rule passes

#### Scenario: One class fails a policy that requires three

- **WHEN** the policy requires 3 classes
- **AND** a long enough password holds only lowercase letters and an `ä`
- **THEN** the engine refuses the write and names the class rule with
  `required` 3 and `found` 1

### Requirement: The engine refuses a common password while the blocklist is on

The engine SHALL ship a list of common passwords as a static asset and SHALL
consult no outside service. While the blocklist setting is on, the engine SHALL
refuse a password that equals a listed entry. The comparison SHALL ignore case
and SHALL run after normalization. A listed entry inside a longer password
SHALL NOT match.

#### Scenario: The engine refuses a listed password

- **WHEN** the blocklist is on and the minimum length is 8
- **AND** a write submits `Password123`, an entry of the shipped list in
  another case
- **THEN** the engine refuses the write and names the common-password rule

#### Scenario: The blocklist off accepts a listed password

- **WHEN** the blocklist is off and the minimum length is 8
- **AND** a write submits `password123`
- **THEN** the common-password rule does not refuse it

### Requirement: The name rule refuses a password holding the account's own name

While the name setting is on, the engine SHALL refuse a password that contains
the account's whole email local part. It SHALL also refuse a password that
contains any word of the account's display name with three or more characters.
The comparison SHALL ignore case. Words split at any character that is neither
a letter nor a digit. The rule SHALL NOT check a local part of fewer than three
characters.

#### Scenario: The engine refuses a password holding the email local part

- **WHEN** the name setting is on
- **AND** the account `anna.meier@co.com` sets a password containing
  `Anna.Meier`
- **THEN** the engine refuses the write and names the name rule

#### Scenario: The engine refuses a password holding a display-name word

- **WHEN** the name setting is on
- **AND** the account's display name is `Jo Brandt`
- **AND** a password contains `brandt`
- **THEN** the engine refuses the write and names the name rule

#### Scenario: A two-letter word is not checked

- **WHEN** the name setting is on
- **AND** the account's display name is `Jo Brandt`
- **AND** a password contains `jo` but not `brandt`
- **THEN** the name rule does not refuse it

### Requirement: A new password differs from the current one

On an existing account, a password write SHALL refuse a password that verifies
against the account's current hash. This SHALL hold whatever the history
setting says.

#### Scenario: The engine refuses a repeat of the current password

- **WHEN** the history count is 0
- **AND** an operator sets an account's password to the value it already holds
- **THEN** the engine refuses the write and names the same-as-current rule

### Requirement: The history rule refuses a recent earlier password

On every password write, the engine SHALL keep the replaced hash in the
`auth_password_history` table. It SHALL keep the newest 24 rows per account
and delete older ones. While the history count N is above zero, a write SHALL
check the account's N newest earlier hashes. It SHALL refuse a password that
verifies against one of them. Deleting an account SHALL delete its history.

#### Scenario: History 3 refuses a password from two changes ago

- **WHEN** the history count is 3
- **AND** an account's password changed from `A` to `B` to `C`
- **AND** a write sets it to `A`
- **THEN** the engine refuses the write and names the history rule with
  `count` 3

#### Scenario: History 0 accepts a return to an earlier password

- **WHEN** the history count is 0
- **AND** an account's password changed from `A` to `B`
- **AND** a write sets it to `A`
- **THEN** the history rule does not refuse it

#### Scenario: History has no plaintext

- **WHEN** an account's password changes
- **THEN** the new `auth_password_history` row holds an argon2id hash and no
  plaintext

### Requirement: A refusal names every broken rule

A refused password write over HTTP SHALL answer 422 with type
`password-policy` and an `issues` list. Each issue SHALL name one broken rule
and carry that rule's value. The list SHALL hold every rule the password
breaks, however many there are. The engine SHALL store nothing when it refuses.

#### Scenario: Two broken rules are both named

- **WHEN** the minimum length is 15 and the policy requires 3 classes
- **AND** a write submits `abc`
- **THEN** the response is 422 with type `password-policy`
- **AND** `issues` holds a `min-length` issue with `min` 15 and a `classes`
  issue with `required` 3 and `found` 1

### Requirement: The policy stores the expiry setting, and the login enforces it

The policy SHALL store the expiry setting and return it on read. A login
SHALL demand a change once that many days have passed since the account's
change time, as `password-lifecycle` states. A password write SHALL never fail
for age. An exempt account's login SHALL ignore expiry.

#### Scenario: An old password requires a change at login

- **WHEN** an operator stores an expiry of 1 day
- **AND** an account set its password 30 days ago
- **THEN** that account's login answers with `passwordChangeRequired: true`
  and the reason `expired`

#### Scenario: No expiry setting, no expiry

- **WHEN** the policy stores no expiry
- **AND** an account set its password 3 years ago
- **THEN** that account's login answers with a session token

### Requirement: Two admin routes read and write the policy

The route `GET /admin/password-policy` SHALL return the effective policy and
whether it is the defaults. The route `PUT /admin/password-policy` SHALL
replace the whole policy and return it. Both SHALL need `system:admin`. A
successful write SHALL record the time and the acting account. The read SHALL
name that account by its resolved display name. It SHALL fall back to the id
when no local account holds it.

#### Scenario: Reading a fresh tenant returns the defaults

- **WHEN** an actor holding `system:admin` requests
  `GET /admin/password-policy` on a tenant with no stored policy
- **THEN** the response is 200 with the NIST defaults and `isDefault` true

#### Scenario: The next read returns a write

- **WHEN** an actor holding `system:admin` stores a minimum length of 20
- **THEN** a following `GET /admin/password-policy` returns a minimum length
  of 20, `isDefault` false, that actor's id as `updatedBy`, and its display
  name as `updatedByName`

#### Scenario: The route refuses a body missing a setting

- **WHEN** a `PUT /admin/password-policy` body omits the history count
- **THEN** the response is 400, and the stored policy stays as it was

#### Scenario: The routes refuse an actor without the role

- **WHEN** an actor whose roles omit `system:admin` requests either route
- **THEN** the response is 403, and the stored policy stays as it was
