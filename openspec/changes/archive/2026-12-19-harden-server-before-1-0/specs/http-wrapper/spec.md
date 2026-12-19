## ADDED Requirements

### Requirement: An upload past the instance ceiling answers 400

`POST /instances/:instanceId/attachments` SHALL answer `400` with `error.type`
`"request-shape"` when the runtime refuses the upload for the instance
attachment ceiling. This is the same answer an upload past
`MAX_ATTACHMENT_BYTES` gets.

The per-file check SHALL run first, in the route, before the runtime reads the
instance's total. An upload over both limits therefore meets the per-file
refusal.

#### Scenario: An upload past the instance ceiling is a request-shape error

- **WHEN** an instance's stored attachments already reach the instance ceiling
- **AND** an actor who may read the instance posts a one-byte attachment to it
- **THEN** the response is `400` with `error.type` equal to `"request-shape"`
- **AND** the instance keeps the attachments it had

#### Scenario: An upload under both limits still succeeds

- **WHEN** an instance's stored attachments plus a new upload stay under the
  instance ceiling, and the upload stays under `MAX_ATTACHMENT_BYTES`
- **THEN** the response is `201` with the created attachment's metadata
