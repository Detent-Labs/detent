# Spec Delta

## ADDED Requirements

### Requirement: Task screen reports attachment size limits distinctly

A `400` `request-shape` error from attachment upload can name two size limits. The Task screen SHALL distinguish a per-file rejection from a per-case ceiling rejection. It SHALL show a distinct localized message from the app catalog in English and German for each limit. Any other `request-shape` message SHALL show the localized generic error message. The screen SHALL never print raw server text for a `request-shape` error.

#### Scenario: A per-file rejection shows the per-file message in English

- **WHEN** an attachment upload receives `400` `request-shape` with the server per-file decoded limit message
- **AND** the active locale is English
- **THEN** the Task screen displays the English `error.attachmentTooLarge` sentence

#### Scenario: A per-file rejection shows the per-file message in German

- **WHEN** an attachment upload receives `400` `request-shape` with the server per-file decoded limit message
- **AND** the active locale is German
- **THEN** the Task screen displays the German `error.attachmentTooLarge` sentence

#### Scenario: A per-case ceiling rejection shows the per-case message in English

- **WHEN** an attachment upload receives `400` `request-shape` with the server instance ceiling message
- **AND** the active locale is English
- **THEN** the Task screen displays the English `error.caseAttachmentLimit` sentence

#### Scenario: A per-case ceiling rejection shows the per-case message in German

- **WHEN** an attachment upload receives `400` `request-shape` with the server instance ceiling message
- **AND** the active locale is German
- **THEN** the Task screen displays the German `error.caseAttachmentLimit` sentence

#### Scenario: An unrecognized request-shape message falls back safely

- **WHEN** the Task screen receives `400` `request-shape` with any other server message
- **THEN** the Task screen displays the localized `error.generic` sentence
- **AND** the screen prints no raw server message text
