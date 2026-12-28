# Proposal

## Why

The antislop linter checks words, sentences and paragraphs in English Markdown.
Its rules come from ASD-STE100 and from Orwell. No rule asks whether a text helps
its reader. Who reads it? What do they want to do? Where do they look first?

ISO 24495-1 (plain language) covers that gap with four principles. A text is
relevant, findable, understandable and usable. The linter covers most of the
third principle and none of the other three. It also never reads the UI catalogs.
Tests pin some English studio words, and nothing checks the German copy.

## What Changes

- Add `.claude/rules/plain-language.md`. It holds ten questions, grouped by the
  four principles, in this project's own words.
- The rule loads for reader-facing text only:
  - `README.md`, `docs/authoring-guide.md` and `docs/runbooks/`
  - `docs/articles/`, the home of future help articles
  - the UI catalogs in `packages/web` and the messages in `packages/form-ui`
- Rank the checklist below live specs, fixed terms and antislop.
- Name the file in `CLAUDE.md`, under "Where the rest lives". List it with its paths
  in the rule table of `AGENTS.md`, which serves agents other than Claude Code.
- Keep antislop, its word lists and the `changed-markdown-prose` gate as they are.

This change rewrites no existing document and no UI string.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `development-toolchain`: four added requirements. The first covers the checklist
  and its scope. The second covers the duty to answer it. The third ranks it below
  live specs and fixed terms. The fourth limits what it claims about ISO 24495-1.

## Impact

- Documentation: `.claude/rules/plain-language.md` (new), `CLAUDE.md` and
  `AGENTS.md`.
- Specs: `development-toolchain`, added requirements only.
- Session context: the rule file loads beside the rules that already cover
  `packages/web/**` and `docs/authoring-guide.md`.
- No code, API, schema, dependency, gate or UI change. No browser check applies.
