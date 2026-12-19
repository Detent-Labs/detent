/**
 * Cross-process publish validation: a subprocess step must reference a
 * resolvable, contracted child and map only into that child's declared inputs.
 * DB-backed; skips when DATABASE_URL is unset. The reference-resolvability cases
 * enforce child-first publish ordering.
 */
import { test, expect, beforeAll, beforeEach } from "bun:test";
import { readFileSync } from "node:fs";
import { sql, initSchema } from "../src/engine/store.js";
import { publishBody, CrossProcessValidationError, CelValidationError } from "../src/engine/definitions.js";
import { createRegistry, createDataSourceRegistry, PROCESS_START_ACTION_TYPE } from "../src/engine/registry.js";
import { createDefaultRegistry } from "../src/engine/host.js";
import { compileProcessBody } from "../src/schema/compile.js";
import { contractSignature } from "../src/schema/hash.js";
import type { ProcessBody, ProcessId } from "../src/schema/definition.js";

const DB = !!process.env.DATABASE_URL;
// Most fixture bodies in this file declare no actions, so an empty registry is
// sufficient for every publishBody call except the process.start loop test
// below, which builds its own full registry.
const reg = createRegistry();
const dataSourceReg = createDataSourceRegistry();
const CHILD = "proc_cpv_child" as ProcessId;
const PARENT = "proc_cpv_parent" as ProcessId;
const PARENT2 = "proc_cpv_parent2" as ProcessId;
const cel = (src: string) => ({ lang: "cel", src });

// Contracted child: one input field, single manual step to a terminal outcome.
const childBody = (): ProcessBody =>
  ({
    key: "child", label: { en: "Child" }, baseLocale: "en",
    contract: { inputFields: ["field_c_amount"], outputFields: ["field_c_amount"], outcomes: ["approved"] },
    fields: [{ id: "field_c_amount", key: "amount", label: { en: "Amount" }, type: "number" }],
    workflow: {
      initialStep: "step_c",
      steps: [
        { id: "step_c", key: "c", label: { en: "C" }, type: "task", paths: [{ id: "path_c", key: "c", label: "C", to: "step_done", trigger: "manual" }] },
        { id: "step_done", key: "done", label: { en: "Done" }, type: "task", terminal: true, outcome: "approved" },
      ],
    },
  }) as unknown as ProcessBody;

// Same contracted child, plus a field its contract does NOT declare as output —
// used to prove an outputMapping/guard reaching past contract.outputFields is
// rejected at publish, not silently accepted as `child.data: dyn` would allow.
const childBodyWithInternalField = (): ProcessBody =>
  ({
    key: "child", label: { en: "Child" }, baseLocale: "en",
    contract: { inputFields: ["field_c_amount"], outputFields: ["field_c_amount"], outcomes: ["approved"] },
    fields: [
      { id: "field_c_amount", key: "amount", label: { en: "Amount" }, type: "number" },
      { id: "field_c_internal", key: "internal", label: { en: "Internal" }, type: "string" },
    ],
    workflow: {
      initialStep: "step_c",
      steps: [
        { id: "step_c", key: "c", label: { en: "C" }, type: "task", paths: [{ id: "path_c", key: "c", label: "C", to: "step_done", trigger: "manual" }] },
        { id: "step_done", key: "done", label: { en: "Done" }, type: "task", terminal: true, outcome: "approved" },
      ],
    },
  }) as unknown as ProcessBody;

// Same shape without a contract — publishable on its own, but not subprocess-callable.
const noContractChildBody = (): ProcessBody =>
  ({
    key: "nc", label: { en: "NC" }, baseLocale: "en",
    fields: [{ id: "field_c_amount", key: "amount", label: { en: "Amount" }, type: "number" }],
    workflow: {
      initialStep: "step_c",
      steps: [
        { id: "step_c", key: "c", label: { en: "C" }, type: "task", paths: [{ id: "path_c", key: "c", label: "C", to: "step_done", trigger: "manual" }] },
        { id: "step_done", key: "done", label: { en: "Done" }, type: "task", terminal: true },
      ],
    },
  }) as unknown as ProcessBody;

// Parent: entry (auto) -> subprocess wait-state guarding on child.outcome -> terminal.
// `sub` is the subprocess spec (binding + inputMapping) under test.
const parentBody = (parentKey: string, sub: Record<string, unknown>): ProcessBody =>
  ({
    key: parentKey, label: { en: parentKey }, baseLocale: "en",
    fields: [{ id: "field_p_amount", key: "amount", label: { en: "Amount" }, type: "number" }],
    workflow: {
      initialStep: "step_p_entry",
      steps: [
        { id: "step_p_entry", key: "p_entry", label: { en: "Entry" }, type: "task", paths: [{ id: "path_p_sub", key: "p_sub", label: "P Sub", to: "step_p_sub", trigger: "automatic" }] },
        { id: "step_p_sub", key: "p_sub", label: { en: "Sub" }, type: "subprocess",
          subprocess: sub,
          paths: [{ id: "path_p_done", key: "p_done", label: "P Done", to: "step_p_done", trigger: "automatic", priority: 1, guard: cel('child.outcome == "approved"') }] },
        { id: "step_p_done", key: "p_done", label: { en: "Done" }, type: "task", terminal: true },
      ],
    },
  }) as unknown as ProcessBody;

const pinned = (childVersion: number, mapKey: string) => ({
  processId: CHILD, versionBinding: "pinned", pinnedVersion: childVersion,
  inputMapping: { [mapKey]: cel("data.amount") }, outputMapping: {},
});
const latest = (contractRef: string, mapKey: string) => ({
  processId: CHILD, versionBinding: "latest-at-spawn", contractRef,
  inputMapping: { [mapKey]: cel("data.amount") }, outputMapping: {},
});

const parentCount = async (pid: ProcessId) =>
  ((await sql`SELECT count(*)::int AS n FROM definitions WHERE process_id = ${pid}`) as { n: number }[])[0].n;

// A try/catch assertion, not `expect(...).rejects`: the async matcher wedges the
// Bun.sql pool under bun:test on this host, so await-then-assert is used instead.
async function expectCrossProcessReject(p: Promise<unknown>): Promise<void> {
  let err: unknown;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(CrossProcessValidationError);
}

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (DB) await sql`TRUNCATE definitions`;
});

// --- inputMapping ⊆ child inputFields -----------------------------------------

test.skipIf(!DB)("an inputMapping target outside the child's inputFields is rejected; no version persisted", async () => {
  const c = await publishBody(CHILD, childBody(), reg, dataSourceReg);
  await expectCrossProcessReject(publishBody(PARENT, parentBody("parent", pinned(c.version, "field_c_bogus")), reg, dataSourceReg));
  expect(await parentCount(PARENT)).toBe(0);
});

// --- reference must resolve to a contracted child (child-first) ---------------

test.skipIf(!DB)("a pinned reference to an unpublished child version is rejected", async () => {
  await expectCrossProcessReject(publishBody(PARENT, parentBody("parent", pinned(99, "field_c_amount")), reg, dataSourceReg));
  expect(await parentCount(PARENT)).toBe(0);
});

test.skipIf(!DB)("a latest-at-spawn contractRef matching no published child is rejected", async () => {
  await publishBody(CHILD, childBody(), reg, dataSourceReg);
  await expectCrossProcessReject(publishBody(PARENT, parentBody("parent", latest("sha256:nomatch", "field_c_amount")), reg, dataSourceReg));
});

test.skipIf(!DB)("a reference to a resolvable child that declares no contract is rejected", async () => {
  const nc = await publishBody(CHILD, noContractChildBody(), reg, dataSourceReg);
  await expectCrossProcessReject(publishBody(PARENT, parentBody("parent", pinned(nc.version, "field_c_amount")), reg, dataSourceReg));
});

// --- child-first round-trip: both bindings validate and publish ---------------

test.skipIf(!DB)("publishing the child first lets a pinned and a latest-at-spawn parent validate", async () => {
  const c = await publishBody(CHILD, childBody(), reg, dataSourceReg);

  const p1 = await publishBody(PARENT, parentBody("parent", pinned(c.version, "field_c_amount")), reg, dataSourceReg);
  expect(p1.version).toBe(1);

  // contractRef is the signature of the *compiled* child contract (what the store holds),
  // as spawn-time resolution computes it.
  const ref = contractSignature(compileProcessBody(childBody()))!;
  const p2 = await publishBody(PARENT2, parentBody("parent2", latest(ref, "field_c_amount")), reg, dataSourceReg);
  expect(p2.version).toBe(1);
});

// --- outputMapping/guard child.data refs ⊆ child contract.outputFields --------

test.skipIf(!DB)("an outputMapping reference to a child field outside contract.outputFields is rejected; no version persisted", async () => {
  const c = await publishBody(CHILD, childBodyWithInternalField(), reg, dataSourceReg);
  const sub = { ...pinned(c.version, "field_c_amount"), outputMapping: { field_p_amount: cel("child.data.internal") } };
  let err: unknown;
  try {
    await publishBody(PARENT, parentBody("parent", sub), reg, dataSourceReg);
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(CelValidationError);
  expect(await parentCount(PARENT)).toBe(0);
});

test.skipIf(!DB)("an outputMapping confined to the child's declared outputFields still publishes", async () => {
  const c = await publishBody(CHILD, childBodyWithInternalField(), reg, dataSourceReg);
  const sub = { ...pinned(c.version, "field_c_amount"), outputMapping: { field_p_amount: cel("child.data.amount") } };
  const p = await publishBody(PARENT, parentBody("parent", sub), reg, dataSourceReg);
  expect(p.version).toBe(1);
});

test.skipIf(!DB)("the shipped subprocess examples still publish under the tightened output-ref check", async () => {
  const child = JSON.parse(readFileSync(new URL("../examples/subprocess-credit-check-child.json", import.meta.url), "utf8"));
  const parent = JSON.parse(readFileSync(new URL("../examples/subprocess-loan-parent.json", import.meta.url), "utf8"));
  // The parent's subprocess step pins processId "proc_credit_check" — the child
  // must be published under exactly that id for the pinned binding to resolve.
  const c = await publishBody("proc_credit_check" as ProcessId, child, reg, dataSourceReg);
  expect(c.version).toBe(1);
  const p = await publishBody("proc_loan" as ProcessId, parent, reg, dataSourceReg);
  expect(p.version).toBe(1);
});

// --- subprocess cycle check -----------------------------------------------------

const CYC_A = "proc_cyc_a" as ProcessId;
const CYC_B = "proc_cyc_b" as ProcessId;
const CYC_C = "proc_cyc_c" as ProcessId;

// Contracted node: optionally waits on a subprocess `sub`, optionally starts
// `startTarget` via process.start on entry. Every node shares one contract, so
// one contractRef resolves any of them latest-at-spawn.
const node = (key: string, sub?: Record<string, unknown>, startTarget?: ProcessId): ProcessBody =>
  ({
    key, label: { en: key }, baseLocale: "en",
    contract: { inputFields: ["field_amount"], outputFields: ["field_amount"], outcomes: ["approved"] },
    fields: [{ id: "field_amount", key: "amount", label: { en: "Amount" }, type: "number" }],
    workflow: {
      initialStep: "step_entry",
      steps: [
        { id: "step_entry", key: "entry", label: { en: "Entry" }, type: "task",
          ...(startTarget ? { onEntry: [{ id: "action_start", type: PROCESS_START_ACTION_TYPE, config: { processId: startTarget, inputMapping: {} } }] } : {}),
          paths: sub
            ? [{ id: "path_sub", key: "sub", label: "Sub", to: "step_sub", trigger: "automatic" }]
            : [{ id: "path_done", key: "done", label: "Done", to: "step_done", trigger: "manual" }] },
        ...(sub
          ? [{ id: "step_sub", key: "sub", label: { en: "Sub" }, type: "subprocess", subprocess: sub,
              paths: [{ id: "path_sub_done", key: "sub_done", label: "Sub Done", to: "step_done", trigger: "automatic", priority: 1, guard: cel('child.outcome == "approved"') }] }]
          : []),
        { id: "step_done", key: "done", label: { en: "Done" }, type: "task", terminal: true, outcome: "approved" },
      ],
    },
  }) as unknown as ProcessBody;

const nodeRef = () => contractSignature(compileProcessBody(node("ref")))!;
const subPinned = (processId: ProcessId, version: number) => ({
  processId, versionBinding: "pinned", pinnedVersion: version,
  inputMapping: { field_amount: cel("data.amount") }, outputMapping: {},
});
const subLatest = (processId: ProcessId) => ({
  processId, versionBinding: "latest-at-spawn", contractRef: nodeRef(),
  inputMapping: { field_amount: cel("data.amount") }, outputMapping: {},
});

async function expectCycleReject(p: Promise<unknown>, chain: string): Promise<void> {
  let err: unknown;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(CrossProcessValidationError);
  expect((err as Error).message).toBe(`subprocess cycle: ${chain}`);
}

test.skipIf(!DB)("publish rejects a process that references itself as a subprocess", async () => {
  const a1 = await publishBody(CYC_A, node("a"), reg, dataSourceReg);
  await expectCycleReject(publishBody(CYC_A, node("a", subPinned(CYC_A, a1.version)), reg, dataSourceReg), `${CYC_A} → ${CYC_A}`);
  expect(await parentCount(CYC_A)).toBe(1);
});

test.skipIf(!DB)("publish rejects the version that closes a two-process cycle", async () => {
  await publishBody(CYC_A, node("a"), reg, dataSourceReg);
  await publishBody(CYC_B, node("b", subLatest(CYC_A)), reg, dataSourceReg);
  await expectCycleReject(publishBody(CYC_A, node("a", subLatest(CYC_B)), reg, dataSourceReg), `${CYC_A} → ${CYC_B} → ${CYC_A}`);
  expect(await parentCount(CYC_A)).toBe(1);
});

test.skipIf(!DB)("publish rejects a pinned reference to an earlier version of the same process", async () => {
  const a1 = await publishBody(CYC_A, node("a"), reg, dataSourceReg);
  const b1 = await publishBody(CYC_B, node("b", subPinned(CYC_A, a1.version)), reg, dataSourceReg);
  await expectCycleReject(publishBody(CYC_A, node("a", subPinned(CYC_B, b1.version)), reg, dataSourceReg), `${CYC_A} → ${CYC_B} → ${CYC_A}`);
  expect(await parentCount(CYC_A)).toBe(1);
});

test.skipIf(!DB)("an acyclic subprocess chain publishes", async () => {
  const c = await publishBody(CYC_C, node("c"), reg, dataSourceReg);
  const b = await publishBody(CYC_B, node("b", subPinned(CYC_C, c.version)), reg, dataSourceReg);
  const a = await publishBody(CYC_A, node("a", subLatest(CYC_B)), reg, dataSourceReg);
  expect([c.version, b.version, a.version]).toEqual([1, 1, 1]);
});

test.skipIf(!DB)("a process.start loop publishes", async () => {
  const fullReg = createDefaultRegistry();
  // B must be published before A can start it; B v2 then closes the loop.
  await publishBody(CYC_B, node("b"), fullReg, dataSourceReg);
  const a = await publishBody(CYC_A, node("a", undefined, CYC_B), fullReg, dataSourceReg);
  const b2 = await publishBody(CYC_B, node("b", undefined, CYC_A), fullReg, dataSourceReg);
  expect([a.version, b2.version]).toEqual([1, 2]);
});
