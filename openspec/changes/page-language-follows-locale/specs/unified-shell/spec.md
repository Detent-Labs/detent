## ADDED Requirements

### Requirement: The page states the interface language

The document's root element SHALL carry the interface language in its `lang`
attribute. That holds from the first rendered screen on, the login screen
included. When the interface language changes, the attribute SHALL change at
once, with no reload. Three paths change the language: the account menu's
picker, the profile page and an account locale adopted at hydration.

#### Scenario: A German interface marks the page German

- **WHEN** the interface language is `de` and any screen of any area shows
- **THEN** the document's root element carries `lang="de"`

#### Scenario: The picker changes the page language at once

- **WHEN** the interface language is `de` and the user picks English in the
  account menu
- **THEN** the document's root element carries `lang="en"` with no reload

#### Scenario: The login screen states the browser's language

- **WHEN** a browser whose language is German opens the login screen, and the
  browser has no stored language
- **THEN** the document's root element carries `lang="de"`

#### Scenario: An adopted account locale changes the page language

- **WHEN** the browser has no stored language and the account's stored locale
  is `de`
- **THEN** after hydration the document's root element carries `lang="de"`

### Requirement: An area marks the region whose text reads in another language

An area's own text can read in a language other than the interface language.
Such an area SHALL mark the region that holds that text with its language. The
shell's own header parts SHALL keep the interface language.

#### Scenario: The header keeps the interface language around such a region

- **WHEN** the interface language is `de` and an area marks its screen region
  with `lang="en"`
- **THEN** the register tab and the account menu sit outside that region, and
  their nearest ancestor with a `lang` attribute carries `lang="de"`
