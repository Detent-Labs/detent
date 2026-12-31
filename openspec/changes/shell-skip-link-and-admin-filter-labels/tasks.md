# Tasks

## 1. Shell skip link

- [x] 1.1 Add `"shell.skipToContent"` to `en` (`"Skip to content"`) and `de` (`"Zum Inhalt springen"`) in `packages/web/src/i18n/catalogs/shell.ts`.
- [x] 1.2 In `packages/web/src/shell/Chrome.tsx`, attach `shellRef` to `<div className="shell">` without wrapping `{children}`. Render the focus-visible skip link as the first child before `<header>` and focus `<main>` via `focusMainContent` on click.

## 2. Admin instance filter labels

- [x] 2.1 In `packages/web/src/areas/admin/screens/InstancesScreen.tsx`, wrap each of the four text filter inputs (`processId`, `currentStepId`, `startedBy`, `claimedBy`) in a visible `<label>` reading its admin catalog key above the input with a 4px gap. Remove the redundant `placeholder` attributes and align the controls row cleanly at 1280px and 420px.

## 3. Tests and records

- [x] 3.1 Extend `packages/web/test/chrome-header.test.tsx` to cover the skip link text in EN and DE, its first-child order before `<header>`, its `lang` handling, and `focusMainContent`.
- [x] 3.2 Add `packages/web/test/admin-instancesFilterLabels.test.tsx` to verify that all four filter inputs render inside visible `<label>` elements matching the admin catalog keys in EN and DE without redundant placeholders.
- [x] 3.3 Remove `PAGELANG-2` and `PAGELANG-3` from `docs/decisions.md` while keeping `PAGELANG-1` intact. Record `shell-skip-link-and-admin-filter-labels` in `docs/decisions-archive.md`.

## 4. Verification

- [x] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. All exit 0.
- [x] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`. Both exit 0.
- [x] 4.3 Run `bun run e2e` in the devcontainer over the fresh bundle. All smoke tests pass.
- [x] 4.4 Verify the skip link and `/admin/instances` filter labels in real headless Chromium across 1280px and 420px, light and dark schemes, and EN and DE. Clean up temporary scripts and screenshots.
- [x] 4.5 Run the host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD`. All exit 0.
- [x] 4.6 Answer the plain-language checklist (`.claude/rules/plain-language.md`), including the five UI-copy questions for `"shell.skipToContent"` in EN and DE, and record the note here.

Notes from the run on 2026-12-31:

- 4.1-4.3: `bun run lint` found 0 warnings and 0 errors. `bun run typecheck` and `bun run build` exited 0. Full gated `bun test` passed 9725 tests with 1 skip and 0 failures across 417 files. `bun run test:tz` passed 73 tests. `bun run e2e` passed 108 tests.
- 4.4: Headless Chromium passed all eight combinations across 1280px, 420px, light, dark, EN, and DE. One Tab revealed `"Skip to content"` (149px) and `"Zum Inhalt springen"` (188px) at `(8, 8)`. Text contrast measured 14.86:1. Border contrast measured 4.53:1 in light and 5.26:1 in dark. Pressing Enter focused `MAIN#main-content[tabindex=-1]`, including on `/studio` under DE (`lang="de"`). All four filled filter inputs kept visible labels with 4px gaps and zero clipping.
- 4.6: Plain-language checklist for `"shell.skipToContent"` fails no question. Question 1 passes because every signed-in user across all four areas uses it. Question 2 passes because `"Skip to content"` and `"Zum Inhalt springen"` name the jump to main content. Question 6 passes because neither string conflicts with `.claude/rules/ui-glossary.md`. Question 8 passes because both strings use standard infinitive UI wording with one shared meaning. Question 9 passes because activating the link focuses the open screen's `<main>` landmark. Question 10 does not apply to UI copy alone.
