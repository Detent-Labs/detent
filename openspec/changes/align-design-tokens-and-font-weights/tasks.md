# Tasks

## 1. Align dormant stamps and Impeccable config

- [x] 1.1 Replace the literal `#726e6e` dormant color object with `colors.dormant` in `StartedScreen.tsx`, `InvolvedScreen.tsx`, `OutboxScreen.tsx`, `InstancesScreen.tsx`, and `InstanceScreen.tsx`.
- [x] 1.2 Remove the `#726e6e` `design-system-color` ignore entry from `.impeccable/config.json`.

## 2. Align form-ui tab stamp and written-face weights

- [x] 2.1 Update `tabIssueStamp` in `packages/form-ui/src/FieldForm.tsx` to use `colors.refusal` and `colors.surface`.
- [x] 2.2 Set `thCol` to `fontWeight: 800` and `thRow` to `fontWeight: 400` in `BottleneckScreen.tsx`, `CycleTimeScreen.tsx`, and `SlaScreen.tsx`.
- [x] 2.3 Set `thCol` in `ReportTable.tsx`, `pickerLabel` in `ProcessPickerScreen.tsx` and `ReportsListScreen.tsx`, and `surfaceToggleTabSelected` in `MigrationPlanScreen.tsx` to `fontWeight: 800`. Leave `fonts.mono` `fontWeight: 600` untouched.

## 3. Tests and decision records

- [x] 3.1 Add `packages/web/test/design-tokens-and-font-weights.test.ts` verifying the five dormant stamp screens, `FieldForm.tsx`, all ten written-face styles, and `.impeccable/config.json`.
- [x] 3.2 Update `docs/decisions.md` to clear the three resolved items while retaining a separate bullet for the dormant hover-wash 4.16:1 contrast note. Record `align-design-tokens-and-font-weights` in `docs/decisions-archive.md`.

## 4. Verification

- [x] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` inside the devcontainer.
- [x] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`.
- [x] 4.3 Run `bun run e2e` inside the devcontainer over the fresh bundle.
- [x] 4.4 Run a headless Chromium visual check at 1280px and 420px in light and dark schemes on `/app/started`, `/admin/instances`, `/reporting`, and `/studio/.../migrate`. Clean up temporary scripts and screenshots.
- [x] 4.5 Run host gates (`whitespace.sh`, `prose.sh`, `machine-paths.sh`) over `origin/main..HEAD`.
- [x] 4.6 Record the plain-language checklist (`.claude/rules/plain-language.md`) note here.

Notes from 2026-12-31:

- 4.4: Headless Chromium checked `/app/started`, `/admin/instances`, `/reporting`, `/studio/.../migrate/1/2`, and a tabbed task form at 1280px and 420px in light and dark schemes. Dormant stamps computed `rgb(114, 110, 110)` in light and `rgb(155, 151, 151)` in dark. Reporting headers, picker labels, and the migration toggle selected tab computed weight `800`. Reporting row headers computed weight `400`. `tabIssueStamp` computed `rgb(174, 24, 0)` on `rgb(243, 242, 242)` in light and `rgb(255, 151, 131)` on `rgb(32, 30, 29)` in dark, with zero page errors.
- 4.6: Plain-language checklist (`.claude/rules/plain-language.md`): no UI copy or guide text changed. Only contributor notes in `docs/decisions.md` and `docs/decisions-archive.md` changed. They fail no question (question 10: nobody outside the author tested these internal notes).
