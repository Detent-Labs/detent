# Spec Delta

## ADDED Requirements

### Requirement: The instances screen labels its four text filters

The `/admin/instances` screen SHALL wrap each of its four text filter inputs in
a visible `<label>` placed above the input. Each label SHALL read its admin
catalog key in English and German: `instances.filterProcessId`,
`instances.filterStepId`, `instances.filterStartedBy`, and
`instances.filterClaimedBy`. The four inputs SHALL omit redundant placeholders.

#### Scenario: All four filter inputs carry visible labels in English

- **WHEN** an operator opens `/admin/instances` in English
- **THEN** the four text inputs carry visible labels reading "Process id", "Current step id", "Started by", and "Claimed by"
- **AND** none of the four inputs carries a `placeholder` attribute

#### Scenario: All four filter inputs carry visible labels in German

- **WHEN** an operator opens `/admin/instances` in German
- **THEN** the four text inputs carry visible labels reading "Prozess-ID", "ID des aktuellen Schritts", "Gestartet von", and "Beansprucht von"

#### Scenario: Filled filters keep their labels visible

- **WHEN** an operator types a value into all four text filter inputs
- **THEN** every label stays visible above its input with a 4px gap

#### Scenario: Filter controls stay aligned across wide and narrow viewports

- **WHEN** an operator opens `/admin/instances` at 1280px or 420px
- **THEN** the two `<select>` filters, four labeled text inputs, and Refresh button align without clipping
