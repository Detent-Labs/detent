# Tasks

## 1. Component fixes

- [x] 1.1 Update `packages/web/src/areas/studio/panels/shared/RuleBuilder.tsx` so `conditionJoiner` reads `colors.textMuted` and `segmentedOptionPressed` reads `colors.accentOnMuted` for `color`, `borderColor`, and `boxShadow`.
- [x] 1.2 Unify zero-row and multi-row renders under one `<div ref={rootRef} className="rule-builder">` in `RuleBuilder.tsx`. Add `data-condition-remove=""`, store `focusAfterRemove`, and move focus with `removeFocusIndex`.
- [x] 1.3 Update the value-field `<select>` in `packages/web/src/areas/studio/panels/shared/RuleBuilder.tsx` to use `aria-label={t("condition.valueField.label")}` while keeping `<option value="">{t("ruleBuilder.selectValueField")}</option>`.
- [x] 1.4 Update `packages/web/src/areas/studio/panels/shared/FieldValidationEditor.tsx` so `key === "rule"` renders a `<div>` with a `<span>{key}</span>` caption above `<RuleInput />`, keeping `<label>` for `pattern` and numeric keys.

## 2. Tests and records

- [x] 2.1 Add unit tests under `packages/web/test/` for all four fixes. Cover the non-`<label>` wrapper, value-field name, remove-row focus wiring, and contrast tokens.
- [x] 2.2 Move `UNFINISHED-4`, `UNFINISHED-5`, `UNFINISHED-6`, and `UNFINISHED-7` from `docs/decisions.md` to `docs/decisions-archive.md`.

## 3. Verification

- [x] 3.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer and verify all exit 0.
- [x] 3.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`, verifying both exit 0.
- [x] 3.3 Run `bun run e2e` in the devcontainer over the built bundle and verify all tests pass.
- [x] 3.4 Verify the rule builder in headless Chromium at 1280px and 420px in light and dark schemes. Confirm contrast ratios >= 4.5:1, safe sentence clicks, and keyboard focus after row removal.
- [x] 3.5 Run host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD` and verify all exit 0.
- [x] 3.6 Answer the plain-language checklist (`.claude/rules/plain-language.md`) for changed reader-facing text and record the note here.

Notes from the run on 2026-12-31:

- 3.4: Headless Chromium checked 1280px and 420px in light and dark modes with zero page errors and zero overflow. Contrast measured 5.38:1 light and 4.87:1 dark for `"and"`, and 5.91:1 light and 6.71:1 dark for pressed `"a value"` and `"another field"`. Clicking the rule sentence added zero rows and kept focus on `<body>`. The field-comparison `<select>` reported `aria-label="field to compare with"` with empty option `"(select a field)"`. Removing rows via Enter moved focus to index 0 (3 to 2), index 0 (2 to 1), and `"+ Add row"` (1 to 0).
- 3.6: Plain-language checklist: no catalog strings changed. Reusing `condition.valueField.label` (`"field to compare with"`) passes UI copy questions 1, 2, 6, 8, and 9. The `docs/decisions-archive.md` intro passes questions 1 through 9; for question 10, nobody apart from the writer tried it because it is an archive note.
