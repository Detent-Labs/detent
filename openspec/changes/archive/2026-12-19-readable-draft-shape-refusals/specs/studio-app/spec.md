## ADDED Requirements

### Requirement: The repair screen shares the JSON surface's issue list and input

The repair screen SHALL list its issues in the issue list the JSON surface uses,
above its input. Its rows SHALL read in the author's words, and each path SHALL
select its place in the text. The list SHALL stay after an edit with the same
line. The input SHALL grow with its text as the JSON surface's does. The count
sentence SHALL lead the list. On open the count SHALL stand outside any live
region, so only the banner announces.

#### Scenario: The repair screen words its issues

- **WHEN** the developer opens a draft whose stored `workflow.steps` is an
  object
- **THEN** the row prints `workflow.steps`, then "This needs a list in square
  brackets: [ ]."

#### Scenario: A path press on the repair screen selects the key

- **WHEN** the developer presses `workflow.steps` on the repair screen
- **THEN** the input has the focus and its selection covers `"steps"`

#### Scenario: An empty text reads in words

- **WHEN** the developer clears the input and presses Apply
- **THEN** the list holds one row reading "Enter the definition to save."
