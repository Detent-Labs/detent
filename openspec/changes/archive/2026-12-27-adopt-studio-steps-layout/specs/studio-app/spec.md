## MODIFIED Requirements

### Requirement: The Fields view draws one card in sections

The Catalog view SHALL draw the selected field as one card in one column.
The card SHALL cap at the step page's column width, flush left beside the
entity rail. The
card SHALL open with its name line, then the Name and Description inputs. Then its sections SHALL read Kind,
Choices, Asked on, Read by and More, in that order.

A group field SHALL add
"Fields inside this group" before More and have no Read by. Remove field
SHALL close the card. The view SHALL draw no half, no zone and no tab set.

#### Scenario: The card reads top to bottom

- **WHEN** the developer opens the Fields view on a `string` field
- **THEN** the name line prints the field's name, and the Name input
  follows it with no section heading between them
- **AND** the headings Kind, Choices, Asked on, Read by and More follow in
  that order
- **AND** no heading reads "What this field asks", "What kind of field",
  "Used in" or "Ask for this"

#### Scenario: A group's card has no Read by

- **WHEN** the developer opens the Fields view on a `group` field
- **THEN** the card shows "Fields inside this group" directly before More
- **AND** no Read by heading renders

#### Scenario: Each section stands under a ruled heading

- **WHEN** the developer opens the Fields view on any field
- **THEN** each heading after Kind carries a 1px hairline above it
- **AND** Remove field stands last, under a hairline of its own

#### Scenario: The card and the step page share one width

- **WHEN** the developer opens the Fields view at a 1600px window
- **THEN** the card stands as wide as the step page's reading column at the
  same window width
