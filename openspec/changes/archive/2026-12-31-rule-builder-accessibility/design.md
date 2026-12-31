# Design

## Context

`RuleBuilder.tsx` and `FieldValidationEditor.tsx` render a catalog field's `validation.rule` editor inside the Studio Fields tab. A prior review logged four accessibility defects in `docs/decisions.md` (`UNFINISHED-4` through `UNFINISHED-7`):

- `conditionJoiner` and `segmentedOptionPressed` read `colors.accent` on `colors.surfaceMuted`. Both measure 4.17:1 in light mode and 4.46:1 in dark mode, missing WCAG 1.4.3 (4.5:1).
- `FieldValidationEditor.tsx` wraps `<RuleInput>` inside `<label>`, matching the single-input rows beside it. Clicking the rule sentence activates the first focusable control inside the builder and folds the sentence into `"+ Add row"`'s accessible name.
- `RuleBuilder.tsx` returns two separate `<div className="rule-builder">` trees for zero rows and N rows, and `removeRow` moves no focus. Removing a row unmounts the pressed button and drops focus to `<body>`.
- The value-field `<select>` reuses `ruleBuilder.selectValueField` (`"(select a field)"`) as both its `aria-label` and its empty `<option>`.

No schema, backend, or definition contract change belongs here.

## Goals / Non-Goals

**Goals:**

- Raise `conditionJoiner` and `segmentedOptionPressed` contrast to at least 4.5:1 in light and dark schemes using semantic tokens.
- Keep `<RuleInput>` outside any `<label>` so clicks on prose make no change and button names stay accurate.
- Place keyboard focus on the next or previous remove button, or on `"+ Add row"` when removing the sole row.
- Give the value-field `<select>` a descriptive accessible name (`"field to compare with"`) while keeping every catalog key read in production source.

**Non-Goals:**

- Live-region announcements for sentences or flags (`UNFINISHED-8`).
- Done-mark changes for unfinished rows (`UNFINISHED-9`).
- Changes to `ConditionBuilder.tsx`, `ruleLogic.ts`, or `tokens.css`.
- New catalog strings or locale files.

## Shape Brief

Mode: Author, inside Detent's Field catalog validation section (`DESIGN.md` Inputs / Fields and Color).

- The `"and"` joiner reads `colors.textMuted` on `colors.surfaceMuted` (5.38:1 light, 4.87:1 dark). It marks a fixed word in the gutter, matching `ConditionBuilder`'s `conditionJoinerWord`.
- The pressed value-kind button reads `colors.accentOnMuted` for text, border, and its 2px bottom inset mark (5.91:1 light, 6.71:1 dark).
- The `rule` validation row uses a `<div>` with a `<span>` caption above `<RuleInput>`, matching `PathsPanel`'s guard container.
- Focus styling keeps the global 2px accent ring with 2px offset.

## Decisions

### D1: Use existing semantic roles for rule-row contrast (`UNFINISHED-4`)

`tokens.css` already defines `--color-text-muted` and `--color-accent-on-muted` specifically for the muted ledger ground. Reading `colors.textMuted` on `conditionJoiner` and `colors.accentOnMuted` on `segmentedOptionPressed` does not add a token and satisfies both color schemes.

### D2: Split `rule` out of `<label>` in `FieldValidationEditor` (`UNFINISHED-5`)

`FieldValidationEditor.tsx` branches before `<label>`. For `key === "rule"`, the component renders a `<div>` with a `<span>{key}</span>` caption above `<RuleInput />`. Every single-input validation key (`pattern`, `min`, `max`, `minLength`, `maxLength`) keeps its `<label>` wrapper.

### D3: Unify `RuleBuilder` root and reuse `removeFocusIndex` (`UNFINISHED-6`)

`RuleBuilder.tsx` keeps one `<div ref={rootRef} className="rule-builder">` wrapper across zero-row and multi-row renders. `removeRow(index)` records `index` in `focusAfterRemove` state before updating rows. A `useEffect` queries `button[data-condition-remove]` under `rootRef`, calls `removeFocusIndex(focusAfterRemove, removes.length)` from `ConditionBuilder.tsx`, and focuses the target remove button or `button.condition-add`.

### D4: Use `condition.valueField.label` on the value-field `<select>` (`UNFINISHED-7`)

The studio catalog already carries `"condition.valueField.label": "field to compare with"`. `ConditionBuilder.tsx` uses that key for its own field-comparison picker. Reusing it aligns both builders. Keeping `ruleBuilder.selectValueField` on `<option value="">` preserves its production reader for `i18n-catalog-readers.test.ts`.

## Risks / Trade-offs

- **Importing `removeFocusIndex` from `ConditionBuilder.tsx` adds a shared dependency.** → `ConditionBuilder.tsx` never imports `RuleBuilder.tsx`, so the graph stays acyclic.
- **Unifying the zero-row and multi-row JSX keeps `rootRef` mounted.** Rendered markup matches the prior states, adding only `data-condition-remove` on remove buttons.

## Migration Plan

Web-only UI fix with no database, API, or `definitionHash` impact. Rollback reverts the two component files.

## Open Questions

None.
