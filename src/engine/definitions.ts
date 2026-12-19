/**
 * Definition store: persist published versions and resolve an instance's frozen
 * body from its {processId, version} pin. This is the production backing for the
 * resolution/timer workers' injected `resolveBody`.
 *
 * Publish is immutable and idempotent-on-identical: validate the structure
 * (`validateStructure`, `src/validate.ts`) -> hash -> if a version with that
 * hash exists for the processId return it (no-op), else validate the
 * references (`validateReferences`, same module) and the cross-process/
 * chaining wiring below, assign the next monotonic version and insert. The
 * (process_id, version) PK forbids a body overwrite.
 *
 * Publish is the enforcement point for every check an unbypassable-check
 * criterion places here rather than in `definition.ts` — see
 * `definition-contract`'s placement requirement.
 */

import { SQL } from "bun";
import {
  processBody,
  collectFieldsDeep,
  typeMatches,
  expectedTypeLabel,
  type ProcessBody,
  type ProcessId,
  type ProcessVersion,
  type LocalizedText,
  type LocaleCode,
  type FieldDef,
  type Literal,
} from "../schema/definition.js";
import { DurationValidationError, CompileValidationError } from "../schema/compile.js";
import { definitionHash, contractSignature } from "../schema/hash.js";
import { checkSubprocessChildRefs, checkProcessChainingTarget, type CelIssue } from "../cel/check.js";
import { collect, type RegistryIssue } from "./registry-check.js";
import { sql } from "./store.js";
import type { ResolveBody } from "./resolution.js";
import {
  createStaticAssignmentRegistry,
  describeTypeNames,
  PROCESS_START_ACTION_TYPE,
  INSTANCE_TRANSITION_ACTION_TYPE,
  type Registry,
  type DataSourceRegistry,
  type AssignmentRegistry,
  type RegistryDescription,
} from "./registry.js";
import { validateStructure, validateReferences } from "../validate.js";
import { ZodError } from "zod";
import { getGroupScopes } from "../auth/groups.js";
import { requirePermission } from "../auth/authorize.js";
import type { Actor } from "../cel/eval.js";
import { INSTANCE_QUERY_DATA_SOURCE_TYPE, type InstanceQueryDataSourceConfig } from "./instance-query-source.js";

/** Resolve the newest child version whose contract signature equals `contractRef`. */
export type ResolveLatestByContract = (
  processId: ProcessId,
  contractRef: string,
) => Promise<{ version: number; body: ProcessBody } | undefined>;

/** Resolve the newest published version for a processId, regardless of contract. */
export type ResolveLatest = (processId: ProcessId) => Promise<{ version: number; body: ProcessBody } | undefined>;

/** A subprocess step's wiring is invalid against the child it references. */
export class CrossProcessValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CrossProcessValidationError";
  }
}

/**
 * A body about to be published carries an expression the engine cannot evaluate.
 * Every located issue is retained, not just the first, so one publish surfaces one
 * publish's worth of fixes.
 */
export class CelValidationError extends Error {
  constructor(readonly issues: CelIssue[]) {
    super(issues.map((i) => `${i.loc}: ${i.message} (${JSON.stringify(i.src)})`).join("; "));
    this.name = "CelValidationError";
  }
}

/**
 * Shared shape for every publish-time registry-validation error: same
 * "every located issue, not just the first" contract, differing only in
 * `name`.
 */
class RegistryValidationErrorBase extends Error {
  constructor(
    readonly issues: RegistryIssue[],
    name: string,
  ) {
    super(issues.map((i) => `${i.loc}: ${i.message} (type '${i.type}')`).join("; "));
    this.name = name;
  }
}

/**
 * A body about to be published carries an action whose `type` is not
 * registered, or whose `config` violates its handler's declared
 * `configSchema`.
 */
export class RegistryValidationError extends RegistryValidationErrorBase {
  constructor(issues: RegistryIssue[]) {
    super(issues, "RegistryValidationError");
  }
}

/**
 * A body about to be published carries a step whose `assignment.strategy.type`
 * is not registered, or whose `config` violates that strategy's declared
 * `configSchema`.
 */
export class AssignmentRegistryValidationError extends RegistryValidationErrorBase {
  constructor(issues: RegistryIssue[]) {
    super(issues, "AssignmentRegistryValidationError");
  }
}

/**
 * A body about to be published carries a data source whose `type` is not
 * registered, or whose `config` violates that type's declared `configSchema`.
 */
export class DataSourceRegistryValidationError extends RegistryValidationErrorBase {
  constructor(issues: RegistryIssue[]) {
    super(issues, "DataSourceRegistryValidationError");
  }
}

function parseBody(raw: unknown): ProcessBody {
  return processBody.parse(typeof raw === "string" ? JSON.parse(raw) : raw);
}

/** One `allowedGroups` entry that does not exist in the groups store, or whose scope does not permit the publishing process. */
export interface GroupScopeIssue {
  groupId: string;
  reason: "not-found" | "scope-mismatch";
}

/**
 * A body about to be published carries an `allowedGroups` entry naming no
 * group in the store, or a `"processes"`-scoped group that does not list this
 * process. Every located issue is retained, matching the other publish-time
 * validation errors' "every issue, not just the first" contract.
 */
export class GroupScopeValidationError extends Error {
  constructor(readonly issues: GroupScopeIssue[]) {
    super(issues.map((i) => `'${i.groupId}': ${i.reason}`).join("; "));
    this.name = "GroupScopeValidationError";
  }
}

/**
 * One reference an `"instance.query"` data source, or an `instance.transition`
 * action, makes into its target process that not every version holding a live
 * instance carries. Reports rather than rejects: the population it reads keeps
 * moving after publish — `createProcessInstance` accepts an explicit version,
 * and migration moves instances between versions. See `cross-process-
 * validation`'s "Step and field references are reported against the versions
 * holding live instances".
 *
 * `dataSourceId` is optional: an `instance.transition` action's `pathId`
 * finding names no data source, because an action is not one. A reader falls
 * back to `loc` when it is absent.
 */
export interface PublishFinding {
  loc: string;
  dataSourceId?: string;
  referenceKind: "step" | "field" | "path";
  reference: string;
  carriedByVersions: number[];
  liveInstanceCountOutsideCarryingVersions: number;
}

/**
 * `publishBody`'s return type: the published version, together with the
 * publish's findings. An intersection, not a wrapper — the roughly
 * twenty-five existing callers that ignore `findings` compile unchanged. See
 * `definition-store`'s "Publish returns its findings beside the version".
 */
export type PublishResult = ProcessVersion & { findings: PublishFinding[] };

/**
 * Publish-time group-scope check (`group-scope-validation`): every entry in
 * the compiled body's `allowedGroups` must name a group the store holds, whose
 * scope permits `processId`. A third DB-resolving check, alongside
 * `validateCrossProcess`/`validateProcessChaining`, at the same placement —
 * after the hash-hit no-op return, using the same per-request `db`.
 */
async function validateGroupScope(body: ProcessBody, processId: ProcessId, db: SQL): Promise<void> {
  const groupIds = body.allowedGroups ?? [];
  if (groupIds.length === 0) return;
  const scopes = await getGroupScopes(groupIds, db);
  const issues: GroupScopeIssue[] = [];
  for (const groupId of groupIds) {
    const scope = scopes.get(groupId);
    if (!scope) {
      issues.push({ groupId, reason: "not-found" });
    } else if (scope.type === "processes" && !scope.processIds.includes(processId)) {
      issues.push({ groupId, reason: "scope-mismatch" });
    }
  }
  if (issues.length > 0) throw new GroupScopeValidationError(issues);
}

/**
 * "list" holds `string[]`, "group" holds a nested object — neither
 * compares at the JSON level. Every other declared field type is scalar,
 * including a custom field-type plugin envelope (`FieldDef.type` is
 * `BaseFieldType | Plugin`), which the spec names no rejection for.
 */
function isNonScalarFieldType(type: unknown): boolean {
  return type === "list" || type === "group";
}

/**
 * In-process (5.5): a `valueFromField` names a field of the PUBLISHING body's
 * own catalog, not the target's, so this needs no DB round trip — unlike the
 * compared field's own type check, which resolves against the target
 * process's live-instance catalog. Runs at the same placement as the other
 * in-process data-source checks (merged into `dataSourceIssues`, before CEL
 * and the DB-resolving checks), since `configSchema.parse()` alone cannot see
 * the surrounding `ProcessBody` a field id resolves against. See
 * `instance-query-data-source`'s "A valueFromField reference resolves to a
 * scalar field of the reading process".
 */
function checkInstanceQueryValueFromField(body: ProcessBody): RegistryIssue[] {
  const catalog = new Map(collectFieldsDeep(body.fields).map((f) => [f.id as string, f]));
  const issues: RegistryIssue[] = [];
  (body.dataSources ?? []).forEach((dataSource, i) => {
    if (dataSource.type !== INSTANCE_QUERY_DATA_SOURCE_TYPE) return;
    const config = dataSource.config as InstanceQueryDataSourceConfig;
    (config.where ?? []).forEach((entry, wi) => {
      if (entry.valueFromField === undefined) return;
      const loc = `dataSources[${i}].config.where[${wi}].valueFromField`;
      const field = catalog.get(entry.valueFromField);
      if (!field) {
        issues.push({ loc, type: dataSource.type, message: `valueFromField '${entry.valueFromField}' does not resolve to a field of the publishing process's own catalog` });
      } else if (isNonScalarFieldType(field.type)) {
        issues.push({ loc, type: dataSource.type, message: `valueFromField '${entry.valueFromField}' resolves to a non-scalar field ('${field.type}')` });
      }
    });
  });
  return issues;
}

/** Per target-process version, its running ("live") instance count. */
async function liveVersionCounts(targetProcessId: ProcessId, db: SQL): Promise<{ version: number; runningCount: number }[]> {
  // Projection, filter and GROUP BY all name columns of instances_selection_col_idx,
  // which makes this an index-only scan — measured 1.549 -> 0.343 ms at 200k rows.
  const rows = (await db`
    SELECT version, COUNT(*)::int AS cnt
    FROM instances
    WHERE process_id = ${targetProcessId} AND status = 'running'
    GROUP BY version
  `) as { version: number; cnt: number }[];
  return rows.map((r) => ({ version: Number(r.version), runningCount: Number(r.cnt) }));
}

/** One literal a `where` entry compares against, with the location of the `value` (or `value[k]`) that holds it. */
type ComparedLiteral = { loc: string; value: Literal };

/**
 * The literals of one `where` entry: its `value`, or each member of an `in`
 * list. A `null` is exempt, and a `valueFromField` entry has no `value`, so
 * both add nothing.
 */
function comparedLiterals(valueLoc: string, value: Literal | undefined): ComparedLiteral[] {
  const members = Array.isArray(value) ? value.map((v, k) => ({ loc: `${valueLoc}[${k}]`, value: v })) : [{ loc: valueLoc, value }];
  return members.filter((m): m is ComparedLiteral => m.value !== undefined && m.value !== null);
}

/**
 * 5.1 + 5.2 + 5.3: the DB-resolving checks over every `"instance.query"` data
 * source. Resolves `processId` against the target's published versions
 * (rejecting an unresolvable one — self-reference always excepted, since the
 * process being published right now has not necessarily persisted a prior
 * version to resolve against). Then checks every step/field reference
 * against the versions of the target holding a live (running) instance:
 * reporting a `PublishFinding` for a reference not carried by every such
 * version, and rejecting outright when a compared field's declared type is
 * non-scalar in a version that does carry it. It also rejects a compared
 * literal that no carrying version admits through `typeMatches`: a literal of
 * the wrong type never equals a stored value. See `cross-process-validation`.
 */
async function validateInstanceQueryReferences(
  body: ProcessBody,
  processId: ProcessId,
  resolvers: { resolveBody: ResolveBody; resolveLatest: ResolveLatest },
  db: SQL,
): Promise<PublishFinding[]> {
  const findings: PublishFinding[] = [];

  for (const [i, dataSource] of (body.dataSources ?? []).entries()) {
    if (dataSource.type !== INSTANCE_QUERY_DATA_SOURCE_TYPE) continue;
    const loc = `dataSources[${i}]`;
    const config = dataSource.config as InstanceQueryDataSourceConfig;
    const targetProcessId = config.processId as ProcessId;

    // 5.1
    if (targetProcessId !== processId) {
      const target = await resolvers.resolveLatest(targetProcessId);
      if (!target) {
        throw new CrossProcessValidationError(
          `data source '${dataSource.id}' at '${loc}' references process '${targetProcessId}' which is not published`,
        );
      }
    }

    // The versions holding a live instance — the union 5.2/5.3 resolve against.
    const counts = await liveVersionCounts(targetProcessId, db);
    const versionBodies = new Map<number, ProcessBody>();
    for (const c of counts) {
      const resolved = await resolvers.resolveBody(targetProcessId, c.version);
      if (resolved) versionBodies.set(c.version, resolved);
    }

    type Ref = { kind: "step" | "field"; id: string; refLoc: string; isComparedField: boolean; literals: ComparedLiteral[] };
    const refs: Ref[] = [];
    (config.stepIds ?? []).forEach((id, si) => refs.push({ kind: "step", id, refLoc: `${loc}.config.stepIds[${si}]`, isComparedField: false, literals: [] }));
    (config.where ?? []).forEach((w, wi) =>
      refs.push({
        kind: "field",
        id: w.fieldId,
        refLoc: `${loc}.config.where[${wi}].fieldId`,
        isComparedField: true,
        literals: comparedLiterals(`${loc}.config.where[${wi}].value`, w.value),
      }),
    );
    refs.push({ kind: "field", id: config.labelFieldId, refLoc: `${loc}.config.labelFieldId`, isComparedField: false, literals: [] });
    Object.entries(config.attributes ?? {}).forEach(([key, id]) =>
      refs.push({ kind: "field", id, refLoc: `${loc}.config.attributes.${key}`, isComparedField: false, literals: [] }),
    );

    for (const ref of refs) {
      const carrying: number[] = [];
      const carryingFields: FieldDef[] = [];
      let nonScalarInCarrying = false;
      for (const [version, vBody] of versionBodies) {
        const carries =
          ref.kind === "step"
            ? vBody.workflow.steps.some((s) => (s.id as string) === ref.id)
            : collectFieldsDeep(vBody.fields).some((f) => (f.id as string) === ref.id);
        if (!carries) continue;
        carrying.push(version);
        if (ref.isComparedField) {
          const field = collectFieldsDeep(vBody.fields).find((f) => (f.id as string) === ref.id)!;
          carryingFields.push(field);
          if (isNonScalarFieldType(field.type)) nonScalarInCarrying = true;
        }
      }

      // 5.3: rejects where the reference check below only reports — a
      // resolved field's declared type is a fact about the catalog, wrong in
      // every version declaring it that way.
      if (ref.isComparedField && carrying.length > 0 && nonScalarInCarrying) {
        throw new CrossProcessValidationError(
          `data source '${dataSource.id}' at '${ref.refLoc}' compares field '${ref.id}', declared non-scalar in a live version of '${targetProcessId}'`,
        );
      }

      // A literal one carrying version admits can still match there, so a
      // field retyped between two live versions stays publishable. A literal
      // none admits never equals a stored value. A reference no live version
      // carries has no field to test against, so it keeps the finding alone.
      if (carryingFields.length > 0) {
        for (const literal of ref.literals) {
          if (carryingFields.some((field) => typeMatches(field, literal.value))) continue;
          const declared = [...new Set(carryingFields.map((field) => expectedTypeLabel(field)))].join(", ");
          throw new CrossProcessValidationError(
            `data source '${dataSource.id}' at '${literal.loc}' compares field '${ref.id}' with ${JSON.stringify(literal.value)}, which no live version of '${targetProcessId}' admits (declared: ${declared})`,
          );
        }
      }

      const missingVersions = counts.filter((c) => !carrying.includes(c.version));
      const carriedByEveryLiveVersion = counts.length > 0 && missingVersions.length === 0;
      if (!carriedByEveryLiveVersion) {
        findings.push({
          loc: ref.refLoc,
          dataSourceId: dataSource.id,
          referenceKind: ref.kind,
          reference: ref.id,
          carriedByVersions: carrying,
          liveInstanceCountOutsideCarryingVersions: missingVersions.reduce((sum, c) => sum + c.runningCount, 0),
        });
      }
    }
  }

  return findings;
}

/** Shape of an `instance.transition` action's config — see `handlers/instance-transition.ts`. Kept local rather than imported: the handler file imports `createDefinitionStore` from this module, so a value import back would cycle (a type-only import would not, but this keeps the same avoidance this module already applies to `PROCESS_START_ACTION_TYPE`). */
type InstanceTransitionActionConfig = { processId: string; instanceIdField: string; pathId: string };

/**
 * Publish-time checks over every `instance.transition` action
 * (`cross-process-validation`'s three `instance.transition` requirements).
 *
 * `processId` resolves against the published processes, rejecting an
 * unresolved one — self-targeting excepted, the same exception
 * `validateInstanceQueryReferences` makes for `"instance.query"`.
 *
 * `instanceIdField` resolves against the PUBLISHING body's own catalog, a
 * fact in hand at publish time that does not move afterwards. A typo here
 * would otherwise dead-letter every delivery, one instance at a time, with
 * nothing said at publish time — so this rejects rather than reports.
 *
 * `instanceIdField` also binds to a data source of type `"instance.query"`
 * over the action's `processId` (`cross-process-validation`'s "An
 * instance.transition action's instanceIdField binds to an instance query
 * over the action's process"). The submit-time option check then admits only
 * an id that source offers. This rejects too: the body in hand names the
 * binding, and delivery does not recheck it. A hash-hit re-publish returns
 * before this runs.
 *
 * `pathId` resolves into the target process, against the versions holding
 * live instances — the same reporting rule, and the same reason, the
 * `"instance.query"` step/field references above follow: the population a
 * publish-time check reads keeps moving after the check.
 */
async function validateInstanceTransitionReferences(
  body: ProcessBody,
  processId: ProcessId,
  resolvers: { resolveBody: ResolveBody; resolveLatest: ResolveLatest },
  db: SQL,
): Promise<PublishFinding[]> {
  const findings: PublishFinding[] = [];
  const fields = collectFieldsDeep(body.fields);
  const catalog = new Set(fields.map((f) => f.id as string));
  const sites = collect(body).filter((s) => s.action.type === INSTANCE_TRANSITION_ACTION_TYPE);
  // One live-count query per target process, not per action site: two actions
  // naming the same target otherwise run the same aggregate twice. The bodies
  // those counts resolve come from `resolveBody`'s own cache already.
  const countsByProcess = new Map<string, { version: number; runningCount: number }[]>();

  for (const { action, loc } of sites) {
    const config = action.config as InstanceTransitionActionConfig;
    const targetProcessId = config.processId as ProcessId;

    // 3.3
    if (targetProcessId !== processId) {
      const target = await resolvers.resolveLatest(targetProcessId);
      if (!target) {
        throw new CrossProcessValidationError(
          `instance.transition action at '${loc}' references process '${targetProcessId}' which is not published`,
        );
      }
    }

    // 3.4
    if (!catalog.has(config.instanceIdField)) {
      throw new CrossProcessValidationError(
        `instance.transition action at '${loc}' names instanceIdField '${config.instanceIdField}' which the publishing body's own catalog does not declare`,
      );
    }

    // 3.6: the field's value is restricted by its bound `instance.query`
    // source, whose submit-time option check admits only the ids it offers.
    const field = fields.find((f) => f.id === config.instanceIdField);
    const bound = field?.dataSource ? (body.dataSources ?? []).find((d) => d.id === field.dataSource) : undefined;
    if (!bound) {
      throw new CrossProcessValidationError(
        `instance.transition action at '${loc}' names instanceIdField '${config.instanceIdField}' which is bound to no data source in the publishing body; bind it to an '${INSTANCE_QUERY_DATA_SOURCE_TYPE}' source over process '${targetProcessId}'`,
      );
    }
    if (bound.type !== INSTANCE_QUERY_DATA_SOURCE_TYPE) {
      throw new CrossProcessValidationError(
        `instance.transition action at '${loc}' names instanceIdField '${config.instanceIdField}' bound to data source '${bound.id}' of type '${bound.type}', not '${INSTANCE_QUERY_DATA_SOURCE_TYPE}'`,
      );
    }
    const boundProcessId = (bound.config as InstanceQueryDataSourceConfig).processId as string;
    if (boundProcessId !== targetProcessId) {
      throw new CrossProcessValidationError(
        `instance.transition action at '${loc}' names instanceIdField '${config.instanceIdField}' bound to data source '${bound.id}' over process '${boundProcessId}', not the action's process '${targetProcessId}'`,
      );
    }

    // 3.5
    let counts = countsByProcess.get(targetProcessId);
    if (!counts) {
      counts = await liveVersionCounts(targetProcessId, db);
      countsByProcess.set(targetProcessId, counts);
    }
    const carrying: number[] = [];
    for (const c of counts) {
      const vBody = await resolvers.resolveBody(targetProcessId, c.version);
      if (vBody && vBody.workflow.steps.some((s) => (s.paths ?? []).some((p) => (p.id as string) === config.pathId))) {
        carrying.push(c.version);
      }
    }
    const missingVersions = counts.filter((c) => !carrying.includes(c.version));
    const carriedByEveryLiveVersion = counts.length > 0 && missingVersions.length === 0;
    if (!carriedByEveryLiveVersion) {
      findings.push({
        loc,
        referenceKind: "path",
        reference: config.pathId,
        carriedByVersions: carrying,
        liveInstanceCountOutsideCarryingVersions: missingVersions.reduce((sum, c) => sum + c.runningCount, 0),
      });
    }
  }

  return findings;
}

/**
 * 5.4: the publishing actor must hold `read` on every `"instance.query"`
 * data source's target process, and on every `instance.transition` action's
 * target process. Both site kinds check the same `read` permission first,
 * collected together and checked once per target process per publish. The
 * second kind carries a further gate, `validateInstanceTransitionWriteGrant`,
 * because it mutates a live instance of the target. Skipped entirely when
 * `actor` is absent — the publish entry point runs actor-free by default; see
 * `cross-process-validation`'s "The publishing author holds a read grant on
 * the target process".
 */
async function validateCrossProcessReadGrant(body: ProcessBody, actor: Actor | undefined, db: SQL): Promise<void> {
  if (!actor) return;
  const targetProcessIds = new Set<string>();
  for (const dataSource of body.dataSources ?? []) {
    if (dataSource.type !== INSTANCE_QUERY_DATA_SOURCE_TYPE) continue;
    targetProcessIds.add((dataSource.config as InstanceQueryDataSourceConfig).processId as string);
  }
  for (const { action } of collect(body).filter((s) => s.action.type === INSTANCE_TRANSITION_ACTION_TYPE)) {
    targetProcessIds.add((action.config as InstanceTransitionActionConfig).processId);
  }
  for (const targetProcessId of targetProcessIds) {
    await requirePermission(actor, "read", targetProcessId as ProcessId, db);
  }
}

/**
 * The publishing actor must hold `migrate` on every `instance.transition`
 * action's target process, checked once per target process. A self-targeting
 * action gets no exemption. `requirePermission` answers `migrate` from the
 * global developer role or a stored grant alone: neither the operator role nor
 * a Reader list entry stands in. An `"instance.query"` source adds no target
 * here and keeps the read gate alone. Skipped when `actor` is absent, like the
 * read grant; see `cross-process-validation`'s "The publishing author holds
 * migrate on an instance.transition target".
 */
async function validateInstanceTransitionWriteGrant(body: ProcessBody, actor: Actor | undefined, db: SQL): Promise<void> {
  if (!actor) return;
  const targetProcessIds = new Set<string>();
  for (const { action } of collect(body).filter((s) => s.action.type === INSTANCE_TRANSITION_ACTION_TYPE)) {
    targetProcessIds.add((action.config as InstanceTransitionActionConfig).processId);
  }
  for (const targetProcessId of targetProcessIds) {
    await requirePermission(actor, "migrate", targetProcessId as ProcessId, db);
  }
}

/**
 * Publish-time cross-process check: every subprocess step must reference a
 * resolvable, contracted child and map only into that child's declared inputs.
 * Throws before any persist; child-first ordering falls out of resolvability.
 */
async function validateCrossProcess(
  body: ProcessBody,
  resolvers: { resolveBody: ResolveBody; resolveLatestByContract: ResolveLatestByContract },
): Promise<void> {
  // Collected across every subprocess step, then thrown once: matches
  // CelValidationError's contract of surfacing every located issue, not just the
  // first. The inputMapping/resolvability checks above keep their existing
  // early-throw behavior — an unresolvable child makes its output schema
  // unknowable anyway, so that error should surface first regardless.
  const celIssues: CelIssue[] = [];

  for (const [stepIndex, s] of body.workflow.steps.entries()) {
    const spec = s.subprocess;
    if (!spec) continue;

    let child: ProcessBody | undefined;
    if (spec.versionBinding === "pinned") {
      child = await resolvers.resolveBody(spec.processId, spec.pinnedVersion!);
    } else {
      const r = await resolvers.resolveLatestByContract(spec.processId, spec.contractRef!);
      child = r?.body;
    }
    if (!child) {
      const ref = spec.versionBinding === "pinned" ? `version ${spec.pinnedVersion}` : `contractRef ${spec.contractRef}`;
      throw new CrossProcessValidationError(
        `subprocess step '${s.key}' references child '${spec.processId}' (${ref}) which is not published`,
      );
    }
    if (!child.contract) {
      throw new CrossProcessValidationError(
        `subprocess step '${s.key}' references child '${spec.processId}' which declares no contract`,
      );
    }
    const inputs = new Set<string>(child.contract.inputFields ?? []);
    for (const target of Object.keys(spec.inputMapping)) {
      if (!inputs.has(target)) {
        throw new CrossProcessValidationError(
          `subprocess step '${s.key}' maps into child field '${target}', not in child '${spec.processId}' contract.inputFields`,
        );
      }
    }

    celIssues.push(...checkSubprocessChildRefs(body, stepIndex, child));
  }

  if (celIssues.length > 0) throw new CelValidationError(celIssues);
}

/**
 * Publish-time subprocess cycle check: a depth-first walk from `body`'s
 * subprocess steps through every child they reach, resolved as
 * `validateCrossProcess` resolves them. Reaching `processId` again, at any
 * version, is a cycle; the error names the chain of process ids. A grandchild
 * that no longer resolves is skipped. `process.start` actions are not followed.
 */
async function validateSubprocessCycle(
  processId: ProcessId,
  body: ProcessBody,
  resolvers: { resolveBody: ResolveBody; resolveLatestByContract: ResolveLatestByContract },
): Promise<void> {
  const visited = new Set<string>();
  const walk = async (b: ProcessBody, chain: string[]): Promise<void> => {
    for (const { subprocess: spec } of b.workflow.steps) {
      if (!spec) continue;
      const next = [...chain, spec.processId];
      if (spec.processId === processId) throw new CrossProcessValidationError(`subprocess cycle: ${next.join(" → ")}`);
      const child =
        spec.versionBinding === "pinned"
          ? { version: spec.pinnedVersion!, body: await resolvers.resolveBody(spec.processId, spec.pinnedVersion!) }
          : await resolvers.resolveLatestByContract(spec.processId, spec.contractRef!);
      if (!child?.body) continue;
      const key = `${spec.processId}@${child.version}`;
      if (visited.has(key)) continue;
      visited.add(key);
      await walk(child.body, next);
    }
  };
  await walk(body, [processId]);
}

/**
 * Publish-time process-chaining check: every `process.start` action must
 * reference a resolvable process, and map only into that process's declared
 * fields. Unlike the subprocess check above, no `contract` is required — a
 * chain target declares none — and the walk covers all five action
 * positions `collect` visits, not one step-level field, since `process.start`
 * is an ordinary action an author may place anywhere.
 *
 * Resolves every site's target first, building `targetsByLoc`, then delegates
 * the field-membership comparison to `checkProcessChainingTarget`
 * (`src/cel/check.ts`) over all of them at once — collecting issues from
 * every site rather than stopping at the first. The thrown message still
 * names only the first collected issue, in `collect()` order, matching
 * today's single-violation reporting.
 */
async function validateProcessChaining(body: ProcessBody, resolvers: { resolveLatest: ResolveLatest }): Promise<void> {
  const sites = collect(body).filter((s) => s.action.type === PROCESS_START_ACTION_TYPE);

  const targetsByLoc: Record<string, ProcessBody> = {};
  for (const { action, loc } of sites) {
    const config = action.config as { processId?: string };
    const target = config.processId ? await resolvers.resolveLatest(config.processId as ProcessId) : undefined;
    if (!target) {
      throw new CrossProcessValidationError(
        `process.start action at '${loc}' references process '${config.processId}' which is not published`,
      );
    }
    targetsByLoc[loc] = target.body;
  }

  const issues = checkProcessChainingTarget(body, targetsByLoc);
  if (issues.length > 0) {
    const first = issues[0];
    throw new CrossProcessValidationError(`process.start action at '${first.loc}': ${first.message}`);
  }
}

/**
 * Publish an authored body: compile it (cancel-sink injection), hash the compiled
 * body, and persist it as an immutable version. An identical body already
 * published for this processId is a no-op returning the existing version;
 * otherwise the body's expressions and subprocess wiring are validated and the
 * next monotonic version is assigned.
 *
 * A body carrying an invalid expression is rejected here rather than at runtime,
 * where the failure is silent and per-instance: a broken guard is total, so it
 * evaluates false forever and parks the instance on a wait-state nothing reports;
 * a broken mapping throws inside outbox delivery, re-invoking the external handler
 * on each retry before dead-lettering and parking the parent. Neither is fixable
 * without a re-publish the pinned instances will not adopt.
 *
 * ponytail: MAX(version)+1 is check-then-insert; the (process_id, version) PK is
 * the backstop if two publishes race. v1 publish is not concurrent — a per-process
 * sequence only if that changes.
 */
export async function publishBody(
  processId: ProcessId,
  authoredBody: ProcessBody,
  registry: Registry,
  dataSourceRegistry: DataSourceRegistry,
  db: SQL = sql,
  assignmentRegistry: AssignmentRegistry = createStaticAssignmentRegistry(),
  // Trailing and optional so the ~25 existing callers compile unchanged. The
  // read-grant check in validateCrossProcessReadGrant and the migrate check
  // in validateInstanceTransitionWriteGrant run only when a caller supplies
  // this — every authorization gate otherwise sits at the HTTP route, which
  // these checks cannot: they gate on a process only the body names, resolved
  // after the route hands off. See `cross-process-validation`'s "The
  // publishing author holds a read grant on the target process" and "The
  // publishing author holds migrate on an instance.transition target".
  actor?: Actor,
): Promise<PublishResult> {
  // Structure first: the Zod gate, duration and the twelve structural checks,
  // via the module both this function and the studio's live validation
  // share (src/validate.ts). Reconstructed from the result rather than
  // re-running compileProcessBody, at the same precedence it has today:
  // duration beats structural beats a bare ZodError. The fourth branch is
  // the one reachable state the first three leave uncovered — a caught,
  // discarded exception unrelated to any Zod-detectable shape problem,
  // against a body that is otherwise Zod-valid.
  const structure = validateStructure(authoredBody);
  if (!structure.compiled) {
    if (structure.issues.length > 0) {
      if (structure.dimensions.structural === "ran") throw new CompileValidationError(structure.issues);
      throw new DurationValidationError(structure.issues);
    }
    if (structure.zodIssues.length > 0) throw new ZodError(structure.zodIssues);
    throw structure.discardedError;
  }
  const body = structure.compiled;
  const hash = definitionHash(body);

  const existing = (await db`SELECT version, definition_hash, status, published_at, body
    FROM definitions WHERE process_id = ${processId} AND definition_hash = ${hash}
    LIMIT 1`) as { version: number; status: string; published_at: string; body: unknown }[];
  if (existing.length > 0) {
    const row = existing[0];
    return {
      processId,
      version: row.version,
      definitionHash: hash,
      status: row.status as ProcessVersion["status"],
      publishedAt: new Date(row.published_at).toISOString(),
      definition: parseBody(row.body),
      // The hash-hit path returns before validation runs, so it computes no
      // findings — reporting a stale set from an earlier publish would be
      // worse than reporting none. See `definition-store`'s "An identical
      // re-publish returns an empty finding list".
      findings: [],
    };
  }

  // New version about to be inserted. Every remaining check runs on the
  // COMPILED body, so a step the compile pass injected is held to the same
  // rule as an authored one, and all of them sit AFTER the hash-hit return
  // above: a re-publish of a body that predates a tightening of any of them
  // stays a no-op rather than becoming an error for a version instances are
  // already pinned to. (Duration and structural validation cannot take this
  // position — they live inside validateStructure, ahead of the hash.)
  //
  // The three registry checks and the single-body CEL check run through
  // validateReferences, the stages src/validate.ts owns for every caller.
  // publishBody supplies no loaded child/chaining bodies here: its own
  // cross-process and chaining verdict comes from the separate,
  // DB-resolving step below, which runs checkSubprocessChildRefs/
  // checkProcessChainingTarget directly on what it resolves.
  const registryDescription: RegistryDescription = {
    actionTypes: describeTypeNames(registry),
    assignmentStrategyTypes: describeTypeNames(assignmentRegistry),
    dataSourceTypes: describeTypeNames(dataSourceRegistry),
  };
  const refs = validateReferences(body, {
    registryDescription,
    loadedChildren: {},
    targetsByLoc: {},
    registries: { registry, assignmentRegistry, dataSourceRegistry },
  });

  // Registry first: an unresolvable action type or an invalid config is a more
  // fundamental defect than a bad guard, and the check is in-process (no DB
  // round-trip, unlike cross-process validation below).
  const registryIssues = [...refs.actionTypeIssues, ...refs.actionConfigIssues];
  if (registryIssues.length > 0) throw new RegistryValidationError(registryIssues);

  // Same placement as the action registry check, immediately alongside it.
  const assignmentIssues = [...refs.assignmentTypeIssues, ...refs.assignmentConfigIssues];
  if (assignmentIssues.length > 0) throw new AssignmentRegistryValidationError(assignmentIssues);

  // Same placement again: in-process, no DB round-trip. checkInstanceQueryValueFromField
  // runs a second, body-aware pass over the same configs — a bare configSchema
  // refinement cannot see the surrounding ProcessBody a valueFromField id
  // resolves against.
  const dataSourceIssues = [...refs.dataSourceTypeIssues, ...refs.dataSourceConfigIssues, ...checkInstanceQueryValueFromField(body)];
  if (dataSourceIssues.length > 0) throw new DataSourceRegistryValidationError(dataSourceIssues);

  // Then expressions: also checked in-process, and the issues an author can fix
  // without inspecting another process.
  if (refs.celIssues.length > 0) throw new CelValidationError(refs.celIssues);

  // Then subprocess wiring and process-chaining targets, against the
  // (immutable, already-validated) published processes they reference.
  // Nothing above this point has persisted. One store instance serves every
  // check below, so a process referenced by a subprocess step, a
  // process.start action, or an instance query/transition target resolves
  // from one cache, not several.
  const definitionStore = createDefinitionStore(db);
  await validateCrossProcess(body, definitionStore);
  await validateSubprocessCycle(processId, body, definitionStore);
  await validateProcessChaining(body, definitionStore);
  await validateGroupScope(body, processId, db);
  const findings = [
    ...(await validateInstanceQueryReferences(body, processId, definitionStore, db)),
    ...(await validateInstanceTransitionReferences(body, processId, definitionStore, db)),
  ];
  await validateCrossProcessReadGrant(body, actor, db);
  await validateInstanceTransitionWriteGrant(body, actor, db);

  const max = (await db`SELECT COALESCE(MAX(version), 0) AS m FROM definitions
    WHERE process_id = ${processId}`) as { m: number }[];
  const version = Number(max[0].m) + 1;
  const status: ProcessVersion["status"] = "published";
  // Bind the object directly so Bun.sql stores a jsonb object (not a scalar string).
  const inserted = (await db`INSERT INTO definitions (process_id, version, definition_hash, status, body)
    VALUES (${processId}, ${version}, ${hash}, ${status}, ${body})
    RETURNING published_at`) as { published_at: string }[];

  return {
    processId,
    version,
    definitionHash: hash,
    status,
    publishedAt: new Date(inserted[0].published_at).toISOString(),
    definition: body,
    findings,
  };
}

/** One process's newest published version, with its display metadata — never the body. */
export type ProcessSummary = {
  processId: ProcessId;
  version: number;
  definitionHash: string;
  status: ProcessVersion["status"];
  publishedAt: string;
  key: string;
  label: LocalizedText;
  baseLocale: LocaleCode;
};

/** One published version of a process — never the body. */
export type VersionSummary = {
  version: number;
  definitionHash: string;
  status: ProcessVersion["status"];
  publishedAt: string;
  /** Present when the version's body declares a `contract` and parses. */
  contractSignature?: string;
};

/**
 * List every process with at least one published version, each entry
 * describing its newest version. `DISTINCT ON (process_id)` combined with
 * `ORDER BY process_id, version DESC` picks exactly the newest row per
 * process and leaves the result ordered by `processId` in the same pass — no
 * second query, no in-memory re-sort.
 */
export async function listProcesses(db: SQL = sql): Promise<ProcessSummary[]> {
  const rows = (await db`
    SELECT DISTINCT ON (process_id) process_id, version, definition_hash, status, published_at, body
    FROM definitions
    ORDER BY process_id, version DESC
  `) as { process_id: string; version: number; definition_hash: string; status: string; published_at: string; body: unknown }[];
  return rows.map((r) => {
    const body = parseBody(r.body);
    return {
      processId: r.process_id as ProcessId,
      version: Number(r.version),
      definitionHash: r.definition_hash,
      status: r.status as ProcessVersion["status"],
      publishedAt: new Date(r.published_at).toISOString(),
      key: body.key,
      label: body.label,
      baseLocale: body.baseLocale,
    };
  });
}

/**
 * List every published version of one process, oldest first. An unpublished
 * `processId` returns an empty list rather than throwing, matching
 * `resolveLatest`'s own "no rows" behavior.
 */
export async function listVersions(processId: ProcessId, db: SQL = sql): Promise<VersionSummary[]> {
  // ponytail: sign each version's contract per row on read, with no stored
  // column. Ceiling: a process with many versions parses every body per call.
  // Upgrade: a signature column filled at publish; listVersions would read it.
  const rows = (await db`
    SELECT version, definition_hash, status, published_at, body FROM definitions
    WHERE process_id = ${processId}
    ORDER BY version ASC
  `) as { version: number; definition_hash: string; status: string; published_at: string; body: unknown }[];
  return rows.map((r) => {
    const summary: VersionSummary = {
      version: Number(r.version),
      definitionHash: r.definition_hash,
      status: r.status as ProcessVersion["status"],
      publishedAt: new Date(r.published_at).toISOString(),
    };
    try {
      const signature = contractSignature(parseBody(r.body));
      if (signature !== undefined) summary.contractSignature = signature;
    } catch {
      // A body the current schema rejects has no signature; the list still answers.
    }
    return summary;
  });
}

/**
 * A stored body no longer hashes to its row's `definition_hash`, or a caller's
 * pinned hash differs from the row's. Either way the body is not the one the
 * pin names, so the store refuses to hand it out.
 */
export class DefinitionHashMismatch extends Error {
  constructor(
    readonly processId: string,
    readonly version: number,
    readonly expected: string,
    readonly actual: string,
    readonly reason: "body" | "pin",
  ) {
    super(
      reason === "body"
        ? `definition ${processId} v${version}: stored body hashes to ${actual}, row holds ${expected}`
        : `definition ${processId} v${version}: pinned hash ${expected} differs from row hash ${actual}`,
    );
    this.name = "DefinitionHashMismatch";
  }
}

/**
 * A DB-backed `resolveBody` with a process-local cache. Published versions are
 * immutable, so a cached body is never stale and the cache only grows. Each
 * entry keeps the hash its body was verified against, so a `pinHash` check on
 * a cache hit costs one string comparison. A test instance's snapshot (a
 * negative version) is never cached: every read of it queries the store.
 */
export function createDefinitionStore(
  db: SQL = sql,
): { resolveBody: ResolveBody; resolveLatestByContract: ResolveLatestByContract; resolveLatest: ResolveLatest } {
  const cache = new Map<string, { body: ProcessBody; hash: string }>();
  /** Check a parsed body against its row's hash. */
  const verify = (processId: string, version: number, body: ProcessBody, rowHash: string): ProcessBody => {
    const actual = definitionHash(body);
    if (actual !== rowHash) throw new DefinitionHashMismatch(processId, version, rowHash, actual, "body");
    return body;
  };
  /** Verify a published body, then cache it with the hash it was verified against. */
  const verifyAndCache = (processId: string, version: number, body: ProcessBody, rowHash: string): ProcessBody => {
    verify(processId, version, body, rowHash);
    cache.set(`${processId}:${version}`, { body, hash: rowHash });
    return body;
  };
  const checkPin = (processId: string, version: number, rowHash: string, pinHash: string | undefined): void => {
    if (pinHash !== undefined && pinHash !== rowHash) throw new DefinitionHashMismatch(processId, version, pinHash, rowHash, "pin");
  };
  const resolveBody: ResolveBody = async (processId, version, pinHash) => {
    const key = `${processId}:${version}`;
    const hit = cache.get(key);
    if (hit) {
      checkPin(processId, version, hit.hash, pinHash);
      return hit.body;
    }
    // A negative version is a test-instance run's reserved identifier
    // (draft-test-instances), never a real published version — those are
    // always positive, assigned monotonically at publish. The two identifier
    // spaces are disjoint, so this branch never reads `definitions` and the
    // branch below never reads `draft_snapshots`. Each test-instance run adds
    // a new identifier, so a cache entry per run would grow until a restart:
    // this branch verifies the hash and the pin on every read and caches
    // nothing.
    // ponytail: no cache for a test instance's body. Ceiling: one query per
    // read of that body. Upgrade: a map bounded to negative versions only,
    // evicting its oldest entry past a fixed size.
    if (version < 0) {
      const rows = (await db`SELECT body, definition_hash FROM draft_snapshots
        WHERE process_id = ${processId} AND version = ${version} LIMIT 1`) as { body: unknown; definition_hash: string }[];
      if (rows.length === 0) return undefined;
      const body = verify(processId, version, parseBody(rows[0].body), rows[0].definition_hash);
      checkPin(processId, version, rows[0].definition_hash, pinHash);
      return body;
    }
    const rows = (await db`SELECT body, definition_hash FROM definitions
      WHERE process_id = ${processId} AND version = ${version} LIMIT 1`) as { body: unknown; definition_hash: string }[];
    if (rows.length === 0) return undefined;
    const body = verifyAndCache(processId, version, parseBody(rows[0].body), rows[0].definition_hash);
    checkPin(processId, version, rows[0].definition_hash, pinHash);
    return body;
  };
  // ponytail: sign each candidate's contract (contractSignature) on read
  // (newest-first, stop at the first match) rather than storing a signature
  // column: no migration, and v1 has few versions per process. Upgrade: a
  // persisted column if this ever scans hot.
  const resolveLatestByContract: ResolveLatestByContract = async (processId, contractRef) => {
    const rows = (await db`SELECT version, definition_hash, body FROM definitions
      WHERE process_id = ${processId} ORDER BY version DESC`) as { version: number; definition_hash: string; body: unknown }[];
    for (const row of rows) {
      const body = parseBody(row.body);
      if (contractSignature(body) === contractRef) {
        return { version: Number(row.version), body: verifyAndCache(processId, Number(row.version), body, row.definition_hash) };
      }
    }
    return undefined;
  };
  // Newest published version for a processId, no contract filter. Mirrors
  // resolveLatestByContract minus the contractSignature check.
  const resolveLatest: ResolveLatest = async (processId) => {
    const rows = (await db`SELECT version, definition_hash, body FROM definitions
      WHERE process_id = ${processId} ORDER BY version DESC LIMIT 1`) as { version: number; definition_hash: string; body: unknown }[];
    if (rows.length === 0) return undefined;
    const version = Number(rows[0].version);
    return { version, body: verifyAndCache(processId, version, parseBody(rows[0].body), rows[0].definition_hash) };
  };
  return { resolveBody, resolveLatestByContract, resolveLatest };
}
