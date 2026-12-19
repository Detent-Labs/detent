## MODIFIED Requirements

### Requirement: A malformed leaf stops Apply

Apply SHALL run the shared draft shape check, the one the server runs on save.
That check reads containers, string leaves and `LocalizedText` values. A union
of objects counts, so the check reads a view note's `text`. A leaf of the wrong
type SHALL leave the draft's body as it was. A `null` leaf counts as the wrong
type. The issue list SHALL name the leaf's path once, then what is wrong in the
author's words.

#### Scenario: An object among the outcomes stops Apply

- **WHEN** the developer types `{}` as the first element of
  `contract.outcomes` and clicks Apply
- **THEN** the draft keeps its body
- **AND** the issue list names `contract.outcomes[0]`
- **AND** the studio stays mounted with every unsaved edit intact

#### Scenario: A localized label holding an object stops Apply

- **WHEN** the developer types `"label": { "en": {} }` on a field and clicks
  Apply
- **THEN** the draft keeps its body
- **AND** the issue list names that field's `label.en`

#### Scenario: A field key typed as a number stops Apply

- **WHEN** the developer types `"key": 7` on the first field and clicks Apply
- **THEN** the draft keeps its body
- **AND** the issue list names `fields[0].key`

<!-- antislop: allow synonym-rotation -->
<!-- Why: the scenario keeps the base name; OpenSpec matches scenarios by name. -->
#### Scenario: The error prints each path once

- **WHEN** Apply stops on `"steps": {}` inside `workflow`
- **THEN** the issue list prints `workflow.steps` once
- **AND** the row reads "This needs a list in square brackets: [ ]."

## REMOVED Requirements

<!-- antislop: allow synonym-rotation -->
<!-- Why: a REMOVED heading must match the base requirement's name word for word. -->
### Requirement: The JSON surface renders from compiled styles

**Reason**: The surface's input and refusal list take a new layout on purpose
(readable-draft-shape-refusals).

**Migration**: See the added requirement on the compiled styles of the JSON
surface and its refusal parts.

## ADDED Requirements

<!-- antislop: allow synonym-rotation -->
<!-- Why: the name follows the removed base requirement it replaces. -->
### Requirement: The JSON surface and its refusal parts render from compiled styles

`panels/JsonView.tsx`, `panels/shared/DraftShapeIssueList.tsx` and
`panels/shared/DraftTextInput.tsx` SHALL compile from typed StyleX style
objects that read `form-ui/tokens.stylex`. No studio stylesheet class SHALL style
them. The shell's shared button classes stay.

#### Scenario: The three files read the tokens

- **WHEN** the web build compiles the JSON surface
- **THEN** each of the three files reads its colors, faces and spaces from
  `form-ui/tokens.stylex`

### Requirement: A refused Apply lists its issues above the input

A refused Apply SHALL list its issues above the input, under any Fix note. This
issue list is the inline error that the other requirements of this capability
name. When the list's head stands above the viewport, the refusal SHALL scroll
it into view. With no issue, no list SHALL stand there.

#### Scenario: A refusal fits a phone

- **WHEN** the developer applies `"steps": {}` inside `workflow` in a 375 by 667
  window
- **THEN** the count sentence and the first row stand in view

#### Scenario: No issue means no list

- **WHEN** the JSON surface opens on a well-shaped draft
- **THEN** neither an issue list nor a count sentence stands above the input

### Requirement: The issue list announces each refusal

A count sentence SHALL lead the list in a live region that announces each
refusal, a repeated one too. While issues stand, the input SHALL carry
`aria-invalid` and `aria-describedby` naming the list. The focus SHALL stay on
Apply.

#### Scenario: A repeated refusal announces again

- **WHEN** the developer presses Apply twice on the same malformed text
- **THEN** the live region announces the count both times
- **AND** the focus stays on Apply

### Requirement: Each issue reads in the author's words

Each row SHALL print the issue's path in the mono face. Then it SHALL print the
studio catalog's one sentence for the issue's kind. The row SHALL NOT print the check's
own message. Text that does not parse as JSON SHALL read as one row with the
parser's own text inside the sentence.

#### Scenario: An unknown top-level key reads in words

- **WHEN** the developer applies a body that carries `"colaboration": {}`
- **THEN** the row prints `colaboration`, then "A process has no setting by
  this name. Check the spelling."

#### Scenario: Text that does not parse reads as one row

- **WHEN** the developer applies text with a missing closing brace
- **THEN** the list holds one row that starts "This is not valid JSON."

### Requirement: A path press selects its place in the text

Each path SHALL be a button. A press SHALL focus the input and select the path's
place in the text. That place is a key's name, or an array element's first
token. When part of the path is gone from the text, the selection SHALL go to
the deepest part left. The input SHALL scroll the selection into view.
A row for unparsed text SHALL carry a line and column button when the parser
names a place.

#### Scenario: A press selects the key

- **WHEN** Apply stops on `"steps": {}` and the developer presses
  `workflow.steps`
- **THEN** the input has the focus and its selection covers `"steps"`

#### Scenario: A press after an edit finds the nearest part

- **WHEN** the developer deletes the `steps` key and then presses
  `workflow.steps`
- **THEN** the selection covers `"workflow"`

#### Scenario: A press on a line and column selects that character

- **WHEN** Apply stops on text whose parser names a line and a column, and the
  developer presses that row's button
- **THEN** the selection covers the character there

### Requirement: The issue list stays after an edit

After an edit, the list SHALL keep its rows. A line SHALL follow the count
sentence: "Found before your latest edits. Apply to check again." The next
Apply SHALL replace the list, or remove it when the text passes.

#### Scenario: An edit marks the list

- **WHEN** Apply stops on two issues and the developer then types in the input
- **THEN** both rows stay
- **AND** the line "Found before your latest edits. Apply to check again."
  stands under the count

### Requirement: The JSON input grows with its text

The input SHALL hold at least 12 rows. It SHALL grow with its text up to a cap,
then scroll. The cap is the viewport height less the header stack and the
list's head. A browser that cannot size a field to its
content SHALL keep 12 rows and scroll.

#### Scenario: A long body stops at the cap

- **WHEN** Apply stops on a draft of 300 lines in a 375 by 667 window
- **THEN** the list's count, the input and Apply stand in one 375 by 667
  viewport
