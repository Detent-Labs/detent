/**
 * `draft/callFetch.ts`, with fake reads and no rendering, as
 * `studio-draftProvider-chainingFetch.test.ts` does for the chaining fetch
 * (`contract-signature-covers-reads`, design D9).
 */
import { describe, expect, it } from "bun:test";
import { resolveCalls, snapshotCalls, type CallFetchIO, type CallStore } from "../src/areas/studio/draft/callFetch.js";
import type { CallSite } from "../src/areas/studio/draft/callVersions.js";
import type { VersionSummary } from "../src/api/types.js";

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const v = (version: number, contractSignature?: string): VersionSummary => ({
  version,
  definitionHash: `h${version}`,
  status: "published",
  publishedAt: "2026-07-01T00:00:00.000Z",
  ...(contractSignature === undefined ? {} : { contractSignature }),
});

const pinned = (stepId: string, processId: string, pinnedVersion: number): CallSite => ({
  stepId,
  processId,
  spec: { processId: processId as never, versionBinding: "pinned", pinnedVersion },
});
const latest = (stepId: string, processId: string, contractRef: string): CallSite => ({
  stepId,
  processId,
  spec: { processId: processId as never, versionBinding: "latest-at-spawn", contractRef },
});

function fakes(lists: Record<string, VersionSummary[]>) {
  const calls = { lists: [] as string[], bodies: [] as string[] };
  const io: CallFetchIO = {
    listVersions: async (processId) => {
      calls.lists.push(processId);
      return lists[processId] ?? [];
    },
    getVersionBody: async (processId, version) => {
      calls.bodies.push(`${processId}@${version}`);
      return { at: `${processId}@${version}` };
    },
  };
  const store: CallStore = { versions: new Map(), bodies: new Map() };
  return { calls, io, store };
}

describe("the call fetch", () => {
  it("reads one body for two sites on one version, and nothing more on a second pass", async () => {
    const { calls, io, store } = fakes({ proc_c: [v(2, "a")] });
    const sites = [pinned("s1", "proc_c", 2), pinned("s2", "proc_c", 2)];
    resolveCalls(sites, "t", store, io, () => {});
    await flush();
    expect(calls.bodies).toEqual(["proc_c@2"]);
    expect(calls.lists).toEqual(["proc_c"]);
    resolveCalls(sites, "t", store, io, () => {});
    await flush();
    expect(calls.bodies).toEqual(["proc_c@2"]);
    expect(calls.lists).toEqual(["proc_c"]);
  });

  it("reads a pinned site's list too, and starts its body before the list answers", () => {
    let answerList: (versions: VersionSummary[]) => void = () => {};
    const bodies: string[] = [];
    const lists: string[] = [];
    const io: CallFetchIO = {
      listVersions: (processId) => {
        lists.push(processId);
        return new Promise((resolve) => (answerList = resolve));
      },
      getVersionBody: async (processId, version) => {
        bodies.push(`${processId}@${version}`);
        return {};
      },
    };
    const store: CallStore = { versions: new Map(), bodies: new Map() };
    resolveCalls([pinned("s1", "proc_c", 2)], "t", store, io, () => {});
    expect(lists).toEqual(["proc_c"]);
    expect(bodies).toEqual(["proc_c@2"]);
    expect(store.versions.get("proc_c")).toEqual({ status: "loading" });
    answerList([v(2)]);
  });

  it("reads the bound body of a latest-at-spawn site once its list answers", async () => {
    const { calls, io, store } = fakes({ proc_c: [v(3, "a"), v(4, "a"), v(5, "b")] });
    resolveCalls([latest("s1", "proc_c", "a")], "t", store, io, () => {});
    expect(calls.bodies).toEqual([]);
    await flush();
    expect(calls.bodies.sort()).toEqual(["proc_c@4", "proc_c@5"]);
  });

  it("reads no newest body while the binding reads newest", async () => {
    const { calls, io, store } = fakes({ proc_c: [v(3, "b"), v(5, "a")] });
    resolveCalls([latest("s1", "proc_c", "a")], "t", store, io, () => {});
    await flush();
    expect(calls.bodies).toEqual(["proc_c@5"]);
  });

  it("reads the newest body alone when the binding matches nothing", async () => {
    const { calls, io, store } = fakes({ proc_c: [v(3, "b"), v(5, "c")] });
    resolveCalls([latest("s1", "proc_c", "zzz")], "t", store, io, () => {});
    await flush();
    expect(calls.bodies).toEqual(["proc_c@5"]);
  });

  it("keeps a failed entry for display and retries it on the next pass", async () => {
    let fail = true;
    const bodies: string[] = [];
    const io: CallFetchIO = {
      listVersions: async () => {
        if (fail) throw new Error("down");
        return [v(1)];
      },
      getVersionBody: async (processId, version) => {
        bodies.push(`${processId}@${version}`);
        if (fail) throw new Error("down");
        return {};
      },
    };
    const store: CallStore = { versions: new Map(), bodies: new Map() };
    const sites = [pinned("s1", "proc_c", 1)];
    let settled = 0;
    resolveCalls(sites, "t", store, io, () => settled++);
    await flush();
    expect(store.versions.get("proc_c")).toEqual({ status: "failed" });
    expect(store.bodies.get("proc_c@1")).toEqual({ status: "failed" });
    expect(settled).toBe(2);
    fail = false;
    resolveCalls(sites, "t", store, io, () => settled++);
    await flush();
    expect(store.versions.get("proc_c")?.status).toBe("ready");
    expect(store.bodies.get("proc_c@1")?.status).toBe("ready");
    expect(bodies).toEqual(["proc_c@1", "proc_c@1"]);
  });
});

describe("snapshotCalls", () => {
  it("returns prev when no entry changed", async () => {
    const { io, store } = fakes({ proc_c: [v(1)] });
    resolveCalls([pinned("s1", "proc_c", 1)], "t", store, io, () => {});
    await flush();
    const first = snapshotCalls(store);
    expect(snapshotCalls(store, first)).toBe(first);
    store.bodies.set("proc_c@1", { status: "failed" });
    expect(snapshotCalls(store, first)).not.toBe(first);
  });
});
