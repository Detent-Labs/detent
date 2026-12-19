## ADDED Requirements

### Requirement: The contract signature covers the keys, types and choices a caller reads

The contract signature SHALL be the SHA-256 hex digest of the canonical JSON
of one object. That object SHALL hold one entry per `inputFields` and
`outputFields` id. Each entry SHALL hold the field's `id`, `key` and `type`.
It SHALL hold the field's `format` when declared. It SHALL hold `choices`, the
values of the field's `options`. The object SHALL also hold `outcomes`.

A body with no `contract` SHALL have no signature.

#### Scenario: A renamed output key gives a new signature

- **WHEN** a child version renames the key of a contract output field from `status` to `state`
- **THEN** its contract signature differs from the version before

#### Scenario: A latest-at-spawn caller keeps the older child after a key rename

- **WHEN** a parent binds `latest-at-spawn` to the signature of child version 1
- **AND** child version 2 renames a contract output field's key
- **THEN** the parent's spawn runs child version 1

#### Scenario: A renamed choice value gives a new signature

- **WHEN** a child version changes a choice value of a contract output field from `open` to `pending`
- **THEN** its contract signature differs from the version before

#### Scenario: A new format gives a new signature

- **WHEN** a child version adds `format: "integer"` to a contract input field of type `number`
- **THEN** its contract signature differs from the version before

#### Scenario: A new outcome gives a new signature

- **WHEN** a child version adds an outcome to its contract
- **THEN** its contract signature differs from the version before

#### Scenario: A body with no contract has no signature

- **WHEN** the engine computes the signature of a body that declares no `contract`
- **THEN** it answers no signature

### Requirement: The contract signature ignores labels, descriptions, the control and list order

Labels, descriptions, choice labels, `control` and every other field key
SHALL stay outside the signature. Each list SHALL count as a set. Field
entries SHALL sort by `id`, outcomes and choice values SHALL sort as strings,
and duplicates SHALL drop. An absent list SHALL read as an empty one.

#### Scenario: A relabel keeps the signature

- **WHEN** a child version changes the label and description of a contract output field
- **THEN** its contract signature equals the version before

#### Scenario: A control switch keeps the signature

- **WHEN** a child version switches a contract field of type `string` from `control: "radio"` to no control
- **THEN** its contract signature equals the version before

#### Scenario: A reorder keeps the signature

- **WHEN** a child version reorders the choices of a contract output field, its `outputFields` and its `outcomes`
- **THEN** its contract signature equals the version before

#### Scenario: An absent list equals an empty one

- **WHEN** one body's contract omits `inputFields` and another declares `inputFields: []`, all else equal
- **THEN** both bodies have the same contract signature

### Requirement: A contract field signs its own entry whatever its type or place

A plugin-typed field SHALL sign its envelope's `type` alone, as
`{ "plugin": <type> }`. A field inside a group SHALL sign its own entry, and
the group's key SHALL stay out. A contracted group field SHALL sign its own
entry and none of its children. A field with no choices, or bound to a data
source, SHALL have no `choices` and no data source id.

#### Scenario: A plugin config change keeps the signature

- **WHEN** a child version changes the `config` of a plugin-typed contract field and keeps its `type`
- **THEN** its contract signature equals the version before

#### Scenario: A plugin type change gives a new signature

- **WHEN** a child version changes the envelope `type` of a plugin-typed contract field
- **THEN** its contract signature differs from the version before

#### Scenario: A move into a group keeps the signature

- **WHEN** a child version moves a contract output field into a group field and keeps its key
- **THEN** its contract signature equals the version before

#### Scenario: A data source swap keeps the signature

- **WHEN** a child version binds a contract output field to another data source
- **THEN** its contract signature equals the version before

#### Scenario: A child added to a contracted group keeps the signature

- **WHEN** a contract names a group field, and a child version adds an uncontracted field inside it
- **THEN** its contract signature equals the version before

#### Scenario: An empty choice list equals none

- **WHEN** one body's contract output field declares `options: []` and another's declares no `options`, all else equal
- **THEN** both bodies have the same contract signature
