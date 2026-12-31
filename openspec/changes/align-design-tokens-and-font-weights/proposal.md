# Proposal

## Why

Three design-system drift items sit open in `docs/decisions.md`. Five screens hardcode `#726e6e` instead of reading `colors.dormant`. `FieldForm`'s tab issue stamp reads `colors.refusal700` and `colors.paper50` directly instead of semantic roles. Ten written-face styles set font weight `500` or `600`, which violates the written-face two-weight rule (`400` and `800`).

## What Changes

- Replace literal `#726e6e` and its dark media query with `colors.dormant` on five screens: `StartedScreen.tsx`, `InvolvedScreen.tsx`, `OutboxScreen.tsx`, `InstancesScreen.tsx`, and `InstanceScreen.tsx`.
- Remove the `#726e6e` `design-system-color` ignore entry from `.impeccable/config.json`.
- Update `tabIssueStamp` in `packages/form-ui/src/FieldForm.tsx` to read `colors.refusal` and `colors.surface`.
- Align ten off-spec written-face font weights across reporting screens and `MigrationPlanScreen.tsx` to `800` or `400`, leaving `fonts.mono` weight `600` untouched.
- Add a unit test under `packages/web/test/` pinning all three alignments and `.impeccable/config.json`.
- Update `docs/decisions.md` to clear the three resolved items while retaining the separate dormant hover-wash 4.16:1 contrast note. Record `align-design-tokens-and-font-weights` in `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-styling`: pin dormant stamps to `colors.dormant` and written-face styles to weights `400` and `800`.
- `form-ui`: pin `FieldForm`'s `tabIssueStamp` to `colors.refusal` and `colors.surface`.

## Impact

- `packages/web/src/areas/app/screens/StartedScreen.tsx`
- `packages/web/src/areas/app/screens/InvolvedScreen.tsx`
- `packages/web/src/areas/admin/screens/OutboxScreen.tsx`
- `packages/web/src/areas/admin/screens/InstancesScreen.tsx`
- `packages/web/src/areas/admin/screens/InstanceScreen.tsx`
- `packages/form-ui/src/FieldForm.tsx`
- `packages/web/src/areas/reporting/screens/BottleneckScreen.tsx`
- `packages/web/src/areas/reporting/screens/CycleTimeScreen.tsx`
- `packages/web/src/areas/reporting/screens/SlaScreen.tsx`
- `packages/web/src/areas/reporting/screens/ReportTable.tsx`
- `packages/web/src/areas/reporting/screens/ProcessPickerScreen.tsx`
- `packages/web/src/areas/reporting/screens/ReportsListScreen.tsx`
- `packages/web/src/areas/studio/screens/MigrationPlanScreen.tsx`
- `.impeccable/config.json`
- `packages/web/test/design-tokens-and-font-weights.test.ts`
- `docs/decisions.md` and `docs/decisions-archive.md`
