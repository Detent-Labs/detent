# studio-json-view Specification

## Purpose

A third editing surface on the studio area of `packages/web`'s `/processes/:id/edit` screen
(see `studio-app`), alongside the structure surface: a raw,
pretty-printed JSON view over the draft body, replacing rather than
two-way-bound. Editing and clicking Apply parses the text, runs it through
the same load-time shape guard (`checkDraftShape`, in
`src/schema/draft-shape.ts`) the editor's file-based Load
already used, and — only on success — replaces the whole draft body through
the Draft model's existing `replace()` path (the same one Load/Import used).
The JSON surface and every draft-body-mutating component (`ProcessHeaderBar`,
`FieldCatalogPanel`, `DataSourcesPanel`, `ContractPanel`, Canvas, and the
steps/paths/timers/actions panels nested under it) are mutually exclusive —
only one is shown, and interactable, at a time — so a stale JSON textarea can
never silently clobber a panel edit made while it was open, or vice versa.

## Requirements

<!-- antislop: allow synonym-rotation -->

### Requirement: The edit screen offers a JSON surface alongside Structure

The process surface (`/processes/:id/edit`) SHALL offer a JSON surface. An
author opens it from the header bar's `⋮` menu, or through a check's Fix
control. No Structure control and no
JSON control SHALL stand beside the header bar any more. The JSON entry
lives inside that menu, instead of as a separate toggle beside it.

The tab body covers every component that changes the draft body. That includes
the process header, the field catalog, the data sources and the contract. It
also includes the canvas, the step page, and the paths, timers and actions
sections. The JSON surface prints the draft body it currently holds as
pretty-printed JSON text.

The process surface SHALL keep only one of the two visible at a time. Only the
visible one SHALL accept interaction. No component that changes the draft body
SHALL be reachable while the JSON surface stands open. No control from the JSON
surface SHALL be reachable while a tab stands open.

The header bar menu's JSON entry SHALL name its own state. An author reads
from it whether the entry opens the JSON surface or leaves it.

`useDraftToolbarActions` (publish, discard) changes no draft body. Its
controls SHALL stay usable whichever of the two stands open. The content-locale
switcher stands on the Settings tab, so it hides with that tab. The JSON surface
prints every language at once and reads no content locale.

#### Scenario: Switching to the JSON surface shows the current draft

- **WHEN** the developer picks the JSON entry in the header bar's `⋮` menu
- **THEN** the JSON surface prints the draft's current body, pretty-printed
- **AND** no tab body remains reachable

#### Scenario: Switching back to Structure reflects the current draft

- **WHEN** the developer picks the same header-bar-menu entry a second time
- **THEN** the tab that stood open before prints the draft state the store
  currently holds
- **AND** that state carries any JSON edit already applied

<!-- antislop: allow negation-habit -->
<!-- Base wording stays verbatim in a MODIFIED block. -->
#### Scenario: The header bar carries no surface pair

- **WHEN** the developer reads the header bar's row without opening its `⋮`
  menu
- **THEN** no Structure control and no JSON control stand there directly
- **AND** opening the `⋮` menu is what reaches the JSON entry

#### Scenario: The draft's commands stay over the JSON surface

- **WHEN** the JSON surface stands open
- **THEN** Publish stands in the header bar, and Discard draft in its `⋮` menu
- **AND** no content-locale control stands in the header bar

#### Scenario: A Fix control opens the surface

- **WHEN** an author presses Fix on a check whose sentence names the JSON surface
- **THEN** the JSON surface stands open in place of the tab body
- **AND** the check's sentence stands above the input
- **AND** keyboard focus stands on its input

#### Scenario: A tab press leaves the surface

- **WHEN** an author presses a tab while the JSON surface stands open with no
  unapplied text
- **THEN** the JSON surface leaves and that tab's body stands open

### Requirement: Applying valid JSON replaces the draft body

Editing the JSON text and invoking Apply SHALL parse the text as JSON and, if
it parses to a plain JSON object, SHALL replace the draft's entire body with
the parsed value through the same replace path Load/Import already uses —
never a partial or field-by-field merge.

#### Scenario: Valid JSON is applied

- **WHEN** the developer edits the JSON text to a syntactically valid JSON
  object and clicks Apply
- **THEN** the draft's body is replaced by the parsed object, and Canvas and
  Panels reflect it once shown

#### Scenario: Empty or whitespace-only text is applied as an empty draft

- **WHEN** the developer clears the JSON text (empty or whitespace-only) and
  clicks Apply
- **THEN** the draft's body is replaced by an empty object, not rejected as
  invalid

### Requirement: Invalid or malformed JSON is rejected without changing the draft

Applying text that fails to parse as JSON, that parses to a non-object value
(array, string, number, boolean, or `null`), or that parses to an object
failing the same load-time shape check the editor's file-based Load already
applies (a known top-level field present with the wrong type, e.g. `fields`
not an array) SHALL leave the draft's current body unchanged and SHALL show
an inline error describing the failure. No partial replacement SHALL occur.

#### Scenario: Malformed JSON is rejected

- **WHEN** the developer edits the JSON text to a value containing a syntax
  error and clicks Apply
- **THEN** the draft is unchanged and an inline error is shown

#### Scenario: A syntactically valid but non-object JSON value is rejected

- **WHEN** the developer edits the JSON text to a syntactically valid JSON
  array, string, number, boolean, or `null` and clicks Apply
- **THEN** the draft is unchanged and an inline error is shown

#### Scenario: A well-typed-at-the-root but shape-invalid object is rejected

- **WHEN** the developer edits the JSON text to a JSON object where a known
  field has the wrong type (e.g. `"fields": "not an array"`) and clicks
  Apply
- **THEN** the draft is unchanged and an inline error describing the
  offending field is shown

### Requirement: Applying accepts every top-level key the definition contract declares

The JSON surface SHALL apply a body that carries any top-level key the
definition contract declares. Each key needs the right type, and
`collaboration` is an object. The shape check SHALL refuse a top-level key
the definition contract lacks.

#### Scenario: A body with process-level collaboration applies

- **WHEN** a draft carries `collaboration` with `comments` set to `false`, and
  the developer changes the label and clicks Apply
- **THEN** the parsed object replaces the draft's body
- **AND** the surface shows no error

#### Scenario: A body with a misspelled top-level key stops Apply

- **WHEN** the developer types `"colaboration": {}` and clicks Apply
- **THEN** the draft keeps its body
- **AND** an inline error names `colaboration`

### Requirement: A malformed nested container stops Apply

The shape check SHALL verify every container the studio reads as an array or
an object, at any depth. That covers the steps. On each step it covers the
paths, the action lists, the timers and the view. It covers each field's
options and group members too. A container of the wrong type, `null`
included, SHALL leave the draft's body as it was. The inline error SHALL name
the container's path.

#### Scenario: Steps typed as an object stop Apply

- **WHEN** the developer types `"steps": {}` inside `workflow` and clicks
  Apply
- **THEN** the draft keeps its body
- **AND** the inline error names `workflow.steps`
- **AND** the studio stays mounted with every unsaved edit intact

#### Scenario: A step typed as a string stops Apply

- **WHEN** the developer types a string as one element of `workflow.steps` and
  clicks Apply
- **THEN** the draft keeps its body
- **AND** the inline error names that element's index

#### Scenario: A nested list on one step stops Apply

- **WHEN** the developer types an object where the third step's `paths` belong
  and clicks Apply
- **THEN** the draft keeps its body
- **AND** the inline error names `workflow.steps[2].paths`

#### Scenario: An absent container does not stop Apply

- **WHEN** the developer applies a body in which a step omits `paths`,
  `timers` and `view`
- **THEN** the parsed object replaces the draft's body

#### Scenario: A well-typed body that breaks a contract rule applies

- **WHEN** the developer applies a body whose containers all have the right
  type, but one step has no outgoing path
- **THEN** the parsed object replaces the draft's body
- **AND** the studio's validation reports the rule on its Checks tab

### Requirement: The JSON surface synchronizes in one direction only

The JSON text SHALL be (re-)seeded from the currently held draft only at the
moment the JSON surface is shown. Text typed into the JSON surface SHALL NOT
affect the draft until Apply is invoked, and unapplied JSON text SHALL NOT be
preserved across leaving and re-entering the JSON surface.

#### Scenario: Leaving and returning to the JSON surface discards unapplied edits

- **WHEN** the developer edits the JSON text without clicking Apply, switches
  to Structure, and then switches back to the JSON surface
- **THEN** the JSON surface shows the current draft, not the discarded
  unapplied edit

#### Scenario: Typing in the JSON surface does not affect Structure until applied

- **WHEN** the developer edits the JSON text without clicking Apply
- **THEN** Canvas and Panels (when shown) continue to reflect the draft as it
  stood before the edit

### Requirement: Unapplied JSON counts as unsaved work

The JSON surface's text SHALL count as unsaved work while it differs from its seed or its last Apply. The state line SHALL then read "Unsaved changes", and a tab close SHALL prompt. No save SHALL run, since the draft does not hold the text.

An exit SHALL ask in the leave dialog with no flush. A tab press and each menu entry that leaves the surface SHALL ask the same dialog. A successful Apply, or the text back at its seed, SHALL clear this. The Publish dialog SHALL note what it leaves out.

#### Scenario: Unapplied text reads as unsaved and sends nothing

- **WHEN** an author changes the JSON surface's text and presses no Apply
- **THEN** the state line reads "Unsaved changes", in the refusal tone
- **AND** closing the tab prompts
- **AND** no `PUT /drafts/:processId` leaves

#### Scenario: An exit asks with no flush

- **WHEN** an author presses the back control over unapplied text
- **THEN** the leave dialog opens at once and no save request leaves
- **AND** its body reads "The JSON you have not applied goes with it. The saved draft stays."
- **AND** its heading reads "Leave without applying?" and its confirm "Leave without applying"

#### Scenario: A tab press or the menu asks first

- **WHEN** an author presses a tab, or the menu's entry that leaves the surface, over unapplied text
- **THEN** the same dialog opens
<!-- antislop: allow synonym-rotation -->
<!-- Why: Cancel names a control and a change names the author's work. -->
- **AND** Cancel keeps the surface and the text

#### Scenario: Confirming drops the text alone

<!-- antislop: allow synonym-rotation -->
<!-- Why: Cancel names a control and a change names the author's work. -->
- **WHEN** an author applied a change, typed more, and confirms the dialog at an exit
- **THEN** the typed text goes and the applied change still saves

#### Scenario: A successful Apply clears the state

- **WHEN** an author presses Apply on text that parses
- **THEN** the state line follows the draft again and a tab press leaves with no question

#### Scenario: A refused Apply keeps the state

- **WHEN** an author presses Apply on text that does not parse
- **THEN** the state line still reads "Unsaved changes"

#### Scenario: Text back at its seed clears the state

- **WHEN** an author types the text back to what the surface opened with
- **THEN** the state line follows the draft again, and closing the tab does not prompt

#### Scenario: The Publish dialog says what it leaves out

- **WHEN** an author presses Publish over unapplied text
- **THEN** the dialog adds the note "The JSON you have not applied is not part of this publish."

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
Apply SHALL replace the list. When the text passes, no list SHALL stand there.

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
