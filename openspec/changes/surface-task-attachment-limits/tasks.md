# Tasks

## 1. App catalog and error mapping

- [ ] 1.1 Add `error.attachmentTooLarge` and `error.caseAttachmentLimit` to `en` and `de` in `packages/web/src/i18n/catalogs/app.ts`.
- [ ] 1.2 Add `case "request-shape":` to `describeError` in `packages/web/src/areas/app/errors.ts` matching the per-file limit, the per-instance ceiling, and falling back to `error.generic`.

## 2. Tests

- [ ] 2.1 Extend `packages/web/test/errors.test.ts` to assert both attachment limits in `en` and `de` plus an unknown `request-shape` fallback.
- [ ] 2.2 Add `packages/web/test/app-attachmentLimitsDrift.test.ts` driving real `handleUploadAttachment` and `uploadAttachment` refusals through `mapError`, `parseErrorBody`, and `describeError`.

## 3. Decision records

- [ ] 3.1 Move `HARDEN-1` from `docs/decisions.md` to `docs/decisions-archive.md` under `## Closed by \`surface-task-attachment-limits\`` while keeping `HARDEN-2` intact.

## 4. Verification

- [ ] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. All exit 0.
- [ ] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` with `bun run serve` stopped. Also run `bun run test:tz`. Both exit 0.
- [ ] 4.3 Run `bun run e2e` in the devcontainer over the fresh bundle. All smoke tests pass.
- [ ] 4.4 Check the Task screen in headless Chromium at 1280px and 420px, light and dark. Verify both attachment limit errors in EN and DE.
- [ ] 4.5 Run the host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD`. All exit 0.
- [ ] 4.6 Answer the plain-language checklist (`.claude/rules/plain-language.md`) for the new EN/DE keys and the `docs/decisions-archive.md` intro. Record the note here.
