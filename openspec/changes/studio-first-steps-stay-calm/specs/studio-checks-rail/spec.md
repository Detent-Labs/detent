# Spec Delta

## ADDED Requirements

### Requirement: A name check names the base language

The process's name check and a step's name check SHALL each name the base
language, by its English name. The name check stands until the name holds an
entry in the base language. An entry in another language SHALL leave it
standing. The language's name SHALL come from the draft's base locale, with
`en` when the draft names none. It SHALL NOT print the locale code.

#### Scenario: A step's name check names English

- **WHEN** a step on a draft whose base locale is `en` has no name, as the
  JSON surface can leave it
- **THEN** its sentence reads "“Step 1” needs a name in English. Type it in the
  Name box at the top of its page."

#### Scenario: A German base names German

- **WHEN** a stepped draft's base locale is `de` and the process has no `de`
  name
- **THEN** the name sentence reads "The process needs a name in German. Type it
  in the name field at the top of the page."

#### Scenario: A name in another language leaves the check standing

- **WHEN** the base locale is `en`, and a step carries a `de` name alone
- **THEN** the step's name check still stands, and names English

## MODIFIED Requirements

### Requirement: An unnamed process reads one sentence at its name

A draft that holds a step but no base-locale name SHALL report that gap as
one open issue. The issue SHALL read as one sentence: the process needs a
name in the base language. The sentence SHALL name the field at the top of the
page. It SHALL stand in the header bar, under the name. There it SHALL print no
source label. It SHALL count as a blocker, and the rail SHALL list it under
Before publishing.

#### Scenario: A stepped, unnamed draft shows the name sentence

- **WHEN** a draft holds one named end step, and its own name is empty in
  the base locale
- **THEN** the header bar shows, under the name, the sentence "The process
  needs a name in English. Type it in the name field at the top of the page."
- **AND** no source label stands beside it there
- **AND** no text in the header bar reads "missing baseLocale"

#### Scenario: The name sentence counts as a blocker

- **WHEN** a draft holds one named end step, and its own name is empty in
  the base locale
- **THEN** the Checks tab's count reads 1 and carries the blocker color
- **AND** the rail lists the same sentence under Before publishing

#### Scenario: Typing a name clears the sentence

- **WHEN** an author types a name into the header bar's name field
- **THEN** the sentence leaves the header bar and the rail
