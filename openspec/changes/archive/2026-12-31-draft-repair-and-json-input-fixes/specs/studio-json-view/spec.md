## ADDED Requirements

### Requirement: An unknown empty top-level key renders a clickable path and selects itself

An issue with non-empty `segments` SHALL display a clickable path button even
for the empty key `""`. The empty key SHALL display as `""` beside the
unknown-field sentence. Pressing that button SHALL focus the input and select
the `""` key token.

#### Scenario: An empty top-level key prints a path button

- **WHEN** the developer applies `{ "": 1 }`
- **THEN** the issue row displays a clickable `""` path button beside the unknown-field sentence
- **AND** pressing that button focuses the input and selects `""`

### Requirement: An EOF syntax refusal selects the last character of non-empty text

A JSON syntax refusal may name an offset at or past the end of the text.
Pressing its line and column button SHALL then select the final character of
non-empty text. Empty text SHALL select `{ start: 0, end: 0 }`.

#### Scenario: A missing closing brace selects the last character

- **WHEN** the developer applies `{"key": "a"` and presses the row's line and column button
- **THEN** the input selection covers the final character `"`

### Requirement: Revealing the issue list clears sticky headers and keeps focused Apply reachable

The reveal SHALL subtract sticky headers and `scroll-padding-top` from each
scrolling container's top before checking list visibility. The list, input, and
Apply may together exceed the visible height. The reveal SHALL then keep
focused Apply inside the visible span instead of pushing it off screen.

#### Scenario: A list head under a sticky header scrolls clear

- **WHEN** the issue list head sits inside a scrolling pane's top sticky header band
- **THEN** the reveal counts the head as out of view and scrolls it below the sticky header

#### Scenario: A tall issue list keeps focused Apply in view

- **WHEN** the combined height of the issue list, input, and Apply exceeds the viewport height
- **THEN** the reveal aligns Apply inside the visible span so focused Apply stays reachable
