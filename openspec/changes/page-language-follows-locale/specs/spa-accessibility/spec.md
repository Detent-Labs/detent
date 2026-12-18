## ADDED Requirements

### Requirement: Text in another language than the page sits in a region marked with it

Some interface text on a screen reads in a language other than the one the
root element states. The nearest element with a `lang` attribute around that
text SHALL carry the text's own language. A screen reader then switches its
voice for that region and back after it. Authored and template text stay
outside this rule for now (`PAGELANG-1` in `docs/decisions.md`).

#### Scenario: A region in another language carries its own lang

- **WHEN** the root element carries `lang="de"` and a region's own text reads in
  English
- **THEN** that text's nearest ancestor with a `lang` attribute carries
  `lang="en"`

#### Scenario: Text in the page's language takes the page's mark

- **WHEN** a region's text reads in the language the root element states
- **THEN** its nearest ancestor with a `lang` attribute carries that same
  language
- **AND** that ancestor may be the root element itself
