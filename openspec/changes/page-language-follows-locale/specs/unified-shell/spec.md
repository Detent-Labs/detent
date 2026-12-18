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

#### Scenario: The profile page changes the page language at once

- **WHEN** the interface language is `en` and the user saves German as the
  language on the profile page
- **THEN** the document's root element carries `lang="de"` with no reload

#### Scenario: The login screen states the browser's language

- **WHEN** a browser whose language is German opens the login screen, and the
  browser has no stored language
- **THEN** the document's root element carries `lang="de"`

#### Scenario: An adopted account locale changes the page language

- **WHEN** the browser has no stored language and the account's stored locale
  is `de`
- **THEN** after hydration the document's root element carries `lang="de"`

### Requirement: The header keeps the interface language inside an area in another language

An area can state that its own text reads in a language other than the
interface language. The shell SHALL then mark the area with that language, and
mark its own header with the interface language.

#### Scenario: The header keeps the interface language

- **WHEN** the interface language is `de` and the open area states that its
  text reads in English
- **THEN** the register tab's and the account menu's nearest ancestor with a
  `lang` attribute is the header, and it carries `lang="de"`

#### Scenario: An area that states nothing keeps today's markup

- **WHEN** an area of the app, admin or reporting kind shows
- **THEN** neither the shell's frame nor its header carries a `lang` attribute
