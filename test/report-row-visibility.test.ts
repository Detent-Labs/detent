/**
 * report-row-visibility: a report's rows narrow to what the reader may see,
 * by the same rule the `scope=visible` list and the direct read apply.
 * DB-backed — skips when DATABASE_URL is unset.
 *
 * The reader under test is a grant holder, not an operator. `can(actor,
 * "read", …)` admits `ADMIN_ROLE` or a per-process grant, and `ADMIN_ROLE`
 * skips the narrowing, so only the grant holder exercises it.
 */
import { test, expect, beforeAll, beforeEach } from "bun:test";
import { sql, initSchema, createInstance, withTransaction, appendInstancePrincipals } from "../src/engine/store.js";
import { publishBody } from "../src/engine/definitions.js";
import { createRegistry, createDataSourceRegistry } from "../src/engine/registry.js";
import { createDefaultDataSourceRegistry } from "../src/engine/host.js";
import { INSTANCE_QUERY_DATA_SOURCE_TYPE } from "../src/engine/instance-query-source.js";
import { createReport, executeReport, previewReportDraft, reportResultToCsv, queryInstances, revokeVisibility, type ReportColumn } from "../src/runtime/api.js";
import { writeGrant } from "../src/auth/grants.js";
import { ADMIN_ROLE } from "../src/auth/authorize.js";
import type { ProcessBody, ProcessId, FieldId, InstanceId, Instance } from "../src/schema/definition.js";
import type { Actor } from "../src/cel/eval.js";
import { clearInstanceAudit } from "./audit-cleanup.js";
import { REPORT_ROW_LIMIT } from "../src/runtime/reports.js";
import { cloneInstances, addPrincipalToProcess } from "./helpers/bulk-instances.js";

const DB = !!process.env.DATABASE_URL;
const reg = createRegistry();
const dataSourceReg = createDataSourceRegistry();

const READ_ROLE = "finance-team";
const owner: Actor = { id: "user_owner", roles: [] };
const viewer: Actor = { id: "user_viewer", roles: [READ_ROLE] };
const admin: Actor = { id: "user_admin", roles: [ADMIN_ROLE] };

let n = 0;
const pid = () => `proc_rrv_${++n}` as ProcessId;

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (!DB) return;
  await sql`TRUNCATE outbox, instances, history_entries, instance_events, definitions, reports, report_principals, groups, auth_users, auth_password_history, auth_password_state, password_policy, permission_grants`;
  await sql`TRUNCATE instance_principals, instance_principals_denied`;
  await clearInstanceAudit();
});

/** One terminal initial step, so `createInstance` returns a completed instance with no transition to drive. */
const body = (): ProcessBody =>
  ({
    key: "rrv",
    label: { en: "RRV" },
    baseLocale: "en",
    fields: [{ id: "field_x", key: "x", label: { en: "x" }, type: "string" }],
    workflow: {
      initialStep: "step_done",
      steps: [{ id: "step_done", key: "done", label: { en: "Done" }, type: "task", terminal: true }],
    },
  }) as unknown as ProcessBody;

const COLUMNS: ReportColumn[] = [{ type: "field", fieldId: "field_x" as FieldId }];

/**
 * A process, a `read` grant on it for the viewer's role, and a report the
 * viewer may execute. Every instance is started by the owner, so the viewer
 * reaches one only through a principal a test appends.
 */
async function fixture(count: number): Promise<{ processId: ProcessId; reportId: string; ids: InstanceId[] }> {
  const processId = pid();
  const v = await publishBody(processId, body(), reg, dataSourceReg);
  const ids: InstanceId[] = [];
  for (let i = 0; i < count; i++) {
    const inst = await createInstance(
      v.definition,
      { processId, version: v.version, startedBy: owner.id, data: { field_x: `v${i}` } as Instance["data"] },
      sql,
    );
    ids.push(inst.instanceId);
  }
  await writeGrant({ role: READ_ROLE, permission: "read", scope: { type: "process", config: { processId } } }, sql);
  // Both readers are viewers: membership is gate one and this file tests
  // gate three, so neither reader may fail on the wrong gate.
  const report = await createReport(owner, { processId, name: "R", columns: COLUMNS, viewers: [viewer.id, admin.id] }, sql);
  return { processId, reportId: report.reportId, ids };
}

const see = (instanceId: InstanceId, principal: string) =>
  withTransaction(sql, (tx) => appendInstancePrincipals(tx, instanceId, [principal]));

async function rowIds(reportId: string, actor: Actor): Promise<string[]> {
  const result = await executeReport(reportId, actor, sql);
  return (result?.rows ?? []).map((r) => r.instanceId as string);
}

test.skipIf(!DB)("a viewer sees only the rows they may see; the operator sees every one", async () => {
  const { reportId, ids } = await fixture(3);
  await see(ids[0]!, viewer.id);

  expect(await rowIds(reportId, viewer)).toEqual([ids[0]!]);
  expect((await rowIds(reportId, admin)).sort()).toEqual([...ids].sort());

  // "A viewer with process read access gets the full table": a viewer who may
  // see every match reads every row, so the narrowing subtracts nothing.
  await see(ids[1]!, viewer.id);
  await see(ids[2]!, viewer.id);
  expect((await rowIds(reportId, viewer)).sort()).toEqual([...ids].sort());
});

test.skipIf(!DB)("a revoked viewer loses one row and keeps the rest", async () => {
  const { reportId, ids } = await fixture(3);
  await see(ids[0]!, viewer.id);
  await see(ids[1]!, viewer.id);
  await revokeVisibility(ids[0]!, viewer.id, admin, sql);

  expect(await rowIds(reportId, viewer)).toEqual([ids[1]!]);
});

test.skipIf(!DB)("a revoked viewer holding the current claim keeps that row while the instance runs", async () => {
  const { reportId, processId, ids } = await fixture(1);
  await see(ids[0]!, viewer.id);
  // A running instance: the fixture's own rows are terminal, so this one starts at a task step.
  const runningBody = { ...body(), workflow: { initialStep: "step_run", steps: [{ id: "step_run", key: "run", label: { en: "Run" }, type: "task", paths: [{ id: "path_rd", key: "rd", label: "Rd", to: "step_done", trigger: "manual" }] }, { id: "step_done", key: "done", label: { en: "Done" }, type: "task", terminal: true }] } } as unknown as ProcessBody;
  const v = await publishBody(processId, runningBody, reg, dataSourceReg);
  const running = await createInstance(v.definition, { processId, version: v.version, startedBy: owner.id, data: { field_x: "run" } as Instance["data"] }, sql);
  await see(running.instanceId, viewer.id);
  await revokeVisibility(running.instanceId, viewer.id, admin, sql);
  // A live claim outranks the revocation, the rule the list and the direct
  // read already carry. Written onto the row directly: nothing else claims it.
  await sql`UPDATE instances SET body = jsonb_set(body, '{assignment}', ${{ candidates: [], claimedBy: viewer.id }}) WHERE instance_id = ${running.instanceId}`;

  expect(await rowIds(reportId, viewer)).toContain(running.instanceId);
});

test.skipIf(!DB)("a revoked viewer's leftover claim on a completed instance does not keep the row", async () => {
  const { reportId, ids } = await fixture(2);
  await see(ids[0]!, viewer.id);
  await see(ids[1]!, viewer.id);
  await revokeVisibility(ids[0]!, viewer.id, admin, sql);
  await sql`UPDATE instances SET body = jsonb_set(body, '{assignment}', ${{ candidates: [], claimedBy: viewer.id }}) WHERE instance_id = ${ids[0]!}`;

  expect(await rowIds(reportId, viewer)).toEqual([ids[1]!]);
});

test.skipIf(!DB)("the CSV export holds exactly the rows the table holds", async () => {
  const { reportId, ids } = await fixture(3);
  await see(ids[0]!, viewer.id);

  const table = await executeReport(reportId, viewer, sql);
  const csv = reportResultToCsv(table!);
  // One header line plus one data line: the two rows the viewer cannot see
  // never reach the renderer.
  expect(csv.trimEnd().split("\n")).toHaveLength(2);
  expect(csv).toContain("v0");
  expect(csv).not.toContain("v1");
});

test.skipIf(!DB)("a preview narrows per row the way a saved execution does", async () => {
  const { processId, ids } = await fixture(3);
  await see(ids[0]!, viewer.id);

  const preview = await previewReportDraft({ processId, query: {}, columns: COLUMNS }, viewer, sql);
  expect(preview.rows.map((r) => r.instanceId)).toEqual([ids[0]!]);
});

/** One real instance plus `total - 1` clones from a single bulk insert. Returns every id. */
async function bulkFixture(total: number): Promise<{ processId: ProcessId; reportId: string; ids: string[] }> {
  const { processId, reportId, ids } = await fixture(1);
  const clones = await cloneInstances(sql, ids[0]!, total - 1);
  return { processId, reportId, ids: [ids[0]!, ...clones] };
}

test.skipIf(!DB)("truncation reports the narrowed set, not the matched one", async () => {
  // REPORT_ROW_LIMIT is 1000. 1010 instances match; the viewer sees 1001 of them.
  const { processId, reportId, ids } = await bulkFixture(1010);
  await addPrincipalToProcess(sql, processId, viewer.id);
  for (const id of ids.slice(1001)) {
    await sql`DELETE FROM instance_principals WHERE instance_id = ${id} AND principal = ${viewer.id}`;
  }

  const over = await executeReport(reportId, viewer, sql);
  expect(over?.rows).toHaveLength(REPORT_ROW_LIMIT);
  expect(over?.truncated).toBe(true);

  // Narrowed to exactly 1000: the 1010 matched rows no longer decide `truncated`.
  await sql`DELETE FROM instance_principals WHERE instance_id = ${ids[1000]!} AND principal = ${viewer.id}`;
  const exact = await executeReport(reportId, viewer, sql);
  expect(exact?.rows).toHaveLength(REPORT_ROW_LIMIT);
  expect(exact?.truncated).toBe(false);
});

test.skipIf(!DB)("a report over 1200 instances returns the report row limit and truncated, as operator and as grant holder", async () => {
  const { processId, reportId } = await bulkFixture(1200);
  await addPrincipalToProcess(sql, processId, viewer.id);

  const asAdmin = await executeReport(reportId, admin, sql);
  expect(asAdmin?.rows).toHaveLength(REPORT_ROW_LIMIT);
  expect(asAdmin?.truncated).toBe(true);

  const asViewer = await executeReport(reportId, viewer, sql);
  expect(asViewer?.rows).toHaveLength(REPORT_ROW_LIMIT);
  expect(asViewer?.truncated).toBe(true);
});

test.skipIf(!DB)("queryInstances narrows with visibleTo and returns every match without it", async () => {
  const { processId, ids } = await fixture(3);
  await see(ids[0]!, viewer.id);

  const narrowed = await queryInstances(
    { processId, visibleTo: { actorId: viewer.id, principals: [viewer.id, READ_ROLE] } },
    { limit: 10 },
    sql,
  );
  expect(narrowed.items.map((i) => i.instanceId)).toEqual([ids[0]!]);

  const wide = await queryInstances({ processId }, { limit: 10 }, sql);
  expect(wide.items).toHaveLength(3);
});

test.skipIf(!DB)("the instance.query data source keeps today's rows, since it passes no visibleTo", async () => {
  const { processId, ids } = await fixture(2);
  // One instance names the viewer, the other names nobody. The handler builds
  // no `visibleTo`, so it offers both: it resolves options for a form, not
  // rows for a reader.
  await see(ids[0]!, viewer.id);

  const handler = createDefaultDataSourceRegistry().get(INSTANCE_QUERY_DATA_SOURCE_TYPE)!;
  const options = await handler.resolve({
    config: { processId, statuses: ["running", "completed"], labelFieldId: "field_x" },
    instance: { id: "inst_reader_stub" as InstanceId, processId: "proc_reader_stub" as ProcessId, data: {} as Instance["data"], baseLocale: "en" },
    db: sql,
  });
  expect(options.map((o) => o.value).sort()).toEqual([...ids].sort());
});
