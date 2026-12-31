# Design

## Context

`tokens.css` and `packages/form-ui/src/tokens.stylex.ts` already expose `colors.dormant`, `colors.refusal`, and `colors.surface`. Light and dark values live in `tokens.css`: `--dormant-500` resolves to `#726e6e` in light mode and `#9b9797` in dark mode. Five screens still inline the light hex and dark media query directly. `FieldForm.tsx` still reads `colors.refusal700` and `colors.paper50` for `tabIssueStamp`.

`DESIGN.md` and `.claude/rules/design-language.md` restrict the written face (`system-ui, sans-serif`) to two weights: `800` and `400`. Mono stamps, badges, and tabular counts keep `600`. Ten written-face style declarations in reporting and studio still set `500` or `600`.

## Goals / Non-Goals

**Goals:**

- Route all five dormant stamp declarations through `colors.dormant`.
- Remove the obsolete `#726e6e` ignore entry from `.impeccable/config.json`.
- Route `FieldForm.tsx`'s `tabIssueStamp` through `colors.refusal` and `colors.surface`.
- Replace all ten off-spec written-face font weights with `800` or `400`.
- Add a source-level regression test in `packages/web/test/` covering every site.

**Non-Goals:**

- Retuning `#726e6e` for the 4.16:1 hover-wash contrast note (separate design decision).
- Changing `fontWeight: 600` on `fonts.mono` stamps, badges, or counts.
- Touching any backend, API, database, or definition contract file.

## Decisions

### D1: Replace five dormant stamp color objects with `colors.dormant`

Each of the five screens currently sets `color: { default: "#726e6e", "@media (prefers-color-scheme: dark)": colors.neutral500 }`. `tokens.css` maps `--color-dormant` to `--dormant-500`, which equals `#726e6e` in light mode and `#9b9797` in dark mode. Replacing the object with `color: colors.dormant` preserves computed colors in both schemes while satisfying the Role Rule.

### D2: Switch `tabIssueStamp` to semantic roles

`FieldForm.tsx` sets `backgroundColor: colors.refusal700` and `color: colors.paper50` in `tabIssueStamp`. `tokens.css` aliases `--color-refusal` to `--refusal-700` and `--color-surface` to `--paper-50`. Switching to `colors.refusal` and `colors.surface` preserves computed colors in both schemes and removes direct primitive reads.

### D3: Align ten written-face weights to 800 and 400

Table column headers (`thCol` in `BottleneckScreen.tsx`, `CycleTimeScreen.tsx`, `SlaScreen.tsx`, and `ReportTable.tsx`) move from `600` to `800`. Picker labels (`pickerLabel` in `ProcessPickerScreen.tsx` and `ReportsListScreen.tsx`) move from `600` to `800`. The selected toggle tab (`surfaceToggleTabSelected` in `MigrationPlanScreen.tsx`) moves from `600` to `800`. Reporting data row headers (`thRow` in `BottleneckScreen.tsx`, `CycleTimeScreen.tsx`, and `SlaScreen.tsx`) move from `500` to `400`. Mono declarations in those same files keep `600`.

### D4: Keep the hover-wash contrast note open in `docs/decisions.md`

Moving the five call sites to `colors.dormant` fixes the literal-hex drift without altering `#726e6e`. The file `docs/decisions.md` keeps a short standalone bullet for the 4.16:1 hover-wash measurement. A future design change can retune `--dormant-500` deliberately.

## Risks / Trade-offs

- **Heavier visual contrast on reporting headers and picker labels.** Moving from `600` to `800` matches `DESIGN.md`'s two-weight rule (`400` and `800`). Browser checks at 1280px and 420px verify legibility in light and dark schemes.
- **Unintended change to mono weights.** Each target file contains `fontWeight: 600` on `fonts.mono` stamps or counts. The unit test inspects each targeted style block by name so mono weights stay untouched.

## Migration Plan

Styling-only frontend change with no schema, API, or `definitionHash` impact. Rollback restores the previous web bundle.

## Open Questions

None.
