# Tasks

## 1. Web client and catalog

- [ ] 1.1 Add `displayName: string` to `UserSummary` in `packages/web/src/areas/admin/api/types.ts`.
- [ ] 1.2 Add `"users.colName": "Name"` to `en` and `de` in `packages/web/src/i18n/catalogs/admin.ts`.
- [ ] 1.3 In `packages/web/src/areas/admin/screens/UsersScreen.tsx`, export `USERS_COLUMN_COUNT = 6` and `UsersTableHead`, render `user.displayName` before Email on each account row, add the leading `—` cell on the creation row, and set `colSpan={USERS_COLUMN_COUNT}` on the password editor row.

## 2. Tests

- [ ] 2.1 Add `displayName` to the `UserSummary` fixtures in `packages/web/test/admin-passwordEditorLogic.test.ts` and `packages/web/test/admin-groupsLogic.test.ts`.
- [ ] 2.2 Add `packages/web/test/admin-usersNameColumn.test.tsx` covering `users.colName` in EN and DE, `UsersTableHead` order and count matching `USERS_COLUMN_COUNT` in EN and DE, and `applyRowAnswer` preserving `displayName`.

## 3. Records and checklist

- [ ] 3.1 Move the settled "A Name column on the admin area's Users screen." entry word for word from `docs/decisions.md` to `docs/decisions-archive.md` under `## Closed by \`admin-users-name-column\`` with a short intro.
- [ ] 3.2 Add a manual browser check entry to `docs/browser-checks.md` covering `/admin/users` with one named account and one email-fallback account, EN and DE, the create row's `—`, and the password editor row spanning six columns.

## 4. Verification

- [ ] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. All exit 0.
- [ ] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`. Both exit 0.
- [ ] 4.3 Run `bun run e2e` in the devcontainer over the fresh build. All smoke tests pass.
- [ ] 4.4 Run the host `whitespace.sh`, `prose.sh` (with antislop active), and `machine-paths.sh` gates over `origin/main..HEAD`. All exit 0.
- [ ] 4.5 Open `/admin/users` in a real browser against the production build (light and dark, 1280px and 420px, EN and DE, named and email-fallback accounts, create row, password editor row). Run `impeccable detect` and an audit and critique check on `UsersScreen.tsx`. Fix what this change caused and record any new pre-existing findings in `docs/decisions.md`.
- [ ] 4.6 Answer the plain-language checklist (`.claude/rules/plain-language.md`) for `users.colName` (UI copy) and the `docs/decisions-archive.md` intro, and record the note here.
