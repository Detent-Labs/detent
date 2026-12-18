# Spec Delta

## ADDED Requirements

### Requirement: The structural banner stands only for a check with no place of its own

The structural banner SHALL stand for a Zod issue only when its sentence names
no place but the JSON surface. A place can be a step, a way out, a field or a data
source. It can also be the contract, the Steps tab, the Settings tab or the name. A check with a
place SHALL NOT raise the banner. A check that names the JSON surface, or no
place, SHALL raise it.

A draft with no step SHALL NOT raise the banner for its missing first step.

#### Scenario: A structurally valid draft shows no such banner

- **WHEN** the loaded draft passes structural validation
- **THEN** no such banner stands

#### Scenario: A fresh empty draft shows no banner

- **WHEN** an author opens a draft the empty choice just seeded
- **THEN** no banner stands

#### Scenario: An unnamed draft with a step shows no banner

- **WHEN** the loaded draft holds one named end step, and its only Zod
  issue is the missing base-locale name
- **THEN** no banner stands
- **AND** the name sentence stands under the name in the header bar

#### Scenario: A first task step raises no banner

- **WHEN** an author adds a first task step named "Review", with no way out yet
- **THEN** no banner stands
- **AND** the missing way out prints under the step page's Ways out

#### Scenario: A step named in another language raises no banner

- **WHEN** the base language is `en`, the edited language is `de`, and a step
  carries a `de` name alone
- **THEN** the step's name check stands under its Name
- **AND** no banner stands

#### Scenario: A check with no place keeps the banner

- **WHEN** a draft carries two fields with one id, as the JSON surface can write
- **THEN** the banner stands

#### Scenario: Another Zod issue keeps the banner on a draft with no step

- **WHEN** a draft with no step also carries a Zod issue that has no place of
  its own
- **THEN** the banner stands

### Requirement: The structural banner carries the refusal color and no stamp

The structural banner SHALL take `colors.refusal`, the color the Checks tab's
blocked count carries. It SHALL NOT take the bordered, rotated stamp treatment.
That treatment marks a load or a request that comes back wrong. The banner
reports a state of the draft body, so `spa-error-reporting`'s one-shape rule
does not reach it.

#### Scenario: A structurally invalid draft's banner carries the refusal color

- **WHEN** the loaded draft fails structural validation on a Zod issue
  that has no place of its own
- **THEN** its banner takes `colors.refusal`
- **AND** it does not take the bordered stamp treatment
- **AND** it stands below the header bar
- **AND** it names no check kind

### Requirement: The structural banner stands below the header bar, off the Checks tab

The banner SHALL stand below the header bar. It SHALL read one sentence that says
what to do. It SHALL print no engine word: no "Zod", no "CEL", no "registry". It
SHALL NOT stand while the Checks tab's body is open, where it only repeats the
list. The JSON surface stands in place of that body, so the banner stands there.

#### Scenario: The banner stands over the JSON surface

- **WHEN** the JSON surface stands open from the Checks tab on an invalid draft
- **THEN** the banner stands

#### Scenario: The banner leaves the Checks tab

- **WHEN** a structurally invalid draft stands on the Checks tab
- **THEN** no such banner stands
- **AND** it stands again on the Steps tab

## REMOVED Requirements

### Requirement: A structurally invalid draft's banner carries the refusal color

**Reason**: One base scenario states the rule this change reverses. Its name is
"A new task step with no name or way out keeps the banner". A MODIFIED block
would have to keep it.

**Migration**: Three ADDED requirements carry the rule in its new form. Every
other scenario moves to them by name.

- The structural banner stands only for a check with no place of its own
- The structural banner carries the refusal color and no stamp
- The structural banner stands below the header bar, off the Checks tab
