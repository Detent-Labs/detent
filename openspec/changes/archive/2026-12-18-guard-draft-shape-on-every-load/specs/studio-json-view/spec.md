## ADDED Requirements

### Requirement: A malformed leaf stops Apply

Apply SHALL run the shared draft shape check, the one the server runs on save.
That check reads containers, string leaves and `LocalizedText` values. A union
of objects counts, so the check reads a view note's `text`. A leaf of the wrong type SHALL leave the draft's body as
it was. A `null` leaf counts as the wrong type. The inline error SHALL name the
leaf's path once, then what is wrong.

#### Scenario: An object among the outcomes stops Apply

- **WHEN** the developer types `{}` as the first element of
  `contract.outcomes` and clicks Apply
- **THEN** the draft keeps its body
- **AND** the inline error names `contract.outcomes[0]`
- **AND** the studio stays mounted with every unsaved edit intact

#### Scenario: A localized label holding an object stops Apply

- **WHEN** the developer types `"label": { "en": {} }` on a field and clicks
  Apply
- **THEN** the draft keeps its body
- **AND** the inline error names that field's `label.en`

#### Scenario: A field key typed as a number stops Apply

- **WHEN** the developer types `"key": 7` on the first field and clicks Apply
- **THEN** the draft keeps its body
- **AND** the inline error names `fields[0].key`

#### Scenario: The error prints each path once

- **WHEN** Apply stops on `"steps": {}` inside `workflow`
- **THEN** the inline error reads `workflow.steps: must be an array if present`
