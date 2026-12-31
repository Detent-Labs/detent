# Spec Delta

## ADDED Requirements

### Requirement: The Users screen shows a Name column before Email

The `/users` screen SHALL show a display-only Name column before Email. Each
account row SHALL print the resolved `displayName` that `/admin/users` returns,
in the written face. The creation row SHALL show an em dash (`—`) in that
column, with no name input. The password editor row SHALL span all six columns.
The header SHALL read `users.colName` from the admin catalog, printing "Name"
in English and German.

#### Scenario: Accounts show their resolved display names

- **WHEN** an operator opens `/admin/users` with one named account and one unnamed account
- **THEN** the table header prints "Name" before "Email"
- **AND** the named row prints the stored name in Name and the address in Email
- **AND** the unnamed row prints its email in both cells

#### Scenario: The creation row leaves the Name cell display-only

- **WHEN** an operator opens the creation row
- **THEN** the Name cell shows `—` with no input
- **AND** after saving, the new row shows the account's resolved `displayName`

#### Scenario: The password editor spans all six columns

- **WHEN** an operator opens the password editor on any row
- **THEN** the editor cell carries `colSpan` 6

#### Scenario: The Name header reads from the catalog in both locales

- **WHEN** an operator reads `/admin/users` in English or in German
- **THEN** the first header prints `users.colName`, reading "Name" in both locales

#### Scenario: Name editing and manager labels stay outside this screen

- **WHEN** an operator inspects `/admin/users`
- **THEN** no inline control edits a display name
- **AND** the Manager column and picker keep email addresses
