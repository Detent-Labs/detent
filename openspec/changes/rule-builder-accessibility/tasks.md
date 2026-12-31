# Tasks

## 1. Component fixes

- [ ] 1.1 Update `packages/web/src/areas/studio/panels/shared/RuleBuilder.tsx` so `conditionJoiner` reads `colors.textMuted` and `segmentedOptionPressed` reads `colors.accentOnMuted` for `color`, `borderColor`, and `boxShadow`.
- [ ] 1.2 Unify zero-row and multi-row renders under one `<div ref={rootRef} className="rule-builder">` in `RuleBuilder.tsx`. Add `data-condition-remove=""`, store `focusAfterRemove`, and move focus with `removeFocusIndex`.
- [ ] 1.3 Update the value-field `<select>` in `packages/web/src/areas/studio/panels/shared/RuleBuilder.tsx` to use `aria-label={t("condition.valueField.label")}` while keeping `<option value="">{t("ruleBuilder.selectValueField")}</option>`.
- [ ] 1.4 Update `packages/web/src/areas/studio/panels/shared/FieldValidationEditor.tsx` so `key === "rule"` renders a `<div>` with a `<span>{key}</span>` caption above `<RuleInput />`, keeping `<label>` for `pattern` and numeric keys.

## 2. Tests and records

- [ ] 2.1 Add unit tests under `packages/web/test/` for all four fixes. Cover the non-`<label>` wrapper, value-field name, remove-row focus wiring, and contrast tokens.
- [ ] 2.2 Move `UNFINISHED-4`, `UNFINISHED-5`, `UNFINISHED-6`, and `UNFINISHED-7` from `docs/decisions.md` to `docs/decisions-archive.md`.

## 3. Verification

- [ ] 3.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer and verify all exit 0.
- [ ] 3.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`, verifying both exit 0.
- [ ] 3.3 Run `bun run e2e` in the devcontainer over the built bundle and verify all tests pass.
- [ ] 3.4 Verify the rule builder in headless Chromium at 1280px and 420px in light and dark schemes. Confirm contrast ratios >= 4.5:1, safe sentence clicks, and keyboard focus after row removal.
- [ ] 3.5 Run host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD` and verify all exit 0.
- [ ] 3.6 Answer the plain-language checklist (`.claude/rules/plain-language.md`) for changed reader-facing text and record the note here.
