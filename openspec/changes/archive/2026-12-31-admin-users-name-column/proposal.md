# Proposal

## Why

`GET /admin/users` and every `/admin/users/*` write route already return each account's resolved `displayName` (`admin-user-management`). The admin web client drops that field in `UserSummary`, so operators scan `/admin/users` by email alone.

## What Changes

- Add `displayName: string` to `UserSummary` in `packages/web/src/areas/admin/api/types.ts`.
- Show a display-only Name column before Email on `/admin/users` (`UsersScreen.tsx`). Each account row prints `user.displayName` in the written face. The creation row shows an em dash (`—`). The password editor row grows from `colSpan={5}` to `colSpan={6}`.
- Add `"users.colName": "Name"` to both `en` and `de` in `packages/web/src/i18n/catalogs/admin.ts`.
- Keep inline name editing on the profile page (`PATCH /admin/users/:userId/name`). Keep emails in the Manager column and picker. Add no name input to the creation row.
- Move the settled entry from `docs/decisions.md` to `docs/decisions-archive.md`. Add a manual browser check to `docs/browser-checks.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-app`: add a display-only Name column before Email on the Users screen.

## Impact

- `packages/web/src/areas/admin/api/types.ts`
- `packages/web/src/areas/admin/screens/UsersScreen.tsx`
- `packages/web/src/i18n/catalogs/admin.ts`
- `packages/web/test/admin-passwordEditorLogic.test.ts`, `packages/web/test/admin-groupsLogic.test.ts`, and `packages/web/test/admin-usersNameColumn.test.tsx`
- `docs/decisions.md`, `docs/decisions-archive.md`, and `docs/browser-checks.md`
