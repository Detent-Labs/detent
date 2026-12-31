# Design

## Context

See `proposal.md` for the reason. This part names the code that decides today.

Both builders hold their rows as local state. The draft holds CEL text alone. On each action `ConditionInput.commit` and `RuleInput.commit` do three things:

1. They store the new rows.
2. They write the rows with `toCel` or `toRuleCel`, which skip each unfinished row.
3. They ask `commitDecision` whether to write, clear or hold.

A hold happens only when no row at all is complete. With one complete row left, the text without the others goes to the draft. The draft then saves itself.

A replay over the real functions gave these results on 2026-12-28. The stored guard is `data.amount > 1000.0 && data.region == "EU"`, unless the row names another.

| Action | Written today | Expected |
|---|---|---|
| Pick another field for the first row | `data.region == "EU"` | no write |
| Then remove the second row | nothing, the guard goes away | `data.amount > 1000.0` |
| Give the amount another value in `data.note != "" && data.amount > 5.0` | the amount alone | both comparisons |
| Empty one value inside a group | the group without that row | no write |

The rule builder gives the same results.

Two live rules limit the design, and both stay. An unfinished state never reaches the draft. A removal is the only row action that deletes a condition.

## Goals / Non-Goals

**Goals:**

- An unfinished row never takes a stored comparison out of the condition.
- Work on one row counts at once, whatever state the other rows are in.
- Both builders follow one rule through shared helpers.

**Non-Goals:**

- Fewer writes per keystroke. Backspace takes the value `1000` through `100`, `10` and `1`. The last finished form is then `1`. `docs/decisions.md` records that each keystroke commits. The sentence shows the value that stands.
- A comparison row for "is empty". Such a comparison reads as a hand-written rule here.
- Literals of the wrong type that the builder can convert, such as `data.note == 5`. They read as finished rows today and still do.
- Unfinished rows that survive a reload. They stay local state.
- A publish check on unfinished rows. The condition that publishes is the one the sentence prints.
- One component for both builders.

## Decisions

### D1: Each row keeps its last finished form

A row gets an optional `last`, which holds a complete comparison or raw text. A pure helper `keepLast(prev, next, complete)` runs where a row changes:

| Previous row | New row | `last` on the new row |
|---|---|---|
| any | complete | none |
| complete | incomplete | the previous row |
| incomplete | incomplete | the previous row's `last` |

A second helper returns the form a row stands on. That is the row itself when complete, else its `last`, else none. The writers `toCel` and `toRuleCel` read that form, and so do the sentences. The test `isComplete` stays as it is. The dashed border and the flag therefore still mark the row. A third helper, `incompleteFlag` in `conditionLogic.ts`, chooses the row's flag for both builders: a held row prints `condition.incompleteHeld` or `condition.incompleteFieldHeld`, and a row never finished keeps `condition.incomplete` or `condition.incompleteField`. An empty operand or field picker asks for a field in both builders.

This change had three options:

| Option | For | Against |
|---|---|---|
| A: hold the whole condition while any row is incomplete | Little code. The HOLD-1 entry suggests it | The draft does not save work on the other rows. An author who leaves loses it without a word |
| **B: keep each row's last finished form** | Each complete row counts at once | One more row key and two helpers |
| C: write as today and stop the publish | Smallest change | The draft already lost the comparison. A reload shows the shorter condition |

Option B is the choice. The author meets the same controls as today, with no new dialog or button. Option A also makes a removal do nothing while another row is incomplete. That contradicts the live rule for removals.

### D2: The helpers live in `conditionLogic.ts` and take the completeness test

The two builders judge completeness with different functions, `isComplete` and `isRuleRowComplete`. The helpers take that function as an argument, so `ruleLogic.ts` imports them without a copy.

Three call sites run `keepLast`:

- `updateRow` in `ConditionBuilder`
- the inner-row `onChange` in `GroupRow`
- `updateRow` in `RuleBuilder`

`keepLast` runs on leaves only. `updateRow` stores a group as it comes, because `GroupRow` already ran the helper on the inner row. A group contributes when one of its leaves has a standing form.

A removal drops the row together with its `last`, so it does not need an extra step.

### D3: The write decision compares old and new text

`commitDecision` gets the text the rows wrote before the action. When the rows write the same text as before and the draft holds a source, the answer is `hold`. The stored text then stays character for character. Two missing texts do not count as the same text.

Take an incomplete row beside `data.status == 'failed'`. Without this rule, the builder would write the same condition in its own quotes. The spec allows that rewrite when a row gets a new value or when the author finishes one.

One action writes despite an equal text: the one that finishes a row. The reader `readLeaf` turns some wrong-type literals into the right type, as it does today. Take `data.count == 5.0` after a change from number to whole number. It reads as the finished row "5". Both texts of the comparison then show the corrected literal, and the draft still holds the wrong one. An author who empties the value and gives `5` again expects the repair.

The new form is `commitDecision(before, after, stored)`, with one tally for each side of the action. A tally holds the written text, the row count and the count of unfinished rows. An action finishes a row when the row count stays and the unfinished count drops. Both inputs build their tallies from their own model.

`clear` stays tied to a removal. It now needs that no row with a finished form remains.

### D4: The sentence reads the standing rows

While any row stands on `last`, the sentence prints the standing clauses behind the existing string `condition.sentence.held`. That string covers one row and several. A row never finished stays silent, as today.

Both sentence functions parse the stored source again today, to find the words to hold. The rows now carry those words, so that branch goes. Both functions keep their three parameters. The stored source still decides whether an empty site says that it always matches.

### D5: A stored comparison the builder cannot write keeps its text

Two kinds of stored comparison read as an incomplete row today. Each gets its own answer:

| Stored comparison | Publish check | Reads as |
|---|---|---|
| An operand that is no number and no yes/no against an empty text, `data.note != ""` | accepts it | a raw row |
| A literal of the wrong type, `data.count == 1.5` on a whole number | rejects it | the row, with the raw text as its `last` |

A row with a dashed border asks the author to act. That is right for the second kind, which often follows a kind change. The author repairs it in place. It is wrong for the first kind, which is a valid condition.

One case of the second kind passes the check: an ordering between a whole number and a decimal, such as `data.count > 1.5`. The builder has no form for it, so the row stays dashed, as it does today. The stored text now stays too. `docs/decisions.md` keeps the question of a better reading.

One rule for both was the alternative. Raw rows for both would take the controls away after a kind change. Comparison rows for both would flag a valid condition as unfinished.

The sentences outside the builder gain from this too. Today the Map reads `data.note != "" && data.amount > 5.0` as "Only if Amount is greater than 5" and hides the first half. It then reads "a hand-written rule and Amount is greater than 5".

The builder can convert some literals, such as the one in `data.amount > "5"`. That comparison still reads as a complete row.

### D6: The proof is a unit test per rule and one smoke flow

The rules are pure functions, so `bun:test` covers them. The call sites in `GroupRow` and `RuleBuilder` get a unit test too, since neither holds a hook. The other three components hold hooks, and no harness here can press a control in them. A unit test therefore misses a fault in their wiring.

The HOLD-1 entry records the fault, at `docs/decisions.md` line 1349 in commit `0d41d07b`. That meets the condition of `development-toolchain` for a smoke flow. The flow replaces the E2-6 checklist entry, whose steps it covers. Two other checklist entries keep the look of the dashed row.

The layout stays, so this change skips the `/impeccable shape` pass. The critique and the audit run in the verification group.

## Risks / Trade-offs

- **The controls and the condition differ for a while.** → The border, the flag and the sentence say so. The row shows the new field while the guard still tests the old one. The single-row case already works this way.
- **An author may publish with an incomplete row.** → The sentence prints the condition that publishes. Today that condition is shorter, and the screen never names the comparison it lost.
- **An emptied raw rule row keeps its last text.** → The author removes the row to take it out. Backspace can leave a fragment as that text. The live check names a fragment that does not type-check.
- **A comparison against an empty text shows as "A hand-written rule".** → The Developer view still holds its text. Today the row asks for a value although the condition is valid. The rule builder shows such a row as a CEL input, as it does for every raw row.
- **A forgotten call site brings the fault back.** → The smoke flow drives both builders over a real page.

## Migration Plan

No stored data changes shape, and `definitionHash` stays the same. A deploy replaces the web build. A rollback restores the old build, and every draft stays readable.

A draft that lost a comparison before this change stays as it is. The studio cannot tell such a guard from an intended one.

## Open Questions

None.
