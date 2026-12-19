## MODIFIED Requirements

<!-- Why the antislop directives below: the base scenarios stay word for word, as a MODIFIED block requires. -->

### Requirement: Enumerate the versions of one process

The definition store SHALL expose a read that lists every published version
of a given `processId`, ordered by `version`. Each entry SHALL carry
`version`, `definitionHash`, `status` and `publishedAt`. A version whose body
declares a `contract` SHALL also carry its `contractSignature`. The read SHALL
NOT return the bodies.

For an unpublished process the read SHALL return an empty list, never an
error. Resolving its latest version likewise returns undefined and throws
nothing.

#### Scenario: Listing the versions of a twice-published process

<!-- antislop: allow passive-voice -->
- **WHEN** a process has been published twice
- **THEN** both versions are listed in version order with their hashes

<!-- antislop: allow negation-habit -->
#### Scenario: An identical re-publish adds no version

<!-- antislop: allow passive-voice -->
- **WHEN** a process is published and then re-published with an identical body
- **THEN** exactly one version is listed

#### Scenario: An unpublished process has no versions

<!-- antislop: allow passive-voice -->
- **WHEN** the read is called with a `processId` that was never published
- **THEN** an empty list is returned and no error is raised

#### Scenario: A contracted version carries its signature

- **WHEN** the author publishes a process whose body declares a `contract`
- **THEN** its listed version carries `contractSignature`
- **AND** the value equals the signature the engine computes for that body

#### Scenario: An uncontracted version omits the signature

- **WHEN** the author publishes a process whose body declares no `contract`
- **THEN** its listed version has no `contractSignature` key

#### Scenario: A body that fails to parse omits the signature

- **WHEN** one stored version's body no longer parses under the current schema
- **THEN** the read still answers every version
- **AND** that version has no `contractSignature` key
