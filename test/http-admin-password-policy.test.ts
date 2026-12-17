/**
 * `GET`/`PUT /admin/password-policy` (src/http/admin-routes.ts): the defaults,
 * a write read back, bounds and shape refusals that leave the row alone, the
 * role gate, a second write replacing the row, two tenants with separate
 * policies, and an expiry setting that blocks no login. DB-backed.
 */
import { TEST_PASSWORD } from "./helpers/passwords.js";
import { test, expect, beforeAll, beforeEach } from "bun:test";
import { SQL } from "bun";
import { sql, initSchema } from "../src/engine/store.js";
import { DB, initDb, authedReq } from "./helpers/http-fixture.js";
import { createRegistry, createDataSourceRegistry } from "../src/engine/registry.js";
import { createServer } from "../src/http/server.js";
import { devHeaderResolver } from "../src/auth/resolve.js";
import { ADMIN_ROLE } from "../src/auth/authorize.js";
import { createUser, verifyLogin } from "../src/auth/users.js";
import { DEFAULT_PASSWORD_POLICY } from "../src/auth/password-policy.js";
import type { Actor } from "../src/cel/eval.js";

const fetch = createServer(createDataSourceRegistry(), createRegistry(), sql, devHeaderResolver);

beforeAll(initDb);
beforeEach(async () => {
  if (DB) await sql`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy`;
});

const admin: Actor = { id: "user_admin", roles: [ADMIN_ROLE] };
const bystander: Actor = { id: "user_bystander", roles: [] };
const URL_ = "http://x/admin/password-policy";
const policy = { minLength: 20, requiredClasses: 2, historyCount: 3, blockCommon: false, blockName: true, expiryDays: 90 };
const get = (actor: Actor = admin) => fetch(authedReq(URL_, "GET", actor));
const put = (body: unknown, actor: Actor = admin) => fetch(authedReq(URL_, "PUT", actor, body));
const rowCount = async (db: SQL = sql): Promise<number> => ((await db`SELECT count(*)::int AS n FROM password_policy`) as { n: number }[])[0]!.n;

test.skipIf(!DB)("GET on a fresh tenant returns the defaults with isDefault true", async () => {
  const res = await get();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ...DEFAULT_PASSWORD_POLICY, isDefault: true, updatedAt: null, updatedBy: null, updatedByName: null });
});

test.skipIf(!DB)("a PUT is returned by the next GET with the actor's id and resolved name", async () => {
  await createUser("ada@corp.example", TEST_PASSWORD, [ADMIN_ROLE], null, sql);
  const id = ((await sql`SELECT user_id FROM auth_users WHERE email = 'ada@corp.example'`) as { user_id: string }[])[0]!.user_id;
  const ada: Actor = { id, roles: [ADMIN_ROLE] };
  const written = await put(policy, ada);
  expect(written.status).toBe(200);
  const body = (await (await get()).json()) as Record<string, unknown>;
  expect(body).toMatchObject({ ...policy, isDefault: false, updatedBy: id, updatedByName: "ada@corp.example" });
  expect(typeof body.updatedAt).toBe("string");
  expect(await written.json()).toEqual(body);
});

test.skipIf(!DB)("updatedByName falls back to the id when no local account holds it", async () => {
  await put(policy);
  expect(await (await get()).json()).toMatchObject({ updatedBy: "user_admin", updatedByName: "user_admin" });
});

test.skipIf(!DB)("a null expiry is stored and returned as null", async () => {
  expect((await put({ ...policy, expiryDays: null })).status).toBe(200);
  expect(await (await get()).json()).toMatchObject({ expiryDays: null, isDefault: false });
});

test.skipIf(!DB)("a PUT missing a setting answers 400 and leaves the stored policy", async () => {
  await put(policy);
  const { historyCount: _omitted, ...partial } = policy;
  const res = await put({ ...partial, minLength: 30 });
  expect(res.status).toBe(400);
  expect(((await res.json()) as { error: { type: string } }).error.type).toBe("request-shape");
  expect(await (await get()).json()).toMatchObject(policy);
});

test.skipIf(!DB)("a PUT with an unknown key answers 400 and stores nothing", async () => {
  expect((await put({ ...policy, extra: 1 })).status).toBe(400);
  expect(await rowCount()).toBe(0);
});

test.skipIf(!DB)("a PUT outside the bounds answers 400 and leaves the stored policy", async () => {
  await put(policy);
  for (const bad of [{ minLength: 7 }, { minLength: 65 }, { historyCount: 25 }, { requiredClasses: 5 }, { expiryDays: 0 }, { expiryDays: 3651 }, { blockName: "yes" }, { minLength: 20.5 }]) {
    const res = await put({ ...policy, ...bad });
    expect(res.status).toBe(400);
  }
  expect(await (await get()).json()).toMatchObject(policy);
});

test.skipIf(!DB)("both routes answer 401 without a credential and 403 without system:admin", async () => {
  await put(policy);
  expect((await fetch(new Request(URL_))).status).toBe(401);
  expect((await get(bystander)).status).toBe(403);
  const res = await put({ ...policy, minLength: 30 }, bystander);
  expect(res.status).toBe(403);
  expect(await (await get()).json()).toMatchObject(policy);
});

test.skipIf(!DB)("a second write replaces the row", async () => {
  await put(policy);
  await put({ ...policy, minLength: 33, expiryDays: null });
  expect(await rowCount()).toBe(1);
  expect(await (await get()).json()).toMatchObject({ minLength: 33, expiryDays: null });
});

test.skipIf(!DB)("an expiry setting does not block a login", async () => {
  // No login code reads expiryDays, so storing 1 day is enough: the account
  // below logs in however old its password is.
  await createUser("old@corp.example", TEST_PASSWORD, [], null, sql);
  expect((await put({ ...policy, expiryDays: 1 })).status).toBe(200);
  expect(await verifyLogin("old@corp.example", TEST_PASSWORD, sql)).toBeDefined();
});

async function betaDatabase(): Promise<SQL> {
  const url = new URL(process.env.DATABASE_URL as string);
  const name = `${url.pathname.replace(/^\//, "")}_policy_beta`;
  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const root = new SQL(adminUrl.toString());
  try {
    const found = (await root`SELECT 1 FROM pg_database WHERE datname = ${name}`) as unknown[];
    // The identifier cannot be a bind parameter; `name` derives from DATABASE_URL.
    if (found.length === 0) await root.unsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await root.close();
  }
  const betaUrl = new URL(url);
  betaUrl.pathname = `/${name}`;
  const beta = new SQL(betaUrl.toString());
  try {
    await initSchema(beta);
    await beta`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy`;
  } catch (e) {
    await beta.close();
    throw e;
  }
  return beta;
}

test.skipIf(!DB)("two tenants keep separate policies", async () => {
  const beta = await betaDatabase();
  try {
    expect((await put({ ...policy, minLength: 20, requiredClasses: 0, historyCount: 0, blockName: false })).status).toBe(200);
    const sixteen = "amber kettle orb";
    await expect(createUser("a@corp.example", sixteen, [], null, sql)).rejects.toThrow();
    await createUser("b@corp.example", sixteen, [], null, beta);
    expect(await rowCount(beta)).toBe(0);
    // beta still enforces the default 15.
    await expect(createUser("c@corp.example", "amber kettle o", [], null, beta)).rejects.toThrow();
  } finally {
    await beta.close();
  }
});
