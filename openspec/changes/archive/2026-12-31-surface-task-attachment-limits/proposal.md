# Proposal

## Why

The server refuses oversized attachment uploads with `400` and `error.type` `"request-shape"`. It returns one message past `MAX_ATTACHMENT_BYTES` and another past `MAX_INSTANCE_ATTACHMENT_BYTES`. `describeError` in `packages/web/src/areas/app/errors.ts` has no `request-shape` branch. The Task screen then shows the generic `"Something went wrong."` message. A participant cannot tell a single huge file from a full case.

## What Changes

- Add two participant-facing error keys to `en` and `de` in `packages/web/src/i18n/catalogs/app.ts`: `error.attachmentTooLarge` and `error.caseAttachmentLimit`.
- Add a `case "request-shape":` branch to `describeError` in `packages/web/src/areas/app/errors.ts`. Match the per-file decoded-byte refusal and the per-instance ceiling refusal distinctly. Fall back to `error.generic` for any other `request-shape` text.
- Keep `src/http/routes.ts` and `src/runtime/attachments.ts` unchanged (`400` and `"request-shape"` stay pinned by `http-wrapper`).
- Extend `packages/web/test/errors.test.ts` and add a cross-layer drift test in `packages/web/test/app-attachmentLimitsDrift.test.ts`.
- Move `HARDEN-1` from `docs/decisions.md` to `docs/decisions-archive.md` while keeping `HARDEN-2` intact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `end-user-app`: report per-file and per-case attachment size rejections with distinct localized messages on the Task screen.

## Impact

- `packages/web/src/i18n/catalogs/app.ts`
- `packages/web/src/areas/app/errors.ts`
- `packages/web/test/errors.test.ts`
- `packages/web/test/app-attachmentLimitsDrift.test.ts`
- `docs/decisions.md` and `docs/decisions-archive.md`
