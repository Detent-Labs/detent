# Spec Delta

## ADDED Requirements

### Requirement: Rule row text and pressed controls meet AA contrast

Inside a rule row on the muted ledger ground, the `"and"` joiner SHALL read the muted text role (`colors.textMuted`). The pressed value-kind switch SHALL read the accent-on-muted role (`colors.accentOnMuted`) for its text, border, and underline. Both controls SHALL reach at least 4.5:1 contrast in light and dark schemes.

#### Scenario: Light and dark rule rows meet AA contrast

- **WHEN** an author opens a rule with two rows and a pressed value-kind button in light or dark mode
- **THEN** the `"and"` joiner reads `colors.textMuted` and reaches at least 4.5:1 contrast on the row ground
- **AND** the pressed switch reads `colors.accentOnMuted` and reaches at least 4.5:1 contrast on the row ground

### Requirement: The validation editor wraps the rule builder in a non-label container

For the `rule` validation key, the field validation editor SHALL place a `<div>` with a `<span>` caption above the rule input. It SHALL NOT wrap the rule input in a `<label>` element. Clicking the rule sentence SHALL trigger no control and SHALL move no focus. Numeric and pattern inputs SHALL keep their `<label>` wrappers.

#### Scenario: Clicking the rule sentence makes no edit

- **WHEN** an author opens a field with no rule and clicks the sentence "No rule yet: every answer passes."
- **THEN** the builder does not add a row or move focus
- **AND** the `"+ Add row"` button keeps its own accessible name without the sentence text

#### Scenario: Pattern and numeric inputs keep labels

- **WHEN** an author opens the validation editor on a string or number field
- **THEN** `pattern`, `min`, `max`, `minLength`, and `maxLength` inputs stay inside `<label>` elements

### Requirement: Removing a rule row places focus on a remaining control

Removing a rule row SHALL move keyboard focus to the remove control now at that index. When the author removes the last remaining row of several, focus SHALL move to the previous row's remove control. When the author removes the sole row, focus SHALL move to the `"+ Add row"` button. The builder SHALL keep its root element mounted across zero-row and multi-row states.

#### Scenario: Removing an earlier row focuses the next row's remove control

- **WHEN** a rule holds two rows and the author activates `"Remove row"` on the first row
- **THEN** keyboard focus lands on the remaining row's `"Remove row"` button

#### Scenario: Removing the trailing row focuses the previous row's remove control

- **WHEN** a rule holds two rows and the author activates `"Remove row"` on the second row
- **THEN** keyboard focus lands on the first row's `"Remove row"` button

#### Scenario: Removing the sole row focuses Add row

- **WHEN** a rule holds one row and the author activates `"Remove row"`
- **THEN** keyboard focus lands on the `"+ Add row"` button

### Requirement: The rule value-field picker states its role in its accessible name

When a rule row compares against another field, the value-field `<select>` SHALL carry the accessible name `"field to compare with"` (`condition.valueField.label`). Its empty placeholder option SHALL keep `"(select a field)"` (`ruleBuilder.selectValueField`).

#### Scenario: Field comparison picker announces its purpose

- **WHEN** an author switches a rule row to compare against `"another field"`
- **THEN** the second `<select>` carries `aria-label="field to compare with"`
- **AND** its empty `<option>` displays `"(select a field)"`
