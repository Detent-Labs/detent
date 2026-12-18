/**
 * The admin routes for the must-change mark and the exemption
 * (`src/http/admin-routes.ts`): `mustChange` on create and set-password,
 * `PATCH /admin/users/:id/password-state`, the sessions an operator's write
 * ends, and the password state on every account summary. Delta spec
 * admin-user-management. The operator's own write moves the clock with
 * `setSystemTime`, because a token's `iat` and the cutoff both have
 * whole-second precision (design D2).
 */
import { TEST_PASSWORD, TEST_PASSWORD_2 } from "./helpers/passwords.js";
import { test, expect, beforeAll, beforeEach, afterEach, setSystemTime } from "bun:test";
import { sql, initSchema } from "../src/engine/store.js";
import { createUser, readPasswordState, setPasswordState, verifyLogin } from "../src/auth/users.js";
import { handleLogin } from "../src/auth/login.js";
import { ADMIN_ROLE } from "../src/auth/authorize.js";
import { createServer, resolveAuthResolver } from "../src/http/server.js";
import { devHeaderResolver } from "../src/auth/resolve.js";
import { createRegistry, createDataSourceRegistry } from "../src/engine/registry.js";
import { authedReq } from "./helpers/http-fixture.js";
import type { Actor } from "../src/cel/eval.js";

const DB = !!process.env.DATABASE_URL;
const SECRET = "admin-password-state-test-secret-0123456789";
let START = Date.now();

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  START = Date.now();
  if (DB) await sql`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy, login_attempts`;
});
afterEach(() => setSystemTime());

const at = (seconds: number): void => {
  setSystemTime(new Date(START + seconds * 1000));
};

const admin: Actor = { id: "user_admin", roles: [ADMIN_ROLE] };
const bystander: Actor = { id: "user_bystander", roles: [] };
const devFetch = createServer(createDataSourceRegistry(), createRegistry(), sql, devHeaderResolver);
const jwtFetch = () => createServer(createDataSourceRegistry(), createRegistry(), sql, resolveAuthResolver({ AUTH_JWT_SECRET: SECRET }), undefined, SECRET);

const loginBody = async (email: string, password = TEST_PASSWORD): Promise<Record<string, unknown>> => {
  const res = await handleLogin(
    new Request("http://x/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) }),
    SECRET,
    sql,
  );
  expect(res.status).toBe(200);
  return res.body as Record<string, unknown>;
};

const errorType = async (res: Response): Promise<string> => ((await res.json()) as { error: { type: string } }).error.type;
const patchState = (userId: string, actor: Actor, body: unknown): Promise<Response> => devFetch(authedReq(`http://x/admin/users/${userId}/password-state`, "PATCH", actor, body));

async function hashOf(email: string): Promise<string> {
  return ((await sql`SELECT password_hash FROM auth_users WHERE email = ${email}`) as { password_hash: string }[])[0]!.password_hash;
}

// ---- Create and set-password take an optional must-change mark ----

test.skipIf(!DB)("a new account created with mustChange answers its first login with a change answer", async () => {
  const res = await devFetch(authedReq("http://x/admin/users", "POST", admin, { email: "new@example.com", password: TEST_PASSWORD, mustChange: true }));
  expect(res.status).toBe(201);
  expect(await res.json()).toMatchObject({ email: "new@example.com", mustChangePassword: true, passwordExempt: false });
  expect((await loginBody("new@example.com")).passwordChangeRequired).toBe(true);
});

test.skipIf(!DB)("an account created without mustChange gets a session token on its first login", async () => {
  const res = await devFetch(authedReq("http://x/admin/users", "POST", admin, { email: "plain@example.com", password: TEST_PASSWORD }));
  expect(res.status).toBe(201);
  expect(((await res.json()) as { mustChangePassword: boolean }).mustChangePassword).toBe(false);
  expect(typeof (await loginBody("plain@example.com")).token).toBe("string");
});

test.skipIf(!DB)("create and set-password refuse a mustChange that is not a boolean", async () => {
  const create = await devFetch(authedReq("http://x/admin/users", "POST", admin, { email: "bad@example.com", password: TEST_PASSWORD, mustChange: "yes" }));
  expect(create.status).toBe(400);
  expect((await sql`SELECT 1 FROM auth_users`).length).toBe(0);
  const { userId } = await createUser("bad2@example.com", TEST_PASSWORD, []);
  const before = await hashOf("bad2@example.com");
  const set = await devFetch(authedReq(`http://x/admin/users/${userId}/password`, "POST", admin, { password: TEST_PASSWORD_2, mustChange: 1 }));
  expect(set.status).toBe(400);
  expect(await hashOf("bad2@example.com")).toBe(before);
});

test.skipIf(!DB)("set-password with mustChange marks the account", async () => {
  const { userId } = await createUser("sp@example.com", TEST_PASSWORD, []);
  const res = await devFetch(authedReq(`http://x/admin/users/${userId}/password`, "POST", admin, { password: TEST_PASSWORD_2, mustChange: true }));
  expect(res.status).toBe(200);
  expect(((await res.json()) as { mustChangePassword: boolean }).mustChangePassword).toBe(true);
  expect((await readPasswordState(userId)).mustChange).toBe(true);
});

test.skipIf(!DB)("set-password with mustChange on an exempt account answers 400 password-state-conflict and writes nothing", async () => {
  const { userId } = await createUser("exempt@example.com", TEST_PASSWORD, []);
  await setPasswordState(userId, { exempt: true });
  const before = await hashOf("exempt@example.com");
  const res = await devFetch(authedReq(`http://x/admin/users/${userId}/password`, "POST", admin, { password: TEST_PASSWORD_2, mustChange: true }));
  expect(res.status).toBe(400);
  expect(await errorType(res)).toBe("password-state-conflict");
  expect(await hashOf("exempt@example.com")).toBe(before);
});

// ---- PATCH /admin/users/:id/password-state ----

test.skipIf(!DB)("marking an account answers 200 with the mark", async () => {
  const { userId } = await createUser("mark@example.com", TEST_PASSWORD, []);
  const res = await patchState(userId, admin, { mustChange: true });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ userId, mustChangePassword: true, passwordExempt: false });
});

test.skipIf(!DB)("exempting a marked account answers 400 password-state-conflict", async () => {
  const { userId } = await createUser("both@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  const res = await patchState(userId, admin, { exempt: true });
  expect(res.status).toBe(400);
  expect(await errorType(res)).toBe("password-state-conflict");
  expect((await readPasswordState(userId)).exempt).toBe(false);
});

test.skipIf(!DB)("one request swaps the mark for the exemption", async () => {
  const { userId } = await createUser("swap@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  const res = await patchState(userId, admin, { mustChange: false, exempt: true });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ mustChangePassword: false, passwordExempt: true });
});

test.skipIf(!DB)("the state route refuses a body of another shape with 400", async () => {
  const { userId } = await createUser("shape@example.com", TEST_PASSWORD, []);
  for (const body of [{}, { mustChange: "true" }, { exempt: 1 }, { mustChange: true, extra: 1 }, [true], null]) {
    expect((await patchState(userId, admin, body)).status).toBe(400);
  }
  expect((await readPasswordState(userId)).mustChange).toBe(false);
});

test.skipIf(!DB)("the state route answers 404 for an unknown account and writes no row", async () => {
  const res = await patchState("user_does_not_exist", admin, { mustChange: true });
  expect(res.status).toBe(404);
  expect((await sql`SELECT 1 FROM auth_password_state`).length).toBe(0);
});

test.skipIf(!DB)("the state route refuses an actor without system:admin and leaves the state", async () => {
  const { userId } = await createUser("auth@example.com", TEST_PASSWORD, []);
  const res = await patchState(userId, bystander, { mustChange: true });
  expect(res.status).toBe(403);
  expect((await readPasswordState(userId)).mustChange).toBe(false);
});

test.skipIf(!DB)("the state route ends no session and writes no password", async () => {
  const { userId } = await createUser("keep@example.com", TEST_PASSWORD, []);
  const before = await hashOf("keep@example.com");
  at(3);
  const token = (await loginBody("keep@example.com")).token as string;
  at(6);
  expect((await patchState(userId, admin, { mustChange: true })).status).toBe(200);
  expect(await hashOf("keep@example.com")).toBe(before);
  const me = await jwtFetch()(new Request("http://x/account/me", { headers: { Authorization: `Bearer ${token}` } }));
  expect(me.status).toBe(200);
});

// ---- An operator's password write ends the account's sessions ----

test.skipIf(!DB)("a token issued before an operator's write stops working", async () => {
  const { userId } = await createUser("victim@example.com", TEST_PASSWORD, []);
  at(3);
  const token = (await loginBody("victim@example.com")).token as string;
  at(6);
  const res = await devFetch(authedReq(`http://x/admin/users/${userId}/password`, "POST", admin, { password: TEST_PASSWORD_2 }));
  expect(res.status).toBe(200);
  const me = await jwtFetch()(new Request("http://x/account/me", { headers: { Authorization: `Bearer ${token}` } }));
  expect(me.status).toBe(401);
});

test.skipIf(!DB)("an operator's own write answers 200 and ends the operator's session", async () => {
  const { userId } = await createUser("op@example.com", TEST_PASSWORD, [ADMIN_ROLE]);
  at(3);
  const token = (await loginBody("op@example.com")).token as string;
  at(6);
  const res = await jwtFetch()(
    new Request(`http://x/admin/users/${userId}/password`, {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ password: TEST_PASSWORD_2 }),
    }),
  );
  expect(res.status).toBe(200);
  const me = await jwtFetch()(new Request("http://x/account/me", { headers: { Authorization: `Bearer ${token}` } }));
  expect(me.status).toBe(401);
  expect(await verifyLogin("op@example.com", TEST_PASSWORD_2)).toBeDefined();
});

// ---- Every account summary carries its password state ----

test.skipIf(!DB)("the list names the state of a marked account and defaults an account with no row", async () => {
  await createUser("marked@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  const legacy = await createUser("legacy@example.com", TEST_PASSWORD, []);
  await sql`DELETE FROM auth_password_state WHERE user_id = ${legacy.userId}`;
  const res = await devFetch(authedReq("http://x/admin/users", "GET", admin));
  const items = ((await res.json()) as { items: Record<string, unknown>[] }).items;
  const marked = items.find((u) => u.email === "marked@example.com")!;
  expect(marked.mustChangePassword).toBe(true);
  expect(typeof marked.passwordChangedAt).toBe("string");
  const old = items.find((u) => u.email === "legacy@example.com")!;
  expect(old).toMatchObject({ mustChangePassword: false, passwordExempt: false, passwordChangedAt: null });
  expect(old).not.toHaveProperty("password_hash");
});

test.skipIf(!DB)("a role change answers with the state of an exempt account", async () => {
  const { userId } = await createUser("rolex@example.com", TEST_PASSWORD, []);
  await setPasswordState(userId, { exempt: true });
  const res = await devFetch(authedReq(`http://x/admin/users/${userId}/roles`, "PATCH", admin, { roles: ["a"] }));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ roles: ["a"], passwordExempt: true });
});
