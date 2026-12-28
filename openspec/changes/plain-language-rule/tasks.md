# Tasks

## 1. The rule file

- [ ] 1.1 Create `.claude/rules/plain-language.md` with the D2 `paths:` list; `git ls-files` finds a file per entry except `docs/articles/**` (drop the leading slash of `/README.md` for this check)
- [ ] 1.2 Write the ten questions from D3, grouped by principle, with the "yes" rule above them; a count finds ten
- [ ] 1.3 Add the UI copy subset from D4, with a pointer to "Labels and locales" in `design-language.md`
- [ ] 1.4 Add the ranking from D5, the note's home from D6 and D7's orientation; `rg` finds `openspec/specs/`, `tasks.md` and "conformity"
- [ ] 1.5 Run `antislop check` on the file; it exits 0 and the file has at most 80 lines

## 2. The pointers

- [ ] 2.1 Name `plain-language.md` in the `.claude/rules/` entry of `CLAUDE.md`; `antislop check` reports no new finding
- [ ] 2.2 Add a row with its `paths:` list to the rule table in `AGENTS.md`; `antislop check` reports no new finding

## 3. Trial

- [ ] 3.1 Open one fresh Claude Code session per file: `docs/runbooks/demo.md`, `README.md`, `packages/web/src/i18n/catalogs/app.ts`, `packages/form-ui/src/issue-messages.ts`; each session quotes the rule's first heading
- [ ] 3.2 In another fresh session, read `docs/decisions.md` and `openspec/changes/archive/2026-08-18-code-review-record/README.md`; the rule stays out
- [ ] 3.3 Let a fresh agent answer the ten questions for `docs/runbooks/demo.md`; it runs no command from the runbook
- [ ] 3.4 Let the same agent answer the UI subset for `login.failed` and `error.concurrencyConflict`; it names each question it cannot answer
- [ ] 3.5 Reword each question the agent misreads; the checks of 1.2 and 1.5 pass again
- [ ] 3.6 Report the runbook's failed questions to the owner; `git diff` lists no runbook

## 4. Verification

- [ ] 4.1 Run `bun run typecheck` in the devcontainer; it exits 0
- [ ] 4.2 Run `bun run build` in the devcontainer; it exits 0
- [ ] 4.3 Run the full `bun test` with `DATABASE_URL` set in the devcontainer, through `scripts/test-gated.sh`; it exits 0
- [ ] 4.4 With every file of this change committed, run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/prose.sh` on the host; it exits 0
- [ ] 4.5 Run `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/whitespace.sh` on the host; it exits 0
- [ ] 4.6 Run `OPENSPEC_TELEMETRY=0 openspec validate plain-language-rule --strict`; it reports valid
