## ADDED Requirements

### Requirement: A choice rename rewrites comparison literals through the parsed tree

The studio SHALL rewrite a comparison of a field with a choice's old value to
its new value. A comparison SHALL take one of four shapes. Each joins
`data.<key>` and a string literal: `==`, `!=`, a list literal after `in`, or a literal before `in`
on a list field. Either side may hold the literal for `==` and `!=`.

Two sibling requirements state how the rewrite edits a source and when it
edits none.

#### Scenario: An equality guard follows the rename

- **WHEN** a guard reads `data.status == 'open'`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `data.status == 'opened'`

#### Scenario: A reversed equality guard follows the rename

- **WHEN** a guard reads `"open" == data.status`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `"opened" == data.status`

#### Scenario: A list member follows the rename

- **WHEN** a guard reads `data.status in ["open", "held"]`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `data.status in ["opened", "held"]`

#### Scenario: A membership on a list field follows the rename

- **WHEN** a guard reads `!("open" in data.tags)`
- **AND** the choice `open` of `tags` moves to `opened`
- **THEN** the guard reads `!("opened" in data.tags)`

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
literal whose text equals the old value exactly. A literal with an escape, and
a raw, triple-quoted or bytes literal, SHALL stay. Source that fails to parse
SHALL stay as written.

#### Scenario: A single-quoted literal keeps its quotes

- **WHEN** a guard reads `data.status != 'open'`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard reads `data.status != 'opened'`

#### Scenario: A raw literal stays

- **WHEN** a guard reads `data.status == r"open"`
- **AND** the choice `open` moves to `opened`
- **THEN** the guard stays as written

#### Scenario: Source that fails to parse stays

- **WHEN** an expression's source fails to parse and holds `data.status == "open"`
- **AND** the choice `open` moves to `opened`
- **THEN** that source stays as written

### Requirement: A value move leaves comparisons another holder may own

A value move SHALL rewrite no comparison while a sibling choice stores the
old value or the new one. It SHALL rewrite none while another
field carries the field's key. The comparisons may belong to that choice or
that field. The key rewrite holds the same two refusals.

#### Scenario: A shared old value keeps its comparisons

- **WHEN** two choices of `status` store `open`
- **AND** one of them moves to `opened`
- **THEN** a guard reading `data.status == "open"` stays as written

#### Scenario: A move onto a sibling's value keeps its comparisons

- **WHEN** the choices of `status` store `open` and `opened`
- **AND** the developer commits `opened` as the first choice's stored value
- **THEN** a guard reading `data.status == "open"` stays as written

#### Scenario: A shared key keeps its comparisons

- **WHEN** two fields carry the key `status`
- **AND** the choice `open` of one of them moves to `opened`
- **THEN** a guard reading `data.status == "open"` stays as written
