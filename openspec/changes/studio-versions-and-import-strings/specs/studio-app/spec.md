# Spec Delta

## ADDED Requirements

### Requirement: The process list's import feedback reads from the studio catalog

The process list SHALL read its file-read error, promotion-file validation refusals, and import success line from the studio catalog. None of those strings SHALL stand as a bare literal in `ProcessesScreen.tsx` or `promotionImportLogic.ts`. The import success line SHALL fill `{version}` and `{hash}` into one catalog template.

#### Scenario: Promotion-file validation errors reflect catalog overrides

- **WHEN** an operator sets studio overrides for `processList.importInvalidJson`, `processList.importNotObject`, `processList.importMissingProcessId`, or `processList.importMissingBody`
- **AND** `parsePromotionFile` parses an invalid promotion file
- **THEN** the returned refusal message matches the active override

#### Scenario: Import success line formats version and hash through the catalog

- **WHEN** an author confirms a promotion import and the server publishes a version
- **THEN** the process list formats the confirmation through `processList.importPublished` with the version number and 12-character hash prefix

#### Scenario: Unreadable file error reads from the catalog

- **WHEN** the browser fails to read a chosen promotion file
- **THEN** the process list reports `processList.importReadFailed` from the studio catalog
