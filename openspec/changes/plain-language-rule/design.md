# Design

## Context

See proposal.md for the motivation. Four facts shape the approach.

- Claude Code loads a rule file with a `paths:` list on demand. The trigger is the
  `Read`, `Write` or `Edit` tool on a matching file. A shell command such as `sed -i`
  does not load it. A shell command that counts as a read, such as `cat` on one
  file, does (<https://code.claude.com/docs/en/memory>, read on 2026-12-28).
  A new file counts too. The first Write under this folder loaded the rule files
  that match `openspec/**`.
- `.claude/rules/design-language.md` already holds copy rules under "Labels and
  locales". Each string comes from a catalog, and each sentence gets one key.
- `.claude/rules/ui-glossary.md` and `CLAUDE.md` fix terms that have no synonym.
- The table of contents of ISO 24495-1:2023 is public, and the full text is for
  sale. This change draws on the table of contents alone.

## Goals / Non-Goals

**Goals:**

- A writer can answer the checklist in one pass, without the standard at hand.
- The checklist adds to antislop and repeats none of its rules.
- The rule file has at most 80 lines.

**Non-Goals:**

- A new gate, linter rule or word list.
- A rewrite of existing documents or UI strings.
- Coverage of specs, `tasks.md`, `CLAUDE.md` and code comments. Those texts need
  one exact term per concept, and antislop serves that need.
- Coverage of `docs/openapi.yaml`. It is reference text in YAML, and a later
  change can add it with one `paths:` line.
- Coverage of literal strings in studio components. `ui-string-overrides` already
  requires their move into the catalog.

## Decisions

### D1: A rule file in this repository

The checklist lives in `.claude/rules/plain-language.md`. The four audiences it
asks about stand in this repository's `PRODUCT.md`.

- Alternative: the antislop skill. It serves every project on this machine, so it
  cannot name Detent's audiences. It also lives outside this repository.
- Alternative: a section in `CLAUDE.md`. That file loads into every session, and
  most sessions touch no reader-facing text.

### D2: The `paths:` list

```yaml
paths:
  - "/README.md"
  - "docs/authoring-guide.md"
  - "docs/runbooks/**"
  - "docs/articles/**"
  - "packages/web/src/i18n/catalogs/**"
  - "packages/form-ui/src/issue-messages.ts"
  - "packages/form-ui/src/locale.ts"
```

The leading slash limits the first entry to the root README. The folder
`docs/articles/` does not exist yet. WTFM creates it with the first help article.
That output stays exempt from the prose gate, as `push-gate-checks` states. The
person who reviews an article answers the checklist.

### D3: Ten questions

The rule file carries these questions. Apply may shorten a question and keeps its
meaning. A "yes" passes each question, so a note can name a failed one.

| Principle | Question |
|---|---|
| Relevant | 1. Does the text serve one named reader? Pick an audience from `PRODUCT.md`, the contributor, or the integrator who calls the API. |
| Relevant | 2. Does the opening say what that reader can do with the text? |
| Relevant | 3. Does each paragraph help with that task? A reason the reader needs to act safely stays. Other reasoning goes to `docs/decisions.md`, or to `docs/decisions-archive.md` once the decision has shipped. |
| Findable | 4. Do the headings alone lead the reader to the answer? |
| Findable | 5. Does the common case come first? A warning or a precondition stands before the step it guards. Other exceptions follow in their own block. |
| Understandable | 6. Does the reader know each term? The text explains a new term at its first use. |
| Understandable | 7. Does an example or a table stand wherever it explains faster than prose? |
| Understandable | 8. Does the tone respect the reader and blame nobody? German copy uses "Sie". |
| Usable | 9. Can the reader act on it as written? Each command works, and each named control exists. |
| Usable | 10. Has somebody apart from the writer tried it? A person counts most. A fresh agent with no other context is the fallback. An agent never runs a command against a live system. |

A runbook's reader is the operator. The README, the runbooks and their specs already
use that word for whoever runs the installation. No second name joins it.

### D4: UI copy answers a subset

A label has no headings and no paragraphs. UI copy therefore answers questions 1,
2, 6, 8 and 9. Two of them take another form there:

- Question 2: does the string name the action or the state the reader needs?
- Question 6: does the string use the glossary's word for its area?

Two points join them:

- A failure message says what happened. It says what to do next where a next step
  exists.
- Where a catalog ships both languages, English and German carry the same meaning.
  Each reads as native text. The studio catalog stays English only.

Length, layout and key rules stay in `design-language.md`. The new file points
there and copies nothing.

### D5: Live specs, fixed terms and antislop win

The checklist ranks below three existing authorities. A live requirement under
`openspec/specs/` comes first. Some requirements fix a message word for word. Others
keep a message generic on purpose, as `end-user-app` does for a failed login. A
fixed term stays even where a familiar word exists.

A Markdown file outside `docs/articles/` still passes the prose gate. No checklist
answer excuses a finding.

### D6: No gate

A program cannot decide whether a text is relevant or usable. A gate that asks for
a tick would collect ticks. The duty stays with the writer and the reviewer. The
note on failed questions has a fixed home, so a reviewer can look for it. That home
is the change's `tasks.md`, or the commit body of a change that has none.

### D7: Orientation, never conformity

The rule file names ISO 24495-1 and says that it proves no conformity. The
questions follow the four principles from the public table of contents. Their
wording is this project's own, so the file has no copyrighted text.

## Risks / Trade-offs

- **Nobody answers the checklist.** No gate catches that.
  - Mitigation: The rule loads with the file. The note names the failed
    questions, so a gap is visible.
- **The file adds weight to UI sessions.** A catalog file already loads two other
  rule files. A `form-ui` file loads three.
  - Mitigation: The narrow `paths:` list and the 80-line limit cap the cost.
- **The questions miss a point the standard makes.** This change did
  not use the full text.
  - Mitigation: The file claims orientation only. Open Questions names the
    follow-up.

## Migration Plan

Nothing migrates. Existing text meets the checklist when a later change touches
it. To roll back, delete the rule file, its line in `CLAUDE.md` and its row in
`AGENTS.md`. A new change then deletes the four requirements.

## Open Questions

- Does the owner want to buy the standard? Its Annex B holds a sample checklist. A
  comparison could then refine the ten questions in a later change.
