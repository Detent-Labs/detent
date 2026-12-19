/**
 * `draft/adoptContract.ts`: the plan and the write behind "Call the newest
 * version" (`contract-signature-covers-reads`, design D11).
 */
import { describe, expect, it } from "bun:test";
import { applyAdoption, planAdoption, type ContractBody } from "../src/areas/studio/draft/adoptContract";
import type { Draft } from "../src/areas/studio/draft/types";

const cel = (src: string) => ({ lang: "cel" as const, src });

const body = (fields: { id: string; key: string; type?: string; fields?: unknown[] }[], outputFields: string[]): ContractBody =>
  ({ fields: fields.map((f) => ({ type: "text", ...f })), contract: { outputFields } }) as unknown as ContractBody;

const draftOf = (guards: string[], mapping: Record<string, string> = {}, other: string[] = []): Draft =>
  ({
    workflow: {
      steps: [
        {
          id: "s1",
          paths: guards.map((g, i) => ({ id: `p${i}`, guard: cel(g) })),
          subprocess: {
            processId: "proc_1",
            versionBinding: "latest-at-spawn",
            contractRef: "sigA",
            inputMapping: {},
            outputMapping: Object.fromEntries(Object.entries(mapping).map(([k, v]) => [k, cel(v)])),
          },
        },
        { id: "s2", paths: other.map((g, i) => ({ id: `q${i}`, guard: cel(g) })) },
      ],
    },
  }) as unknown as Draft;

const guardsOf = (d: Draft) => (d as any).workflow.steps[0].paths.map((p: any) => p.guard.src);

describe("planAdoption and applyAdoption", () => {
  const from = body([{ id: "f_s", key: "status" }], ["f_s"]);
  const to = body([{ id: "f_s", key: "state" }], ["f_s"]);

  it("moves a renamed key in guards and outputMapping values and writes contractRef", () => {
    const draft = draftOf(['child.data.status == "approved"'], { f_x: "child.data.status" });
    const plan = planAdoption(draft, "s1", from, to, "sigB");
    expect(plan.moved).toBe(2);
    expect(plan.stale).toBe(0);
    applyAdoption(draft, "s1", plan);
    expect(guardsOf(draft)).toEqual(['child.data.state == "approved"']);
    expect((draft as any).workflow.steps[0].subprocess.outputMapping.f_x.src).toBe("child.data.state");
    expect((draft as any).workflow.steps[0].subprocess.contractRef).toBe("sigB");
  });

  it("moves two swapped keys at once", () => {
    const f = body([{ id: "f_a", key: "a" }, { id: "f_b", key: "b" }], ["f_a", "f_b"]);
    const t = body([{ id: "f_a", key: "b" }, { id: "f_b", key: "a" }], ["f_a", "f_b"]);
    const draft = draftOf(["child.data.a && !child.data.b"]);
    const plan = planAdoption(draft, "s1", f, t, "sigB");
    applyAdoption(draft, "s1", plan);
    expect(guardsOf(draft)).toEqual(["child.data.b && !child.data.a"]);
    expect(plan.moved).toBe(1);
  });

  it("keeps a choice literal as written", () => {
    const draft = draftOf(['child.data.status == "open"']);
    const t = body([{ id: "f_s", key: "state" }], ["f_s"]);
    applyAdoption(draft, "s1", planAdoption(draft, "s1", from, t, "sigB"));
    expect(guardsOf(draft)).toEqual(['child.data.state == "open"']);
  });

  it("counts a read of a key the newest version lacks as stale", () => {
    const draft = draftOf(["child.data.gone == 1"]);
    const plan = planAdoption(draft, "s1", from, to, "sigB");
    expect(plan.stale).toBe(1);
    expect(plan.moved).toBe(0);
  });

  it("counts a field that left the contract as stale although another field took its key", () => {
    const f = body([{ id: "f_n", key: "note" }, { id: "f_m", key: "memo" }], ["f_n", "f_m"]);
    const t = body([{ id: "f_m", key: "note" }], ["f_m"]);
    const draft = draftOf(['child.data.note != ""']);
    const plan = planAdoption(draft, "s1", f, t, "sigB");
    expect(plan.stale).toBe(1);
  });

  it("does not count a key new in the newest version", () => {
    const t = body([{ id: "f_s", key: "state" }, { id: "f_new", key: "fresh" }], ["f_s", "f_new"]);
    const plan = planAdoption(draftOf(["child.data.fresh == 1"]), "s1", from, t, "sigB");
    expect(plan.stale).toBe(0);
  });

  it("from none moves nothing and counts reads the newest version lacks", () => {
    const draft = draftOf(["child.data.status == 1 && child.data.zzz == 2"]);
    const plan = planAdoption(draft, "s1", undefined, to, "sigB");
    expect(plan.moved).toBe(0);
    expect(plan.stale).toBe(1);
    applyAdoption(draft, "s1", plan);
    expect(guardsOf(draft)).toEqual(["child.data.status == 1 && child.data.zzz == 2"]);
    expect((draft as any).workflow.steps[0].subprocess.contractRef).toBe("sigB");
  });

  it("leaves another step's guard alone", () => {
    const draft = draftOf([], {}, ["child.data.status == 1"]);
    const plan = planAdoption(draft, "s1", from, to, "sigB");
    applyAdoption(draft, "s1", plan);
    expect((draft as any).workflow.steps[1].paths[0].guard.src).toBe("child.data.status == 1");
    expect(plan.moved).toBe(0);
  });

  it("leaves a group field out of the map", () => {
    const f = body([{ id: "f_g", key: "box", type: "group" }], ["f_g"]);
    const t = body([{ id: "f_g", key: "crate", type: "group" }], ["f_g"]);
    const draft = draftOf(["child.data.box == 1"]);
    const plan = planAdoption(draft, "s1", f, t, "sigB");
    expect(plan.moved).toBe(0);
  });

  it("judges staleness on the source before the move", () => {
    const f = body([{ id: "f_n", key: "note" }, { id: "f_m", key: "memo" }], ["f_n", "f_m"]);
    const t = body([{ id: "f_m", key: "note" }], ["f_m"]);
    const draft = draftOf(["child.data.memo == 1"]);
    const plan = planAdoption(draft, "s1", f, t, "sigB");
    expect([plan.moved, plan.stale]).toEqual([1, 0]);
    applyAdoption(draft, "s1", plan);
    expect(guardsOf(draft)).toEqual(["child.data.note == 1"]);
  });

  it("counts a site once in both counts when it moves and reads a missing key", () => {
    const draft = draftOf(["child.data.status == 1 && child.data.gone == 2"]);
    const plan = planAdoption(draft, "s1", from, to, "sigB");
    expect([plan.moved, plan.stale]).toEqual([1, 1]);
  });
});
