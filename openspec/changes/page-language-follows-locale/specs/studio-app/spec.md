## ADDED Requirements

### Requirement: The studio's own text states that it reads in English

The studio catalog reads in English whatever the interface language. The
studio's screens and its area nav SHALL therefore sit inside a region that
carries `lang="en"`. The shell's header parts around them SHALL keep the
interface language: the register tab and the account menu.

#### Scenario: A studio screen reads as English under a German interface

- **WHEN** the interface language is `de` and any studio screen shows
- **THEN** the screen's nearest ancestor with a `lang` attribute carries
  `lang="en"`
- **AND** the account menu's nearest such ancestor carries `lang="de"`

#### Scenario: The studio's area nav reads as English

- **WHEN** the interface language is `de` and the studio area shows
- **THEN** the area nav carries `lang="en"`

#### Scenario: The studio screen keeps its layout inside the region

- **WHEN** the Map tab opens in a window taller than its content
- **THEN** the process surface still reaches the bottom of the window
- **AND** the process list still spans the width it spans today
