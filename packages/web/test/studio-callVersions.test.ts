/**
 * `draft/callVersions.ts`: the version a subprocess step's binding resolves,
 * the way the engine resolves it (`contract-signature-covers-reads`, design D9).
 */
import { describe, expect, it } from "bun:test";
import { bindingStatus, boundVersion, collectCallSites } from "../src/areas/studio/draft/callVersions.js";
import { boundChildrenOf, bodyKey, type CallsState } from "../src/areas/studio/draft/callFetch.js";
import type { DraftSubprocessSpec } from "../src/areas/studio/draft/subprocessSpec.js";
import type { Draft } from "../src/areas/studio/draft/types.js";
import type { VersionSummary } from "../src/api/types.js";
import type { ProcessId } from "workflow-engine/schema";

const PID = "proc_11111111-1111-4111-8111-111111111111" as ProcessId;

const v = (version: number, contractSignature?: string): VersionSummary => ({
  version,
  definitionHash: `h${version}`,
  status: "published",
  publishedAt: "2026-07-01T00:00:00.000Z",
  ...(contractSignature === undefined ? {} : { contractSignature }),
});

const latest = (contractRef: string): DraftSubprocessSpec => ({ processId: PID, versionBinding: "latest-at-spawn", contractRef });

describe("boundVersion", () => {
  it("reads a pinned binding's version with no list", () => {
    expect(boundVersion({ processId: PID, versionBinding: "pinned", pinnedVersion: 2 }, undefined)).toBe(2);
  });

  it("reads undefined for a pinned binding with no version", () => {
    expect(boundVersion({ processId: PID, versionBinding: "pinned" }, [v(1, "a")])).toBeUndefined();
  });

  it("takes the highest version carrying the signature, an older one when the newest differs", () => {
    expect(boundVersion(latest("a"), [v(5, "b"), v(3, "a"), v(4, "a")])).toBe(4);
  });

  it("takes the newest version when it carries the signature", () => {
    expect(boundVersion(latest("a"), [v(3, "a"), v(5, "a")])).toBe(5);
  });

  it("reads undefined when no version carries the signature", () => {
    expect(boundVersion(latest("zzz"), [v(1, "a"), v(2, "b")])).toBeUndefined();
  });

  it("reads undefined for an empty list and for an absent list", () => {
    expect(boundVersion(latest("a"), [])).toBeUndefined();
    expect(boundVersion(latest("a"), undefined)).toBeUndefined();
  });

  it("matches no version without a contract on an empty contractRef", () => {
    expect(boundVersion(latest(""), [v(1), v(2, "a")])).toBeUndefined();
  });

  it("reads undefined for no spec or no binding", () => {
    expect(boundVersion(undefined, [v(1, "a")])).toBeUndefined();
    expect(boundVersion({ processId: PID }, [v(1, "a")])).toBeUndefined();
  });
});

describe("bindingStatus", () => {
  it("reads newest when the newest version carries the signature", () => {
    expect(bindingStatus(latest("a"), [v(3, "b"), v(5, "a")])).toEqual({ kind: "newest", version: 5 });
  });

  it("reads older when only an older version carries it", () => {
    expect(bindingStatus(latest("a"), [v(5, "b"), v(3, "a")])).toEqual({ kind: "older", version: 3, newest: 5 });
  });

  it("reads none with the newest version when no version carries it", () => {
    expect(bindingStatus(latest("a"), [v(1, "b"), v(2, "c")])).toEqual({ kind: "none", newest: 2 });
  });

  it("reads none with no newest for an empty list", () => {
    expect(bindingStatus(latest("a"), [])).toEqual({ kind: "none", newest: undefined });
  });

  it("has no status for a pinned binding", () => {
    expect(bindingStatus({ processId: PID, versionBinding: "pinned", pinnedVersion: 1 }, [v(1, "a")])).toBeUndefined();
  });
});

describe("collectCallSites", () => {
  it("lists each subprocess step that names a process", () => {
    const draft = {
      workflow: {
        steps: [
          { id: "step_a", subprocess: { processId: PID, versionBinding: "pinned", pinnedVersion: 1 } },
          { id: "step_b", subprocess: { processId: "" } },
          { id: "step_c" },
        ],
      },
    } as unknown as Draft;
    expect(collectCallSites(draft).map((s) => [s.stepId, s.processId])).toEqual([["step_a", PID]]);
  });

  it("reads a draft with no workflow as empty", () => {
    expect(collectCallSites({} as Draft)).toEqual([]);
  });
});

describe("boundChildrenOf", () => {
  const draftOf = (...specs: [string, DraftSubprocessSpec][]) => ({ workflow: { steps: specs.map(([id, subprocess]) => ({ id, subprocess })) } }) as unknown as Draft;
  const body = (tag: string) => ({ status: "ready" as const, body: { tag } });
  const ready = (...vs: VersionSummary[]) => ({ status: "ready" as const, versions: vs });
  const calls = (over: Partial<CallsState>): CallsState => ({ versions: {}, bodies: {}, ...over });

  it("gives a latest-at-spawn step the bound older body, not the newest", () => {
    const state = calls({
      versions: { [PID]: ready(v(3, "a"), v(5, "b")) },
      bodies: { [bodyKey(PID, 3)]: body("bound"), [bodyKey(PID, 5)]: body("newest") },
    });
    expect(boundChildrenOf(draftOf(["s1", latest("a")]), state)).toEqual({ s1: { tag: "bound" } as never });
  });

  it("gives a pinned step its pinned body with no list loaded", () => {
    const state = calls({ bodies: { [bodyKey(PID, 2)]: body("pinned"), [bodyKey(PID, 5)]: body("newest") } });
    const draft = draftOf(["s1", { processId: PID, versionBinding: "pinned", pinnedVersion: 2 }]);
    expect(boundChildrenOf(draft, state)).toEqual({ s1: { tag: "pinned" } as never });
  });

  it("gives an unmatched, unloaded or body-less step no entry", () => {
    const list = { [PID]: ready(v(3, "a"), v(5, "b")) };
    const bodies = { [bodyKey(PID, 3)]: body("bound"), [bodyKey(PID, 5)]: body("newest") };
    expect(boundChildrenOf(draftOf(["s1", latest("zzz")]), calls({ versions: list, bodies }))).toEqual({});
    expect(boundChildrenOf(draftOf(["s1", latest("a")]), calls({ bodies }))).toEqual({});
    expect(boundChildrenOf(draftOf(["s1", latest("a")]), calls({ versions: { [PID]: { status: "loading" } }, bodies }))).toEqual({});
    expect(boundChildrenOf(draftOf(["s1", latest("a")]), calls({ versions: list, bodies: { [bodyKey(PID, 3)]: { status: "loading" } } }))).toEqual({});
  });
});
