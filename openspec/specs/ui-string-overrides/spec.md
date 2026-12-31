# ui-string-overrides Specification

## Purpose
Lets a deployment override its own UI-chrome wording. It works area by
area and locale by locale, without a code change or a redeploy.
## Requirements
### Requirement: An override wins over the builtin catalog value

Take a given area, locale, and key. The system SHALL prefer a stored
override's value over the area's builtin catalog value. Absent an
override, the system SHALL use the builtin value. This SHALL hold for
every area that already carries a `t(locale, key)` catalog.

#### Scenario: An override replaces the builtin wording

- **WHEN** an override row exists for `(area, locale, key)`
- **THEN** `t(locale, key)` in that area returns the override's value

#### Scenario: No override falls back to the builtin value

- **WHEN** no override row exists for `(area, locale, key)`
- **THEN** `t(locale, key)` in that area returns the builtin value

### Requirement: The override read is public and available before login

The system SHALL expose every stored override through one unauthenticated
route. A caller with no token SHALL receive the same data as an
authenticated one. This SHALL let the pre-login screen's own wording
carry an override.

#### Scenario: An unauthenticated caller reads overrides

- **WHEN** a request to the override-read route carries no auth token
- **THEN** the system returns every stored override

#### Scenario: A pre-login screen shows its override

- **WHEN** the `shell` area has an override for a login-screen key
- **THEN** the login screen, rendered before authentication, shows that
  override

### Requirement: Only `system:admin` sets an override

Only an actor holding `system:admin` SHALL create, change, or clear an
override. The system SHALL refuse an actor without that role. A cleared
override SHALL delete its stored row, not merely blank its value.

#### Scenario: An admin sets an override

- **WHEN** an actor holding `system:admin` submits a value for
  `(area, locale, key)`
- **THEN** the system stores that value as the override

#### Scenario: An admin clears an override

- **WHEN** an actor holding `system:admin` clears the override for
  `(area, locale, key)`
- **THEN** the system deletes that override, and the builtin value applies
  again

#### Scenario: A non-admin cannot set an override

- **WHEN** an actor without `system:admin` attempts to set an override
- **THEN** the system refuses the request

### Requirement: The write path bounds what the public read returns

The override read needs no token, and it returns the whole table. The
write path SHALL therefore decide that response's size. The system SHALL
refuse a write whose `area`, `locale` or `key` exceeds the key-length
bound the repository already declares. It SHALL refuse a write whose
`value` exceeds a declared value-length bound. It SHALL refuse a write
that would carry the table past a declared row count.

Each refusal SHALL reject the request shape, and SHALL store no row.

#### Scenario: The system refuses an over-long value

- **WHEN** an actor holding `system:admin` submits a `value` longer than
  the declared value-length bound
- **THEN** the system refuses the request and stores no row

#### Scenario: The system refuses an over-long key

- **WHEN** an actor holding `system:admin` submits an `area`, `locale` or
  `key` longer than the declared key-length bound
- **THEN** the system refuses the request and stores no row

#### Scenario: The system refuses a write past the row bound

- **WHEN** the table already holds the declared maximum row count, and an
  actor holding `system:admin` submits a further new `(area, locale, key)`
- **THEN** the system refuses the request and stores no row

### Requirement: An override is never stored empty

An override exists only while it replaces something. The system SHALL
refuse an empty-string `value`, and SHALL treat a `null` value as the
instruction to delete the row.

A stored empty string would resolve ahead of the builtin value and render
a blank label. The resolver reads absence and emptiness differently. The
write path refuses the empty string, and that keeps the fallback total.

#### Scenario: The system refuses an empty value rather than storing it

- **WHEN** an actor holding `system:admin` submits an empty string as the
  `value` for `(area, locale, key)`
- **THEN** the system refuses the request, and keeps any existing
  override for that key as it was

#### Scenario: A key with no override renders its builtin value, never blank

- **WHEN** no override row exists for `(area, locale, key)`
- **THEN** the area's screen shows the builtin catalog value for that key

### Requirement: A failed override read leaves every builtin value in place

The override read runs before the first render. The system SHALL treat a
failed read as an empty override map. It SHALL render every screen from
its builtin catalog. A deployment whose override read fails SHALL still
reach its login screen.

#### Scenario: The override read fails at boot

- **WHEN** the override read returns an error, or the request does not
  complete
- **THEN** the login screen renders, showing its builtin wording

### Requirement: Every area of the browser UI is overridable

The override mechanism SHALL cover each of the five areas the browser UI
ships: `shell`, `app`, `studio`, `admin` and `reporting`. Each SHALL resolve
an override ahead of its builtin catalog value, under its own area name.

The UI-strings screen's area picker SHALL offer all five. It SHALL offer them
in a fixed order that does not depend on object key order.

#### Scenario: An override applies to an admin screen

- **WHEN** an override row exists for area `admin`, a locale and a key that
  the admin catalog declares
- **THEN** the admin screen showing that key renders the override's value

#### Scenario: An override applies to a reporting view

- **WHEN** an override row exists for area `reporting`, a locale and a key
  that the reporting catalog declares
- **THEN** the reporting view showing that key renders the override's value

#### Scenario: The picker offers all five areas

- **WHEN** an operator opens the UI-strings screen
- **THEN** the area picker offers `shell`, `app`, `studio`, `admin` and
  `reporting`

### Requirement: Every author-facing string on a studio screen reads from the studio catalog

A studio screen SHALL render no author-facing string from a literal in its
own component. Every such string SHALL carry a key in the studio catalog. It
SHALL reach the screen through the studio area's catalog lookup. An override
row names an area, a locale and a key. A string with no key has no row to
name it, so no operator can override it.

A string carried over from a screen's earlier version SHALL keep its key or
take a new one. It SHALL NOT become a literal on the way.

#### Scenario: A new studio string is overridable

- **WHEN** an operator sets an override for area `studio`, a locale, and the
  key a newly added studio string declares
- **THEN** the studio screen showing that string renders the override's value

#### Scenario: A rebuilt screen renders no bare literal

- **WHEN** a developer reads a rebuilt studio screen's component
- **THEN** every author-facing string it renders reads through the studio
  catalog lookup, and none is a literal in the component

#### Scenario: A literal caption in a studio panel fails the suite

- **WHEN** a developer adds a text node or a literal caption to a studio
  panel component
- **AND** the text is not a named machine value
- **THEN** the full test suite fails and names the file and the text

### Requirement: A studio caption prints its catalog words alone

A field caption is author-facing text. It SHALL read as plain words from the
catalog, and nothing SHALL follow those words. The JSON property the control
writes is an engine value. It has no catalog key, and it SHALL NOT stand
beside the caption. It reaches an author inside a Developer view alone.

#### Scenario: A caption prints its catalog words alone

- **WHEN** an author opens an automatic way out on the step page
- **THEN** the priority input's caption reads the catalog's plain words
- **AND** no property name follows them

### Requirement: A validation message, a warning and a badge are whole catalog sentences

A validation message, a warning and a badge are author-facing text. Each
SHALL be one whole catalog sentence, with any number or name filled into a
placeholder.

#### Scenario: A plugin config message is a catalog sentence

- **WHEN** a plugin config field declares a minimum length of 3
- **AND** an author enters two characters
- **THEN** the message under the field is the catalog sentence for a minimum
  length, with 3 filled in

### Requirement: Authored content and engine values stay outside the studio catalog

Two kinds of text SHALL stay outside the catalog rule. Authored content
belongs to the draft and follows `authored-content-localization`. That kind covers a
field label, a process name and a step name. The second kind is an engine
value the screen prints exactly as the engine states it. A `key` and a
`type` are such values, and neither carries a catalog key of its own.

#### Scenario: An authored value keeps its own path

- **WHEN** a studio screen renders a draft's own field label
- **THEN** that text comes from the draft, not from the studio catalog, and
  the override mechanism does not cover it

### Requirement: The override read stops after five seconds

The read before the first render SHALL stop after 5000 ms without a complete answer. The system SHALL treat that stop as a failed read. The override map stays empty, and every screen renders its builtin value. The login screen SHALL render at that point.

#### Scenario: The override route never answers

- **WHEN** the override read gets no response for 5000 ms
- **THEN** the login screen renders from the builtin catalog
- **AND** no screen waits on the read any longer

#### Scenario: A fast answer is used

- **WHEN** the override read answers within 5000 ms
- **THEN** the stored overrides apply before the first render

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

### Requirement: The literal-text scan covers the process list and Versions screens

The suite's literal-text scan SHALL check `ProcessesScreen.tsx` and `VersionsScreen.tsx` alongside the studio panel components. Any bare author-facing JSX text, conditional literal child, or caption attribute in either screen SHALL fail the suite. The failure SHALL name the file and offending text.

#### Scenario: ProcessesScreen and VersionsScreen pass the literal-text scan

- **WHEN** the full test suite runs the literal-text scan over `ProcessesScreen.tsx` and `VersionsScreen.tsx`
- **THEN** both files return zero findings

#### Scenario: A bare literal added to either screen fails the scan

- **WHEN** a developer introduces a bare author-facing JSX string in `ProcessesScreen.tsx` or `VersionsScreen.tsx`
- **THEN** the full test suite fails and names the file and offending text
