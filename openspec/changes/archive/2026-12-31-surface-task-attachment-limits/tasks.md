# Tasks

## 1. App catalog and error mapping

- [x] 1.1 Add `error.attachmentTooLarge` and `error.caseAttachmentLimit` to `en` and `de` in `packages/web/src/i18n/catalogs/app.ts`.
- [x] 1.2 Add `case "request-shape":` to `describeError` in `packages/web/src/areas/app/errors.ts` matching the per-file limit, the per-instance ceiling, and falling back to `error.generic`.

## 2. Tests

- [x] 2.1 Extend `packages/web/test/errors.test.ts` to assert both attachment limits in `en` and `de` plus an unknown `request-shape` fallback.
- [x] 2.2 Add `packages/web/test/app-attachmentLimitsDrift.test.ts` driving real `handleUploadAttachment` and `uploadAttachment` refusals through `mapError`, `parseErrorBody`, and `describeError`.

## 3. Decision records

- [x] 3.1 Move `HARDEN-1` from `docs/decisions.md` to `docs/decisions-archive.md` under `## Closed by \`surface-task-attachment-limits\`` while keeping `HARDEN-2` intact.

## 4. Verification

- [x] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. All exit 0.
- [x] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` with `bun run serve` stopped. Also run `bun run test:tz`. Both exit 0.
- [x] 4.3 Run `bun run e2e` in the devcontainer over the fresh bundle. All smoke tests pass.
- [x] 4.4 Check the Task screen in headless Chromium at 1280px and 420px, light and dark. Verify both attachment limit errors in EN and DE.
- [x] 4.5 Run the host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD`. All exit 0.
- [x] 4.6 Answer the plain-language checklist (`.claude/rules/plain-language.md`) for the new EN/DE keys and the `docs/decisions-archive.md` intro. Record the note here.

Notes from the run on 2026-12-31:

- 4.1: `bun run lint` found 0 warnings and 0 errors across 852 files. `bun run typecheck` and `bun run build` exited 0 (`assert-compiled-styles-linked` passed).
- 4.2: Gated `bun test` passed 9693 tests (1 skip, 0 fail, 9694 total across 415 files). `bun run test:tz` passed 73 tests (0 fail across 2 files).
- 4.3: `bun run e2e` passed all 108 Playwright tests (0 failed).
- 4.4: Headless Chromium verified all 16 combinations (1280px and 420px, light and dark, EN and DE, both refusals). Each refusal rendered the exact localized sentence in refusal tone without clipping the error element.
- 4.6: Both new EN and DE keys pass all five UI-copy checklist questions (1, 2, 6, 8, and 9). Each sentence suits every participant, states the limit and next step, and uses participant terms ("case" and "Vorgang"). German uses formal "Sie" and matches the English meaning. The `docs/decisions-archive.md` intro fails no plain-language question (question 10: tried by nobody outside the writer).
