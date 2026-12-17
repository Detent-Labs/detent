# Spec Delta

## ADDED Requirements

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
