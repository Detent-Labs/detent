/**
 * Roadmap #19: idempotent seed script. Publishes the repo's example process
 * definitions, provisions one demo user per reserved role and one demo group,
 * so a fresh devcontainer database has something to look at instead of
 * nothing.
 *
 * Reserved for seed data — do not reuse for an unrelated process: the keys
 * `expense_approval`, `purchase_requisition`, `loan_application`,
 * `credit_check`, `laptop_inventory`, `employee_onboarding`, and the literal
 * processIds `proc_credit_check` (pinned by `examples/subprocess-loan-parent.json`'s
 * subprocess reference) and `proc_laptop_inventory` (pinned by
 * `examples/employee-onboarding.json`'s `instance.query` data source) — each
 * always publishes under that exact id, never a script-minted one.
 *
 * Demo account passwords are fixed and known. They apply to local development
 * and to the public demo (docs/runbooks/demo.md) — never point this script at
 * any other shared or production database.
 *
 * Run inside the devcontainer (DATABASE_URL must be set), with the explicit
 * opt-in that confirms the target is a local database:
 *   SEED_ALLOW=1 bun run seed
 */
import { readFileSync } from "node:fs";
import { sql, initSchema } from "../src/engine/store.js";
import { publishBody, listProcesses, listVersions } from "../src/engine/definitions.js";
import { createDefaultRegistry, createDefaultDataSourceRegistry } from "../src/engine/host.js";
import { createDefaultAssignmentRegistry } from "../src/engine/assignment-strategies.js";
import { createUser, listUsers, setRoles, setPassword } from "../src/auth/users.js";
import { normalizePassword } from "../src/auth/password-policy.js";
import type { GroupScope } from "../src/auth/groups.js";
import {
  PUBLISH_ROLE,
  CANCEL_ANY_ROLE,
  ADMIN_ROLE,
  DEVELOPER_ROLE,
  REPORTS_ROLE,
  DATALISTS_ROLE,
  TEMPLATES_ROLE,
  AUTHOR_ROLE,
  CREATE_ROLE,
  OWNER_ROLE,
} from "../src/auth/authorize.js";
import type { ProcessId, ProcessBody } from "../src/schema/definition.js";

const DEMO_PASSWORD = "seed-demo-password";

// One per reserved role in src/auth/authorize.ts. A change that adds a
// reserved role adds its demo user here in the same change, so every
// role-gated surface is reachable from a seeded database without
// provisioning an account by hand.
export const DEMO_USERS: { role: string; emailSuffix: string }[] = [
  { role: PUBLISH_ROLE, emailSuffix: "publish" },
  { role: CANCEL_ANY_ROLE, emailSuffix: "cancel-any" },
  { role: ADMIN_ROLE, emailSuffix: "admin" },
  { role: DEVELOPER_ROLE, emailSuffix: "developer" },
  { role: REPORTS_ROLE, emailSuffix: "reports" },
  { role: DATALISTS_ROLE, emailSuffix: "datalists" },
  { role: TEMPLATES_ROLE, emailSuffix: "templates" },
  { role: AUTHOR_ROLE, emailSuffix: "author" },
  { role: CREATE_ROLE, emailSuffix: "create" },
  { role: OWNER_ROLE, emailSuffix: "owner" },
];

const EXAMPLES: { path: string; fixedProcessId?: ProcessId }[] = [
  // credit_check first: the parent's subprocess reference pins this literal id.
  { path: "../examples/subprocess-credit-check-child.json", fixedProcessId: "proc_credit_check" as ProcessId },
  { path: "../examples/subprocess-loan-parent.json" },
  { path: "../examples/expense-approval.json" },
  { path: "../examples/purchase-requisition.json" },
  // laptop_inventory first: employee-onboarding.json's instance.query data
  // source pins this literal id.
  { path: "../examples/laptop-inventory.json", fixedProcessId: "proc_laptop_inventory" as ProcessId },
  { path: "../examples/employee-onboarding.json" },
  // access_request publishes only after seedGroup below has written
  // DEMO_GROUP_ID: its allowedGroups entry faces validateGroupScope.
  { path: "../examples/access-request.json" },
  // Order-free: neither names a process id, a group or a data source.
  { path: "../examples/it-onboarding.json" },
  { path: "../examples/it-offboarding.json" },
];

/**
 * `examples/access-request.json` names this group id in `allowedGroups` and in
 * its `org.group-members` step, so the fixture needs a stable id the example
 * can name. `createGroup` cannot supply one — it always mints
 * `group_${crypto.randomUUID()}`, a guarantee worth keeping — so the row goes
 * in directly instead.
 */
export const DEMO_GROUP_ID = "group_it_ops";
const DEMO_GROUP_NAME = "IT Ops";
// `global`, so the example publishes under whichever processId this script
// mints for it.
const DEMO_GROUP_SCOPE: GroupScope = { type: "global" };
// Real accounts, so both person pickers offer candidates rather than the
// group entry alone.
const DEMO_GROUP_MEMBERS = ["demo-admin@example.test", "demo-author@example.test"];

function readExampleBody(path: string): ProcessBody {
  const raw = JSON.parse(readFileSync(new URL(path, import.meta.url), "utf-8"));
  return (raw.definition ?? raw) as ProcessBody;
}

async function resolveProcessId(key: string): Promise<ProcessId> {
  const existing = await listProcesses(sql);
  const match = existing.find((p) => p.key === key);
  return match ? match.processId : (`proc_${crypto.randomUUID()}` as ProcessId);
}

async function seedProcess(
  registry: ReturnType<typeof createDefaultRegistry>,
  dataSourceReg: ReturnType<typeof createDefaultDataSourceRegistry>,
  example: { path: string; fixedProcessId?: ProcessId },
): Promise<void> {
  const body = readExampleBody(example.path);
  const processId = example.fixedProcessId ?? (await resolveProcessId(body.key));
  const versionsBefore = await listVersions(processId, sql);
  // The full assignment registry, the one the HTTP layer wires: publishBody's
  // own default carries `static` alone, so an example naming
  // `org.manager-of-starter` publishes through the studio and fails here.
  const published = await publishBody(processId, body, registry, dataSourceReg, sql, createDefaultAssignmentRegistry());
  const isNew = versionsBefore.length === 0 || !versionsBefore.some((v) => v.definitionHash === published.definitionHash);
  console.log(`- ${body.key} (${processId}): ${isNew ? "published" : "already up to date"} at v${published.version}`);
}

async function seedUser(demo: { role: string; emailSuffix: string }): Promise<void> {
  const email = `demo-${demo.emailSuffix}@example.test`;
  const { items: users } = await listUsers({}, sql);
  const existing = users.find((u) => u.email === email);
  if (existing) {
    await setRoles(email, [demo.role], sql);
    // setPassword would refuse the unchanged password as same-as-current, and
    // dev-up runs the seed on every start. A changed demo password does not verify, so it still resets.
    const stored = (await sql`SELECT password_hash FROM auth_users WHERE email = ${email}`) as { password_hash: string }[];
    if (!(await Bun.password.verify(normalizePassword(DEMO_PASSWORD), stored[0]!.password_hash))) {
      await setPassword(email, DEMO_PASSWORD, sql);
    }
    console.log(`- ${email}: updated (role ${demo.role})`);
  } else {
    await createUser(email, DEMO_PASSWORD, [demo.role], undefined, sql);
    console.log(`- ${email}: created (role ${demo.role})`);
  }
}

/**
 * Idempotent the way `seedUser` is: a re-run refreshes the name, the scope and
 * the member list rather than failing on the primary key. Runs after the demo
 * users, since the members subquery resolves their ids.
 */
async function seedGroup(): Promise<void> {
  const rows = (await sql`
    INSERT INTO groups (group_id, name, scope, members)
    VALUES (
      ${DEMO_GROUP_ID},
      ${DEMO_GROUP_NAME},
      ${DEMO_GROUP_SCOPE},
      (SELECT coalesce(array_agg(user_id), ARRAY[]::text[]) FROM auth_users WHERE email = ANY(${sql.array(DEMO_GROUP_MEMBERS, "TEXT")}))
    )
    ON CONFLICT (group_id) DO UPDATE SET name = EXCLUDED.name, scope = EXCLUDED.scope, members = EXCLUDED.members
    RETURNING members
  `) as { members: string[] }[];
  console.log(`- ${DEMO_GROUP_NAME} (${DEMO_GROUP_ID}): ${rows[0]!.members.length} member(s)`);
}

async function main() {
  // Roadmap #19 accepted "the script never runs on its own" as the mitigation
  // because no production deployment path existed. Stage 14 shipped one, so
  // this opt-in replaces it: fixed-password accounts, one of them
  // `system:admin`, are otherwise a mistyped terminal away from a real
  // database. Not NODE_ENV — nothing else in the repo reads it.
  if (!process.env.SEED_ALLOW) {
    throw new Error(
      "Refusing to seed: set SEED_ALLOW=1 to confirm this database is a local development one. " +
        "This script creates demo accounts with a fixed, published password.",
    );
  }
  await initSchema();

  const registry = createDefaultRegistry();
  const dataSourceReg = createDefaultDataSourceRegistry();

  // Users, then the group, then the processes: access_request's allowedGroups
  // entry has to resolve before publishBody validates its scope, and the
  // group's member ids come from the accounts above it.
  console.log("Demo users (local development only, fixed password):");
  for (const demo of DEMO_USERS) {
    await seedUser(demo);
  }

  console.log("\nGroups:");
  await seedGroup();

  console.log("\nProcesses:");
  for (const example of EXAMPLES) {
    await seedProcess(registry, dataSourceReg, example);
  }

  console.log("\nDone.");
}

// Guarded so importing this module (test/seed-demo-users.test.ts reads
// DEMO_USERS) does not run the seed as a side effect. Same idiom as
// src/auth/cli.ts and src/http/server.ts.
if (import.meta.main) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
