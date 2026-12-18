## ADDED Requirements

### Requirement: Every builtin catalog key has a reader in the production source

Each key a builtin catalog declares SHALL have a reader in the production source of the browser UI. A shell key's reader may sit anywhere in that source. Any other area's key needs a reader in that area's own folder.

A reader is a string literal equal to the key. It can also be a template literal that matches the key and opens with fixed text. Each expression in that template stands for one or more characters. A test file, a comment, a TypeScript type and the catalog files are not readers.

#### Scenario: A key with no reader fails the suite

- **WHEN** a builtin catalog declares a key
- **AND** no production source file in the browser UI holds a reader for it
- **THEN** the full test suite fails and names the area and the key

#### Scenario: A key built from a template counts as read

- **WHEN** a studio screen builds a key as `` `fieldKind.${kind}.name` ``
- **AND** the studio catalog declares `fieldKind.text.name`
- **THEN** the suite counts `fieldKind.text.name` as read

#### Scenario: A test alone does not keep a key alive

- **WHEN** a test file names a catalog key
- **AND** no production source file holds a reader for that key
- **THEN** the full test suite fails and names the area and the key

#### Scenario: A key named only in a comment does not count

- **WHEN** a production source file names a catalog key inside a comment
- **AND** no other reader exists for that key
- **THEN** the full test suite fails and names the area and the key

#### Scenario: A template that opens with an expression does not count

- **WHEN** a screen builds a JSON path as `` `${path}.fields` ``
- **AND** no other reader exists for the catalog key `condition.group.fields`
- **THEN** the full test suite fails and names the area and the key

#### Scenario: A key that only another area reads does not count

- **WHEN** the app catalog declares `login.title`
- **AND** only files outside the app area's folder read `login.title`
- **THEN** the full test suite fails and names the area and the key

#### Scenario: A quoted key inside an interface does not count

- **WHEN** a production source file names a catalog key only as a quoted property name in an interface
- **AND** no other reader exists for that key
- **THEN** the full test suite fails and names the area and the key
