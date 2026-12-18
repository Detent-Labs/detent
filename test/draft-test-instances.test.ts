/**
 * draft-test-instances, Phase 1 (Foundation): the `instances.kind` column and
 * `draft_snapshots` table (tasks.md section 1), and `resolveBody`'s fallback
 * for a negative (test-instance) version (section 2). DB-backed; skips when
 * DATABASE_URL is unset.
 */
import { test, expect, beforeAll, beforeEach } from "bun:test";
import { ZodError } from "zod";
import { sql, initSchema, createInstance, createDraftSnapshot } from "../src/engine/store.js";
import { publishBody, createDefinitionStore, DefinitionHashMismatch } from "../src/engine/definitions.js";
import { createRegistry, createDataSourceRegistry } from "../src/engine/registry.js";
import {
  getInstanceView,
  createProcessInstance,
  listInstances,
  postComment,
  listComments,
  uploadAttachment,
  listAttachments,
  getAttachment,
  claimStep,
  delegateClaim,
  NotFoundError,
  NotACandidateError,
  AlreadyClaimedError,
  NotAssignedError,
} from "../src/runtime/api.js";
import { saveDraft } from "../src/engine/drafts.js";
import { instance as instanceSchema } from "../src/schema/definition.js";
import { definitionHash } from "../src/schema/hash.js";
import { ADMIN_ROLE, AuthorizationError } from "../src/auth/authorize.js";
import type { ProcessBody, ProcessId, Instance, InstanceEvent } from "../src/schema/definition.js";
import type { Actor } from "../src/cel/eval.js";
import { clearInstanceAudit } from "./audit-cleanup.js";

const DB = !!process.env.DATABASE_URL;
const PID = "proc_drafttest" as ProcessId;
const actor: Actor = { id: "user_1", roles: [] };
const starter: Actor = { id: "user_starter", roles: [] };
const claimant: Actor = { id: "user_claimant", roles: [] };
const adminActor: Actor = { id: "user_admin", roles: [ADMIN_ROLE] };
const reg = createRegistry();
const dataSourceReg = createDataSourceRegistry();

// A single terminal step: no transition needed for these storage-level tests.
const simpleBody = (): ProcessBody =>
  ({
    key: "wf",
    label: { en: "WF" },
    baseLocale: "en",
    fields: [],
    workflow: {
      initialStep: "step_a",
      steps: [{ id: "step_a", key: "a", label: { en: "A" }, type: "task", terminal: true }],
    },
  }) as unknown as ProcessBody;

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (DB) await sql`TRUNCATE outbox, instances, history_entries, instance_events, definitions, draft_snapshots, drafts, instance_comments, instance_attachments, process_access_roles`;
  if (DB) await clearInstanceAudit();
});

const bodyWithLabel = (label: string): ProcessBody =>
  ({
    key: "wf",
    label: { en: "WF" },
    baseLocale: "en",
    fields: [],
    workflow: {
      initialStep: "step_a",
      steps: [{ id: "step_a", key: "a", label: { en: label }, type: "task", terminal: true }],
    },
  }) as unknown as ProcessBody;

// --- 1.1: instances.kind ------------------------------------------------------

test.skipIf(!DB)("instances.kind defaults every instance to 'published', and re-running initSchema is a no-op", async () => {
  const inst = await createInstance(simpleBody(), { processId: PID, version: 1 });
  const rows = (await sql`SELECT kind FROM instances WHERE instance_id = ${inst.instanceId}`) as { kind: string }[];
  expect(rows[0]!.kind).toBe("published");

  // Idempotent: re-running initSchema does not error and does not disturb the
  // stored row.
  await initSchema();
  const rows2 = (await sql`SELECT kind FROM instances WHERE instance_id = ${inst.instanceId}`) as { kind: string }[];
  expect(rows2[0]!.kind).toBe("published");
});

test.skipIf(!DB)("createInstance persists kind: 'test' and reads it back", async () => {
  const inst = await createInstance(simpleBody(), { processId: PID, version: 1, kind: "test" });
  expect(inst.kind).toBe("test");
  const rows = (await sql`SELECT kind FROM instances WHERE instance_id = ${inst.instanceId}`) as { kind: string }[];
  expect(rows[0]!.kind).toBe("test");
});

// --- 1.2: draft_snapshots ------------------------------------------------------

test.skipIf(!DB)("draft_snapshots exists and is idempotent to create", async () => {
  await initSchema(); // second run over an already-migrated schema
  const body = simpleBody();
  const hash = definitionHash(body);
  await sql`INSERT INTO draft_snapshots (process_id, version, definition_hash, body) VALUES (${PID}, -1, ${hash}, ${body})`;
  const rows = (await sql`SELECT definition_hash FROM draft_snapshots WHERE process_id = ${PID} AND version = -1`) as { definition_hash: string }[];
  expect(rows[0]!.definition_hash).toBe(hash);
});

// --- 1.3: Instance.kind schema default -----------------------------------------

test("a parsed Instance literal omitting kind reads back as 'published'", () => {
  const parsed = instanceSchema.parse({
    instanceId: "inst_x",
    processId: PID,
    version: 1,
    definitionHash: "h",
    currentStepId: "step_a",
    transitionSeq: 0,
    data: {},
    status: "running",
    startedAt: new Date().toISOString(),
  });
  expect(parsed.kind).toBe("published");
});

// --- 1.4 / 1.5: sentinel version helper ----------------------------------------

test.skipIf(!DB)("createDraftSnapshot assigns two distinct, non-colliding negative sentinels for the same process", async () => {
  const body = simpleBody();
  const hash = definitionHash(body);
  const v1 = await createDraftSnapshot(PID, hash, body, sql);
  const v2 = await createDraftSnapshot(PID, hash, body, sql);
  expect(v1).toBeLessThan(0);
  expect(v2).toBeLessThan(0);
  expect(v1).not.toBe(v2);
  const rows = (await sql`SELECT version FROM draft_snapshots WHERE process_id = ${PID} ORDER BY version`) as { version: number }[];
  expect(rows.map((r) => r.version).sort((a, b) => a - b)).toEqual([v1, v2].sort((a, b) => a - b));
});

test.skipIf(!DB)("two simultaneous sentinel creations for the same process do not collide", async () => {
  const body = simpleBody();
  const hash = definitionHash(body);
  const [v1, v2] = await Promise.all([createDraftSnapshot(PID, hash, body, sql), createDraftSnapshot(PID, hash, body, sql)]);
  expect(v1).not.toBe(v2);
  const rows = (await sql`SELECT count(*)::int AS n FROM draft_snapshots WHERE process_id = ${PID}`) as { n: number }[];
  expect(rows[0]!.n).toBe(2);
});

// --- 1.6: InstanceView.kind -----------------------------------------------------

test.skipIf(!DB)("getInstanceView reports kind for a published and a test instance", async () => {
  const v = await publishBody(PID, simpleBody(), reg, dataSourceReg);
  const published = await createInstance(v.definition, { processId: PID, version: v.version, startedBy: actor.id });
  const testInst = await createInstance(v.definition, { processId: PID, version: v.version, kind: "test", startedBy: actor.id });

  const publishedView = await getInstanceView(published.instanceId, actor, dataSourceReg);
  expect(publishedView.kind).toBe("published");

  const testView = await getInstanceView(testInst.instanceId, actor, dataSourceReg);
  expect(testView.kind).toBe("test");
});

// --- 2.1 / 2.2 / 2.3: resolveBody fallback --------------------------------------

test.skipIf(!DB)("resolveBody resolves a negative version from a persisted draft_snapshots row", async () => {
  const body = simpleBody();
  const hash = definitionHash(body);
  const version = await createDraftSnapshot(PID, hash, body, sql);
  const { resolveBody } = createDefinitionStore();
  const resolved = await resolveBody(PID, version);
  expect(resolved).toEqual(body);
});

test.skipIf(!DB)("resolveBody throws for a draft_snapshots row whose body no longer matches its hash", async () => {
  const body = simpleBody();
  const version = await createDraftSnapshot(PID, definitionHash(body), body, sql);
  await sql`UPDATE draft_snapshots SET body = jsonb_set(body, '{label,en}', '"Edited"') WHERE process_id = ${PID} AND version = ${version}`;
  const { resolveBody } = createDefinitionStore();
  await expect(Promise.resolve().then(() => resolveBody(PID, version))).rejects.toBeInstanceOf(DefinitionHashMismatch);
});

test.skipIf(!DB)("a negative version is read from the store on every call, never cached", async () => {
  const body = simpleBody();
  const version = await createDraftSnapshot(PID, definitionHash(body), body, sql);
  const { resolveBody } = createDefinitionStore();
  expect(await resolveBody(PID, version)).toEqual(body);
  await sql`DELETE FROM draft_snapshots WHERE process_id = ${PID} AND version = ${version}`;
  expect(await resolveBody(PID, version)).toBeUndefined();
});

test.skipIf(!DB)("resolveBody checks the pin of a negative version on every call", async () => {
  const body = simpleBody();
  const hash = definitionHash(body);
  const version = await createDraftSnapshot(PID, hash, body, sql);
  const { resolveBody } = createDefinitionStore();
  expect(await resolveBody(PID, version, hash)).toEqual(body);
  await expect(Promise.resolve().then(() => resolveBody(PID, version, "0".repeat(64)))).rejects.toBeInstanceOf(DefinitionHashMismatch);
  expect(await resolveBody(PID, version, hash)).toEqual(body);
});

test.skipIf(!DB)("resolveBody for a real, positive version behaves identically to before this change", async () => {
  const v = await publishBody(PID, simpleBody(), reg, dataSourceReg);
  const { resolveBody } = createDefinitionStore();
  const resolved = await resolveBody(PID, v.version);
  expect(definitionHash(resolved!)).toBe(v.definitionHash);
  expect(await resolveBody(PID, 999)).toBeUndefined();
});

test.skipIf(!DB)("a published version and a test-instance sentinel never resolve to each other's body", async () => {
  const published = await publishBody(PID, simpleBody(), reg, dataSourceReg);
  const draftBody = { ...simpleBody(), label: { en: "Different Draft" } } as ProcessBody;
  const draftHash = definitionHash(draftBody);
  const sentinel = await createDraftSnapshot(PID, draftHash, draftBody, sql);

  const { resolveBody } = createDefinitionStore();
  const resolvedPublished = await resolveBody(PID, published.version);
  const resolvedDraft = await resolveBody(PID, sentinel);

  expect(definitionHash(resolvedPublished!)).toBe(published.definitionHash);
  expect(resolvedDraft).toEqual(draftBody);
  expect(definitionHash(resolvedDraft!)).not.toBe(published.definitionHash);
});

// --- 3.1-3.4: draft-instance creation path --------------------------------------

test.skipIf(!DB)("createProcessInstance creates a kind:'test' instance from a process's current draft, with no published version", async () => {
  await saveDraft(PID, { body: bodyWithLabel("A"), layout: {}, revision: 0, updatedBy: actor.id });
  const created = await createProcessInstance(PID, actor, dataSourceReg, { fromDraft: true });
  expect(created.kind).toBe("test");
  expect(created.processId).toBe(PID);
  expect(created.version).toBeLessThan(0);
});

test.skipIf(!DB)("a test instance's definitionHash matches the real JCS hash of its frozen draft body", async () => {
  await saveDraft(PID, { body: bodyWithLabel("A"), layout: {}, revision: 0, updatedBy: actor.id });
  const created = await createProcessInstance(PID, actor, dataSourceReg, { fromDraft: true });
  const { resolveBody } = createDefinitionStore();
  const frozen = await resolveBody(PID, created.version);
  expect(created.definitionHash).toBe(definitionHash(frozen!));
});

test.skipIf(!DB)("editing the draft after a test instance is created does not change the already-created instance's resolved body", async () => {
  await saveDraft(PID, { body: bodyWithLabel("A"), layout: {}, revision: 0, updatedBy: actor.id });
  const created = await createProcessInstance(PID, actor, dataSourceReg, { fromDraft: true });

  // Same expected revision (0) as the first save: saveDraft's own conditional
  // UPDATE treats a second `revision: 0` call as "still at 0", not a second create.
  await saveDraft(PID, { body: bodyWithLabel("Edited"), layout: {}, revision: 0, updatedBy: actor.id });

  const { resolveBody } = createDefinitionStore();
  const frozen = await resolveBody(PID, created.version);
  expect((frozen!.workflow.steps[0] as unknown as { label: { en: string } }).label.en).toBe("A");

  // A second test instance created after the edit reflects the new content —
  // each snapshot resolves independently.
  const created2 = await createProcessInstance(PID, actor, dataSourceReg, { fromDraft: true });
  const frozen2 = await resolveBody(PID, created2.version);
  expect((frozen2!.workflow.steps[0] as unknown as { label: { en: string } }).label.en).toBe("Edited");
});

test.skipIf(!DB)("two test instances created at different draft revisions each resolve their own frozen snapshot, unaffected by a later edit", async () => {
  await saveDraft(PID, { body: bodyWithLabel("A"), layout: {}, revision: 0, updatedBy: actor.id });
  const created1 = await createProcessInstance(PID, actor, dataSourceReg, { fromDraft: true });

  // Each successful save bumps the stored revision by one: the row created
  // above at revision 0 expects 0 on this save, then 1 on the next.
  await saveDraft(PID, { body: bodyWithLabel("B"), layout: {}, revision: 0, updatedBy: actor.id });
  const created2 = await createProcessInstance(PID, actor, dataSourceReg, { fromDraft: true });

  // A later edit, made after both instances already exist, must reach neither snapshot.
  await saveDraft(PID, { body: bodyWithLabel("C"), layout: {}, revision: 1, updatedBy: actor.id });

  const { resolveBody } = createDefinitionStore();
  const frozen1 = await resolveBody(PID, created1.version);
  const frozen2 = await resolveBody(PID, created2.version);
  expect((frozen1!.workflow.steps[0] as unknown as { label: { en: string } }).label.en).toBe("A");
  expect((frozen2!.workflow.steps[0] as unknown as { label: { en: string } }).label.en).toBe("B");
  expect(created1.version).not.toBe(created2.version);
});

test.skipIf(!DB)("an unresolvable draft (initialStep naming an absent step) fails creation with a diagnostic, typed error", async () => {
  const badBody = { ...bodyWithLabel("A"), workflow: { initialStep: "step_missing", steps: bodyWithLabel("A").workflow.steps } } as ProcessBody;
  await saveDraft(PID, { body: badBody, layout: {}, revision: 0, updatedBy: actor.id });

  let caught: unknown;
  try {
    await createProcessInstance(PID, actor, dataSourceReg, { fromDraft: true });
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(ZodError);

  // No instance and no snapshot left behind by the failed attempt.
  const rows = (await sql`SELECT count(*)::int AS n FROM instances WHERE body->>'processId' = ${PID}`) as { n: number }[];
  expect(rows[0]!.n).toBe(0);
  const snapRows = (await sql`SELECT count(*)::int AS n FROM draft_snapshots WHERE process_id = ${PID}`) as { n: number }[];
  expect(snapRows[0]!.n).toBe(0);
});

test.skipIf(!DB)("creating a test instance for a process with no draft at all fails with NotFoundError", async () => {
  let caught: unknown;
  try {
    await createProcessInstance("proc_no_draft_at_all" as ProcessId, actor, dataSourceReg, { fromDraft: true });
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(NotFoundError);
});

// --- 5.1 / 5.2: listInstances excludes/includes a test instance -----------------

test.skipIf(!DB)("a participant-facing filter excludes a test instance the calling actor is claimant/candidate/startedBy on", async () => {
  const v = await publishBody(PID, bodyWithLabel("A"), reg, dataSourceReg);
  const testInst = await createInstance(v.definition, {
    processId: PID,
    version: v.version,
    kind: "test",
    startedBy: actor.id,
    assignment: { candidates: [actor.id], claimedBy: actor.id },
  });
  // Mirrors handleListInstances' scope=mine resolution (assignedTo + roles),
  // with no includeTestInstances opt-in.
  const page = await listInstances({ assignedTo: actor.id, assignedToRoles: actor.roles });
  expect(page.items.map((i) => i.instanceId)).not.toContain(testInst.instanceId);
});

test.skipIf(!DB)("administrative scope (includeTestInstances) includes a test instance like any other", async () => {
  const v = await publishBody(PID, bodyWithLabel("A"), reg, dataSourceReg);
  const testInst = await createInstance(v.definition, { processId: PID, version: v.version, kind: "test" });
  const page = await listInstances({ processId: PID, includeTestInstances: true });
  expect(page.items.map((i) => i.instanceId)).toContain(testInst.instanceId);
});

// --- 5.3 / 5.4: loadInstanceForActor (getInstanceView) --------------------------

const claimedTestInstance = async (): Promise<Instance> => {
  const v = await publishBody(PID, bodyWithLabel("A"), reg, dataSourceReg);
  return createInstance(v.definition, {
    processId: PID,
    version: v.version,
    kind: "test",
    startedBy: starter.id,
    assignment: { candidates: [claimant.id], claimedBy: claimant.id },
  });
};

test.skipIf(!DB)("a claimant who is not the test instance's startedBy is refused direct access via getInstanceView", async () => {
  const testInst = await claimedTestInstance();
  let caught: unknown;
  try {
    await getInstanceView(testInst.instanceId, claimant, dataSourceReg);
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(AuthorizationError);
});

test.skipIf(!DB)("the test instance's own startedBy retains access, and an administrative actor's direct access is unaffected", async () => {
  const testInst = await claimedTestInstance();
  const starterView = await getInstanceView(testInst.instanceId, starter, dataSourceReg);
  expect(starterView.instanceId).toBe(testInst.instanceId);
  const adminView = await getInstanceView(testInst.instanceId, adminActor, dataSourceReg);
  expect(adminView.instanceId).toBe(testInst.instanceId);
});

// --- 5.5: postComment / listComments --------------------------------------------

test.skipIf(!DB)("postComment and listComments apply the same startedBy-only narrowing for a non-administrative claimant on a test instance", async () => {
  const testInst = await claimedTestInstance();
  await postComment(testInst.instanceId, starter, "hello", sql);

  let postCaught: unknown;
  try {
    await postComment(testInst.instanceId, claimant, "should fail", sql);
  } catch (e) {
    postCaught = e;
  }
  expect(postCaught).toBeInstanceOf(AuthorizationError);

  const starterList = await listComments(testInst.instanceId, starter, {}, sql);
  expect(starterList.items).toHaveLength(1);

  let listCaught: unknown;
  try {
    await listComments(testInst.instanceId, claimant, {}, sql);
  } catch (e) {
    listCaught = e;
  }
  expect(listCaught).toBeInstanceOf(AuthorizationError);
});

// --- 5.6: uploadAttachment / listAttachments / getAttachment --------------------

test.skipIf(!DB)("uploadAttachment, listAttachments, and getAttachment apply the same startedBy-only narrowing on a test instance", async () => {
  const testInst = await claimedTestInstance();
  const data = new TextEncoder().encode("hello");

  const uploaded = await uploadAttachment(
    testInst.instanceId,
    starter,
    { filename: "f.txt", contentType: "text/plain", data, sizeBytes: data.length },
    sql,
  );

  let uploadCaught: unknown;
  try {
    await uploadAttachment(testInst.instanceId, claimant, { filename: "g.txt", contentType: "text/plain", data, sizeBytes: data.length }, sql);
  } catch (e) {
    uploadCaught = e;
  }
  expect(uploadCaught).toBeInstanceOf(AuthorizationError);

  const starterList = await listAttachments(testInst.instanceId, starter, {}, sql);
  expect(starterList.items).toHaveLength(1);

  let listCaught: unknown;
  try {
    await listAttachments(testInst.instanceId, claimant, {}, sql);
  } catch (e) {
    listCaught = e;
  }
  expect(listCaught).toBeInstanceOf(AuthorizationError);

  const got = await getAttachment(testInst.instanceId, uploaded.id, starter, sql);
  expect(got.filename).toBe("f.txt");

  let getCaught: unknown;
  try {
    await getAttachment(testInst.instanceId, uploaded.id, claimant, sql);
  } catch (e) {
    getCaught = e;
  }
  expect(getCaught).toBeInstanceOf(AuthorizationError);
});

// --- test-instance-claim-bypass: claimStep admits a test instance's starter and an administrator ------

// A non-terminal initial step (with a manual exit) so a created instance's
// status is "running" — claimStep no-ops on anything else. The step's own
// `assignment` is never declared: every instance below sets its assignment
// directly via createInstance's opts, bypassing step-entry resolution.
// The claim tests load the instance for the reader check, and the definition
// store caches a body by process and version, so they keep a process id apart
// from the tests above that publish other bodies under `PID`.
const CLAIM_PID = "proc_drafttest_claim" as ProcessId;

const runningBody = (label: string): ProcessBody =>
  ({
    key: "wf",
    label: { en: "WF" },
    baseLocale: "en",
    fields: [],
    workflow: {
      initialStep: "step_a",
      steps: [
        { id: "step_a", key: "a", label: { en: label }, type: "task", paths: [{ id: "path_ab", key: "ab", label: "Ab", to: "step_b", trigger: "manual" }] },
        { id: "step_b", key: "b", label: { en: "B" }, type: "task", terminal: true },
      ],
    },
  }) as unknown as ProcessBody;

const eventsOf = async (id: string): Promise<InstanceEvent[]> => {
  const r = (await sql`SELECT event FROM instance_events WHERE instance_id = ${id} ORDER BY id`) as { event: unknown }[];
  return r.map((x) => (typeof x.event === "string" ? JSON.parse(x.event) : x.event) as InstanceEvent);
};

const reloadInstance = async (id: string): Promise<Instance> => {
  const rows = (await sql`SELECT body FROM instances WHERE instance_id = ${id}`) as { body: unknown }[];
  return instanceSchema.parse(typeof rows[0]!.body === "string" ? JSON.parse(rows[0]!.body as string) : rows[0]!.body);
};

const unclaimedTestInstance = async (candidates: string[] = [claimant.id]): Promise<Instance> => {
  const v = await publishBody(CLAIM_PID, runningBody("A"), reg, dataSourceReg);
  return createInstance(v.definition, {
    processId: CLAIM_PID,
    version: v.version,
    kind: "test",
    startedBy: starter.id,
    assignment: { candidates },
  });
};

const claimedRunningTestInstance = async (): Promise<Instance> => {
  const v = await publishBody(CLAIM_PID, runningBody("A"), reg, dataSourceReg);
  return createInstance(v.definition, {
    processId: CLAIM_PID,
    version: v.version,
    kind: "test",
    startedBy: starter.id,
    assignment: { candidates: [claimant.id], claimedBy: claimant.id },
  });
};

test.skipIf(!DB)("the starter claims a test instance's step without candidacy", async () => {
  const testInst = await unclaimedTestInstance();
  const claimed = await claimStep(testInst.instanceId, starter, sql);
  expect(claimed.assignment?.claimedBy).toBe(starter.id);
  expect(claimed.assignment?.candidates).toEqual([claimant.id]);

  const events = await eventsOf(testInst.instanceId);
  const claimedEvent = events.find((e) => e.kind === "assignment.claimed");
  expect(claimedEvent).toBeDefined();
  expect((claimedEvent as unknown as { payload: { actorId: string } }).payload).toEqual({ actorId: starter.id });
});

test.skipIf(!DB)("an administrator claims another actor's test instance without candidacy", async () => {
  const testInst = await unclaimedTestInstance();
  const claimed = await claimStep(testInst.instanceId, adminActor, sql);
  expect(claimed.assignment?.claimedBy).toBe(adminActor.id);
});

test.skipIf(!DB)("any other non-candidate stays refused on a test instance", async () => {
  const testInst = await unclaimedTestInstance();
  let caught: unknown;
  try {
    await claimStep(testInst.instanceId, actor, sql);
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(AuthorizationError);

  const reloaded = await reloadInstance(testInst.instanceId);
  expect(reloaded.assignment?.claimedBy).toBeUndefined();
  expect(reloaded.assignment?.candidates).toEqual([claimant.id]);
});

test.skipIf(!DB)("a published instance keeps the strict candidate check for both its starter and an administrator", async () => {
  const v = await publishBody(CLAIM_PID, runningBody("A"), reg, dataSourceReg);
  const published = await createInstance(v.definition, {
    processId: CLAIM_PID,
    version: v.version,
    startedBy: starter.id,
    assignment: { candidates: [claimant.id] },
  });

  let starterCaught: unknown;
  try {
    await claimStep(published.instanceId, starter, sql);
  } catch (e) {
    starterCaught = e;
  }
  expect(starterCaught).toBeInstanceOf(NotACandidateError);

  let adminCaught: unknown;
  try {
    await claimStep(published.instanceId, adminActor, sql);
  } catch (e) {
    adminCaught = e;
  }
  expect(adminCaught).toBeInstanceOf(NotACandidateError);

  const reloaded = await reloadInstance(published.instanceId);
  expect(reloaded.assignment?.claimedBy).toBeUndefined();
  expect(reloaded.assignment?.candidates).toEqual([claimant.id]);
});

test.skipIf(!DB)("the starter claims a test instance step whose candidate list is empty", async () => {
  const testInst = await unclaimedTestInstance([]);
  const claimed = await claimStep(testInst.instanceId, starter, sql);
  expect(claimed.assignment?.claimedBy).toBe(starter.id);
  expect(claimed.assignment?.candidates).toEqual([]);
});

test.skipIf(!DB)("the admission does not override an existing claim on a test instance", async () => {
  const testInst = await claimedRunningTestInstance();
  let caught: unknown;
  try {
    await claimStep(testInst.instanceId, starter, sql);
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(AlreadyClaimedError);

  const reloaded = await reloadInstance(testInst.instanceId);
  expect(reloaded.assignment?.claimedBy).toBe(claimant.id);
});

test.skipIf(!DB)("a plain candidate cannot claim a test instance's step", async () => {
  const testInst = await unclaimedTestInstance();
  let caught: unknown;
  try {
    await claimStep(testInst.instanceId, claimant, sql);
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(AuthorizationError);
  const reloaded = await reloadInstance(testInst.instanceId);
  expect(reloaded.assignment?.claimedBy).toBeUndefined();
});

test.skipIf(!DB)("a candidate who matches by role cannot claim a test instance's step", async () => {
  const v = await publishBody(CLAIM_PID, runningBody("A"), reg, dataSourceReg);
  const testInst = await createInstance(v.definition, {
    processId: CLAIM_PID,
    version: v.version,
    kind: "test",
    startedBy: starter.id,
    assignment: { candidates: ["approver"] },
  });
  const byRole: Actor = { id: "role_holder", roles: ["approver"] };
  let caught: unknown;
  try {
    await claimStep(testInst.instanceId, byRole, sql);
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(AuthorizationError);
});

test.skipIf(!DB)("the starter and an administrator still need a declared assignment to claim a test instance", async () => {
  const v = await publishBody(CLAIM_PID, runningBody("A"), reg, dataSourceReg);
  const testInst = await createInstance(v.definition, { processId: CLAIM_PID, version: v.version, kind: "test", startedBy: starter.id });

  let starterCaught: unknown;
  try {
    await claimStep(testInst.instanceId, starter, sql);
  } catch (e) {
    starterCaught = e;
  }
  expect(starterCaught).toBeInstanceOf(NotAssignedError);

  let adminCaught: unknown;
  try {
    await claimStep(testInst.instanceId, adminActor, sql);
  } catch (e) {
    adminCaught = e;
  }
  expect(adminCaught).toBeInstanceOf(NotAssignedError);
});

// --- Delegating a test instance's claim: the target must be able to open it ----

const DELEGATE_ADMIN_ID = "user_delegate_admin";
const DELEGATE_PLAIN_ID = "user_delegate_plain";

/** Registers `users` in the local account directory for `fn`, then removes them. */
async function withAccounts(users: { id: string; roles: string[] }[], fn: () => Promise<void>): Promise<void> {
  for (const u of users) {
    await sql`INSERT INTO auth_users (user_id, email, password_hash, roles) VALUES (${u.id}, ${`${u.id}@example.com`}, ${"x"}, ${sql.array(u.roles, "TEXT")})`;
  }
  try {
    await fn();
  } finally {
    await sql`DELETE FROM auth_users WHERE user_id = ANY(${sql.array(users.map((u) => u.id), "TEXT")})`;
  }
}

const refusedText = (id: string, target: string) => `test instance '${id}' admits only its starter or an administrator, not '${target}'`;

test.skipIf(!DB)("a local delegator may delegate a test instance's claim to its starter or to a directory administrator", async () => {
  await withAccounts(
    [
      { id: starter.id, roles: [] },
      { id: DELEGATE_ADMIN_ID, roles: [ADMIN_ROLE] },
    ],
    async () => {
      const toAdmin = await unclaimedTestInstance();
      await claimStep(toAdmin.instanceId, starter, sql);
      const delegatedToAdmin = await delegateClaim(toAdmin.instanceId, starter, DELEGATE_ADMIN_ID, sql);
      expect(delegatedToAdmin.assignment?.claimedBy).toBe(DELEGATE_ADMIN_ID);

      const toStarter = await unclaimedTestInstance();
      const localAdmin: Actor = { id: DELEGATE_ADMIN_ID, roles: [ADMIN_ROLE] };
      await claimStep(toStarter.instanceId, localAdmin, sql);
      const delegatedToStarter = await delegateClaim(toStarter.instanceId, localAdmin, starter.id, sql);
      expect(delegatedToStarter.assignment?.claimedBy).toBe(starter.id);
    },
  );
});

test.skipIf(!DB)("a local delegator cannot delegate a test instance's claim to a plain candidate, and the claim stays", async () => {
  await withAccounts(
    [
      { id: starter.id, roles: [] },
      { id: DELEGATE_PLAIN_ID, roles: [] },
    ],
    async () => {
      const testInst = await unclaimedTestInstance([claimant.id, DELEGATE_PLAIN_ID]);
      await claimStep(testInst.instanceId, starter, sql);

      let caught: unknown;
      try {
        await delegateClaim(testInst.instanceId, starter, DELEGATE_PLAIN_ID, sql);
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AuthorizationError);
      expect((caught as AuthorizationError).message).toBe(refusedText(testInst.instanceId, DELEGATE_PLAIN_ID));
      expect((await reloadInstance(testInst.instanceId)).assignment?.claimedBy).toBe(starter.id);
      expect((await eventsOf(testInst.instanceId)).some((e) => e.kind === "assignment.delegated")).toBe(false);
    },
  );
});

test.skipIf(!DB)("a delegator the local directory does not hold reaches only the starter on a test instance", async () => {
  // adminActor is absent from auth_users, as under an external identity provider; the
  // directory administrator below cannot be told apart from any other target there.
  await withAccounts([{ id: DELEGATE_ADMIN_ID, roles: [ADMIN_ROLE] }], async () => {
    const refused = await unclaimedTestInstance();
    await claimStep(refused.instanceId, adminActor, sql);
    let caught: unknown;
    try {
      await delegateClaim(refused.instanceId, adminActor, DELEGATE_ADMIN_ID, sql);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(AuthorizationError);
    expect((caught as AuthorizationError).message).toBe(refusedText(refused.instanceId, DELEGATE_ADMIN_ID));

    const allowed = await unclaimedTestInstance();
    await claimStep(allowed.instanceId, adminActor, sql);
    const delegated = await delegateClaim(allowed.instanceId, adminActor, starter.id, sql);
    expect(delegated.assignment?.claimedBy).toBe(starter.id);
  });
});
