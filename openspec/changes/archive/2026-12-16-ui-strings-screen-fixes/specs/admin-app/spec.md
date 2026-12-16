## ADDED Requirements

### Requirement: The UI-strings screen asks before a switch drops unsaved input

The UI-strings screen edits one area and one locale at a time. When the operator holds unsaved overrides and picks another area or locale, the screen SHALL ask first. The question SHALL name the number of unsaved changes the switch drops. A confirm SHALL switch and drop the input. A cancel SHALL keep the area, the locale and every typed input as they were.

A switch without unsaved input SHALL happen at once, with no question.

#### Scenario: A cancelled switch keeps the input

- **WHEN** the operator types overrides into two inputs
- **AND** picks another locale and cancels the question
- **THEN** the locale picker still shows the first locale
- **AND** both inputs keep the typed text

#### Scenario: A confirmed switch drops the input

- **WHEN** the operator types an override into one input
- **AND** picks another area and confirms the question
- **THEN** the screen lists the other area's keys
- **AND** the screen flags no unsaved input

#### Scenario: The question names the count

- **WHEN** the operator holds three unsaved changes and picks another area
- **THEN** the question names the count 3

#### Scenario: A switch without input asks nothing

- **WHEN** the operator has no unsaved input and picks another locale
- **THEN** the screen lists the other locale's keys without a question

### Requirement: The UI-strings screen filters its rows

The UI-strings screen SHALL offer a search field. A row SHALL stay listed when the search text occurs in its key or its shipped wording. A match in its stored override or its unsaved input SHALL count too. The match SHALL ignore letter case.

The screen SHALL count the listed rows against the slice's total.

#### Scenario: The search matches the shipped wording

- **WHEN** the operator types `publish` into the search field on the `studio` slice
- **THEN** every listed row contains `publish`, ignoring case, in its key, its shipped wording, its stored override or its unsaved input
- **AND** the count reads the number of listed rows against the slice's total

#### Scenario: A filter with no match says so

- **WHEN** no row matches the search text
- **THEN** the screen says in words that no key matches the filter
- **AND** the screen shows no empty table
- **AND** the screen offers a control that empties the search and unticks the checkbox

#### Scenario: Hidden input still saves

- **WHEN** the operator types into a key's input
- **AND** changes the search so that the key's row no longer shows
- **AND** saves
- **THEN** the system stores the typed override for that key

### Requirement: The UI-strings screen narrows its rows to changed keys

The UI-strings screen SHALL offer a checkbox that narrows the list to rows holding a stored override. Rows the operator typed into since the drafts last cleared SHALL stay listed too. A save, a switch or a discard clears the drafts. The checkbox SHALL combine with the search text.

#### Scenario: The checkbox lists overridden and edited rows

- **WHEN** one key holds a stored override and the operator has typed into a second key
- **AND** the operator ticks the checkbox
- **THEN** the screen lists exactly those two rows

#### Scenario: A typed row stays listed while its input empties

- **WHEN** the operator has ticked the checkbox and types into a key with no stored override
- **AND** the operator clears that input again
- **THEN** the row stays listed and its input keeps the focus

### Requirement: The UI-strings screen keeps its save action in view

The UI-strings screen SHALL hold its save action and its unsaved count in a footer. The footer SHALL stay at the bottom edge of the window while the operator scrolls the rows. It SHALL leave the last row readable above it once the operator scrolls to the end.

#### Scenario: The save action shows mid-list

- **WHEN** the operator scrolls to the middle of the `studio` slice
- **THEN** the save action and the unsaved count show at the window's bottom edge

#### Scenario: The last row stays readable

- **WHEN** the operator scrolls to the end of the list
- **THEN** the footer covers no part of the last row

#### Scenario: A focused input stays above the footer

- **WHEN** the operator tabs down through the inputs of the `studio` slice
- **THEN** each focused input and its focus ring show whole above the footer

### Requirement: The UI-strings screen opens on the interface locale

The UI-strings screen SHALL open on the locale of the interface. That holds when the first area ships a catalog for that locale. Otherwise it SHALL open on the first locale the area ships, in sorted order.

#### Scenario: An English interface opens on English

- **WHEN** an operator whose interface reads English opens the screen
- **THEN** the locale picker shows `en`

#### Scenario: A German interface opens on German

- **WHEN** an operator whose interface reads German opens the screen
- **THEN** the locale picker shows `de`

### Requirement: The UI-strings screen fits a narrow window

At a window 390px wide, the UI-strings screen's own content SHALL stay inside its `main` column. Below 40rem each row SHALL stand in one column. The key comes first, then the shipped wording, then the override input at full width. A screen reader SHALL still read the rows as a table, with each cell under its column header.

#### Scenario: A phone-width window keeps the content in its column

- **WHEN** an operator opens the `studio` slice in a window 390px wide
- **THEN** the `scrollWidth` of the screen's `main` element equals its `clientWidth`

#### Scenario: A stacked row keeps its table semantics

- **WHEN** the window stands below 40rem wide
- **THEN** the accessibility tree still exposes a table with rows and column headers

### Requirement: The UI-strings screen marks the language of edited wording

The shipped wording and the override input of each row SHALL carry the `lang` of the locale the operator edits. The locale of the interface SHALL NOT decide it.

#### Scenario: German wording on an English interface

- **WHEN** an operator with an English interface edits the `de` locale
- **THEN** each row's shipped-wording text and override input carry `lang="de"`
