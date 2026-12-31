# Tasks

## 1. Source comment and browser checks

- [x] 1.1 Change the comment in `packages/web/src/areas/studio/draft/createStep.ts` so it names the canvas bar's add controls instead of the canvas palette.
- [x] 1.2 Sweep retired UI names from `docs/browser-checks.md` using canonical terms from `.claude/rules/ui-glossary.md`.

## 2. Live studio specs

- [x] 2.1 Sweep retired UI names and the stale way-out key prose from `openspec/specs/studio-canvas/spec.md`.
- [x] 2.2 Sweep retired UI names from `openspec/specs/studio-app/spec.md`.

## 3. Guard test and decision records

- [x] 3.1 Add `packages/web/test/studio-retired-vocabulary.test.ts` asserting zero retired UI terms in `openspec/specs/studio-app/spec.md`, `openspec/specs/studio-canvas/spec.md`, `docs/browser-checks.md`, and `packages/web/src/areas/studio/draft/createStep.ts`.
- [x] 3.2 Move all six retired-vocabulary entries from `docs/decisions.md` to `docs/decisions-archive.md` under `## Closed by \`sweep-retired-ui-vocabulary-in-specs\``.

## 4. Verification

- [x] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. All exit 0.
- [x] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`. Both exit 0.
- [x] 4.3 Run the host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD`. All exit 0.
- [x] 4.4 Answer the plain-language checklist (`.claude/rules/plain-language.md`) for the rewritten documentation and record the note here.

Notes from the run on 2026-12-31:

- 4.4: All rewritten documentation (`docs/browser-checks.md`, `openspec/specs/studio-app/spec.md`, and `openspec/specs/studio-canvas/spec.md`) passes plain-language questions 1 through 9 with zero failures. Every term matches `.claude/rules/ui-glossary.md`, and every control name matches the current codebase. Antislop counts stay at or below base on every touched file. Question 10 (outside walkthrough): nobody apart from the writer walked the browser checklist here, since runtime behavior stayed identical.
