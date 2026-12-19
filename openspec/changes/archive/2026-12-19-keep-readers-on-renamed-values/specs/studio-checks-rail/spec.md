## ADDED Requirements

### Requirement: The rail reports a comparison with a value no choice stores

A field with a static choice list SHALL report each value a comparison reads
that none of its choices stores. The comparison shapes are the four the
`studio-condition-builder` requirement "A choice rename rewrites comparison
literals through the parsed tree" names. One field and one value SHALL raise
one Worth a look row, however many expressions compare them.

The row SHALL NOT block a publish. The requirement "The stored-value check
reads one sentence at two places" states its words.

#### Scenario: A removed choice leaves a guard behind

- **WHEN** a guard reads `data.status == "held"`
- **AND** the field `status` stores the choices `open` and `closed`
- **THEN** the rail shows a Worth a look row naming “held”

#### Scenario: A derived value leaves the row standing

- **WHEN** a guard reads `data.status == "held"` and no choice stores `held`
- **AND** the developer adds a choice and names it "Held"
- **THEN** the choice stores `held_2`
- **AND** the rail still shows the row naming “held”

#### Scenario: Two guards on one value raise one row

- **WHEN** two guards compare `data.status` with `"held"`, which no choice stores
- **THEN** the rail shows exactly one row for `status` and “held”

#### Scenario: A stored value raises nothing

- **WHEN** a guard reads `data.status == "open"` and a choice stores `open`
- **THEN** the rail shows no row for it

#### Scenario: A field bound to a data source raises nothing

- **WHEN** a field binds a data source and a guard compares it with any string
- **THEN** the rail shows no row for it

#### Scenario: An empty string raises nothing

- **WHEN** a guard reads `data.status == ""`
- **THEN** the rail shows no row for it

### Requirement: The stored-value check reads one sentence at two places

The row SHALL read "A condition compares “{field}” with “{value}”, which none
of its choices stores. Fix the condition, or give a choice that stored value." The same
sentence SHALL stand at the field card's Choices zone. Its Fix SHALL land on
the field card.

#### Scenario: The row names the field and the value

- **WHEN** a guard reads `data.status == "held"`, the field `status` carries the label "Status", and no choice stores `held`
- **THEN** the row reads "A condition compares “Status” with “held”, which none of its choices stores. Fix the condition, or give a choice that stored value."

#### Scenario: The sentence stands at the Choices zone

- **WHEN** the rail shows that row
- **AND** the author opens the field `status` on the Catalog view
- **THEN** the card's Choices zone holds the same sentence
