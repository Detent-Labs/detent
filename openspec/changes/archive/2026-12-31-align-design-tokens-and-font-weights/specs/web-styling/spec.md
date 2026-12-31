## ADDED Requirements

### Requirement: Dormant stamps read the dormant role

Every dormant stamp in `packages/web` SHALL read `colors.dormant` from the
token module. No component style SHALL write `#726e6e` or a dark-scheme
override over `colors.neutral500` directly. Removing those literals also
removes the `#726e6e` ignore entry from `.impeccable/config.json`.

#### Scenario: Dormant stamps resolve through the role in light and dark schemes

- **WHEN** `StartedScreen`, `InvolvedScreen`, `OutboxScreen`,
  `InstancesScreen`, or `InstanceScreen` renders a dormant stamp
- **THEN** its color comes from `colors.dormant`
- **AND** light mode resolves to `#726e6e` while dark mode resolves to `#9b9797`

#### Scenario: No app or admin screen carries literal #726e6e

- **WHEN** a contributor inspects the five dormant stamp screens
- **THEN** none of them contains `#726e6e`

#### Scenario: Impeccable config drops the dormant hex ignore

- **WHEN** a contributor inspects `.impeccable/config.json`
- **THEN** `ignoreValues` contains no `#726e6e` entry

### Requirement: Written-face weights use 400 and 800 only

Written-face styles in `packages/web` SHALL use weights `400` and `800`
alone. Table column headers, picker row labels, and the migration toggle's
selected tab SHALL use `800`. Table row headers on reporting data rows SHALL
use `400`. Mono stamps, badges, and counts SHALL keep weight `600`.

#### Scenario: Reporting column headers and picker labels take weight 800

- **WHEN** `BottleneckScreen`, `CycleTimeScreen`, `SlaScreen`, `ReportTable`,
  `ProcessPickerScreen`, or `ReportsListScreen` renders its header or picker
  label
- **THEN** the written-face style declares `fontWeight: 800`

#### Scenario: Reporting row headers take weight 400

- **WHEN** `BottleneckScreen`, `CycleTimeScreen`, or `SlaScreen` renders a
  table row header
- **THEN** `thRow` declares `fontWeight: 400`

#### Scenario: Migration plan selected toggle tab takes weight 800

- **WHEN** `MigrationPlanScreen` shows the selected toggle tab
- **THEN** `surfaceToggleTabSelected` declares `fontWeight: 800`

#### Scenario: Mono stamps and counts keep weight 600

- **WHEN** those screens render mono stamps or tabular counts
- **THEN** their `fonts.mono` styles keep `fontWeight: 600`
