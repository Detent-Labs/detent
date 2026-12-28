# Agent Instructions

This repository's canonical project instructions live in [CLAUDE.md](./CLAUDE.md)
and `.claude/`. Do not duplicate those files here.

## Read First

Read [CLAUDE.md](./CLAUDE.md) in full before making changes. Read the file
itself; do not rely on automatic rule injection. Do not symlink it as
`AGENTS.md` either.

## Path-Scoped Rules (Read On Demand)

The rule files under `.claude/rules/` use Claude-specific `paths:` frontmatter
and do not load automatically in other agents. Read the matching file(s) before
editing or designing in these areas:

| Rule file | Applies to |
| --- | --- |
| [`.claude/rules/process-contract.md`](./.claude/rules/process-contract.md) | `src/schema/**`, `src/engine/**`, `src/cel/**`, `src/runtime/**`, `src/handlers/**`, `src/validate.ts`, `packages/web/src/areas/studio/**`, `packages/form-ui/**`, `openspec/**`, `examples/**`, `docs/authoring-guide.md` |
| [`.claude/rules/authoring-invariants.md`](./.claude/rules/authoring-invariants.md) | `src/schema/**`, `src/engine/**`, `src/cel/**`, `packages/web/src/areas/studio/**`, `openspec/**`, `examples/**`, `docs/authoring-guide.md`, `src/validate.ts` |
| [`.claude/rules/design-language.md`](./.claude/rules/design-language.md) | `packages/web/**`, `packages/form-ui/**`, `DESIGN.md` |
| [`.claude/rules/ui-glossary.md`](./.claude/rules/ui-glossary.md) | `packages/web/**`, `packages/form-ui/**`, `openspec/**`, `docs/browser-checks.md`, `DESIGN.md` |
| [`.claude/rules/plain-language.md`](./.claude/rules/plain-language.md) | `/README.md`, `docs/authoring-guide.md`, `docs/runbooks/**`, `docs/articles/**`, `packages/web/src/i18n/catalogs/**`, `packages/form-ui/src/issue-messages.ts`, `packages/form-ui/src/locale.ts` |

## Skills and Hooks Outside Claude Code

- **Skills:** the file `.agents/skills.json` exposes `.claude/skills/`
  directly, with no copies. Use the skills when relevant, for example
  `devcontainer-exec` and the `openspec-*` skills. The `impeccable` skill is
  machine-local and gitignored, so a fresh checkout may lack it.
- **Hooks:** the `impeccable` detector hooks in `.claude/settings.local.json`
  are Claude Code-specific and do not run automatically here.
- **Tooling:** run Bun, `tsc`, lint and tests inside the dev container via
  `sh scripts/dev-exec.sh <cmd>`, as `CLAUDE.md` details. Always run
  `bun test` with `DATABASE_URL` set. Without it the DB-backed tests skip
  silently.
