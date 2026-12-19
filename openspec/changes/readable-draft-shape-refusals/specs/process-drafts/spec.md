## ADDED Requirements

### Requirement: Each shape issue names its kind and its path segments

Each issue of the draft shape check SHALL carry four things. They are its path
as a string, its path as segments, a kind and a message. The kind SHALL be one of `array`,
`object`, `string`, `localized-text`, `unknown-field` and `root`. The server's
refusal SHALL read the path string and the message alone.

#### Scenario: An issue names its kind and its segments

- **WHEN** the check reads a body whose third step's `paths` is an object
- **THEN** the issue's kind is `array`
- **AND** its segments are `workflow`, `steps`, `2` and `paths`

#### Scenario: A localized key with a dot keeps its segments apart

- **WHEN** the check reads a body whose `label` holds a number under the key
  `en.x`
- **THEN** the issue's segments end with `label` and `en.x`
- **AND** its kind is `string`

#### Scenario: The server's message stays as it was

- **WHEN** a save supplies a body whose `workflow.steps` is an object
- **THEN** the refusal's message reads `draft body has a malformed shape: workflow.steps must be an array if present`
