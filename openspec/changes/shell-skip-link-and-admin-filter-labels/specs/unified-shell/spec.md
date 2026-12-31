# Spec Delta

## ADDED Requirements

### Requirement: The shell renders a skip link to main content

`Chrome` SHALL render a skip link as the first focusable child inside `.shell`,
before `<header>`. Its text SHALL read `shell.skipToContent` from the shell
catalog in English and German. The link SHALL stay visually hidden off-screen at rest. On focus, it SHALL appear at the top-left with AA contrast in light and dark schemes. Activating the link SHALL move focus to the screen's `<main>` landmark.

#### Scenario: First Tab press reveals the skip link in English

- **WHEN** a signed-in user opens any screen in English and presses Tab once
- **THEN** a visible "Skip to content" link appears at the top-left with AA contrast
- **AND** it stands before the header in DOM and focus order

#### Scenario: First Tab press reveals the skip link in German

- **WHEN** a signed-in user opens any screen in German and presses Tab once
- **THEN** a visible "Zum Inhalt springen" link appears at the top-left with AA contrast

#### Scenario: Activating the skip link focuses the main landmark

- **WHEN** the user activates the focused skip link
- **THEN** the open screen's `<main>` element gains `id="main-content"` if it has no `id`
- **AND** `<main>` gains `tabIndex=-1` if it has no `tabindex`
- **AND** keyboard focus moves to `<main>`

#### Scenario: An area in another language keeps the skip link in the interface language

- **WHEN** the interface language is `de` and the open area sets `contentLang="en"`
- **THEN** the skip link carries `lang="de"` and prints "Zum Inhalt springen"
