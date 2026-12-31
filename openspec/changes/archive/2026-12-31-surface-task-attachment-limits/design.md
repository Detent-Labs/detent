# Design

## Context

`handleUploadAttachment` (`src/http/routes.ts`) checks decoded bytes against `MAX_ATTACHMENT_BYTES`. An upload past that limit throws `RequestShapeError` with ``attachment exceeds the ${MAX_ATTACHMENT_BYTES}-byte limit once decoded``.

`uploadAttachment` (`src/runtime/attachments.ts`) checks stored bytes plus the new file against `MAX_INSTANCE_ATTACHMENT_BYTES`. An upload past that ceiling throws `RequestShapeError` with ``attachments on instance '${instance.instanceId}' would exceed the ${ceiling}-byte instance limit``.

Both errors map to HTTP `400` with `error.type` equal to `"request-shape"`. `openspec/specs/http-wrapper/spec.md` and the 2026-12-19 owner ruling pin that wire shape. `parseErrorBody` (`packages/web/src/api/client.ts`) already passes `"request-shape"` through with its message. `describeError` (`packages/web/src/areas/app/errors.ts`) falls into `default:` and returns `error.generic`.

## Goals / Non-Goals

**Goals:**

- Surface a distinct localized sentence on the Task screen for a per-file size refusal.
- Surface a distinct localized sentence on the Task screen for a per-case total ceiling refusal.
- Keep unknown `request-shape` errors on `error.generic` so raw English server copy never leaks into the UI.
- Pin the server message formats against `describeError` with a cross-layer drift test.

**Non-Goals:**

- Changing HTTP status codes, `error.type`, or server error strings in `src/http/routes.ts` or `src/runtime/attachments.ts`.
- Adding client-side file size pre-checks or new API fields.
- Changing any screen outside the participant Task screen.
- Resolving `HARDEN-2` (role refresh in `unified-shell`).

## Shape Brief

Mode: Execute, inside the Task screen's existing error line (`TaskScreen.tsx`).

- The error renders in the existing refusal-toned `<p>` slot above the step form.
- No new layout element, border, modal, or toast joins the screen.
- Both English and German strings stay concise single-paragraph sentences that wrap cleanly at 420px and 1280px.

## Decisions

### D1: Match the two pinned server error strings in `describeError`

`describeError` adds `case "request-shape":` with two anchored regular expressions:

- Per-file limit: `/^attachment exceeds the \d+-byte limit once decoded$/` returns `{ kind: "explain", message: t(locale, "error.attachmentTooLarge") }`.
- Per-case ceiling: `/^attachments on instance '.+' would exceed the \d+-byte instance limit$/` returns `{ kind: "explain", message: t(locale, "error.caseAttachmentLimit") }`.
- Any other `request-shape` message returns `{ kind: "explain", message: t(locale, "error.generic") }`.

Neither refusal alters claim state or step state, so `{ kind: "explain" }` keeps the participant's form values intact.

### D2: Participant vocabulary in EN and DE catalog keys

Participants see "case" in English and "Vorgang" with formal "Sie" in German, never "instance". `packages/web/src/i18n/catalogs/app.ts` adds two keys to `en` and `de`:

- `error.attachmentTooLarge`:
  - `en`: `"This file is too large to attach. Choose a smaller file."`
  - `de`: `"Diese Datei ist zu groß zum Anhängen. Wählen Sie eine kleinere Datei."`
- `error.caseAttachmentLimit`:
  - `en`: `"This file exceeds the attachment limit for this case. Try a smaller file."`
  - `de`: `"Diese Datei überschreitet das Anhangslimit dieses Vorgangs. Versuchen Sie es mit einer kleineren Datei."`

### D3: Cross-layer drift test

String matching across the HTTP boundary breaks silently if the server changes either message format. `packages/web/test/app-attachmentLimitsDrift.test.ts` triggers the real `handleUploadAttachment` per-file refusal. It also triggers the real `uploadAttachment` ceiling refusal via its `ceiling` parameter. Each refusal passes through `mapError`, `parseErrorBody`, and `describeError` to assert the exact EN and DE sentences.

## Risks / Trade-offs

- **Server wording changes could break the regex match.** The cross-layer drift test fails immediately in `bun test` if either server string changes.
- **Byte counts stay omitted from the UI sentence.** The server message carries the byte count. Localized UI copy avoids fragment assembly and stays clear without raw server numbers.

## Migration Plan

Web-only error mapping and catalog change. No database schema, HTTP contract, or definition contract changes occur. Rollback restores the previous web bundle.

## Open Questions

None.
