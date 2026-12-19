## ADDED Requirements

### Requirement: A listed version carries its contract signature

The version list of one process SHALL give each version whose body declares a
`contract` a `contractSignature`. Its value SHALL equal that body's contract
signature, as `subprocess-execution` defines it. A version with no `contract`
SHALL omit the key. The read SHALL still return no body.

#### Scenario: A contracted version carries its signature

- **WHEN** the author publishes a process whose body declares a `contract`
- **THEN** its listed version carries `contractSignature`
- **AND** the value equals the signature the engine computes for that body

#### Scenario: An uncontracted version omits the signature

- **WHEN** the author publishes a process whose body declares no `contract`
- **THEN** its listed version has no `contractSignature` key
