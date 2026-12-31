# Spec Delta

## ADDED Requirements

### Requirement: The Versions screen names its process and adapts its back control to draft state

The Versions screen SHALL load the process list alongside the versions list and draft. While loading or after a load failure, the `<h1>` SHALL print `Versions`. After a clean load, the `<h1>` SHALL print `Versions — {name}` using the draft label, else the published label, else `processList.untitled`. The back control SHALL open the draft editor as `← Back to process` when a draft exists. It SHALL open the process list as `← Back to processes` when no draft exists.

#### Scenario: A drafted process names the draft and returns to its editor

- **WHEN** an author opens Versions for a process that has a draft
- **THEN** the `<h1>` prints `Versions — <draft label>`
- **AND** the back control prints `← Back to process` and navigates to the draft editor

#### Scenario: A published-only process names the published label and returns to the process list

- **WHEN** an author opens Versions for a published process that has no draft
- **THEN** the `<h1>` prints `Versions — <published label>`
- **AND** the back control prints `← Back to processes` and navigates to the process list

#### Scenario: An untitled process falls back to the catalog untitled text

- **WHEN** an author opens Versions for a process whose draft and published summary have no label text
- **THEN** the `<h1>` prints `Versions — Untitled process`

#### Scenario: Initial load and load failure keep safe defaults

- **WHEN** the Versions screen is loading or fails to load
- **THEN** the `<h1>` prints `Versions`
- **AND** the back control prints `← Back to processes` and navigates to the process list

### Requirement: Every author-facing string on the Versions screen reads from the studio catalog

Every author-facing string on `VersionsScreen.tsx` SHALL read from `versionsScreen.*` keys in the studio catalog. That covers the heading, back control, loading and empty states, and table headers. It also covers radio and export accessible names, action buttons, and the no-differences line. Placeholders such as `{name}`, `{version}`, `{from}`, and `{to}` SHALL fill into whole catalog strings.

#### Scenario: Versions screen copy responds to studio overrides

- **WHEN** an operator sets studio overrides for `versionsScreen.*` keys
- **THEN** the Versions screen prints the overridden wording

#### Scenario: Versions screen prints no bare author-facing literals

- **WHEN** the literal-text scan inspects `VersionsScreen.tsx`
- **THEN** the scan reports zero findings
