---
paths:
  - "/README.md"
  - "docs/authoring-guide.md"
  - "docs/runbooks/**"
  - "docs/articles/**"
  - "packages/web/src/i18n/catalogs/**"
  - "packages/form-ui/src/issue-messages.ts"
  - "packages/form-ui/src/locale.ts"
---

# Plain language: a checklist for reader-facing text

## When to answer

Answer before review, for the text your change adds or rewrites. A small
rewrite answers only the questions it can fail. For a generated article under
`docs/articles/`, the person who reviews it answers. No gate checks this.

Name every question the text still fails in the change's `tasks.md`. A change
with no `tasks.md` names them in its commit body. Where question 10 applies, the
note says who tried the text: a person, an agent or nobody.

## What ranks above the checklist

1. A live requirement under `openspec/specs/` that fixes or limits wording.
2. A term that `CLAUDE.md` or `.claude/rules/ui-glossary.md` fixes, even where a
   familiar word exists.
3. Antislop, for Markdown outside `docs/articles/`. No answer here excuses a
   finding.

A question the text cannot meet because of 1 or 2 does not count as failed.

## The questions

A "yes" passes each question.

### Relevant
1. Does the text serve one named reader? Pick an audience from `PRODUCT.md`, the
   contributor, or the integrator who calls the API.
2. Does the opening say what that reader can do with the text?
3. Does each paragraph help with that task? A reason the reader needs to act
   safely stays. Other reasoning goes to `docs/decisions.md`, or to
   `docs/decisions-archive.md` once the decision has shipped.

### Findable
4. Do the headings alone lead the reader to the answer?
5. Does the common case come first? A warning or a precondition stands before the
   step it guards. Other exceptions follow in their own block.

### Understandable
6. Does the reader know each term? The text explains a new term at its first use.
7. Does an example or a table stand wherever it explains faster than prose?
8. Does the tone respect the reader and blame nobody? German copy uses "Sie".

### Usable
9. Can the reader act on it as written? Each command works, and each named
   control exists.
10. Has somebody apart from the writer tried it? A person counts most. A fresh
    agent with no other context is the fallback. An agent never runs a command
    against a live system.

## UI copy

UI copy answers questions 1, 2, 6, 8 and 9 only, and the note may leave out who
tried it. Two questions take another form there:

- Question 2: does the string name the action or the state the reader needs?
- Question 6: does the string use the glossary's word for its area?

A failure message says what happened. It says what to do next where a next step
exists. Where a catalog ships both languages, English and German carry the same
meaning, and each reads as native text. The studio catalog stays English only.
For length, layout and key rules, see "Labels and locales" in
`design-language.md`.

## Source

ISO 24495-1 is the orientation for the four groups above. The questions use this
project's own words. Passing them proves no conformity to the standard.
