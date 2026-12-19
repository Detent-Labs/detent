<!-- antislop: allow-file passive-voice negation-habit -->
<!-- The MODIFIED block copies the live runtime-api requirement, whose passive scenarios and "holds no" phrase predate this change. -->

## MODIFIED Requirements

### Requirement: Upload an attachment to an instance through the runtime API

`uploadAttachment(instanceId, actor, { filename, contentType, data, sizeBytes }, db?, ceiling?)` SHALL apply the same
visibility rule `postComment` applies (`loadInstanceForActor`), including
its test-instance narrowing. That rule admits `system:admin`, a live
claimant, or an eligible candidate on the current step. It also admits a
participant the `authorization` capability's relationship rule names, who
holds no revocation. A test instance admits a non-administrative caller
only as its `startedBy`.

On success it SHALL insert an `instance_attachments` row. That row
carries a fresh `attachment_`-prefixed id, the instance id, the calling
actor's id, `filename`, `contentType`, `sizeBytes`, and `data` unchanged.
It SHALL return the created row's metadata, without `data`.

`data` and `sizeBytes` SHALL be trusted as already decoded and checked by
the caller against the per-file limit.

`uploadAttachment` performs no independent decoding and no per-file size
check. It SHALL check the instance's total, as the requirement "An
instance's attachments stay under a total byte ceiling" states. The argument
`ceiling` defaults to the deployment's instance ceiling.

An actor failing the visibility rule SHALL receive an
`AuthorizationError`. This is the same error `postComment` raises for an
actor who may not read the instance.

#### Scenario: An eligible candidate uploads an attachment

- **WHEN** an eligible candidate on the instance's current step calls
  `uploadAttachment` with decoded data under the size cap
- **THEN** a row is inserted into `instance_attachments` and the created
  attachment's metadata is returned, without `data`

#### Scenario: An actor with no relation to the instance is refused

- **WHEN** an actor who is not the starter, the claimant, an eligible
  candidate, a matching principal, or `system:admin` calls `uploadAttachment`
- **THEN** it throws `AuthorizationError` and no row is inserted

#### Scenario: A claimant who is not the creator cannot upload to a test instance

- **WHEN** a non-administrative actor holding only a claim or candidacy
  (not `startedBy`) on a test instance calls `uploadAttachment`
- **THEN** it throws `AuthorizationError` and no row is inserted

## ADDED Requirements

### Requirement: An instance's attachments stay under a total byte ceiling

`uploadAttachment` SHALL refuse an upload when the instance's stored attachment
bytes plus the new `sizeBytes` would exceed the instance ceiling. The refusal
SHALL be a `RequestShapeError`, and it SHALL insert no row. An upload that
reaches the ceiling exactly SHALL pass.

#### Scenario: One byte past the ceiling draws a refusal

- **WHEN** an instance holds attachments one byte short of the ceiling
- **AND** an eligible actor uploads two bytes to it
- **THEN** `uploadAttachment` throws `RequestShapeError`, and the instance
  keeps the rows it had

#### Scenario: An upload that reaches the ceiling exactly passes

- **WHEN** an instance holds attachments one byte short of the ceiling
- **AND** an eligible actor uploads one byte to it
- **THEN** `uploadAttachment` inserts the row

### Requirement: The ceiling check holds the instance's row lock

The sum and the insert SHALL run in one transaction that holds the instance's
row lock. Two concurrent uploads therefore cannot both pass the ceiling.

The visibility rule SHALL run before the sum. A refused actor therefore learns
nothing about the instance's total.

#### Scenario: Two concurrent uploads cannot both pass

- **WHEN** two uploads to one instance run at once
- **AND** each alone fits under the ceiling, while both together pass it
- **THEN** exactly one upload inserts its row, and the other throws
  `RequestShapeError`

#### Scenario: An actor with no relation meets the visibility rule first

- **WHEN** an actor with no relation to an instance at its ceiling calls
  `uploadAttachment`
- **THEN** it throws `AuthorizationError`, not `RequestShapeError`

### Requirement: The instance attachment ceiling comes from the deployment

The system SHALL read `MAX_INSTANCE_ATTACHMENT_BYTES` once, when the module
holding it loads. An unset variable SHALL mean 52428800 bytes, which is 50 MiB.

The system SHALL refuse to start on a value that is present and is not a
positive integer. A mistyped ceiling SHALL NOT resolve to no ceiling at all.

#### Scenario: An unset variable applies 50 MiB

- **WHEN** the deployment leaves `MAX_INSTANCE_ATTACHMENT_BYTES` unset
- **THEN** the instance ceiling is 52428800 bytes

#### Scenario: A malformed ceiling stops the process

- **WHEN** the deployment sets `MAX_INSTANCE_ATTACHMENT_BYTES` to `"50MB"`
- **THEN** the process fails at load with a message naming the variable, and
  no upload runs with the ceiling absent
