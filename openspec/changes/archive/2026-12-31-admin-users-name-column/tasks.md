# Tasks

## 1. Web client and catalog

- [x] 1.1 Add `displayName: string` to `UserSummary` in `packages/web/src/areas/admin/api/types.ts`.
- [x] 1.2 Add `"users.colName": "Name"` to `en` and `de` in `packages/web/src/i18n/catalogs/admin.ts`.
- [x] 1.3 In `packages/web/src/areas/admin/screens/UsersScreen.tsx`, export `USERS_COLUMN_COUNT = 6` and `UsersTableHead`. Render `user.displayName` before Email on each account row. Add the leading `—` cell on the creation row. Set `colSpan={USERS_COLUMN_COUNT}` on the password editor row.

## 2. Tests

- [x] 2.1 Add `displayName` to the `UserSummary` fixtures in `packages/web/test/admin-passwordEditorLogic.test.ts` and `packages/web/test/admin-groupsLogic.test.ts`.
- [x] 2.2 Add `packages/web/test/admin-usersNameColumn.test.tsx`. Check `users.colName` in EN and DE, `UsersTableHead` order and count against `USERS_COLUMN_COUNT`, and `applyRowAnswer` keeping `displayName`.

## 3. Records and checklist

- [x] 3.1 Move the entry "A Name column on the admin area's Users screen." from `docs/decisions.md` to `docs/decisions-archive.md`. Keep its wording under `## Closed by \`admin-users-name-column\`` with a short intro.
- [x] 3.2 Add a manual check to `docs/browser-checks.md` for `/admin/users`. Cover a named account, an email-fallback account, EN and DE, the create row's `—`, and `colSpan` 6.

## 4. Verification

- [x] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. All exit 0.
- [x] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`. Both exit 0.
- [x] 4.3 Run `bun run e2e` in the devcontainer over the fresh bundle. All smoke tests pass.
- [x] 4.4 Run the host `whitespace.sh`, `prose.sh` (with antislop active), and `machine-paths.sh` gates over `origin/main..HEAD`. All exit 0.
- [x] 4.5 Open `/admin/users` in a real browser (light and dark, 1280px and 420px, EN and DE). Check named and fallback accounts, the create row, and the password editor row. Run `impeccable detect` plus an audit and critique on `UsersScreen.tsx`. Fix what this change caused. Record new pre-existing findings in `docs/decisions.md`.
- [x] 4.6 Answer the plain-language checklist (`.claude/rules/plain-language.md`) for `users.colName` (UI copy) and the `docs/decisions-archive.md` intro. Record the note here.

Notes from the run on 2026-12-31:

- 4.5: `impeccable detect` reported 3 pre-existing advisory findings (`0.8rem` off the type ramp at `UsersScreen.tsx:156, 168, 187`). The Name column renders at `14.4px` (`0.9rem`) in `system-ui, sans-serif`. The browser check confirmed EN and DE headers and `"E2E Operator"` beside its email. Unnamed rows show their email in both cells. The creation row shows `—` with zero inputs. The password editor spans 6 columns (`1256px` wide at 1280px). Light and dark views stay sharp with no clipping. At 420px the table scrolls horizontally (`856px` vs `420px`), and the sticky password editor stays at `372px`.
- 4.6: `users.colName` ("Name" in EN and DE) passes UI copy questions 1, 2, 6, 8, and 9. A fresh agent read the `docs/decisions-archive.md` intro for question 10. It flagged four unclear spots: change kind, `NULL` fallback, `UserSummary` as a TypeScript type, and a pronoun jump. The intro fixes all four and fails no question.
