/**
 * `draft/subprocessSpec.ts::specForProcess` and
 * `panels/shared/useChildInputFields.ts::childInputRefs`
 * (`fix-subprocess-step-editor`, design.md decisions 1 and 2).
 */
import { describe, expect, it } from "bun:test";
import { specForProcess, type DraftSubprocessSpec } from "../src/areas/studio/draft/subprocessSpec.js";
import { boundVersion } from "../src/areas/studio/draft/callVersions.js";
import type { CallsState } from "../src/areas/studio/draft/callFetch.js";
import { childInputRefs, childInputsFromCalls } from "../src/areas/studio/panels/shared/useChildInputFields.js";
import type { ProcessSummary } from "../src/areas/studio/api/types.js";
import type { ProcessId } from "workflow-engine/schema";

const CREDIT = "proc_11111111-1111-4111-8111-111111111111" as ProcessId;
const VENDOR = "proc_22222222-2222-4222-8222-222222222222" as ProcessId;

const PROCESSES: ProcessSummary[] = [
  { processId: CREDIT, version: 3, definitionHash: "h-a", key: "credit-check", label: { en: "Credit check" }, baseLocale: "en", publishedAt: "2026-07-01T00:00:00.000Z" },
  { processId: VENDOR, version: 7, definitionHash: "h-b", key: "vendor", label: { en: "Vendor" }, baseLocale: "en", publishedAt: "2026-07-02T00:00:00.000Z" },
];

describe("specForProcess", () => {
  it("writes a whole pinned spec on the first pick", () => {
    expect(specForProcess(CREDIT, PROCESSES, undefined)).toEqual({
      processId: CREDIT,
      versionBinding: "pinned",
      pinnedVersion: 3,
      inputMapping: {},
      outputMapping: {},
    });
  });

  it("resets pinnedVersion to the new process's newest on a pinned spec", () => {
    const current = {
      processId: CREDIT,
      versionBinding: "pinned" as const,
      pinnedVersion: 2,
      inputMapping: { fld_a: { lang: "cel" as const, src: "data.x" } } as never,
      outputMapping: {},
    };
    expect(specForProcess(VENDOR, PROCESSES, current)).toEqual({ ...current, processId: VENDOR, pinnedVersion: 7 });
  });

  it("changes only processId on a latest-at-spawn spec", () => {
    const current = {
      processId: CREDIT,
      versionBinding: "latest-at-spawn" as const,
      contractRef: "ref-1",
      inputMapping: { fld_a: { lang: "cel" as const, src: "data.x" } } as never,
      outputMapping: { fld_b: { lang: "cel" as const, src: "child.data.y" } } as never,
    };
    expect(specForProcess(VENDOR, PROCESSES, current)).toEqual({ ...current, processId: VENDOR });
  });

  it("leaves pinnedVersion alone when the process is not in the list", () => {
    const current = { processId: CREDIT, versionBinding: "pinned" as const, pinnedVersion: 2 };
    expect(specForProcess("proc_absent", PROCESSES, current)).toEqual({ ...current, processId: "proc_absent" as ProcessId });
  });
});

describe("childInputRefs", () => {
  it("lists the contract's input fields in contract order", () => {
    const body = {
      baseLocale: "en",
      fields: [
        { id: "fld_a", key: "amount", type: "number", label: { en: "Amount" } },
        { id: "fld_b", key: "applicant", type: "string", label: { en: "Applicant" } },
        { id: "fld_c", key: "note", type: "string", label: { en: "Note" } },
      ],
      contract: { inputFields: ["fld_b", "fld_a"] },
    };
    expect(childInputRefs(body).map((r) => [r.id, r.key])).toEqual([
      ["fld_b", "applicant"],
      ["fld_a", "amount"],
    ]);
  });

  it("resolves a field nested in a group", () => {
    const body = {
      baseLocale: "en",
      fields: [{ id: "fld_g", key: "grp", type: "group", fields: [{ id: "fld_n", key: "nested", type: "string" }] }],
      contract: { inputFields: ["fld_n"] },
    };
    expect(childInputRefs(body).map((r) => r.key)).toEqual(["nested"]);
  });

  it("returns an empty list for a body without a contract", () => {
    expect(childInputRefs({ baseLocale: "en", fields: [{ id: "fld_a", key: "amount" }] })).toEqual([]);
  });

  it("returns an empty list for a contract without inputFields", () => {
    expect(childInputRefs({ baseLocale: "en", fields: [], contract: { outcomes: ["ok"] } })).toEqual([]);
  });

  it("returns an empty list for a body that is not an object", () => {
    expect(childInputRefs(null)).toEqual([]);
    expect(childInputRefs("x")).toEqual([]);
  });
});

const CHILD_BODY = {
  baseLocale: "en",
  fields: [{ id: "fld_a", key: "amount", type: "number", label: { en: "Amount" } }],
  contract: { inputFields: ["fld_a"] },
};
const ver = (version: number, contractSignature?: string) => ({
  version,
  definitionHash: `h${version}`,
  status: "published",
  publishedAt: "2026-07-01T00:00:00.000Z",
  ...(contractSignature === undefined ? {} : { contractSignature }),
});
const latestSpec = (contractRef: string): DraftSubprocessSpec => ({ processId: CREDIT, versionBinding: "latest-at-spawn", contractRef });
const pinnedSpec = (pinnedVersion?: number): DraftSubprocessSpec => ({ processId: CREDIT, versionBinding: "pinned", pinnedVersion });
const callsWith = (versions: CallsState["versions"], bodies: CallsState["bodies"] = {}): CallsState => ({ versions, bodies });

describe("childInputsFromCalls", () => {
  it("reads idle for no spec, no process and a pinned binding with no version", () => {
    expect(childInputsFromCalls(undefined, undefined).status).toBe("idle");
    expect(childInputsFromCalls({ processId: "" as ProcessId, versionBinding: "pinned", pinnedVersion: 1 }, undefined).status).toBe("idle");
    expect(childInputsFromCalls(pinnedSpec(), undefined).status).toBe("idle");
  });

  it("reads a pinned binding's body before any list loads", () => {
    const calls = callsWith({ [CREDIT]: { status: "loading" } }, { [`${CREDIT}@2`]: { status: "ready", body: CHILD_BODY } });
    expect(childInputsFromCalls(pinnedSpec(2), calls)).toEqual({ status: "ready", fields: [{ id: "fld_a", key: "amount", label: "Amount", type: "number" }] });
  });

  it("reads a pinned binding with no body yet as loading, and a failed body as failed", () => {
    expect(childInputsFromCalls(pinnedSpec(2), undefined).status).toBe("loading");
    expect(childInputsFromCalls(pinnedSpec(2), callsWith({}, { [`${CREDIT}@2`]: { status: "failed" } })).status).toBe("failed");
  });

  it("reads latest-at-spawn as loading while the list is absent or loading", () => {
    expect(childInputsFromCalls(latestSpec("a"), undefined).status).toBe("loading");
    expect(childInputsFromCalls(latestSpec("a"), callsWith({ [CREDIT]: { status: "loading" } })).status).toBe("loading");
  });

  it("reads latest-at-spawn as failed when the list failed", () => {
    expect(childInputsFromCalls(latestSpec("a"), callsWith({ [CREDIT]: { status: "failed" } })).status).toBe("failed");
  });

  it("reads latest-at-spawn as unmatched when no listed version carries the signature", () => {
    const calls = callsWith({ [CREDIT]: { status: "ready", versions: [ver(1, "b"), ver(2, "c")] } });
    expect(childInputsFromCalls(latestSpec("a"), calls)).toEqual({ status: "unmatched", fields: [] });
  });

  it("reads the body of the highest matching version, not the newest", () => {
    const calls = callsWith(
      { [CREDIT]: { status: "ready", versions: [ver(3, "a"), ver(4, "a"), ver(5, "b")] } },
      { [`${CREDIT}@4`]: { status: "ready", body: CHILD_BODY }, [`${CREDIT}@5`]: { status: "ready", body: { baseLocale: "en", fields: [] } } },
    );
    expect(childInputsFromCalls(latestSpec("a"), calls).fields.map((f) => f.key)).toEqual(["amount"]);
  });

  it("reads a matched version whose body is not loaded as loading", () => {
    const calls = callsWith({ [CREDIT]: { status: "ready", versions: [ver(3, "a")] } });
    expect(childInputsFromCalls(latestSpec("a"), calls).status).toBe("loading");
  });
});

describe("boundVersion for the editor's list", () => {
  it("returns the pinned version of a pinned binding", () => {
    expect(boundVersion(pinnedSpec(2), undefined)).toBe(2);
  });

  it("returns undefined for a pinned binding with no pinnedVersion", () => {
    expect(boundVersion(pinnedSpec(), [])).toBeUndefined();
  });

  it("returns undefined for no spec or a spec with no binding", () => {
    expect(boundVersion(undefined, [])).toBeUndefined();
    expect(boundVersion({ processId: CREDIT }, [])).toBeUndefined();
  });
});
