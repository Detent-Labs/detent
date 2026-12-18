## ADDED Requirements

### Requirement: A stored draft that fails the shape check opens a repair screen

The edit screen SHALL run the shared draft shape check on the stored body of
each draft it loads. A body with any issue SHALL NOT reach the editor. A repair
screen SHALL stand in place of the process surface, at the same address. It
holds a back control, a banner, the issue list and a JSON input. The input
holds the stored body, pretty-printed. Each issue line prints its path in the
mono face, then what is wrong.

#### Scenario: A draft with steps typed as an object opens the repair screen

- **WHEN** the developer opens a draft whose stored `workflow.steps` is an
  object
- **THEN** the repair screen appears and the process surface does not
- **AND** the issue list names `workflow.steps`
- **AND** the input holds the stored body

#### Scenario: A well-shaped draft opens the process surface

- **WHEN** the developer opens a draft whose stored body passes the check
- **THEN** the process surface appears and no repair screen does

### Requirement: The repair screen saves a repaired body and opens it

Apply SHALL check the input's text with the same check. A failing text SHALL
replace the issue list and SHALL announce the count of remaining issues. A
passing text SHALL save with the stored revision and layout. On success the
process surface SHALL open on the saved draft, with nothing unsaved. A 409
SHALL print the conflict sentence with Reload, which loads the draft again. A
400 SHALL print the server's message.

#### Scenario: A repaired body opens the process surface

- **WHEN** the developer edits `"steps": {}` into `"steps": []` and clicks Apply
- **THEN** the studio saves the body
- **AND** the process surface opens with nothing unsaved on its state line

#### Scenario: A text that still fails keeps the repair screen

- **WHEN** the developer clicks Apply on a text that still holds a malformed
  container
- **THEN** no save request goes out
- **AND** the issue list shows the remaining issues

#### Scenario: A conflict on Apply offers Reload

- **WHEN** Apply's save answers 409
- **THEN** the repair screen prints the conflict sentence with Reload

### Requirement: The repair screen discards the draft after confirmation

The repair screen SHALL offer Discard draft. It SHALL confirm in the same modal
dialog the header bar's `⋮` menu opens, with the same focus rules. A confirmed
discard SHALL return to the process list. Back to processes SHALL leave the
draft as the server holds it.

#### Scenario: Discarding a malformed draft returns to the process list

- **WHEN** the developer clicks Discard draft on the repair screen and confirms
- **THEN** the studio deletes the draft and shows the process list

#### Scenario: Declining the discard keeps the repair screen

- **WHEN** the developer clicks Discard draft and declines
- **THEN** the repair screen stays, and no request goes out

### Requirement: A reload or a save point restore that fetches a malformed draft opens the repair screen

A conflict reload and a save point restore SHALL check the fetched body with
the shared draft shape check. They SHALL run it before the editor takes the
body. A body with any issue
SHALL NOT reach the editor. The edit screen SHALL switch to the repair screen
over that fetched record.

#### Scenario: A reload of a malformed draft opens the repair screen

- **WHEN** a save answers 409 and the developer chooses Reload
- **AND** the stored body fails the check
- **THEN** the repair screen appears over the fetched body

#### Scenario: A save point restore of a malformed body opens the repair screen

- **WHEN** the developer restores a save point whose body fails the check
- **THEN** the repair screen appears over the restored body

### Requirement: A kept copy that fails the shape check offers only its discard

The edit screen SHALL run the shared draft shape check on each kept copy of
unsaved work it finds. The restore notice SHALL still stand for a copy with any
issue. The notice SHALL then say that the studio cannot restore
the copy. It SHALL offer only "Discard them".

#### Scenario: The studio refuses to restore a damaged copy

- **WHEN** the actor opens a draft whose kept copy holds `"steps": {}`
- **THEN** the restore notice says that the studio cannot restore the copy
- **AND** it offers "Discard them" and no restore control
