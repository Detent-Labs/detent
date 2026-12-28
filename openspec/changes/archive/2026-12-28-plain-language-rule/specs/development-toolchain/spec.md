# Spec Delta

## ADDED Requirements

### Requirement: Reader-facing text has a plain-language checklist

`.claude/rules/plain-language.md` SHALL hold a checklist for reader-facing text,
grouped by four principles: relevant, findable, understandable and usable. Its
`paths:` list SHALL cover `README.md`, `docs/authoring-guide.md`,
`docs/runbooks/`, `docs/articles/`, the UI catalogs and the `packages/form-ui`
messages. `CLAUDE.md` SHALL name the file. The table in `AGENTS.md` SHALL list it
with its paths.

#### Scenario: A covered file loads the checklist

- **WHEN** Claude Code opens a file under `docs/runbooks/` with its `Read`,
  `Write` or `Edit` tool
- **THEN** the checklist loads into that session

#### Scenario: An internal document stays outside

- **WHEN** Claude Code opens `docs/decisions.md` or a file under `openspec/`
- **THEN** that file does not load the checklist
- **AND** no question of the checklist applies to it

### Requirement: A change answers the checklist for the text it touches

A change that adds or rewrites covered text SHALL answer each question that
applies, before somebody reviews that text. For a generated article under
`docs/articles/`, the person who reviews it SHALL answer instead. The change's
`tasks.md` SHALL name every question the text still fails, or say that none
does. A change with no `tasks.md` SHALL name them in its commit body. Where
question 10 applies, the note SHALL say who tried the text: a person, an agent
or nobody. No gate enforces this duty.

#### Scenario: A new runbook section

- **WHEN** a change adds a section to a file under `docs/runbooks/`
- **THEN** the writer answers all ten questions for that section
- **AND** the note says who tried the steps

#### Scenario: A one-sentence change

- **WHEN** a change rewrites one sentence of a covered document
- **THEN** the writer answers only the questions that sentence can fail

#### Scenario: A catalog string changes

- **WHEN** a change adds or rewrites a string in a UI catalog
- **THEN** the writer answers questions 1, 2, 6, 8 and 9 for it
- **AND** the note may leave out who tried it

### Requirement: Live specs and fixed terms win over the checklist

A requirement under `openspec/specs/` on a text's content or wording SHALL win
over every question. A term that `CLAUDE.md` or `.claude/rules/ui-glossary.md`
fixes SHALL stay where a familiar word exists. A question the text cannot meet
for one of these reasons SHALL NOT count as failed.

#### Scenario: A live requirement keeps a message generic

- **WHEN** a question asks the login failure for a cause, and `end-user-app`
  requires a generic failure
- **THEN** the message stays generic
- **AND** the note lists no failed question for it

#### Scenario: A live requirement asks a runbook for a reason

- **WHEN** `deployment-runbook` requires a reason beside its rule
- **THEN** the reason stays in the runbook

#### Scenario: A familiar word competes with a fixed term in a document

- **WHEN** a familiar word would replace a fixed term in a covered document
- **THEN** the fixed term stays
- **AND** the document explains it at its first use

#### Scenario: A studio string names a contract concept

- **WHEN** a studio string names a concept the glossary's vocabulary table lists
- **THEN** the string prints the author's word
- **AND** the contract word stands only in a Developer view

### Requirement: The checklist claims no conformity to ISO 24495-1

The checklist SHALL name ISO 24495-1 as its orientation. It SHALL NOT claim that
a text or the project conforms to the standard. It SHALL word each question in
this project's own words and SHALL NOT quote the standard's text.

#### Scenario: A reader asks where the questions come from

- **WHEN** a reader opens the checklist
- **THEN** it names ISO 24495-1 as the orientation
- **AND** it says that passing the questions proves no conformity
