# Proposal

## Why

Four accessibility defects stand in the field validation rule builder (`UNFINISHED-4` to `UNFINISHED-7` in `docs/decisions.md`). The `"and"` joiner and pressed value-kind switch miss WCAG 1.4.3 (AA) contrast on the muted row ground. A `<label>` wraps the whole rule builder, so clicking the sentence triggers `"+ Add row"` and corrupts its accessible name. Removing a row drops focus to `<body>`, and the field-comparison picker repeats `"(select a field)"` as its accessible name.

## What Changes

- Update `RuleBuilder.tsx` contrast roles: read `colors.textMuted` on `conditionJoiner` and `colors.accentOnMuted` on `segmentedOptionPressed` (`UNFINISHED-4`).
- Update `FieldValidationEditor.tsx` so the `rule` key renders a `<div>` with a `<span>` caption above `RuleInput`, keeping `<label>` for `pattern` and numeric inputs (`UNFINISHED-5`).
- Unify `RuleBuilder.tsx` under one persistent `<div ref={rootRef} className="rule-builder">` and reuse `removeFocusIndex` from `ConditionBuilder.tsx` to move focus after row removal (`UNFINISHED-6`).
- Set `aria-label={t("condition.valueField.label")}` on the value-field `<select>` in `RuleBuilder.tsx` while keeping `ruleBuilder.selectValueField` on the empty `<option>` (`UNFINISHED-7`).
- Add unit tests under `packages/web/test/` covering all four fixes.
- Move `UNFINISHED-4` through `UNFINISHED-7` from `docs/decisions.md` to `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-field-validation-form`: enforce rule-row contrast roles and a non-label rule container. Restore remove-row focus and name the value-field picker.

## Impact

- `packages/web/src/areas/studio/panels/shared/RuleBuilder.tsx`
- `packages/web/src/areas/studio/panels/shared/FieldValidationEditor.tsx`
- `packages/web/test/studio-ruleInput.test.tsx` (or a dedicated `studio-ruleBuilder-accessibility.test.tsx`)
- `docs/decisions.md` and `docs/decisions-archive.md`
