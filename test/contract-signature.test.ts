import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { canonicalize } from "../src/schema/canonical-json.js";
import { contractSignature } from "../src/schema/hash.js";
import type { ProcessBody } from "../src/schema/definition.js";

type F = Record<string, unknown>;

const opts = (...values: string[]) => values.map((value) => ({ value, label: { en: value } }));

const status = (over: F = {}): F => ({
  id: "field_status",
  key: "status",
  label: { en: "Status" },
  type: "string",
  options: opts("open", "closed"),
  ...over,
});
const amount = (over: F = {}): F => ({ id: "field_amount", key: "amount", label: { en: "Amount" }, type: "number", ...over });

function body(over: { fields?: F[]; contract?: F | null } = {}): Pick<ProcessBody, "contract" | "fields"> {
  const contract = over.contract === null ? undefined : { inputFields: ["field_amount"], outputFields: ["field_status"], outcomes: ["approved", "rejected"], ...over.contract };
  return { fields: over.fields ?? [amount(), status()], contract } as never;
}

const sig = (b: Pick<ProcessBody, "contract" | "fields">) => contractSignature(b);

test("a renamed output key gives a new signature", () => {
  expect(sig(body({ fields: [amount(), status({ key: "state" })] }))).not.toBe(sig(body()));
});

test("a renamed choice value gives a new signature", () => {
  expect(sig(body({ fields: [amount(), status({ options: opts("pending", "closed") })] }))).not.toBe(sig(body()));
});

test("a new format gives a new signature", () => {
  expect(sig(body({ fields: [amount({ format: "integer" }), status()] }))).not.toBe(sig(body()));
});

test("a new outcome gives a new signature", () => {
  expect(sig(body({ contract: { outcomes: ["approved", "rejected", "cancelled"] } }))).not.toBe(sig(body()));
});

test("a body with no contract has no signature", () => {
  expect(sig(body({ contract: null }))).toBeUndefined();
});

test("a relabel keeps the signature", () => {
  const relabeled = status({ label: { en: "State" }, description: { en: "Where it stands" }, options: [{ value: "open", label: { en: "Offen" } }, { value: "closed", label: { en: "Zu" } }] });
  expect(sig(body({ fields: [amount(), relabeled] }))).toBe(sig(body()));
});

test("a control switch keeps the signature", () => {
  expect(sig(body({ fields: [amount(), status({ control: "radio" })] }))).toBe(sig(body({ fields: [amount(), status()] })));
});

test("a reorder keeps the signature", () => {
  const reordered = body({
    fields: [amount(), status({ options: opts("closed", "open") })],
    contract: { outcomes: ["rejected", "approved"] },
  });
  expect(sig(reordered)).toBe(sig(body()));
  const twoOut = (outs: string[]) => body({ fields: [amount(), status()], contract: { outputFields: outs } });
  expect(sig(twoOut(["field_status", "field_amount"]))).toBe(sig(twoOut(["field_amount", "field_status"])));
});

test("an absent list equals an empty one", () => {
  const omitted = { fields: [status()], contract: { outputFields: ["field_status"], outcomes: ["ok"] } } as never;
  const empty = { fields: [status()], contract: { inputFields: [], outputFields: ["field_status"], outcomes: ["ok"] } } as never;
  expect(sig(omitted)).toBe(sig(empty));
});

test("a plugin config change keeps the signature", () => {
  const plugin = (config: F, type = "vendor.geo") => status({ type: { type, config }, options: undefined });
  expect(sig(body({ fields: [amount(), plugin({ a: 1 })] }))).toBe(sig(body({ fields: [amount(), plugin({ a: 2 })] })));
});

test("a plugin type change gives a new signature", () => {
  const plugin = (type: string) => status({ type: { type, config: {} }, options: undefined });
  expect(sig(body({ fields: [amount(), plugin("vendor.geo")] }))).not.toBe(sig(body({ fields: [amount(), plugin("vendor.map")] })));
});

test("a plugin named string differs from the base type string", () => {
  const plain = status({ options: undefined });
  const plug = status({ type: { type: "string", config: {} }, options: undefined });
  expect(sig(body({ fields: [amount(), plain] }))).not.toBe(sig(body({ fields: [amount(), plug] })));
});

test("a move into a group keeps the signature", () => {
  const group = { id: "field_grp", key: "grp", label: { en: "G" }, type: "group", fields: [status()] };
  expect(sig(body({ fields: [amount(), group] }))).toBe(sig(body()));
});

test("a data source swap keeps the signature", () => {
  const bound = (ds: string) => status({ options: undefined, dataSource: ds });
  expect(sig(body({ fields: [amount(), bound("ds_a")] }))).toBe(sig(body({ fields: [amount(), bound("ds_b")] })));
});

test("a child added to a contracted group keeps the signature", () => {
  const group = (children: F[]) => ({ id: "field_grp", key: "grp", label: { en: "G" }, type: "group", fields: children });
  const contract = { outputFields: ["field_grp"] };
  const one = body({ fields: [amount(), group([status()])], contract });
  const two = body({ fields: [amount(), group([status(), { id: "field_extra", key: "extra", label: { en: "E" }, type: "string" }])], contract });
  expect(sig(two)).toBe(sig(one));
});

test("an empty choice list equals none", () => {
  expect(sig(body({ fields: [amount(), status({ options: [] })] }))).toBe(sig(body({ fields: [amount(), status({ options: undefined })] })));
});

test("an unresolved id signs its id alone", () => {
  const withMissing = body({ contract: { outputFields: ["field_status", "field_gone"] } });
  expect(sig(withMissing)).toBeString();
  expect(sig(withMissing)).not.toBe(sig(body()));
  const other = body({ contract: { outputFields: ["field_status", "field_gone_too"] } });
  expect(sig(other)).not.toBe(sig(withMissing));
});

test("the signature is the digest of D1's canonical object, sorted and deduplicated", () => {
  const fields = [
    amount({ format: "integer" }),
    status({ options: opts("open", "closed", "open") }),
    { id: "field_a_in", key: "ref", label: { en: "Ref" }, type: { type: "vendor.geo", config: { x: 1 } } },
  ];
  const b = body({
    fields,
    contract: {
      inputFields: ["field_amount", "field_a_in", "field_amount"],
      outputFields: ["field_status", "field_gone", "field_status"],
      outcomes: ["rejected", "approved", "rejected"],
    },
  });
  const expected = {
    inputFields: [
      { id: "field_a_in", key: "ref", type: { plugin: "vendor.geo" } },
      { id: "field_amount", key: "amount", type: "number", format: "integer" },
    ],
    outputFields: [{ id: "field_gone" }, { id: "field_status", key: "status", type: "string", choices: ["closed", "open"] }],
    outcomes: ["approved", "rejected"],
  };
  expect(sig(b)).toBe(createHash("sha256").update(canonicalize(expected)).digest("hex"));
  // Literal digest of the object above under the canonical JSON encoding. A drift in
  // `canonicalize` or in the signed shape changes every stored contractRef, and turns this red.
  expect(sig(b)).toBe("62fe72536b2265a375e6e01994824fe549a2dac880a77d0d13e7a33152b02365");
});

test("a changed field id gives a new signature", () => {
  expect(sig(body({ fields: [amount(), status({ id: "field_state" })], contract: { outputFields: ["field_state"] } }))).not.toBe(sig(body()));
});
