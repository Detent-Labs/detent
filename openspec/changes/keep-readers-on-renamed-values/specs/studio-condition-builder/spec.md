## ADDED Requirements

### Requirement: A choice rename rewrites comparison literals through the parsed tree

The studio SHALL rewrite a comparison of a field with a choice's old value to
its new value. A comparison SHALL take one of four shapes. Each joins
`data.<key>` and a string literal: `==`, `!=`, a list literal after `in`, or a literal before `in`
on a list field. Either side may hold the literal for `==` and `!=`.

The requirement "A comparison rewrite edits only the literal" states how
the rewrite edits a source.

#### Scenario: An equality guard follows the rename

- **WHEN** a guard reads `data.status == 'open'`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `data.status == 'opened'`

#### Scenario: A list member follows the rename

- **WHEN** a guard reads `data.status in ["open", "held"]`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `data.status in ["opened", "held"]`

#### Scenario: A look-alike string stays

- **WHEN** a guard reads `data.note.matches("open")`
- **AND** the choice `open` of the field `status` moves to `opened`
- **THEN** the guard stays as written

#### Scenario: Another field's comparison stays

- **WHEN** a guard reads `data.priority == "open"`
- **AND** the choice `open` of the field `status` moves to `opened`
- **THEN** the guard stays as written

### Requirement: A comparison rewrite edits only the literal

The rewrite SHALL find comparisons in the parsed tree and edit each literal by
its range. It SHALL keep the literal's quote character. It SHALL edit only a
literal whose text equals the old value exactly. Source that fails to parse
SHALL stay as written.

#### Scenario: A single-quoted literal keeps its quotes

- **WHEN** a guard reads `data.status != 'open'`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `data.status != 'opened'`

#### Scenario: Source that fails to parse stays

- **WHEN** an expression's source fails to parse and holds `data.status == "open"`
- **AND** the choice `open` moves to `opened`
- **THEN** that source stays as written
