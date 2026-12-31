# Proposal

## Why

Take a path guard with two rows:

```
data.amount > 1000.0 && data.region == "EU"
```

The author picks another field for the first row and has typed no value yet. The builder writes the second row alone, and the draft saves itself. The guard now admits every amount.

Removing the second row in that state deletes the whole guard, so the path always matches. The file `docs/decisions.md` records this gap as HOLD-1.

A replay with the real functions found a second cause. A stored `data.note != ""` reads as an unfinished row, because the builder cannot write an empty value. Work on any other row then drops that comparison. The rule builder on a field has both faults.

## What Changes

- An unfinished row keeps its last finished form in the written condition. The author's next finished value replaces that form. This holds at the top level, inside a group and in the rule builder.
- A row the author has never finished stays out of the written text, as today.
- Removing a row stays the one way to take its comparison out. The condition goes only when no row with a finished form remains.
- The sentence says when a row stands on its last finished form. It uses the words it already has, "Until you finish the row, the condition stays".
- An unfinished row that holds an earlier comparison says so in its flag ("Needs a value. Until then its earlier comparison counts.", or "Needs a field. Until then its earlier comparison counts." over a field picker or empty operand), in both builders.
- An action that writes nothing new leaves the stored text byte for byte. Today an unfinished row can rewrite the author's quotes.
- A stored comparison against an empty text, such as `data.note != ""`, reads as a hand-written rule. It then survives work on the rows beside it.
- A stored literal of the wrong type keeps its row and asks for a value, as today. A decimal on a whole-number field is one. The stored text now stays until the author types a value.

The layout and the definition contract stay as they are. A draft that already lost a comparison does not get it back.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-condition-builder`: what an unfinished row contributes to the written expression, and what the sentence says meanwhile. Also which stored comparisons read as a raw row. The sentence outside the builder names such a row too.
- `studio-field-validation-form`: the same rules for a field's `rule` rows.
- `studio-app`: what an unfinished row leaves alone in "Only ask this when".

## Impact

- `packages/web/src/areas/studio/panels/shared/`: `conditionLogic.ts`, `ruleLogic.ts`, `ConditionBuilder.tsx`, `ConditionInput.tsx`, `RuleBuilder.tsx` and `RuleInput.tsx`.
- `packages/web/src/i18n/catalogs/studio.ts`: the two held-row flag strings.
- `packages/web/test/`: `studio-commitDecision.test.ts`, `studio-conditionLogic.test.ts`, `studio-ruleLogic.test.ts` and `studio-conditionBuilder-groups.test.tsx`.
- `e2e/condition-rows.e2e.ts`: a new smoke flow over a real page.
- `docs/browser-checks.md`: the flow replaces the entry "An unfinished edit keeps the stored condition (E2-6)".
- `docs/decisions.md` and `docs/decisions-archive.md`: the HOLD-1 entry moves to the archive.
