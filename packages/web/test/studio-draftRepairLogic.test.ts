import { describe, expect, it } from "bun:test";
import type { DraftRecord } from "../src/areas/studio/api/types.js";
import type { SaveDraftInput } from "../src/areas/studio/api/client.js";
import { StudioClientError as AppClientError } from "../src/areas/studio/api/client.js";
import {
  applyOutcome,
  failureText,
  issueCountSentence,
  malformedRecord,
  repairProcessLabel,
  repairText,
  runApply,
  runDiscard,
  storedBodyIssues,
} from "../src/areas/studio/screens/draftRepairLogic.js";
import { clearStash, stashDraft } from "../src/areas/studio/draft/draftStash.js";

const BAD_BODY = { key: "invoice", workflow: { steps: {} } };
const GOOD_BODY = { key: "invoice", workflow: { steps: [] } };
const RECORD: DraftRecord = {
  processId: "invoice",
  body: BAD_BODY,
  layout: { s1: { x: 1, y: 2 } },
  revision: 7,
  baseVersion: 3,
  updatedBy: "someone",
  updatedAt: "2026-01-01T00:00:00Z",
  canPlanMigration: true,
  canPublish: true,
};

type Answer = Omit<DraftRecord, "canPublish" | "canPlanMigration"> | undefined;

function recorder(answer: Answer | Error) {
  const calls: Array<{ id: string; input: SaveDraftInput }> = [];
  return {
    calls,
    save: async (id: string, input: SaveDraftInput): Promise<Answer> => {
      calls.push({ id, input });
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}

describe("the check on load", () => {
  it("reports the issues of a malformed stored body and none for a well-shaped one", () => {
    expect(storedBodyIssues(BAD_BODY).map((i) => i.path)).toContain("workflow.steps");
    expect(storedBodyIssues(GOOD_BODY)).toEqual([]);
  });

  it("pretty-prints the stored body for the input", () => {
    expect(repairText(BAD_BODY)).toBe(JSON.stringify(BAD_BODY, null, 2));
  });
});

describe("Apply", () => {
  it("sends nothing for a text that still fails and returns the issues", async () => {
    const { calls, save } = recorder(undefined);
    let sending = false;
    const result = await runApply('{"workflow":{"steps":{}}}', RECORD, save, () => (sending = true));
    expect(result.kind).toBe("refused");
    if (result.kind === "refused") expect(result.issues.map((i) => i.path)).toContain("workflow.steps");
    expect(calls).toEqual([]);
    expect(sending).toBe(false);
  });

  it("sends nothing for text that is not JSON", async () => {
    const { calls, save } = recorder(undefined);
    const result = await runApply("{nope", RECORD, save, () => {});
    expect(result.kind).toBe("refused");
    expect(calls).toEqual([]);
  });

  it("sends nothing for an empty text and asks for the definition", async () => {
    const { calls, save } = recorder(undefined);
    for (const text of ["", "  \n "]) {
      const result = await runApply(text, RECORD, save, () => {});
      expect(result).toEqual({ kind: "refused", issues: [{ path: "", segments: [], kind: "root", message: "Enter the definition to save." }] });
    }
    expect(calls).toEqual([]);
  });

  it("saves a passing text with the stored revision and layout, and merges the answer over the record", async () => {
    const answer = { ...RECORD, body: GOOD_BODY, revision: 8 } as Answer;
    delete (answer as Partial<DraftRecord>).canPublish;
    delete (answer as Partial<DraftRecord>).canPlanMigration;
    const { calls, save } = recorder(answer);
    let sending = false;
    const result = await runApply(JSON.stringify(GOOD_BODY), RECORD, save, () => (sending = true));
    expect(sending).toBe(true);
    expect(calls).toEqual([{ id: "invoice", input: { body: GOOD_BODY, layout: RECORD.layout, revision: 7 } }]);
    expect(result).toEqual({ kind: "loaded", record: { ...RECORD, body: GOOD_BODY, revision: 8 } });
    if (result.kind === "loaded") {
      expect(result.record.canPublish).toBe(true);
      expect(result.record.canPlanMigration).toBe(true);
    }
  });

  it("reads a 409 as a conflict", async () => {
    const { save } = recorder(undefined);
    expect(await runApply(JSON.stringify(GOOD_BODY), RECORD, save, () => {})).toEqual({ kind: "conflict" });
    expect(applyOutcome(RECORD, undefined)).toEqual({ kind: "conflict" });
  });

  it("hands a thrown failure back and keeps the text to the caller", async () => {
    const error = new AppClientError({ type: "internal", message: "x" } as never, 500);
    const { save } = recorder(error);
    expect(await runApply(JSON.stringify(GOOD_BODY), RECORD, save, () => {})).toEqual({ kind: "failed", error });
  });
});

describe("failureText", () => {
  it("prints the server's message for a 400", () => {
    expect(failureText(new AppClientError({ type: "request-shape", message: "workflow.steps must be an array" }, 400))).toBe(
      "workflow.steps must be an array",
    );
  });

  it("falls back to the generic sentence for another throw", () => {
    expect(failureText(new Error("boom"))).toBe("Something went wrong. Try again.");
  });
});

describe("Discard draft", () => {
  it("deletes the draft, then the kept copy", async () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    stashDraft(storage, "actor-1", "invoice", { body: BAD_BODY as never, layout: {}, revision: 7 });
    expect(store.size).toBe(1);
    const deleted: string[] = [];
    const result = await runDiscard(
      RECORD,
      async (id) => void deleted.push(id),
      () => clearStash(storage, "actor-1", "invoice"),
    );
    expect(result).toEqual({ ok: true });
    expect(deleted).toEqual(["invoice"]);
    expect(store.size).toBe(0);
  });

  it("keeps the kept copy when the delete is refused", async () => {
    let cleared = false;
    const error = new Error("refused");
    const result = await runDiscard(
      RECORD,
      async () => {
        throw error;
      },
      () => (cleared = true),
    );
    expect(result).toEqual({ ok: false, error });
    expect(cleared).toBe(false);
  });
});

describe("the labels", () => {
  it("names the process by its base-locale label when that is a string", () => {
    expect(repairProcessLabel({ label: { en: "Invoice", de: "Rechnung" }, baseLocale: "de" })).toBe("Rechnung");
    expect(repairProcessLabel({ label: { en: "Invoice" } })).toBe("Invoice");
  });

  it("falls back to the untitled label for a label that is no string", () => {
    expect(repairProcessLabel({ label: { en: 4 } })).toBe("(untitled process)");
    expect(repairProcessLabel({ label: "plain" })).toBe("(untitled process)");
    expect(repairProcessLabel(null)).toBe("(untitled process)");
  });

  it("counts the remaining issues", () => {
    expect(issueCountSentence(1)).toBe("1 issue remains");
    expect(issueCountSentence(3)).toBe("3 issues remain");
  });
});

describe("malformedRecord", () => {
  const loaded: DraftRecord = { ...RECORD, canPublish: false, canPlanMigration: true, revision: 2 };
  const { canPublish: _p, canPlanMigration: _m, ...restored } = { ...RECORD, revision: 9 };

  it("keeps the permission flags of a save point restore answer, which carries none", () => {
    const record = malformedRecord(loaded, true, restored);
    expect(record.canPublish).toBe(true);
    expect(record.canPlanMigration).toBe(true);
    expect(record.revision).toBe(9);
    expect(record.body).toBe(BAD_BODY);
  });

  it("takes the fresh flags of a reload record over the older ones", () => {
    const record = malformedRecord(loaded, false, { ...RECORD, canPublish: true, canPlanMigration: false });
    expect(record.canPublish).toBe(true);
    expect(record.canPlanMigration).toBe(false);
  });
});
