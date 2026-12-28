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

Answer before somebody reviews the text, for what your change adds or rewrites.
A small rewrite answers only the questions it could affect. For a generated
article under `docs/articles/`, its reviewer answers. No gate checks this.

Leave a note in the change's `tasks.md`, or in the commit body if there is none.
It names every question the text still fails, or says that none does. Where
question 10 applies, the note says who tried it: a person, an agent or nobody.

## What ranks above the checklist

1. A live requirement under `openspec/specs/` on a text's content or wording.
2. A term that `CLAUDE.md` or `.claude/rules/ui-glossary.md` fixes, even where a
   familiar word exists. A document explains it at its first use.
3. Antislop for Markdown outside `docs/articles/`. No answer excuses a finding.

A "yes" passes a question. A question that rank 1 or 2 blocks counts as passed.

## The questions

### Relevant
1. Does each section serve one reader you can name? Pick an audience from
   `PRODUCT.md`, the contributor, or the integrator who calls the API. A
   runbook's usual reader is the operator, the person who runs the installation.
2. Does the opening say what that reader can do with the text?
3. Does each paragraph help that reader do the task, stay safe or recover from a
   failure? Other reasoning goes to `docs/decisions.md`
   (once shipped, `docs/decisions-archive.md`).

### Findable
4. Do the headings alone show where each task or topic sits?
5. Does the common case come before its exceptions? Steps keep the order in which
   the reader does them. A warning or precondition stands before its step.

### Understandable
6. Does the text explain each term this reader may not know, at its first use?
7. Does an example or a table carry what prose makes hard to follow?
8. Does the tone respect the reader and blame nobody?

### Usable
9. Can the reader act on it as written? Check each command, path and named
   control against the tree.
10. Has somebody apart from the writer followed the text? A person counts most,
    else a fresh agent with no other context. An agent never runs a command
    against a live system.

## UI copy

UI copy answers five questions only, each in this form:

- Question 1: does the string suit everyone who sees it?
- Question 2: does it name the action or the state the reader needs?
- Question 6: does it use the glossary's word? A studio string prints the
  author's word. The contract word stands only in a Developer view.
- Question 8: does the tone respect the reader? German uses "Sie". Where a catalog
  ships both languages, both carry one meaning and read as native text.
- Question 9: does each named control exist? Does a failure message say what
  happened, and the next step where one exists?

The studio catalog stays English only. For length, layout and key rules, see
"Labels and locales" in `design-language.md`.

## Source

ISO 24495-1 is the orientation for the four groups above. The questions use this
project's own words. Passing them proves no conformity to the standard.
