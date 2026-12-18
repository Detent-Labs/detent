/**
 * Runtime API Layer assignment/claim surface: claimStep, releaseClaim, and
 * submitAndTransition's claimant-only enforcement check. DB-backed (skips
 * when DATABASE_URL is unset), bodies go through the real `publishBody` —
 * mirrors runtime-api.test.ts's style.
 */
import { test, expect, beforeAll, beforeEach } from "bun:test";
import { sql, initSchema } from "../src/engine/store.js";
import { publishBody } from "../src/engine/definitions.js";
import { createRegistry, createDataSourceRegistry } from "../src/engine/registry.js";
import { NotAssignedError, NotACandidateError, AlreadyClaimedError, NotClaimedError, NotClaimantError, UnknownDelegateError } from "../src/engine/transition.js";
import { createProcessInstance, claimStep, releaseClaim, delegateClaim, submitAndTransition, cancelInstance, getInstanceView, InstanceNotRunningError } from "../src/runtime/api.js";
import { submitAndLoad } from "./helpers/submit-and-load.js";
import { AuthorizationError, ADMIN_ROLE } from "../src/auth/authorize.js";
import type { ProcessBody, ProcessId, PathId, InstanceEvent } from "../src/schema/definition.js";
import type { Actor } from "../src/cel/eval.js";
import { clearInstanceAudit } from "./audit-cleanup.js";

const eventsOf = async (id: string): Promise<InstanceEvent[]> => {
  const r = (await sql`SELECT event FROM instance_events WHERE instance_id = ${id} ORDER BY id`) as { event: unknown }[];
  return r.map((x) => (typeof x.event === "string" ? JSON.parse(x.event) : x.event) as InstanceEvent);
};

const DB = !!process.env.DATABASE_URL;
const candidate: Actor = { id: "user_1", roles: [] };
const roleActor: Actor = { id: "user_2", roles: ["approver"] };
const outsider: Actor = { id: "user_3", roles: [] };
const operator: Actor = { id: "user_operator", roles: [ADMIN_ROLE] };
const reg = createRegistry();
const dataSourceReg = createDataSourceRegistry();
const PID = "proc_assign_rtapi" as ProcessId;

async function rejectsWith(p: Promise<unknown>, ctor: new (...a: never[]) => Error): Promise<void> {
  let err: unknown;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(ctor);
}

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (DB) await sql`TRUNCATE outbox, instances, history_entries, instance_events, definitions`;
  if (DB) await clearInstanceAudit();
});

// step_a (assigned, initial) --(path_ab, manual, guardless)--> step_b (terminal).
// step_c is a sibling initial-less unassigned step used by the regression test.
const assignedBody = (): ProcessBody =>
  ({
    key: "assign_rt",
    label: { en: "Assign RT" },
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

const unassignedBody = (): ProcessBody =>
  ({
    key: "unassign_rt",
    label: { en: "Unassign RT" },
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

test.skipIf(!DB)("claimStep succeeds for an eligible candidate on an unclaimed step", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  const claimed = await claimStep(inst.instanceId, candidate);
  expect(claimed.assignment?.claimedBy).toBe(candidate.id);
});

test.skipIf(!DB)("claimStep rejects a step with no declared assignment", async () => {
  await publishBody(PID, unassignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await rejectsWith(claimStep(inst.instanceId, candidate), NotAssignedError);
});

test.skipIf(!DB)("claimStep rejects a non-candidate", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  // The outsider may not read the instance, so the refusal is the opaque one.
  await rejectsWith(claimStep(inst.instanceId, outsider), AuthorizationError);
});

test.skipIf(!DB)("claimStep rejects claiming an already-claimed step", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  await rejectsWith(claimStep(inst.instanceId, roleActor), AlreadyClaimedError);
});

// Two actors racing to claim the same unclaimed step resolve to exactly one
// winner (the assignment-claim-enforcement spec's scenario). Unlike the
// sequential test above, both calls are issued concurrently via
// `Promise.allSettled` so the second call can only observe the first's
// outcome through `claimStep`'s `SELECT ... FOR UPDATE` row lock, not
// through already-committed state — this is what would catch the lock being
// removed, which the sequential test cannot. Modelled on
// `test/timer.test.ts`'s "two concurrent fireTimer calls commit exactly one
// transition".
test.skipIf(!DB)("two concurrent claimStep calls on the same step resolve to exactly one winner", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);

  const results = await Promise.allSettled([claimStep(inst.instanceId, candidate), claimStep(inst.instanceId, roleActor)]);
  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  expect(fulfilled).toHaveLength(1);
  expect(rejected).toHaveLength(1);
  expect(rejected[0]!.reason).toBeInstanceOf(AlreadyClaimedError);

  // Proves the outcome at the record level, not only at the API level: a
  // race that let both calls through would still show a single API winner
  // if the second write silently clobbered the first's event.
  const claimedEvents = (await eventsOf(inst.instanceId)).filter((e) => e.kind === "assignment.claimed");
  expect(claimedEvents).toHaveLength(1);
});

test.skipIf(!DB)("releaseClaim succeeds for the claimant, rejects a non-claimant", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  await rejectsWith(releaseClaim(inst.instanceId, roleActor), NotClaimantError);
  const released = await releaseClaim(inst.instanceId, candidate);
  expect(released.assignment?.claimedBy).toBeUndefined();
});

// Mirrored release race: the same claimant issues two concurrent
// `releaseClaim` calls. `releaseClaim`'s row lock serializes them exactly
// like `claimStep`'s does — the first to acquire the lock clears
// `claimedBy`, so the second observes an already-released assignment and
// fails its own claimant guard (`assignment.claimedBy !== actor.id`, now
// `undefined !== actor.id`), rejecting with `NotClaimantError` rather than
// both succeeding as a double release.
test.skipIf(!DB)("two concurrent releaseClaim calls by the claimant resolve to exactly one winner", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);

  const results = await Promise.allSettled([releaseClaim(inst.instanceId, candidate), releaseClaim(inst.instanceId, candidate)]);
  const fulfilled = results.filter((r) => r.status === "fulfilled");
  const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  expect(fulfilled).toHaveLength(1);
  expect(rejected).toHaveLength(1);
  expect(rejected[0]!.reason).toBeInstanceOf(NotClaimantError);

  const releasedEvents = (await eventsOf(inst.instanceId)).filter((e) => e.kind === "assignment.released");
  expect(releasedEvents).toHaveLength(1);
});

// ============================================================
// delegateClaim
// ============================================================

test.skipIf(!DB)("delegateClaim succeeds for the claimant, rejects a non-claimant", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  await rejectsWith(delegateClaim(inst.instanceId, roleActor, outsider.id), NotClaimantError);
  const delegated = await delegateClaim(inst.instanceId, candidate, outsider.id);
  expect(delegated.assignment?.claimedBy).toBe(outsider.id);

  const delegatedEvents = (await eventsOf(inst.instanceId)).filter((e) => e.kind === "assignment.delegated");
  expect(delegatedEvents).toHaveLength(1);
  expect(delegatedEvents[0]!.payload).toEqual({ fromActorId: candidate.id, toActorId: outsider.id });
  // The assignment-claim-release-consolidation spec's timestamp-agreement
  // scenario: claimedAt and the event's at come from the same instant.
  expect(delegatedEvents[0]!.at).toBe(delegated.assignment!.claimedAt!);
});

test.skipIf(!DB)("a second delegation supersedes the first", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  const finalDelegate: Actor = { id: "user_4", roles: [] };
  await claimStep(inst.instanceId, candidate);
  await delegateClaim(inst.instanceId, candidate, outsider.id);

  const redelegated = await delegateClaim(inst.instanceId, outsider, finalDelegate.id);
  expect(redelegated.assignment?.claimedBy).toBe(finalDelegate.id);

  // The first delegate (outsider) no longer holds the claim, so its own
  // former holder (candidate) and outsider itself are both non-claimants now.
  await rejectsWith(delegateClaim(inst.instanceId, outsider, candidate.id), NotClaimantError);
  await rejectsWith(releaseClaim(inst.instanceId, outsider), NotClaimantError);

  const delegatedEvents = (await eventsOf(inst.instanceId)).filter((e) => e.kind === "assignment.delegated");
  expect(delegatedEvents).toHaveLength(2);
  // `eventsOf` orders by `id` (a random UUID, not `at`), so find by content
  // rather than assume array position reflects delegation order.
  const secondDelegation = delegatedEvents.find((e) => (e.payload as { fromActorId: string }).fromActorId === outsider.id);
  expect(secondDelegation?.payload).toEqual({ fromActorId: outsider.id, toActorId: finalDelegate.id });
});

test.skipIf(!DB)("delegateClaim succeeds even when the target is not an eligible candidate", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  // outsider is not in step_a's candidate list (["approver", "user_1"]).
  const delegated = await delegateClaim(inst.instanceId, candidate, outsider.id);
  expect(delegated.assignment?.claimedBy).toBe(outsider.id);
  expect(delegated.assignment?.candidates).toEqual(["approver", "user_1"]);
});

test.skipIf(!DB)("a delegate does not join the candidate pool, so only the originals can reclaim after a release", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  await delegateClaim(inst.instanceId, candidate, outsider.id);
  await rejectsWith(releaseClaim(inst.instanceId, candidate), NotClaimantError); // candidate no longer holds it
  const released = await releaseClaim(inst.instanceId, outsider);
  expect(released.assignment?.claimedBy).toBeUndefined();
  await rejectsWith(claimStep(inst.instanceId, outsider), NotACandidateError); // the delegate never joined
  const reclaimed = await claimStep(inst.instanceId, roleActor); // an original candidate can
  expect(reclaimed.assignment?.claimedBy).toBe(roleActor.id);
});

// ============================================================
// InstanceNotRunningError: claim/release against a non-running instance
// ============================================================
//
// `engineClaimStep`/`engineReleaseClaim` (engine/transition.ts::updateAssignment)
// no-op — return the instance unchanged — against a non-running instance,
// for internal idempotent re-entry. These wrappers detect that no-op after
// the fact (claiming/releasing never changes `status`, so a returned
// instance whose status isn't `running` can only mean the no-op fired) and
// tell the caller instead of silently succeeding — see runtime-api spec
// "Claim and release are rejected the same way".

test.skipIf(!DB)("claimStep against a cancelled instance throws InstanceNotRunningError instead of no-op succeeding", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  const cancelled = await cancelInstance(inst.instanceId, candidate); // candidate is the starter
  expect(cancelled.status).toBe("cancelled");

  let raised: unknown;
  try {
    await claimStep(inst.instanceId, candidate);
  } catch (e) {
    raised = e;
  }
  expect(raised).toBeInstanceOf(InstanceNotRunningError);
  expect((raised as InstanceNotRunningError).status).toBe("cancelled");
});

test.skipIf(!DB)("releaseClaim against a cancelled instance throws InstanceNotRunningError instead of no-op succeeding", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  const cancelled = await cancelInstance(inst.instanceId, candidate);
  expect(cancelled.status).toBe("cancelled");

  let raised: unknown;
  try {
    await releaseClaim(inst.instanceId, candidate);
  } catch (e) {
    raised = e;
  }
  expect(raised).toBeInstanceOf(InstanceNotRunningError);
  expect((raised as InstanceNotRunningError).status).toBe("cancelled");
});

test.skipIf(!DB)("delegateClaim against a cancelled instance throws InstanceNotRunningError instead of no-op succeeding", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  const cancelled = await cancelInstance(inst.instanceId, candidate);
  expect(cancelled.status).toBe("cancelled");

  let raised: unknown;
  try {
    await delegateClaim(inst.instanceId, candidate, outsider.id);
  } catch (e) {
    raised = e;
  }
  expect(raised).toBeInstanceOf(InstanceNotRunningError);
  expect((raised as InstanceNotRunningError).status).toBe("cancelled");
});

test.skipIf(!DB)("submitAndTransition rejects an unclaimed assigned step", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await rejectsWith(submitAndTransition(inst.instanceId, "path_ab" as PathId, {}, candidate, dataSourceReg), NotClaimedError);
});

test.skipIf(!DB)("submitAndTransition rejects a claim held by a different actor", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  await rejectsWith(submitAndTransition(inst.instanceId, "path_ab" as PathId, {}, roleActor, dataSourceReg), NotClaimantError);
});

test.skipIf(!DB)("submitAndTransition succeeds for the claimant", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  const updated = await submitAndLoad(inst.instanceId, "path_ab" as PathId, {}, candidate, dataSourceReg);
  expect(updated.currentStepId as string).toBe("step_b");
  expect(updated.status).toBe("completed");
});

test.skipIf(!DB)("a step with no assignment is unaffected by claim enforcement (regression guard)", async () => {
  await publishBody(PID, unassignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  // No claim taken at all — succeeds exactly as before this change. `candidate`
  // is the instance's starter here, so this pins the starter case of the
  // assignment-less floor, not "anyone authenticated."
  const updated = await submitAndLoad(inst.instanceId, "path_ab" as PathId, {}, candidate, dataSourceReg);
  expect(updated.currentStepId as string).toBe("step_b");
});

test.skipIf(!DB)("submitAndTransition rejects an outsider on a step with no declared assignment", async () => {
  await publishBody(PID, unassignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  // outsider neither started the instance nor carries ADMIN_ROLE, and the
  // step declares no assignment to be a candidate on — the floor rejects.
  await rejectsWith(submitAndTransition(inst.instanceId, "path_ab" as PathId, {}, outsider, dataSourceReg), AuthorizationError);
});

test.skipIf(!DB)("submitAndTransition succeeds for an ADMIN_ROLE actor on a step with no declared assignment, without having started it", async () => {
  await publishBody(PID, unassignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  // operator did not start the instance, but carries ADMIN_ROLE — the floor's
  // second arm.
  const updated = await submitAndLoad(inst.instanceId, "path_ab" as PathId, {}, operator, dataSourceReg);
  expect(updated.currentStepId as string).toBe("step_b");
});

// ============================================================
// getInstanceView reports the claim state. Without it no caller can tell a
// claimable step from one that declares no assignment, which is what makes a
// UI offer a claim the engine then refuses with NotAssignedError.
// ============================================================

// step_b is terminal AND assigned: nothing forbids that, and it is the only
// way an instance reaches a non-running status still carrying a claim.
const terminalAssignedBody = (): ProcessBody =>
  ({
    key: "assign_term",
    label: { en: "Assign Term" },
    baseLocale: "en",
    fields: [],
    workflow: {
      initialStep: "step_a",
      steps: [
        {
          id: "step_a", key: "a", label: { en: "A" }, type: "task",
          assignment: { strategy: { type: "static", config: { candidates: ["user_1"] } } },
          paths: [{ id: "path_ab", key: "ab", label: "Ab", to: "step_b", trigger: "manual" }],
        },
        {
          id: "step_b", key: "b", label: { en: "B" }, type: "task", terminal: true,
          assignment: { strategy: { type: "static", config: { candidates: ["user_1"] } } },
        },
      ],
    },
  }) as unknown as ProcessBody;

test.skipIf(!DB)("getInstanceView carries the assignment on an assignment-bearing step", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  const view = await getInstanceView(inst.instanceId, candidate, dataSourceReg);
  expect(view.assignment?.candidates).toEqual(["approver", "user_1"]);
  expect(view.assignment?.claimedBy).toBe(candidate.id);
  expect(view.assignment?.claimedAt).toBeTruthy();
});

test.skipIf(!DB)("getInstanceView omits the assignment on a step that declares none", async () => {
  await publishBody(PID, unassignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  const view = await getInstanceView(inst.instanceId, candidate, dataSourceReg);
  expect(view.assignment).toBeUndefined();
});

test.skipIf(!DB)("getInstanceView still reports the assignment on a completed instance", async () => {
  await publishBody(PID, terminalAssignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);
  const done = await submitAndTransition(inst.instanceId, "path_ab" as PathId, {}, candidate, dataSourceReg);
  expect(done.status).toBe("completed");
  const view = await getInstanceView(inst.instanceId, candidate, dataSourceReg);
  // Unlike availablePaths, the assignment is not emptied for a non-running
  // instance: an operator reading a closed case still sees who held it.
  expect(view.status).toBe("completed");
  expect(view.availablePaths).toEqual([]);
  expect(view.assignment?.candidates).toEqual(["user_1"]);
});

// ============================================================
// delegateClaim: the target must be an account the deployment knows
// ============================================================

// `auth_users` is deliberately outside this file's `beforeEach` TRUNCATE, so
// every test above runs with an empty directory — no actor here resolves in it,
// the delegator check finds nothing, and the target check does not run. That is
// the external-identity-provider deployment, and it is why those tests still
// pass unchanged. The three below populate the directory themselves and clear
// it again, so they do not leak that state into the rest of the file.
async function withDirectory(userIds: string[], fn: () => Promise<void>): Promise<void> {
  for (const id of userIds) {
    await sql`INSERT INTO auth_users (user_id, email, password_hash) VALUES (${id}, ${`${id}@example.com`}, ${"x"})`;
  }
  try {
    await fn();
  } finally {
    await sql`DELETE FROM auth_users WHERE user_id = ANY(${sql.array(userIds, "TEXT")})`;
  }
}

test.skipIf(!DB)("a local delegator naming an unknown target is rejected and changes nothing", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);

  await withDirectory([candidate.id], async () => {
    await rejectsWith(delegateClaim(inst.instanceId, candidate, "user_typo"), UnknownDelegateError);

    // The claim stayed where it was, and no event was appended: the check runs
    // inside the engine's row lock, before anything is written.
    const after = await getInstanceView(inst.instanceId, operator, dataSourceReg);
    expect(after.assignment?.claimedBy).toBe(candidate.id);
    expect((await eventsOf(inst.instanceId)).filter((e) => e.kind === "assignment.delegated")).toHaveLength(0);
  });
});

test.skipIf(!DB)("a local delegator naming a known target succeeds, candidate or not", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);

  // `outsider` is absent from step_a's candidate list. Delegation is the escape
  // hatch from a frozen list, so the directory check must not narrow it to one.
  await withDirectory([candidate.id, outsider.id], async () => {
    const delegated = await delegateClaim(inst.instanceId, candidate, outsider.id);
    expect(delegated.assignment?.claimedBy).toBe(outsider.id);
    expect(delegated.assignment?.candidates).toEqual(["approver", "user_1"]);
  });
});

test.skipIf(!DB)("a delegator absent from the directory delegates to any target, as before", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);

  // Only the TARGET is in the directory here, never the delegator. The engine
  // cannot ask whether a deployment uses local accounts, so it asks about the
  // delegator — and this one answers no.
  await withDirectory([outsider.id], async () => {
    const delegated = await delegateClaim(inst.instanceId, candidate, "user_unknown_anywhere");
    expect(delegated.assignment?.claimedBy).toBe("user_unknown_anywhere");
  });
});

test.skipIf(!DB)("a non-claimant naming an unknown target still gets NotClaimantError", async () => {
  await publishBody(PID, assignedBody(), reg, dataSourceReg);
  const inst = await createProcessInstance(PID, candidate, dataSourceReg);
  await claimStep(inst.instanceId, candidate);

  // The two checks are ordered on purpose. If the target check ran first, this
  // route would answer whether an arbitrary `user_id` exists, one try at a
  // time, for any authenticated actor. Both errors below must be the same one.
  await withDirectory([candidate.id, roleActor.id, outsider.id], async () => {
    await rejectsWith(delegateClaim(inst.instanceId, roleActor, "user_typo"), NotClaimantError);
    await rejectsWith(delegateClaim(inst.instanceId, roleActor, outsider.id), NotClaimantError);
  });
});
