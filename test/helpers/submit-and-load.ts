/**
 * Submit, then read the instance back. `submitAndTransition` answers the write
 * result, which omits `data`, `currentStepId` and every other member a read
 * would refuse. A test that asserts on one of those members submits through
 * this helper, which loads the instance through `loadInstanceForRead` once the
 * submit, and its automatic cascade, has finished.
 */
import type { SQL } from "bun";
import { sql } from "../../src/engine/store.js";
import { submitAndTransition } from "../../src/runtime/api.js";
import { loadInstanceForRead } from "../../src/runtime/internal.js";
import type { AssignmentRegistry, DataSourceRegistry } from "../../src/engine/registry.js";
import type { Actor } from "../../src/cel/eval.js";
import type { Instance, InstanceId, PathId } from "../../src/schema/definition.js";

export async function submitAndLoad(
  instanceId: InstanceId,
  pathId: PathId,
  data: Instance["data"],
  actor: Actor,
  registry: DataSourceRegistry,
  db: SQL = sql,
  assignmentRegistry?: AssignmentRegistry,
): Promise<Instance> {
  await submitAndTransition(instanceId, pathId, data, actor, registry, db, assignmentRegistry);
  return (await loadInstanceForRead(instanceId, db)).instance;
}
