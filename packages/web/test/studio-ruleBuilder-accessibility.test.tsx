/**
 * `studio-field-validation-form` (`rule-builder-accessibility`, UNFINISHED-4..7):
 * - AA contrast tokens on `conditionJoiner` and `segmentedOptionPressed`
 * - non-`<label>` container for `rule` in `FieldValidationEditor`
 * - focus landing after row removal in `RuleBuilder`
 * - accessible name `"field to compare with"` on the value-field `<select>`
 */
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import type { Draft } from "../src/areas/studio/draft/types.js";
import type { DraftField } from "../src/areas/studio/draft/fields.js";
import type { ValidationResult } from "../src/areas/studio/draft/validation.js";
import { DraftContext, type DraftContextValue } from "../src/areas/studio/draft/store.js";
import { removeFocusIndex } from "../src/areas/studio/panels/shared/ConditionBuilder.js";
import { FieldValidationEditor } from "../src/areas/studio/panels/shared/FieldValidationEditor.js";
import { RuleBuilder } from "../src/areas/studio/panels/shared/RuleBuilder.js";
import type { RuleCondition, RuleOperand } from "../src/areas/studio/panels/shared/ruleLogic.js";

const validation: ValidationResult = {
  zodValid: true,
  issues: [],
  dimensions: {
    zod: "ran",
    duration: "ran",
    structural: "ran",
    actionType: "ran",
    assignmentType: "ran",
    dataSourceType: "ran",
    registryConfig: "not-run",
    cel: "ran",
  },
  subprocessStepStatus: {},
  chainingSiteStatus: {},
};

const amountField = { id: "field_amount", key: "amount", label: { en: "Amount" }, type: "number" } as unknown as DraftField;
const budgetField = { id: "field_budget", key: "budget", label: { en: "Budget" }, type: "number" } as unknown as DraftField;
const codeField = { id: "field_code", key: "code", label: { en: "Code" }, type: "string" } as unknown as DraftField;

const context: DraftContextValue = {
  draft: { baseLocale: "en", fields: [amountField, budgetField, codeField] } as unknown as Draft,
  mutate: () => {},
  replace: () => {},
  validation,
  loadedChildren: {},
  setChildForStep: () => {},
  registry: undefined,
  loadedChainingTargets: {},
  contentLocale: "en",
  setContentLocale: () => {},
  usedLocales: ["en"],
  loadGeneration: 0,
};

const OPERANDS: RuleOperand[] = [
  { path: "data.amount", label: "this answer", celType: "double" },
  { path: "data.budget", label: "Budget", celType: "double" },
];

const ruleBuilderSource = readFileSync(
  new URL("../src/areas/studio/panels/shared/RuleBuilder.tsx", import.meta.url),
  "utf-8",
);

describe("UNFINISHED-4: rule row contrast roles", () => {
  it("uses colors.textMuted on conditionJoiner and colors.accentOnMuted on segmentedOptionPressed", () => {
    const joinerBlock = ruleBuilderSource.match(/conditionJoiner:\s*\{[^}]+\}/)?.[0];
    expect(joinerBlock).toBeDefined();
    expect(joinerBlock).toContain("color: colors.textMuted");
    expect(joinerBlock).not.toContain("colors.accent");

    const pressedBlock = ruleBuilderSource.match(/segmentedOptionPressed:\s*\{[\s\S]*?\n  \},/)?.[0];
    expect(pressedBlock).toBeDefined();
    expect(pressedBlock).toContain("borderColor: colors.accentOnMuted");
    expect(pressedBlock).toContain("color: colors.accentOnMuted");
    expect(pressedBlock).toContain("boxShadow: `inset 0 -2px 0 ${colors.accentOnMuted}`");
    expect(pressedBlock).not.toContain("colors.accent,");
    expect(pressedBlock).not.toContain("${colors.accent}");
  });

  it("renders the joiner and pressed value-kind classes on multi-row rules", () => {
    const condition: RuleCondition = {
      rows: [
        { kind: "cmp", operand: "data.amount", op: ">", value: { kind: "literal", value: 10 } },
        { kind: "cmp", operand: "data.amount", op: "<=", value: { kind: "field", path: "data.budget" } },
      ],
    };
    const html = renderToStaticMarkup(<RuleBuilder condition={condition} operands={OPERANDS} onChange={() => {}} />);

    expect(html).toContain('<span class="conditionJoiner">and</span>');
    expect(html).toContain('class="segmentedOption segmentedOptionPressed" aria-pressed="true">a value</button>');
    expect(html).toContain(
      'class="segmentedOption segmentedOptionSecond segmentedOptionPressed" aria-pressed="true">another field</button>',
    );
  });
});

describe("UNFINISHED-5: non-label container around RuleInput", () => {
  const renderEditor = (field: DraftField) =>
    renderToStaticMarkup(
      <DraftContext.Provider value={context}>
        <FieldValidationEditor field={field} validation={undefined} onChange={() => {}} />
      </DraftContext.Provider>,
    );

  it("renders rule inside a div with a span caption, never inside a label", () => {
    const html = renderEditor(codeField);

    expect(html).toMatch(/<div class="fieldValidationRow"><div><span>rule<\/span><div class="conditionInput">/);
    // No `<label>` wraps the rule builder or its sentence.
    const labels = html.match(/<label\b[^>]*>[\s\S]*?<\/label>/g) ?? [];
    expect(labels.some((l) => l.includes("rule-builder") || l.includes("ruleSentence"))).toBe(false);
  });

  it("keeps label wrappers for pattern and numeric validation inputs", () => {
    const stringHtml = renderEditor(codeField);
    const stringLabels = stringHtml.match(/<label\b[^>]*>[\s\S]*?<\/label>/g) ?? [];
    expect(stringLabels.some((l) => l.startsWith("<label>minLength<input"))).toBe(true);
    expect(stringLabels.some((l) => l.startsWith("<label>maxLength<input"))).toBe(true);
    expect(stringLabels.some((l) => l.startsWith("<label>pattern<input"))).toBe(true);

    const numberHtml = renderEditor(amountField);
    const numberLabels = numberHtml.match(/<label\b[^>]*>[\s\S]*?<\/label>/g) ?? [];
    expect(numberLabels.some((l) => l.startsWith("<label>min<input"))).toBe(true);
    expect(numberLabels.some((l) => l.startsWith("<label>max<input"))).toBe(true);
  });
});

describe("UNFINISHED-6: focus management after row removal", () => {
  it("unifies the root container and wires removeFocusIndex on row removal", () => {
    expect(ruleBuilderSource).toContain('import { removeFocusIndex } from "./ConditionBuilder";');
    expect([...ruleBuilderSource.matchAll(/<div ref=\{rootRef\} className="rule-builder">/g)].length).toBe(1);
    expect(ruleBuilderSource).toMatch(
      /const removeRow = \(index: number\) => \{\n\s+setFocusAfterRemove\(index\);\n\s+setRows\(condition\.rows\.filter\(\(_, i\) => i !== index\)\);\n\s+\};/,
    );
    expect(ruleBuilderSource).toContain('root.querySelectorAll<HTMLElement>("button[data-condition-remove]")');
    expect(ruleBuilderSource).toContain('root.querySelector<HTMLElement>("button.condition-add")');
    expect(ruleBuilderSource).toContain("removeFocusIndex(focusAfterRemove, removes.length)");
  });

  it("marks every row remove button and keeps Add row under rule-builder with zero rows", () => {
    const two = renderToStaticMarkup(
      <RuleBuilder
        condition={{
          rows: [
            { kind: "cmp", operand: "data.amount", op: ">", value: { kind: "literal", value: 5 } },
            { kind: "cmp", operand: "data.amount", op: "<", value: { kind: "literal", value: 9 } },
          ],
        }}
        operands={OPERANDS}
        onChange={() => {}}
      />,
    );
    expect([...two.matchAll(/data-condition-remove=""/g)].length).toBe(2);
    expect(two).toContain("button");
    expect(two).toContain("condition-add");

    const zero = renderToStaticMarkup(<RuleBuilder condition={{ rows: [] }} operands={OPERANDS} onChange={() => {}} />);
    expect(zero).toContain('<div class="rule-builder">');
    expect(zero).toContain("condition-add");
    expect(zero).not.toContain("data-condition-remove");
  });

  it("computes next, previous, and Add row focus targets via removeFocusIndex", () => {
    expect(removeFocusIndex(0, 1)).toBe(0);
    expect(removeFocusIndex(1, 1)).toBe(0);
    expect(removeFocusIndex(0, 0)).toBeNull();
  });
});

describe("UNFINISHED-7: value-field picker accessible name", () => {
  it('uses "field to compare with" as aria-label while keeping "(select a field)" as empty option', () => {
    const html = renderToStaticMarkup(
      <RuleBuilder
        condition={{
          rows: [{ kind: "cmp", operand: "data.amount", op: "<=", value: { kind: "field", path: "" } }],
        }}
        operands={OPERANDS}
        onChange={() => {}}
      />,
    );

    const selects = html.match(/<select[^>]*>(?:(?!<\/select>).)*<\/select>/g) ?? [];
    const valueFieldSelect = selects.find((s) => s.includes('aria-label="field to compare with"'));
    expect(valueFieldSelect).toBeDefined();
    expect(valueFieldSelect).toContain('<option value="" selected="">(select a field)</option>');
    expect(valueFieldSelect).toContain('<option value="data.budget">Budget</option>');
    expect(html).not.toContain('aria-label="(select a field)"');
  });
});
