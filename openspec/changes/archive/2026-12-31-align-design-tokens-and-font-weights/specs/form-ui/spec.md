## ADDED Requirements

### Requirement: Tab issue stamps read semantic color roles

`FieldForm`'s `tabIssueStamp` style SHALL read `colors.refusal` for its
background and `colors.surface` for its foreground text. It SHALL read no
primitive color token such as `colors.refusal700` or `colors.paper50`. Light
and dark colors SHALL follow the semantic roles from `tokens.css`.

#### Scenario: Tab issue stamp uses refusal and surface roles

- **WHEN** `FieldForm` renders a tab carrying validation issues
- **THEN** `tabIssueStamp` declares `backgroundColor: colors.refusal`
- **AND** `tabIssueStamp` declares `color: colors.surface`

#### Scenario: Tab issue stamp adapts to light and dark schemes

- **WHEN** the browser switches between light and dark color schemes
- **THEN** `tabIssueStamp` follows `--color-refusal` and `--color-surface`
  from `tokens.css`
