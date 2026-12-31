# Tasks

## 1. Shell skip link

- [ ] 1.1 Add `"shell.skipToContent"` to `en` (`"Skip to content"`) and `de` (`"Zum Inhalt springen"`) in `packages/web/src/i18n/catalogs/shell.ts`.
- [ ] 1.2 In `packages/web/src/shell/Chrome.tsx`, attach `shellRef` to `<div className="shell">` without wrapping `{children}`. Render the focus-visible skip link as the first child before `<header>` and focus `<main>` via `focusMainContent` on click.

## 2. Admin instance filter labels

- [ ] 2.1 In `packages/web/src/areas/admin/screens/InstancesScreen.tsx`, wrap each of the four text filter inputs (`processId`, `currentStepId`, `startedBy`, `claimedBy`) in a visible `<label>` reading its admin catalog key above the input with a 4px gap. Remove the redundant `placeholder` attributes and align the controls row cleanly at 1280px and 420px.

## 3. Tests and records

- [ ] 3.1 Extend `packages/web/test/chrome-header.test.tsx` to cover the skip link text in EN and DE, its first-child order before `<header>`, its `lang` handling, and `focusMainContent`.
- [ ] 3.2 Add `packages/web/test/admin-instancesFilterLabels.test.tsx` to verify that all four filter inputs render inside visible `<label>` elements matching the admin catalog keys in EN and DE without redundant placeholders.
- [ ] 3.3 Remove `PAGELANG-2` and `PAGELANG-3` from `docs/decisions.md` while keeping `PAGELANG-1` intact. Record `shell-skip-link-and-admin-filter-labels` in `docs/decisions-archive.md`.

## 4. Verification

- [ ] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. All exit 0.
- [ ] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`. Both exit 0.
- [ ] 4.3 Run `bun run e2e` in the devcontainer over the fresh bundle. All smoke tests pass.
- [ ] 4.4 Verify the skip link and `/admin/instances` filter labels in real headless Chromium across 1280px and 420px, light and dark schemes, and EN and DE. Clean up temporary scripts and screenshots.
- [ ] 4.5 Run the host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD`. All exit 0.
- [ ] 4.6 Answer the plain-language checklist (`.claude/rules/plain-language.md`), including the five UI-copy questions for `"shell.skipToContent"` in EN and DE, and record the note here.
