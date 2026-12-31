# Design

## Context

Every `/admin/users` endpoint already returns `displayName: string` through `toSummary` (`src/auth/users.ts`). That value resolves `COALESCE(display_name, email)` and never arrives empty. The client mirror `UserSummary` in `packages/web/src/areas/admin/api/types.ts` drops it. `UsersScreen.tsx` renders five columns and puts `colSpan={5}` on the password editor row.

No backend or contract change belongs here. `docs/decisions.md` records the settled shape from 2026-08-23.

## Goals / Non-Goals

**Goals:**

- Show each account's resolved `displayName` before Email on `/admin/users`.
- Keep the creation row display-only (`—`) and span the password editor across all six columns.
- Read the header label from `users.colName` in both `en` and `de`.

**Non-Goals:**

- Inline display-name editing on `/admin/users` (stays on the profile page and `PATCH /admin/users/:userId/name`).
- Display names in the Manager column or manager picker.
- A name input on the creation row.
- Any backend, database, or definition contract change.

## Shape Brief

Mode: Operate, inside Detent's incumbent register table (`DESIGN.md` Tables).

- Six columns in order: `Name`, `Email`, `Roles`, `Manager`, `Status`, and actions.
- Header cells use the 11px uppercase Legend style over a 2px divider.
- Body Name cells use the 0.9rem written face, not mono, per the Machine Face Rule.
- The creation row opens with `—`, matching its Manager and Status cells.
- The password editor row uses `colSpan={6}` and keeps its sticky `editorColumn` wrapper.

## Decisions

### D1: Add required `displayName: string` to `UserSummary`

Every route feeding `UserSummary` already returns `displayName` (`listUsers`, `createUser`, `setPasswordById`, `getUserSummary`, `setDisabled`, `setRolesById`, `setManagerById`). Making it required prevents callers from dropping it. Two unit-test fixtures (`admin-passwordEditorLogic.test.ts` and `admin-groupsLogic.test.ts`) gain the field.

### D2: Export `USERS_COLUMN_COUNT` and `UsersTableHead`

`UsersScreen.tsx` exports `USERS_COLUMN_COUNT = 6` and a hook-free `UsersTableHead` component. Both the header count and the password editor's `colSpan` read that constant. `renderToStaticMarkup` can then verify column order and count directly in `bun:test`.

### D3: Add `users.colName` to EN and DE

`packages/web/src/i18n/catalogs/admin.ts` adds `"users.colName": "Name"` directly before `users.colEmail` in both `en` and `de`. Both locales satisfy `i18n-catalog-parity.test.ts` and `i18n-catalog-readers.test.ts`.

### D4: Verification split

Per `development-toolchain`, `bun:test` pins `UsersTableHead`, `USERS_COLUMN_COUNT`, catalog parity, reader coverage, and `applyRowAnswer` preserving `displayName`. No prior defect record exists for this column, so the walkthrough lives in `docs/browser-checks.md`. A live browser inspection and `impeccable detect` verify the production build before merge.

## Risks / Trade-offs

- **One more column widens the table on narrow viewports.** → The password editor keeps its sticky `editorColumn`. Browser inspection checks 1280px and 420px in light and dark mode.
- **Email-fallback accounts repeat the address in both cells.** → This matches `admin-user-management`, which defines `displayName` as `COALESCE(display_name, email)`.

## Migration Plan

Web-only display change with no database schema, API wire, or `definitionHash` change. Rollback restores the previous web bundle.

## Open Questions

None.
