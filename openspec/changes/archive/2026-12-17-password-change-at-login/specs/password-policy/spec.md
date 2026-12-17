## REMOVED Requirements

### Requirement: The policy stores the expiry setting, and no login reads it yet

**Reason**: Expiry now acts at login. Its scenario "An expiry setting does not
block a login" states the rule this change reverses.

**Migration**: "The policy stores the expiry setting, and the login enforces
it" takes its place. `password-lifecycle` states the login's reasons.

## ADDED Requirements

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
