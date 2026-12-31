/**
 * Write calls answer a write result, never the instance (runtime-api spec
 * "Every write call answers a write result, never the instance"). The unit
 * block pins `toWriteResult`'s key set. The DB block drives `cancelInstance`,
 * `claimStep`, `releaseClaim` and `delegateClaim` end to end and checks that
 * no instance member beyond the allowed four comes back. The reader blocks
 * pin the other half of the rule: a write call reports a non-running
 * instance to a caller who may read it, and refuses everyone else with one
 * fixed text (instance-visibility-set, "A write call reveals a finished
 * instance only to a reader"). The last two blocks pin where a revocation
 * holds on the read side: the started scope and the author's record read
 * (instance-visibility-set). DB-backed cases skip when DATABASE_URL is
 * unset; bodies go through the real `publishBody`, as in
 * assignment.runtime-api.test.ts.
 */
import { describe, test, expect, beforeAll, beforeEach } from "bun:test";
import { sql, initSchema, createInstance } from "../src/engine/store.js";
import { publishBody } from "../src/engine/definitions.js";
import { createRegistry, createDataSourceRegistry } from "../src/engine/registry.js";
import {
  createProcessInstance,
  claimStep,
  releaseClaim,
  delegateClaim,
  submitAndTransition,
  cancelInstance,
  saveInstanceDraft,
  revokeVisibility,
  restoreVisibility,
  listInstances,
  getInstanceRecord,
  previewReportDraft,
  InstanceNotRunningError,
  PinMismatch,
} from "../src/runtime/api.js";
import { mapError } from "../src/http/errors.js";
import { handleSubmit } from "../src/http/routes.js";
import { submitAndLoad } from "./helpers/submit-and-load.js";
import { toWriteResult, refuseToNonReader, WRITE_REFUSALS, loadInstanceForActor } from "../src/runtime/internal.js";
import { getInstanceDraft } from "../src/engine/instance-drafts.js";
import { NotFoundError } from "../src/errors.js";
import {
  NotAssignedError,
  NotACandidateError,
  AlreadyClaimedError,
  NotClaimedError,
  NotClaimantError,
  UnknownDelegateError,
} from "../src/engine/transition.js";
import { CANCEL_ANY_ROLE, ADMIN_ROLE, AUTHOR_ROLE, DEVELOPER_ROLE, AuthorizationError } from "../src/auth/authorize.js";
import type { Instance, InstanceId, ProcessBody, ProcessId, PathId } from "../src/schema/definition.js";
import type { Actor } from "../src/cel/eval.js";
import { writeGrant } from "../src/auth/grants.js";
import { clearInstanceAudit } from "./audit-cleanup.js";

const DB = !!process.env.DATABASE_URL;
const candidate: Actor = { id: "user_1", roles: [] };
const outsider: Actor = { id: "user_3", roles: [] };
const canceller: Actor = { id: "user_canceller", roles: [CANCEL_ANY_ROLE] };
const reg = createRegistry();
const dataSourceReg = createDataSourceRegistry();
const PID = "proc_write_result" as ProcessId;

// The write result's whole key set. Nothing else of an `Instance` may appear.
const ALLOWED_KEYS = ["assignment", "instanceId", "status", "transitionSeq"];
// Instance members a reader's rule guards; a write result must carry none.
const INSTANCE_ONLY_MEMBERS = ["data", "startedBy", "version", "processId", "definitionHash", "currentStepId", "startedAt", "kind", "timers", "parent"];

function expectOnlyWriteResultMembers(result: object): void {
  for (const key of Object.keys(result)) expect(ALLOWED_KEYS).toContain(key);
  for (const member of INSTANCE_ONLY_MEMBERS) expect(result).not.toHaveProperty(member);
}

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (DB) await sql`TRUNCATE outbox, instances, history_entries, instance_events, instance_drafts, instance_principals, instance_principals_denied, definitions, permission_grants`;
  if (DB) await clearInstanceAudit();
});

// step_a (assigned to user_1 and role approver) --(path_ab, manual)--> step_b (terminal).
const assignedBody = (): ProcessBody =>
  ({
    key: "write_result",
    label: { en: "Write result" },
    baseLocale: "en",
    fields: [],
    workflow: {
      initialStep: "step_a",
      steps: [
        {
          id: "step_a", key: "a", label: { en: "A" }, type: "task",
          assignment: { strategy: { type: "static", config: { candidates: ["approver", "user_1"] } } },
          paths: [{ id: "path_ab", key: "ab", label: "Ab", to: "step_b", trigger: "manual" }],
        },
        { id: "step_b", key: "b", label: { en: "B" }, type: "task", terminal: true },
      ],
    },
  }) as unknown as ProcessBody;

// step_a (unassigned) --(path_ab, manual)--> step_b (assigned to user_1 and role approver, non-terminal) --(path_bc, manual)--> step_c (terminal).
const chainedAssignedBody = (): ProcessBody =>
  ({
    key: "chained_write_result",
    label: { en: "Chained write result" },
    baseLocale: "en",
    fields: [],
    workflow: {
      initialStep: "step_a",
      steps: [
        { id: "step_a", key: "a", label: { en: "A" }, type: "task", paths: [{ id: "path_ab", key: "ab", label: "Ab", to: "step_b", trigger: "manual" }] },
        {
          id: "step_b", key: "b", label: { en: "B" }, type: "task",
          assignment: { strategy: { type: "static", config: { candidates: ["approver", "user_1"] } } },
          paths: [{ id: "path_bc", key: "bc", label: "Bc", to: "step_c", trigger: "manual" }],
        },
        { id: "step_c", key: "c", label: { en: "C" }, type: "task", terminal: true },
      ],
    },
  }) as unknown as ProcessBody;

const fullInstance = (over: Record<string, unknown> = {}): Instance =>
  ({
    instanceId: "inst_x", processId: "proc_x", version: 3, definitionHash: "hash_x",
    currentStepId: "step_a", transitionSeq: 4, data: { secret: "s" },
    status: "running", startedAt: "2026-01-01T00:00:00Z", startedBy: "user_1",
    kind: "published", timers: [], parent: { instanceId: "inst_p", stepId: "step_p" },
    assignment: { candidates: ["user_1"], claimedBy: "user_1", claimedAt: "2026-01-01T00:00:01Z" },
    ...over,
  }) as unknown as Instance;

describe("toWriteResult: the key set", () => {
  test("a running instance with an assignment yields exactly the four members", () => {
    const result = toWriteResult(fullInstance());
    expect(Object.keys(result).sort()).toEqual(ALLOWED_KEYS);
    expect(result).toEqual({
      instanceId: "inst_x" as InstanceId,
      status: "running",
      transitionSeq: 4,
      assignment: { candidates: ["user_1"], claimedBy: "user_1", claimedAt: "2026-01-01T00:00:01Z" },
    });
    expectOnlyWriteResultMembers(result);
  });

  test("a stored null assignment yields no assignment key", () => {
    const result = toWriteResult(fullInstance({ assignment: null }));
    expect(Object.keys(result).sort()).toEqual(["instanceId", "status", "transitionSeq"]);
    expect(result).not.toHaveProperty("assignment");
  });

  test("an absent assignment yields no assignment key", () => {
    const result = toWriteResult(fullInstance({ assignment: undefined }));
    expect(Object.keys(result).sort()).toEqual(["instanceId", "status", "transitionSeq"]);
  });

  test("a non-running instance that carries an assignment yields no assignment key", () => {
    for (const status of ["completed", "cancelled", "faulted"] as const) {
      const result = toWriteResult(fullInstance({ status }));
      expect(Object.keys(result).sort()).toEqual(["instanceId", "status", "transitionSeq"]);
      expect(result.status).toBe(status);
    }
  });

  test("a member added to the instance later does not reach the result", () => {
    const result = toWriteResult(fullInstance({ futureMember: "leak" }));
    expect(result).not.toHaveProperty("futureMember");
    expect(Object.keys(result).sort()).toEqual(ALLOWED_KEYS);
  });
});

describe("write results over the Runtime API Layer", () => {
  test.skipIf(!DB)("cancelInstance by a cancel-any holder returns no instance data", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, candidate, dataSourceReg);

    const result = await cancelInstance(inst.instanceId, canceller);
    expect(result.instanceId).toBe(inst.instanceId);
    expect(result.status).toBe("cancelled");
    expect(result.transitionSeq).toBe(1);
    // The cancelled instance runs no step any more, so no assignment shows.
    expect(Object.keys(result).sort()).toEqual(["instanceId", "status", "transitionSeq"]);
    expectOnlyWriteResultMembers(result);
  });

  test.skipIf(!DB)("cancelInstance by the starter returns no instance data", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, candidate, dataSourceReg);

    const result = await cancelInstance(inst.instanceId, candidate);
    expect(result.status).toBe("cancelled");
    expectOnlyWriteResultMembers(result);
  });

  test.skipIf(!DB)("cancelInstance on an already-cancelled instance answers status cancelled", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, candidate, dataSourceReg);
    const first = await cancelInstance(inst.instanceId, candidate);

    const again = await cancelInstance(inst.instanceId, candidate);
    expect(again.status).toBe("cancelled");
    expect(again.transitionSeq).toBe(first.transitionSeq);
    expectOnlyWriteResultMembers(again);

    const byCanceller = await cancelInstance(inst.instanceId, canceller);
    expect(byCanceller.status).toBe("cancelled");
    expectOnlyWriteResultMembers(byCanceller);
  });

  test.skipIf(!DB)("cancelInstance by a cancel-any holder on a completed instance answers its status and no assignment", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, candidate, dataSourceReg);
    await claimStep(inst.instanceId, candidate);
    const done = await submitAndTransition(inst.instanceId, "path_ab" as PathId, {}, candidate, dataSourceReg);
    expect(done.status).toBe("completed");

    const result = await cancelInstance(inst.instanceId, canceller);
    expect(result.status).toBe("completed");
    expect(result.transitionSeq).toBe(done.transitionSeq);
    expect(result).not.toHaveProperty("assignment");
    expectOnlyWriteResultMembers(result);
  });

  test.skipIf(!DB)("submitAndTransition into an assigned running step answers its candidates, without data or a current step", async () => {
    await publishBody(PID, chainedAssignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, candidate, dataSourceReg);

    const result = await submitAndTransition(inst.instanceId, "path_ab" as PathId, {}, candidate, dataSourceReg);
    expect(result.status).toBe("running");
    expect(result.assignment?.candidates).toEqual(["approver", "user_1"]);
    expect(result).not.toHaveProperty("data");
    expect(result).not.toHaveProperty("currentStepId");
    expectOnlyWriteResultMembers(result);
  });

  test.skipIf(!DB)("submitAndTransition answers the write result of a completed instance, without data or an assignment", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, candidate, dataSourceReg);
    await claimStep(inst.instanceId, candidate);

    const result = await submitAndTransition(inst.instanceId, "path_ab" as PathId, {}, candidate, dataSourceReg);
    expect(result.instanceId).toBe(inst.instanceId);
    expect(result.status).toBe("completed");
    expect(result.transitionSeq).toBeGreaterThan(0);
    expect(result).not.toHaveProperty("assignment");
    expectOnlyWriteResultMembers(result);
  });

  test.skipIf(!DB)("claimStep returns the write result with the new claim and no instance data", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, candidate, dataSourceReg);

    const result = await claimStep(inst.instanceId, candidate);
    expect(result.instanceId).toBe(inst.instanceId);
    expect(result.status).toBe("running");
    expect(result.assignment?.claimedBy).toBe(candidate.id);
    expect(result.assignment?.candidates).toEqual(["approver", "user_1"]);
    expectOnlyWriteResultMembers(result);
  });

  test.skipIf(!DB)("releaseClaim returns the write result with the cleared claim and no instance data", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, candidate, dataSourceReg);
    await claimStep(inst.instanceId, candidate);

    const result = await releaseClaim(inst.instanceId, candidate);
    expect(result.status).toBe("running");
    expect(result.assignment).toBeDefined();
    expect(result.assignment?.claimedBy).toBeUndefined();
    expect(result.assignment?.claimedAt).toBeUndefined();
    expectOnlyWriteResultMembers(result);
  });

  test.skipIf(!DB)("delegateClaim returns the write result with the new claimant and no instance data", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, candidate, dataSourceReg);
    await claimStep(inst.instanceId, candidate);

    const result = await delegateClaim(inst.instanceId, candidate, outsider.id);
    expect(result.status).toBe("running");
    expect(result.assignment?.claimedBy).toBe(outsider.id);
    expect(result.assignment?.claimedAt).toBeDefined();
    expectOnlyWriteResultMembers(result);
  });
});

// ============================================================
// The reader rule: a write call reports a non-running instance to readers only
// ============================================================

const starter: Actor = { id: "user_starter", roles: [] };
const stranger: Actor = { id: "user_stranger", roles: [] };
const operator: Actor = { id: "user_operator", roles: [ADMIN_ROLE] };
const PLAIN_PID = "proc_write_reader_plain" as ProcessId;

// step_a (no assignment) --(path_ab, manual)--> step_b (terminal). Only the
// starter or an administrator may act on step_a, so a stranger is neither.
const plainBody = (): ProcessBody =>
  ({
    key: "write_reader_plain",
    label: { en: "Write reader plain" },
    baseLocale: "en",
    fields: [],
    workflow: {
      initialStep: "step_a",
      steps: [
        { id: "step_a", key: "a", label: { en: "A" }, type: "task", paths: [{ id: "path_ab", key: "ab", label: "Ab", to: "step_b", trigger: "manual" }] },
        { id: "step_b", key: "b", label: { en: "B" }, type: "task", terminal: true },
      ],
    },
  }) as unknown as ProcessBody;

async function startPlain(): Promise<InstanceId> {
  await publishBody(PLAIN_PID, plainBody(), reg, dataSourceReg);
  return (await createProcessInstance(PLAIN_PID, starter, dataSourceReg)).instanceId;
}

const submitPlain = (id: InstanceId, actor: Actor) => submitAndTransition(id, "path_ab" as PathId, {}, actor, dataSourceReg);

/**
 * The error a call rejects with. A call that resolves fails the test, so no
 * assertion below passes because nothing was thrown.
 */
async function rejection(call: Promise<unknown>): Promise<unknown> {
  try {
    await call;
  } catch (err) {
    return err;
  }
  throw new Error("expected the call to reject, but it resolved");
}

// Each entry drives a fresh plain instance to a non-running status the starter caused.
const FINISHERS: [status: "cancelled" | "completed", finish: (id: InstanceId) => Promise<unknown>][] = [
  ["cancelled", (id) => cancelInstance(id, starter)],
  ["completed", (id) => submitPlain(id, starter)],
];

describe("submit and draft save report a non-running instance to readers only", () => {
  for (const [status, finish] of FINISHERS) {
    test.skipIf(!DB)(`submit to a ${status} instance: a stranger gets AuthorizationError, the starter and an administrator get InstanceNotRunningError`, async () => {
      const id = await startPlain();
      await finish(id);

      // Without the reader check the stranger would get InstanceNotRunningError here.
      const refused = await rejection(submitPlain(id, stranger));
      expect(refused).toBeInstanceOf(AuthorizationError);
      expect(refused).not.toBeInstanceOf(InstanceNotRunningError);

      // A reader check that always refused would turn these into AuthorizationError.
      for (const reader of [starter, operator]) {
        const told = await rejection(submitPlain(id, reader));
        expect(told).toBeInstanceOf(InstanceNotRunningError);
        expect((told as InstanceNotRunningError).status).toBe(status);
      }
    });

    test.skipIf(!DB)(`draft save on a ${status} instance: a stranger gets AuthorizationError, the starter and an administrator get InstanceNotRunningError, nothing is stored`, async () => {
      const id = await startPlain();
      await finish(id);

      const refused = await rejection(saveInstanceDraft(id, { note: "x" }, stranger, sql));
      expect(refused).toBeInstanceOf(AuthorizationError);
      expect(refused).not.toBeInstanceOf(InstanceNotRunningError);

      for (const reader of [starter, operator]) {
        const told = await rejection(saveInstanceDraft(id, { note: "x" }, reader, sql));
        expect(told).toBeInstanceOf(InstanceNotRunningError);
        expect((told as InstanceNotRunningError).status).toBe(status);
      }
      expect(await getInstanceDraft(id, sql)).toBeUndefined();
    });
  }

  test.skipIf(!DB)("the losing claimant of a double submit, who is not the starter, still gets InstanceNotRunningError", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const inst = await createProcessInstance(PID, starter, dataSourceReg);
    // Pins the fixture: the claimant reads the instance through its claim, not as the starter.
    expect(inst.startedBy).not.toBe(candidate.id);
    await claimStep(inst.instanceId, candidate);

    const submit = () => submitAndTransition(inst.instanceId, "path_ab" as PathId, {}, candidate, dataSourceReg);
    const outcomes = await Promise.allSettled([submit(), submit()]);
    const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
    const rejected = outcomes.filter((o): o is PromiseRejectedResult => o.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason).toBeInstanceOf(InstanceNotRunningError);
    expect((rejected[0]!.reason as InstanceNotRunningError).status).toBe("completed");

    // The claimant stays a reader after the instance finished.
    const draft = await rejection(saveInstanceDraft(inst.instanceId, {}, candidate, sql));
    expect(draft).toBeInstanceOf(InstanceNotRunningError);
  });

  test.skipIf(!DB)("the starter who claimed a test instance learns the status when it loses a double submit", async () => {
    const published = await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const testInstance = await createInstance(published.definition, {
      processId: PID,
      version: published.version,
      kind: "test",
      startedBy: starter.id,
      assignment: { candidates: ["approver", starter.id] },
    });
    // The read rule admits the starter of a test instance, so the starter may claim and read it.
    await loadInstanceForActor(testInstance.instanceId, starter, sql);
    await claimStep(testInstance.instanceId, starter);

    const submit = () => submitAndTransition(testInstance.instanceId, "path_ab" as PathId, {}, starter, dataSourceReg);
    const outcomes = await Promise.allSettled([submit(), submit()]);
    expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    const rejected = outcomes.filter((o): o is PromiseRejectedResult => o.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason).toBeInstanceOf(InstanceNotRunningError);
    expect((rejected[0]!.reason as InstanceNotRunningError).status).toBe("completed");
  });
});

describe("a starter whom a revocation names", () => {
  test.skipIf(!DB)("is refused on submit and draft save once the instance has completed", async () => {
    const id = await startPlain();
    await submitPlain(id, starter);

    // Baseline: before the revocation the starter reads the instance and learns its status.
    expect(await rejection(submitPlain(id, starter))).toBeInstanceOf(InstanceNotRunningError);
    expect(await rejection(saveInstanceDraft(id, {}, starter, sql))).toBeInstanceOf(InstanceNotRunningError);

    await revokeVisibility(id, starter.id, operator, sql);

    expect(await rejection(submitPlain(id, starter))).toBeInstanceOf(AuthorizationError);
    expect(await rejection(saveInstanceDraft(id, {}, starter, sql))).toBeInstanceOf(AuthorizationError);
    expect(await getInstanceDraft(id, sql)).toBeUndefined();
  });

  test.skipIf(!DB)("keeps write authority on a running instance whose step has no assignment", async () => {
    const id = await startPlain();
    await revokeVisibility(id, starter.id, operator, sql);

    // Draft save and submit both rest on requireSubmitAuthority alone; a revocation narrows reads.
    const saved = await saveInstanceDraft(id, { note: "wip" }, starter, sql);
    expect(saved.updatedBy).toBe(starter.id);
    expect(await getInstanceDraft(id, sql)).toBeDefined();

    const done = await submitPlain(id, starter);
    expect(done.status).toBe("completed");
  });

  for (const [status, finish] of FINISHERS) {
    test.skipIf(!DB)(`is refused on cancel once the instance is ${status}, with the cancel text`, async () => {
      const id = await startPlain();
      await finish(id);

      // Baseline: a starter who may read gets the idempotent no-op and the status.
      const before = await cancelInstance(id, starter);
      expect(before.status).toBe(status);

      await revokeVisibility(id, starter.id, operator, sql);

      const refused = await rejection(cancelInstance(id, starter));
      expect(refused).toBeInstanceOf(AuthorizationError);
      expect((refused as AuthorizationError).message).toBe(`actor '${starter.id}' may not cancel instance '${id}'`);
    });
  }

  test.skipIf(!DB)("is refused on a running, non-cancellable step with the same text as on a finished instance", async () => {
    const pid = "proc_write_reader_fixed" as ProcessId;
    const body = { ...plainBody(), cancellable: false } as ProcessBody;
    await publishBody(pid, body, reg, dataSourceReg);
    const fixed = (await createProcessInstance(pid, starter, dataSourceReg)).instanceId;
    const finished = await startPlain();
    await cancelInstance(finished, starter);
    await revokeVisibility(fixed, starter.id, operator, sql);
    await revokeVisibility(finished, starter.id, operator, sql);

    const onFixed = await rejection(cancelInstance(fixed, starter));
    const onFinished = await rejection(cancelInstance(finished, starter));
    expect(onFixed).toBeInstanceOf(AuthorizationError);
    expect((onFixed as AuthorizationError).message).toBe(`actor '${starter.id}' may not cancel instance '${fixed}'`);
    expect((onFinished as AuthorizationError).message).toBe(`actor '${starter.id}' may not cancel instance '${finished}'`);
  });

  test.skipIf(!DB)("still cancels a running instance", async () => {
    const id = await startPlain();
    await revokeVisibility(id, starter.id, operator, sql);

    const result = await cancelInstance(id, starter);
    expect(result.status).toBe("cancelled");
  });

  test.skipIf(!DB)("of a test instance keeps cancel authority, where the same starter of a finished ordinary instance is refused", async () => {
    const published = await publishBody(PLAIN_PID, plainBody(), reg, dataSourceReg);
    const testInstance = await createInstance(published.definition, {
      processId: PLAIN_PID,
      version: published.version,
      kind: "test",
      startedBy: starter.id,
    });
    await revokeVisibility(testInstance.instanceId, starter.id, operator, sql);

    const cancelled = await cancelInstance(testInstance.instanceId, starter);
    expect(cancelled.status).toBe("cancelled");
    // The test-instance rule precedes the denial test, so the finished test instance still answers its starter.
    const again = await cancelInstance(testInstance.instanceId, starter);
    expect(again.status).toBe("cancelled");

    // Control: the same revocation on a finished ordinary instance refuses its starter.
    const ordinary = await startPlain();
    await cancelInstance(ordinary, starter);
    await revokeVisibility(ordinary, starter.id, operator, sql);
    const refused = await rejection(cancelInstance(ordinary, starter));
    expect(refused).toBeInstanceOf(AuthorizationError);
    expect((refused as AuthorizationError).message).toBe(`actor '${starter.id}' may not cancel instance '${ordinary}'`);
  });
});

describe("the refusal does not separate a finished, a running and an unknown instance", () => {
  const unknown = "inst_does_not_exist" as InstanceId;
  const refusalText = (id: string) => `actor '${stranger.id}' may not submit instance '${id}'`;

  const textOf = async (call: Promise<unknown>): Promise<string> => {
    const err = await rejection(call);
    expect(err).toBeInstanceOf(AuthorizationError);
    return (err as AuthorizationError).message;
  };

  test.skipIf(!DB)("submit gives a stranger one text, up to the instance id", async () => {
    const finished = await startPlain();
    await cancelInstance(finished, starter);
    const running = await startPlain();

    expect(await textOf(submitPlain(finished, stranger))).toBe(refusalText(finished));
    expect(await textOf(submitPlain(running, stranger))).toBe(refusalText(running));
    expect(await textOf(submitPlain(unknown, stranger))).toBe(refusalText(unknown));
  });

  test.skipIf(!DB)("draft save gives a stranger the same text", async () => {
    const finished = await startPlain();
    await cancelInstance(finished, starter);
    const running = await startPlain();

    expect(await textOf(saveInstanceDraft(finished, {}, stranger, sql))).toBe(refusalText(finished));
    expect(await textOf(saveInstanceDraft(running, {}, stranger, sql))).toBe(refusalText(running));
    expect(await textOf(saveInstanceDraft(unknown, {}, stranger, sql))).toBe(refusalText(unknown));
  });

  test.skipIf(!DB)("an unknown id gives an administrator NotFoundError on both calls, and a stranger never NotFoundError", async () => {
    expect(await rejection(submitPlain(unknown, operator))).toBeInstanceOf(NotFoundError);
    expect(await rejection(saveInstanceDraft(unknown, {}, operator, sql))).toBeInstanceOf(NotFoundError);

    expect(await rejection(submitPlain(unknown, stranger))).not.toBeInstanceOf(NotFoundError);
    expect(await rejection(saveInstanceDraft(unknown, {}, stranger, sql))).not.toBeInstanceOf(NotFoundError);
  });
});

describe("refuseToNonReader", () => {
  const refusal = () => new AuthorizationError("refusal");

  test.skipIf(!DB)("rethrows each typed refusal for a reader, throws the refusal for a stranger, and passes any other load error through", async () => {
    const id = await startPlain();
    await cancelInstance(id, starter);
    const err = new InstanceNotRunningError(id, "cancelled");
    const fail = (e: Error) => async () => {
      throw e;
    };

    expect(await rejection(refuseToNonReader(id, starter, refusal(), sql, fail(err)))).toBe(err);
    const denied = refusal();
    expect(await rejection(refuseToNonReader(id, stranger, denied, sql, fail(err)))).toBe(denied);

    // An administrator's load of a missing instance raises NotFoundError, which is neither.
    const missing = "inst_does_not_exist" as InstanceId;
    const loadErr = await rejection(refuseToNonReader(missing, operator, denied, sql, fail(new InstanceNotRunningError(missing, "cancelled"))));
    expect(loadErr).toBeInstanceOf(NotFoundError);
    expect(loadErr).not.toBe(denied);
  });

  test.skipIf(!DB)("walks every exported write refusal: a stranger gets the refusal, a reader and an administrator keep the typed error", async () => {
    const id = await startPlain();
    expect([...WRITE_REFUSALS]).toEqual([
      InstanceNotRunningError,
      NotAssignedError,
      NotACandidateError,
      AlreadyClaimedError,
      NotClaimedError,
      NotClaimantError,
      UnknownDelegateError,
    ]);
    for (const Refused of WRITE_REFUSALS) {
      const make = (): Error => {
        // Each class takes its own constructor arguments; every one accepts strings.
        const ctor = Refused as unknown as new (...args: string[]) => Error;
        return new ctor(id, "cancelled");
      };
      const typed = make();
      const call = async () => {
        throw typed;
      };
      const denied = refusal();
      expect(await rejection(refuseToNonReader(id, stranger, denied, sql, call))).toBe(denied);
      expect(await rejection(refuseToNonReader(id, starter, refusal(), sql, call))).toBe(typed);
      expect(await rejection(refuseToNonReader(id, operator, refusal(), sql, call))).toBe(typed);
    }
  });

  test.skipIf(!DB)("an error outside the list passes through unchanged, and an unknown id is a refusal only under unknownAsRefusal", async () => {
    const id = await startPlain();
    const other = new Error("boom");
    expect(await rejection(refuseToNonReader(id, stranger, refusal(), sql, async () => Promise.reject(other)))).toBe(other);

    const unknown = "inst_does_not_exist" as InstanceId;
    const missing = new NotFoundError("instance not found");
    const throwMissing = async () => Promise.reject(missing);
    const denied = refusal();
    expect(await rejection(refuseToNonReader(unknown, stranger, denied, sql, throwMissing, { unknownAsRefusal: true }))).toBe(denied);
    expect(await rejection(refuseToNonReader(unknown, stranger, denied, sql, throwMissing))).toBe(missing);
    expect(await rejection(refuseToNonReader(unknown, operator, denied, sql, throwMissing, { unknownAsRefusal: true }))).toBe(missing);
  });
});

describe("a non-reader reaches no typed refusal through claim, release, delegate, submit or draft save", () => {
  const actText = (actor: Actor, id: string) => `actor '${actor.id}' may not act on instance '${id}'`;
  const unknownId = "inst_does_not_exist" as InstanceId;

  test.skipIf(!DB)("claim, release and delegate by a stranger read as an unknown id, on a running and on a finished instance", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const running = (await createProcessInstance(PID, starter, dataSourceReg)).instanceId;
    const finished = (await createProcessInstance(PID, starter, dataSourceReg)).instanceId;
    await cancelInstance(finished, starter);

    const calls: [string, (id: InstanceId) => Promise<unknown>][] = [
      ["claim", (id) => claimStep(id, stranger)],
      ["release", (id) => releaseClaim(id, stranger)],
      ["delegate", (id) => delegateClaim(id, stranger, outsider.id)],
    ];
    for (const [name, run] of calls) {
      for (const id of [running, finished, unknownId]) {
        const err = await rejection(run(id));
        expect(err, `${name} ${id}`).toBeInstanceOf(AuthorizationError);
        expect((err as AuthorizationError).message, `${name} ${id}`).toBe(actText(stranger, id));
      }
    }
  });

  test.skipIf(!DB)("a stranger claiming an already-claimed step or a step with no assignment reads as an unknown id", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const claimed = (await createProcessInstance(PID, starter, dataSourceReg)).instanceId;
    await claimStep(claimed, candidate);
    const unassigned = await startPlain();

    for (const id of [claimed, unassigned]) {
      const err = await rejection(claimStep(id, stranger));
      expect(err, id).toBeInstanceOf(AuthorizationError);
      expect((err as AuthorizationError).message, id).toBe(actText(stranger, id));
    }
  });

  test.skipIf(!DB)("a reader keeps each typed refusal on claim, release and delegate", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const id = (await createProcessInstance(PID, starter, dataSourceReg)).instanceId;

    // The starter reads the instance through participation and is not the claimant.
    expect(await rejection(releaseClaim(id, starter))).toMatchObject({ name: "NotClaimantError" });
    expect(await rejection(delegateClaim(id, starter, outsider.id))).toMatchObject({ name: "NotClaimantError" });
    await claimStep(id, candidate);
    expect(await rejection(claimStep(id, starter))).toMatchObject({ name: "AlreadyClaimedError" });
    expect(await rejection(releaseClaim(id, starter))).toMatchObject({ name: "NotClaimantError" });
    expect(await rejection(delegateClaim(id, operator, outsider.id))).toMatchObject({ name: "NotClaimantError" });

    await cancelInstance(id, starter);
    for (const reader of [starter, candidate, operator]) {
      expect(await rejection(claimStep(id, reader))).toBeInstanceOf(InstanceNotRunningError);
    }
    expect(await rejection(releaseClaim(id, operator))).toBeInstanceOf(InstanceNotRunningError);
    expect(await rejection(delegateClaim(id, operator, outsider.id))).toBeInstanceOf(InstanceNotRunningError);
  });

  test.skipIf(!DB)("submit and draft save by a stranger read as an unknown id on a running and on a finished instance", async () => {
    const running = await startPlain();
    const finished = await startPlain();
    await cancelInstance(finished, starter);
    const submitText = (id: string) => `actor '${stranger.id}' may not submit instance '${id}'`;

    for (const id of [running, finished, unknownId]) {
      const sub = await rejection(submitPlain(id, stranger));
      const save = await rejection(saveInstanceDraft(id, {}, stranger, sql));
      expect((sub as AuthorizationError).message).toBe(submitText(id));
      expect((save as AuthorizationError).message).toBe(submitText(id));
    }
  });

  test.skipIf(!DB)("a claimant, an unrevoked starter and an administrator keep the typed refusal on submit", async () => {
    await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const id = (await createProcessInstance(PID, starter, dataSourceReg)).instanceId;
    // Unclaimed: the starter and an administrator read it and learn NotClaimedError.
    for (const reader of [starter, operator, candidate]) {
      expect(await rejection(submitAndTransition(id, "path_ab" as PathId, {}, reader, dataSourceReg))).toMatchObject({ name: "NotClaimedError" });
    }
    await claimStep(id, candidate);
    expect(await rejection(submitAndTransition(id, "path_ab" as PathId, {}, starter, dataSourceReg))).toMatchObject({ name: "NotClaimantError" });
    expect(await rejection(saveInstanceDraft(id, {}, operator, sql))).toMatchObject({ name: "NotClaimantError" });
    // A stranger sees none of it.
    expect(await rejection(submitAndTransition(id, "path_ab" as PathId, {}, stranger, dataSourceReg))).toBeInstanceOf(AuthorizationError);
  });
});

// ============================================================
// A revocation holds on the started scope
// ============================================================

const approver: Actor = { id: "user_approver", roles: ["approver"] };

/** The page `handleListInstances` builds for `scope=started` and a caller without `ADMIN_ROLE`. */
async function startedScope(actor: Actor, limit = 50, cursor?: string) {
  const page = await listInstances(
    { startedBy: actor.id, notRevokedFor: { actorId: actor.id, principals: [actor.id, ...actor.roles] } },
    { limit, cursor },
    sql,
  );
  return { ids: page.items.map((i) => i.instanceId as string), cursor: page.cursor };
}

async function startPlainBy(actor: Actor): Promise<InstanceId> {
  await publishBody(PLAIN_PID, plainBody(), reg, dataSourceReg);
  return (await createProcessInstance(PLAIN_PID, actor, dataSourceReg)).instanceId;
}

async function startAssignedBy(actor: Actor): Promise<InstanceId> {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  return (await createProcessInstance(PID, actor, dataSourceReg)).instanceId;
}

describe("the started scope honors a revocation", () => {
  test.skipIf(!DB)("a revoked starter of a completed instance loses the row, keeps every other, and a restore brings it back", async () => {
    const finished = await startPlainBy(starter);
    await submitPlain(finished, starter);
    const other = await startPlainBy(starter);

    // Baseline: both rows show before the revocation, so a missing row below is the revocation's doing.
    expect(new Set((await startedScope(starter)).ids)).toEqual(new Set([finished, other]));

    await revokeVisibility(finished, starter.id, operator, sql);
    // Without the term the revoked row stays; a term that hid more would drop `other`.
    expect((await startedScope(starter)).ids).toEqual([other]);

    await restoreVisibility(finished, starter.id, operator, sql);
    expect(new Set((await startedScope(starter)).ids)).toEqual(new Set([finished, other]));
  });

  test.skipIf(!DB)("a revocation names one actor: it does not reach a starter it does not name", async () => {
    const mine = await startPlainBy(starter);
    await revokeVisibility(mine, stranger.id, operator, sql);

    // The denial names `stranger`, not the starter, so the starter keeps the row.
    expect((await startedScope(starter)).ids).toEqual([mine]);
  });

  test.skipIf(!DB)("the starter who holds the claim keeps the row, while a revoked instance with no assignment goes", async () => {
    const claimed = await startAssignedBy(candidate);
    await claimStep(claimed, candidate);
    const unassigned = await startPlainBy(candidate);
    await revokeVisibility(claimed, candidate.id, operator, sql);
    await revokeVisibility(unassigned, candidate.id, operator, sql);

    // The pair shows the override discriminates: both are revoked, and only the live assignment survives.
    expect((await startedScope(candidate)).ids).toEqual([claimed]);
  });

  test.skipIf(!DB)("a candidate on a step another actor claimed loses the row, a candidate on an unclaimed step keeps it", async () => {
    const takenByOther = await startAssignedBy(candidate);
    await claimStep(takenByOther, approver);
    const unclaimed = await startAssignedBy(candidate);
    await revokeVisibility(takenByOther, candidate.id, operator, sql);
    await revokeVisibility(unclaimed, candidate.id, operator, sql);

    // The candidate branch of the live-assignment test requires that nobody holds the claim.
    expect((await startedScope(candidate)).ids).toEqual([unclaimed]);

    // The documented divergence: the direct read admits any eligible candidate, claimed or not.
    const { instance } = await loadInstanceForActor(takenByOther, candidate, sql);
    expect(instance.instanceId).toBe(takenByOther);
  });

  test.skipIf(!DB)("a walk with a revoked row in the middle returns full pages and each other instance once", async () => {
    await publishBody(PLAIN_PID, plainBody(), reg, dataSourceReg);
    for (let k = 0; k < 5; k++) await createProcessInstance(PLAIN_PID, starter, dataSourceReg);
    const newestFirst = (await startedScope(starter)).ids;
    expect(newestFirst).toHaveLength(5);
    // The second newest: a revocation applied after the page would leave page one a row short.
    const revoked = newestFirst[1]!;
    await revokeVisibility(revoked as InstanceId, starter.id, operator, sql);

    const pages: string[][] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 10; guard++) {
      const page = await startedScope(starter, 2, cursor);
      pages.push(page.ids);
      cursor = page.cursor;
      if (!cursor) break;
    }

    expect(cursor).toBeUndefined();
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages.slice(0, -1)) expect(page).toHaveLength(2);
    const seen = pages.flat();
    expect(seen).toHaveLength(4);
    expect(new Set(seen)).toEqual(new Set(newestFirst.filter((id) => id !== revoked)));
  });
});

// ============================================================
// A revocation holds on the record read's starter branch
// ============================================================

describe("the record read honors a revocation on its starter branch", () => {
  const recordRefusal = (actor: Actor, id: string) => `actor '${actor.id}' may not read the record of instance '${id}'`;

  /** The `visibility.changed` revocations of `actor` in a record page. Revoking writes one event into the record. */
  const revocationsOf = (page: Awaited<ReturnType<typeof getInstanceRecord>>, actor: Actor) =>
    page.items.filter(
      (el) => el.kind === "event" && el.event.kind === "visibility.changed" && el.event.payload.op === "revoked" && el.event.payload.actorId === actor.id,
    );

  for (const role of [AUTHOR_ROLE, DEVELOPER_ROLE]) {
    const writer: Actor = { id: `user_writer_${role.replace("system:", "")}`, roles: [role] };

    test.skipIf(!DB)(`a revoked ${role} cannot read the record of an instance they started, and a restore gives it back`, async () => {
      const id = await startPlainBy(writer);
      await submitPlain(id, writer);

      // Baseline: the starter reads a non-empty record, so the refusal below is the revocation's.
      expect((await getInstanceRecord(id, writer, {}, sql)).items.length).toBeGreaterThan(0);

      await revokeVisibility(id, writer.id, operator, sql);
      const refused = await rejection(getInstanceRecord(id, writer, {}, sql));
      expect(refused).toBeInstanceOf(AuthorizationError);
      // The record-specific text, not the read text that loadInstanceForActor throws.
      expect((refused as AuthorizationError).message).toBe(recordRefusal(writer, id));

      await restoreVisibility(id, writer.id, operator, sql);
      expect((await getInstanceRecord(id, writer, {}, sql)).items.length).toBeGreaterThan(0);
    });
  }

  test.skipIf(!DB)("an administrator reads the record of an instance whose starter is revoked", async () => {
    const writer: Actor = { id: "user_writer_admin_read", roles: [AUTHOR_ROLE] };
    const id = await startPlainBy(writer);
    await submitPlain(id, writer);
    await revokeVisibility(id, writer.id, operator, sql);

    expect((await getInstanceRecord(id, operator, {}, sql)).items.length).toBeGreaterThan(0);
  });

  test.skipIf(!DB)("a revoked author with a live assignment still reads the record", async () => {
    // user_1 starts an instance whose first step names user_1 as a candidate: the live assignment outranks the revocation.
    const assignedAuthor: Actor = { id: candidate.id, roles: [AUTHOR_ROLE] };
    const id = await startAssignedBy(assignedAuthor);
    await revokeVisibility(id, assignedAuthor.id, operator, sql);

    // The page carries the revocation event itself, so a pass here is a read that returned the record.
    const page = await getInstanceRecord(id, assignedAuthor, {}, sql);
    expect(revocationsOf(page, assignedAuthor)).toHaveLength(1);
  });

  test.skipIf(!DB)("a test instance's starter reads the record, revoked or not", async () => {
    const writer: Actor = { id: "user_writer_test_instance", roles: [AUTHOR_ROLE] };
    const published = await publishBody(PLAIN_PID, plainBody(), reg, dataSourceReg);
    const testInstance = await createInstance(published.definition, {
      processId: PLAIN_PID,
      version: published.version,
      kind: "test",
      startedBy: writer.id,
    });

    // Baseline: the starter reads the record before the revocation, which has not landed in it yet.
    const before = await getInstanceRecord(testInstance.instanceId, writer, {}, sql);
    expect(revocationsOf(before, writer)).toHaveLength(0);
    await revokeVisibility(testInstance.instanceId, writer.id, operator, sql);
    // The test-instance rule precedes the denial test, so a revocation does not close the Player.
    const after = await getInstanceRecord(testInstance.instanceId, writer, {}, sql);
    expect(revocationsOf(after, writer)).toHaveLength(1);
  });
});

// ============================================================
// An assignment is live only while the instance runs
// ============================================================

const TERMINAL_PID = "proc_write_terminal_assignment" as ProcessId;
const REPORT_ROLE = "terminal_report_readers";

// step_a (no assignment) --(path_ab, manual)--> step_b (terminal, assigned to user_1).
// A finished instance keeps the terminal step's assignment.
const terminalAssignedBody = (): ProcessBody =>
  ({
    key: "terminal_assigned",
    label: { en: "Terminal assigned" },
    baseLocale: "en",
    fields: [],
    workflow: {
      initialStep: "step_a",
      steps: [
        { id: "step_a", key: "a", label: { en: "A" }, type: "task", paths: [{ id: "path_ab", key: "ab", label: "Ab", to: "step_b", trigger: "manual" }] },
        {
          id: "step_b", key: "b", label: { en: "B" }, type: "task", terminal: true,
          assignment: { strategy: { type: "static", config: { candidates: ["user_1"] } } },
        },
      ],
    },
  }) as unknown as ProcessBody;

/** A completed instance started by `startedBy` whose leftover assignment names user_1. */
async function completedWithAssignment(startedBy: Actor): Promise<InstanceId> {
  await publishBody(TERMINAL_PID, terminalAssignedBody(), reg, dataSourceReg);
  await writeGrant({ role: REPORT_ROLE, permission: "read", scope: { type: "process", config: { processId: TERMINAL_PID } } }, sql);
  const id = (await createProcessInstance(TERMINAL_PID, startedBy, dataSourceReg)).instanceId;
  const done = await submitAndLoad(id, "path_ab" as PathId, {}, startedBy, dataSourceReg);
  expect(done.status).toBe("completed");
  expect(done.assignment?.candidates).toContain(candidate.id);
  return id;
}

const principalsOf = (a: Actor) => [a.id, ...a.roles];
const idsOf = (page: Awaited<ReturnType<typeof listInstances>>) => page.items.map((i) => i.instanceId as string);
const mineIds = async (a: Actor) =>
  idsOf(
    await listInstances(
      { assignedTo: a.id, assignedToRoles: a.roles, notRevokedFor: { actorId: a.id, principals: principalsOf(a) } },
      { limit: 50 },
      sql,
    ),
  );
const visibleIds = async (a: Actor) => idsOf(await listInstances({ visibleTo: { actorId: a.id, principals: principalsOf(a) } }, { limit: 50 }, sql));
const reportIds = async (a: Actor) =>
  (await previewReportDraft({ processId: TERMINAL_PID, query: {}, columns: [] }, a, sql)).rows.map((r) => r.instanceId as string);

describe("an assignment is live only while the instance runs", () => {
  const reader: Actor = { id: candidate.id, roles: [REPORT_ROLE] };

  test.skipIf(!DB)("a revoked candidate of a completed instance loses the direct read, the visible scope, the mine scope and the report row", async () => {
    const id = await completedWithAssignment(starter);

    // Baseline: unrevoked, the candidate keeps every read through participation.
    expect((await loadInstanceForActor(id, reader, sql)).instance.instanceId).toBe(id);
    expect(await visibleIds(reader)).toEqual([id]);
    expect(await mineIds(reader)).toEqual([id]);
    expect(await reportIds(reader)).toEqual([id]);

    await revokeVisibility(id, reader.id, operator, sql);

    expect(await rejection(loadInstanceForActor(id, reader, sql))).toBeInstanceOf(AuthorizationError);
    expect(await visibleIds(reader)).toEqual([]);
    expect(await mineIds(reader)).toEqual([]);
    expect(await reportIds(reader)).toEqual([]);

    await restoreVisibility(id, reader.id, operator, sql);
    expect((await loadInstanceForActor(id, reader, sql)).instance.instanceId).toBe(id);
    expect(await mineIds(reader)).toEqual([id]);
  });

  test.skipIf(!DB)("a revoked candidate of a running instance keeps every read through the live assignment", async () => {
    const id = await startAssignedBy(starter);
    await revokeVisibility(id, candidate.id, operator, sql);

    expect((await loadInstanceForActor(id, candidate, sql)).instance.instanceId).toBe(id);
    expect(await visibleIds(candidate)).toEqual([id]);
    expect(await mineIds(candidate)).toEqual([id]);
  });

  test.skipIf(!DB)("the revoked actor who also started the completed instance loses the started scope and the record read", async () => {
    const author: Actor = { id: candidate.id, roles: [AUTHOR_ROLE, REPORT_ROLE] };
    const id = await completedWithAssignment(author);

    expect((await startedScope(author)).ids).toEqual([id]);
    expect((await getInstanceRecord(id, author, {}, sql)).items.length).toBeGreaterThan(0);

    await revokeVisibility(id, author.id, operator, sql);

    expect((await startedScope(author)).ids).toEqual([]);
    expect(await rejection(getInstanceRecord(id, author, {}, sql))).toBeInstanceOf(AuthorizationError);
    expect(await mineIds(author)).toEqual([]);
  });
});

// ============================================================
// Degraded running instances check authority before loading the body
// ============================================================

describe("submit checks authority before loading a degraded running instance", () => {
  type DegradeMode = {
    name: string;
    corrupt: (id: InstanceId) => Promise<void>;
    assertUnderlying: (err: unknown) => void;
  };

  const DEGRADE_MODES: DegradeMode[] = [
    {
      name: "missing published body",
      corrupt: async (id) => {
        await sql`UPDATE instances SET body = jsonb_set(body, '{version}', '999'::jsonb) WHERE instance_id = ${id}`;
      },
      assertUnderlying: (err) => {
        expect(err).toBeInstanceOf(NotFoundError);
      },
    },
    {
      name: "hash mismatch",
      corrupt: async (id) => {
        await sql`UPDATE instances SET body = jsonb_set(body, '{definitionHash}', '"corrupt_hash"'::jsonb) WHERE instance_id = ${id}`;
      },
      assertUnderlying: (err) => {
        expect(err).toBeInstanceOf(PinMismatch);
      },
    },
    {
      name: "unknown step",
      corrupt: async (id) => {
        await sql`UPDATE instances SET body = jsonb_set(body, '{currentStepId}', '"step_missing"'::jsonb) WHERE instance_id = ${id}`;
      },
      assertUnderlying: (err) => {
        expect(err).toBeInstanceOf(Error);
        expect(err).not.toBeInstanceOf(AuthorizationError);
        expect((err as Error).message).toContain("current step not in body: step_missing");
      },
    },
  ];

  const expectStrangerRefused403 = (err: unknown, id: InstanceId, actor: Actor = stranger) => {
    expect(err).toBeInstanceOf(AuthorizationError);
    expect(err).not.toBeInstanceOf(NotFoundError);
    expect(err).not.toBeInstanceOf(PinMismatch);
    expect((err as AuthorizationError).message).toBe(`actor '${actor.id}' may not submit instance '${id}'`);
    const mapped = mapError(err);
    expect(mapped.status).toBe(403);
    expect(mapped.status).not.toBe(500);
  };

  for (const mode of DEGRADE_MODES) {
    test.skipIf(!DB)(`unassigned running step with ${mode.name}: stranger gets AuthorizationError (403), starter and operator get underlying error`, async () => {
      const id = await startPlain();
      await mode.corrupt(id);

      const strangerErr = await rejection(submitPlain(id, stranger));
      expectStrangerRefused403(strangerErr, id);

      const req = new Request(`http://localhost/instances/${id}/submit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pathId: "path_ab", data: {} }),
      });
      const httpRes = await handleSubmit(id, req, async () => stranger, dataSourceReg, sql);
      expect(httpRes.status).toBe(403);
      expect(httpRes.body).toEqual({ error: { type: "authorization", message: `actor '${stranger.id}' may not submit instance '${id}'` } });

      mode.assertUnderlying(await rejection(submitPlain(id, starter)));
      mode.assertUnderlying(await rejection(submitPlain(id, operator)));
    });

    test.skipIf(!DB)(`claimed assigned running step with ${mode.name}: stranger gets AuthorizationError (403), claimant gets underlying error`, async () => {
      const id = await startAssignedBy(starter);
      await claimStep(id, candidate);
      await mode.corrupt(id);

      const strangerErr = await rejection(submitAndTransition(id, "path_ab" as PathId, {}, stranger, dataSourceReg));
      expectStrangerRefused403(strangerErr, id);

      mode.assertUnderlying(await rejection(submitAndTransition(id, "path_ab" as PathId, {}, candidate, dataSourceReg)));
    });

    test.skipIf(!DB)(`unclaimed assigned running step with ${mode.name}: stranger gets AuthorizationError (403)`, async () => {
      const id = await startAssignedBy(starter);
      await mode.corrupt(id);

      const strangerErr = await rejection(submitAndTransition(id, "path_ab" as PathId, {}, stranger, dataSourceReg));
      expectStrangerRefused403(strangerErr, id);
    });
  }

  test.skipIf(!DB)("a corrupted test instance carrying a foreign claimedBy still refuses that non-starter non-admin", async () => {
    const published = await publishBody(PID, assignedBody(), reg, dataSourceReg);
    const testInstance = await createInstance(published.definition, {
      processId: PID,
      version: published.version,
      kind: "test",
      startedBy: starter.id,
      assignment: { candidates: ["approver", candidate.id] },
    });
    const claimedAt = new Date().toISOString();
    await sql`
      UPDATE instances
      SET body = jsonb_set(
        jsonb_set(body, '{assignment,claimedBy}', to_jsonb(${candidate.id}::text)),
        '{assignment,claimedAt}', to_jsonb(${claimedAt}::text)
      )
      WHERE instance_id = ${testInstance.instanceId}
    `;

    const submitErr = await rejection(submitAndTransition(testInstance.instanceId, "path_ab" as PathId, {}, candidate, dataSourceReg));
    expectStrangerRefused403(submitErr, testInstance.instanceId, candidate);

    const draftErr = await rejection(saveInstanceDraft(testInstance.instanceId, {}, candidate, sql));
    expectStrangerRefused403(draftErr, testInstance.instanceId, candidate);
  });
});
