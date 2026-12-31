import { describe, expect, it } from "bun:test";
import {
  commitDecision,
  fromCel,
  keepLast,
  isComplete,
  newLeaf,
  tally,
  withoutRow,
  type Condition,
  type Leaf,
  type Literal,
  type Operand,
  type Tally,
} from "../src/areas/studio/panels/shared/conditionLogic.js";

const AMOUNT: Operand = { path: "data.amount", label: "Amount", celType: "double", declaredType: "number" };
const COUNT: Operand = { path: "data.count", label: "Count", celType: "int", declaredType: "number", format: "integer" };
const STATUS: Operand = { path: "data.status", label: "Status", celType: "string" };
const operands = [STATUS, AMOUNT, COUNT];
const byPath = new Map(operands.map((o) => [o.path, o]));

const side = (written: string | undefined, rows: number, unfinished = 0): Tally => ({ written, rows, unfinished });

const OVER = "data.amount > 1000.0";
const BOTH = 'data.amount > 1000.0 && data.region == "EU"';

/**
 * The write rule both condition inputs share. An unfinished row never reaches
 * the draft. Only the removal of a row can remove a stored source.
 */
describe("commitDecision", () => {
  const cases: {
    name: string;
    before: Tally;
    after: Tally;
    stored: string | undefined;
    expected: "write" | "clear" | "hold";
  }[] = [
    {
      name: "an unfinished edit of the only row holds, and the stored source stands",
      before: side(OVER, 1),
      after: side(undefined, 1, 1),
      stored: OVER,
      expected: "hold",
    },
    {
      name: "an added row without a value holds when nothing is stored",
      before: side(undefined, 0),
      after: side(undefined, 1, 1),
      stored: undefined,
      expected: "hold",
    },
    {
      name: "an added row without a value holds when a source is stored",
      before: side(OVER, 1),
      after: side(OVER, 2, 1),
      stored: OVER,
      expected: "hold",
    },
    {
      name: "removing the last row clears a stored source",
      before: side(OVER, 1),
      after: side(undefined, 0),
      stored: OVER,
      expected: "clear",
    },
    {
      name: "removing a row from an empty site holds",
      before: side(undefined, 1, 1),
      after: side(undefined, 0),
      stored: undefined,
      expected: "hold",
    },
    {
      name: "removing a row that leaves only incomplete rows clears a stored source",
      before: side(OVER, 2, 1),
      after: side(undefined, 1, 1),
      stored: OVER,
      expected: "clear",
    },
    {
      name: "a complete row writes",
      before: side(undefined, 1, 1),
      after: side(OVER, 1),
      stored: undefined,
      expected: "write",
    },
    {
      name: "a complete row writes over a stored source",
      before: side(OVER, 1),
      after: side("data.amount > 2000.0", 1),
      stored: OVER,
      expected: "write",
    },
    {
      name: "removing a row writes when another complete row remains",
      before: side(BOTH, 2),
      after: side(OVER, 1),
      stored: BOTH,
      expected: "write",
    },
    {
      name: "the text the rows wrote before holds over a stored source",
      before: side('data.status == "failed"', 1),
      after: side('data.status == "failed"', 1, 1),
      stored: "data.status == 'failed'",
      expected: "hold",
    },
    {
      name: "removing an unfinished row that leaves the text alone holds",
      before: side(OVER, 2, 1),
      after: side(OVER, 1),
      stored: OVER,
      expected: "hold",
    },
    {
      name: "finishing a row writes the text the rows wrote before",
      before: side("data.count == 5", 1, 1),
      after: side("data.count == 5", 1),
      stored: "data.count == 5.0",
      expected: "write",
    },
    {
      name: "the text the rows wrote before writes when nothing is stored",
      before: side(OVER, 1),
      after: side(OVER, 2, 1),
      stored: undefined,
      expected: "write",
    },
    {
      name: "removing the last row clears a blank stored source, with no text before or after",
      before: side(undefined, 1, 1),
      after: side(undefined, 0),
      stored: "  ",
      expected: "clear",
    },
  ];

  for (const c of cases) {
    it(c.name, () => {
      expect(commitDecision(c.before, c.after, c.stored)).toBe(c.expected);
    });
  }
});

describe("commitDecision over a group", () => {
  const leaf = (value: number | undefined): Leaf => ({ kind: "cmp", operand: "data.amount", op: ">", value: { kind: "literal", value } });
  const grouped = (value: number | undefined): Condition => ({ joiner: "&&", rows: [{ kind: "group", joiner: "||", rows: [leaf(value)] }] });
  const none: Condition = { joiner: "&&", rows: [] };

  it("tallies a group as a row, and only its own rows as unfinished", () => {
    expect(tally(grouped(undefined), operands)).toEqual(side(undefined, 2, 1));
    expect(tally(null, operands)).toEqual(side(undefined, 0));
  });

  // Removing a group's last row removes the group: the removal counts both.
  it("clears the stored source when the last row inside a group goes", () => {
    expect(commitDecision(tally(grouped(1000), operands), tally(none, operands), OVER)).toBe("clear");
  });

  it("holds the stored source while a new group has no finished row", () => {
    const read = fromCel(OVER, operands)!;
    const added: Condition = { ...read, rows: [...read.rows, ...grouped(undefined).rows] };
    expect(commitDecision(tally(read, operands), tally(added, operands), OVER)).toBe("hold");
  });
});

// From the stored source to the decision, over the rows the builder holds.
describe("commitDecision from a stored source", () => {
  const decide = (before: Condition, after: Condition, stored: string) =>
    commitDecision(tally(before, operands), tally(after, operands), stored);
  const give = (leaf: Leaf, value: Literal): Leaf => {
    if (leaf.kind !== "cmp") throw new Error("not a comparison row");
    return keepLast<Leaf>(leaf, { ...leaf, value: { kind: "literal", value } }, (l) => isComplete(l, byPath));
  };

  it("writes the repaired literal when the author gives the same value again", () => {
    const stored = "data.count == 5.0";
    const read = fromCel(stored, operands)!;
    const emptied: Condition = { ...read, rows: [give(read.rows[0] as Leaf, undefined)] };
    expect(decide(read, emptied, stored)).toBe("hold");

    const again: Condition = { ...read, rows: [give(emptied.rows[0] as Leaf, "5")] };
    expect(decide(emptied, again, stored)).toBe("write");
    expect(tally(again, operands).written).toBe("data.count == 5");
  });

  it("repairs a literal inside a group too", () => {
    const stored = "data.amount > 1.0 && (data.count == 5.0 || data.amount < 0.0)";
    const read = fromCel(stored, operands)!;
    const inGroup = (condition: Condition, value: Literal): Condition => {
      const group = condition.rows[1]!;
      if (group.kind !== "group") throw new Error("not a group");
      return { ...condition, rows: [condition.rows[0]!, { ...group, rows: [give(group.rows[0]!, value), group.rows[1]!] }] };
    };
    const emptied = inGroup(read, undefined);
    expect(decide(read, emptied, stored)).toBe("hold");

    const again = inGroup(emptied, "5");
    expect(decide(emptied, again, stored)).toBe("write");
    expect(tally(again, operands).written).toBe("data.amount > 1.0 && (data.count == 5 || data.amount < 0.0)");
  });

  it("holds while the author adds a row and removes it without a value", () => {
    const stored = "data.status == 'failed'";
    const read = fromCel(stored, operands)!;
    const added: Condition = { ...read, rows: [...read.rows, newLeaf(operands)] };
    expect(decide(read, added, stored)).toBe("hold");
    expect(decide(added, withoutRow(added, { row: 1 }), stored)).toBe("hold");
  });
});
