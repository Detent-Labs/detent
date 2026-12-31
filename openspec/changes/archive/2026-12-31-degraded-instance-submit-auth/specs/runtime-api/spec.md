## ADDED Requirements

### Requirement: Submit checks authority before loading a degraded running instance

`submitAndTransition` SHALL check caller authority right after reading the locked running instance row.
That check SHALL run before resolving the pinned `ProcessBody`, verifying `definitionHash`, or looking up `currentStepId`.
On a test instance (`kind: "test"`), the check SHALL refuse any non-starter without `ADMIN_ROLE`, even with an assignment.
An authorized submitter still receives the underlying load error.

#### Scenario: Missing published body gives a stranger an authorization error

- **WHEN** a running instance points to a missing published body
- **AND** a stranger calls `submitAndTransition` on that instance
- **THEN** the call throws `AuthorizationError` with the submit refusal message
- **AND** HTTP mapping returns status 403 instead of 500

#### Scenario: Hash mismatch gives a stranger an authorization error

- **WHEN** a running instance carries a `definitionHash` that disagrees with its published body
- **AND** a stranger calls `submitAndTransition` on that instance
- **THEN** the call throws `AuthorizationError` with the submit refusal message
- **AND** HTTP mapping returns status 403 instead of 500

#### Scenario: Unknown current step gives a stranger an authorization error

- **WHEN** a running instance names a `currentStepId` absent from its published body
- **AND** a stranger calls `submitAndTransition` on that instance
- **THEN** the call throws `AuthorizationError` with the submit refusal message
- **AND** HTTP mapping returns status 403 instead of 500

#### Scenario: An authorized submitter still sees the degraded load error

- **WHEN** a running instance has a missing published body, a hash mismatch, or an unknown step
- **AND** an authorized submitter calls `submitAndTransition` on that instance
- **THEN** the call throws the underlying `NotFoundError`, `PinMismatch`, or unknown-step `Error`

#### Scenario: A corrupted test instance refuses a non-starter even when claimed

- **WHEN** a running test instance (`kind: "test"`) carries an assignment naming a non-starter without `ADMIN_ROLE` as `claimedBy`
- **AND** that non-starter calls `submitAndTransition` on the instance
- **THEN** the call throws `AuthorizationError` with the submit refusal message
