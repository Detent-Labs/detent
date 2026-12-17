/**
 * `POST /account/password` (`src/http/account-routes.ts`) with its session path
 * and its change-token path, and the session ends a password write causes.
 * Delta specs account-self-service and password-lifecycle. Each write moves the
 * clock a few seconds past the login with `setSystemTime`, because a token's
 * `iat` and the cutoff both have whole-second precision (design D2).
 */
import { TEST_PASSWORD, TEST_PASSWORD_2 } from "./helpers/passwords.js";
import { test, expect, beforeAll, beforeEach, afterEach, setSystemTime } from "bun:test";
import { decodeJwt } from "jose";
import { sql, initSchema } from "../src/engine/store.js";
import { createUser, setPasswordById, setPasswordState, readPasswordState } from "../src/auth/users.js";
import { writePasswordPolicy, DEFAULT_PASSWORD_POLICY } from "../src/auth/password-policy.js";
import { handleLogin, MAX_ATTEMPTS } from "../src/auth/login.js";
import { createServer, resolveAuthResolver } from "../src/http/server.js";
import { devHeaderResolver } from "../src/auth/resolve.js";
import { createRegistry, createDataSourceRegistry } from "../src/engine/registry.js";

const DB = !!process.env.DATABASE_URL;
const SECRET = "account-password-test-secret-0123456789";
let START = Date.now();

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  START = Date.now();
  if (DB) await sql`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy, login_attempts`;
});
afterEach(() => setSystemTime());

/** Moves the clock `seconds` past the test's start. */
const at = (seconds: number): void => {
  setSystemTime(new Date(START + seconds * 1000));
};

const server = () => createServer(createDataSourceRegistry(), createRegistry(), sql, resolveAuthResolver({ AUTH_JWT_SECRET: SECRET }), undefined, SECRET);

const loginReq = (email: string, password: string): Request =>
  new Request("http://x/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });

async function sessionToken(email: string, password = TEST_PASSWORD): Promise<string> {
  const res = await handleLogin(loginReq(email, password), SECRET, sql);
  expect(res.status).toBe(200);
  return (res.body as { token: string }).token;
}

async function changeToken(email: string): Promise<string> {
  const res = await handleLogin(loginReq(email, TEST_PASSWORD), SECRET, sql);
  expect(res.status).toBe(200);
  return (res.body as { changeToken: string }).changeToken;
}

const post = (fetch: ReturnType<typeof server>, token: string | undefined, body: unknown): Promise<Response> =>
  fetch(
    new Request("http://x/account/password", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    }),
  );

const me = (fetch: ReturnType<typeof server>, token: string): Promise<Response> =>
  fetch(new Request("http://x/account/me", { headers: { Authorization: `Bearer ${token}` } }));

const errorType = async (res: Response): Promise<string> => ((await res.json()) as { error: { type: string } }).error.type;

async function hashOf(email: string): Promise<string> {
  return ((await sql`SELECT password_hash FROM auth_users WHERE email = ${email}`) as { password_hash: string }[])[0]!.password_hash;
}

// ---- An account holder can change their own password ----

test.skipIf(!DB)("a holder changes the password in a session and logs in with the new one", async () => {
  await createUser("holder@example.com", TEST_PASSWORD, ["employee"], "Hanna Holder");
  at(3);
  const token = await sessionToken("holder@example.com");
  at(6);
  const res = await post(server(), token, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2 });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { token: string; expiresAt: string; actor: { roles: string[]; displayName: string } };
  expect(typeof body.token).toBe("string");
  expect(body.actor.roles).toEqual(["employee"]);
  expect(body.actor.displayName).toBe("Hanna Holder");
  expect((await me(server(), body.token)).status).toBe(200);
  expect((await handleLogin(loginReq("holder@example.com", TEST_PASSWORD_2), SECRET, sql)).status).toBe(200);
  expect((await handleLogin(loginReq("holder@example.com", TEST_PASSWORD), SECRET, sql)).status).toBe(401);
});

test.skipIf(!DB)("a change token completes a required change and clears the mark", async () => {
  await createUser("must@example.com", TEST_PASSWORD, ["employee"], null, sql, { mustChange: true });
  at(3);
  const token = await changeToken("must@example.com");
  const res = await post(server(), token, { newPassword: TEST_PASSWORD_2 });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { token: string; actor: { displayName: string } };
  expect(body.actor.displayName).toBe("must@example.com");
  expect((await me(server(), body.token)).status).toBe(200);
  const userId = decodeJwt(body.token).sub!;
  expect((await readPasswordState(userId)).mustChange).toBe(false);
  expect((await handleLogin(loginReq("must@example.com", TEST_PASSWORD_2), SECRET, sql)).status).toBe(200);
});

test.skipIf(!DB)("the route refuses a refused password on both paths and keeps the hash", async () => {
  await createUser("policy@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const change = await changeToken("policy@example.com");
  const before = await hashOf("policy@example.com");
  const viaChange = await post(server(), change, { newPassword: "short" });
  expect(viaChange.status).toBe(422);
  expect(await errorType(viaChange)).toBe("password-policy");
  expect(await hashOf("policy@example.com")).toBe(before);
  // A refused change token stays usable.
  expect((await post(server(), change, { newPassword: TEST_PASSWORD_2 })).status).toBe(200);

  at(6);
  const session = await sessionToken("policy@example.com", TEST_PASSWORD_2);
  const kept = await hashOf("policy@example.com");
  const viaSession = await post(server(), session, { currentPassword: TEST_PASSWORD_2, newPassword: "short" });
  expect(viaSession.status).toBe(422);
  expect(await errorType(viaSession)).toBe("password-policy");
  expect(await hashOf("policy@example.com")).toBe(kept);
});

test.skipIf(!DB)("the history rule applies to the route", async () => {
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, historyCount: 3 }, "tester");
  await createUser("hist@example.com", TEST_PASSWORD, []);
  at(3);
  const session = await sessionToken("hist@example.com");
  at(6);
  const first = await post(server(), session, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2 });
  expect(first.status).toBe(200);
  const second = await post(server(), ((await first.json()) as { token: string }).token, { currentPassword: TEST_PASSWORD_2, newPassword: TEST_PASSWORD });
  expect(second.status).toBe(422);
  expect(await errorType(second)).toBe("password-policy");
});

test.skipIf(!DB)("a change token refuses a currentPassword field", async () => {
  await createUser("extra@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const token = await changeToken("extra@example.com");
  const res = await post(server(), token, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2 });
  expect(res.status).toBe(400);
  expect(await errorType(res)).toBe("request-shape");
});

test.skipIf(!DB)("a malformed body answers 400 on both paths", async () => {
  await createUser("shape@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  await createUser("shape2@example.com", TEST_PASSWORD, []);
  at(3);
  const change = await changeToken("shape@example.com");
  const session = await sessionToken("shape2@example.com");
  for (const body of [{}, { newPassword: "" }, { newPassword: 5 }, { newPassword: TEST_PASSWORD_2, other: 1 }, []]) {
    expect((await post(server(), change, body)).status).toBe(400);
  }
  for (const body of [{ newPassword: TEST_PASSWORD_2 }, { currentPassword: TEST_PASSWORD }, { currentPassword: TEST_PASSWORD, newPassword: "" }, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2, x: 1 }]) {
    expect((await post(server(), session, body)).status).toBe(400);
  }
});

test.skipIf(!DB)("the route answers 401 with no credential and is not registered without a secret", async () => {
  expect((await post(server(), undefined, { newPassword: TEST_PASSWORD_2 })).status).toBe(401);
  const noSecret = createServer(createDataSourceRegistry(), createRegistry(), sql, resolveAuthResolver({ AUTH_JWT_SECRET: SECRET }));
  expect((await post(noSecret, "x", { newPassword: TEST_PASSWORD_2 })).status).toBe(404);
});

test.skipIf(!DB)("a session token answered with the new session carries the tenant claim", async () => {
  await createUser("saas@example.com", TEST_PASSWORD, []);
  at(3);
  const token = await sessionToken("saas@example.com");
  at(6);
  const fetch = createServer(
    createDataSourceRegistry(),
    createRegistry(),
    sql,
    resolveAuthResolver({ AUTH_JWT_SECRET: SECRET }),
    undefined,
    SECRET,
    undefined,
    undefined,
    undefined,
    () => "acme",
  );
  const res = await post(fetch, token, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2 });
  expect(res.status).toBe(200);
  expect(decodeJwt(((await res.json()) as { token: string }).token).tenant).toBe("acme");
});

test.skipIf(!DB)("the change path answers a token with the tenant claim too", async () => {
  await createUser("saas2@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const token = ((await handleLogin(loginReq("saas2@example.com", TEST_PASSWORD), SECRET, sql, undefined, "beta")).body as { changeToken: string }).changeToken;
  const fetch = createServer(createDataSourceRegistry(), createRegistry(), sql, resolveAuthResolver({ AUTH_JWT_SECRET: SECRET }), undefined, SECRET, undefined, undefined, undefined, () => "beta");
  const res = await post(fetch, token, { newPassword: TEST_PASSWORD_2 });
  expect(res.status).toBe(200);
  expect(decodeJwt(((await res.json()) as { token: string }).token).tenant).toBe("beta");
});

// ---- A wrong current password answers a refusal and keeps the session ----

test.skipIf(!DB)("a wrong current password answers 422 current-password and the session still resolves", async () => {
  await createUser("wrong@example.com", TEST_PASSWORD, []);
  at(3);
  const token = await sessionToken("wrong@example.com");
  const before = await hashOf("wrong@example.com");
  const res = await post(server(), token, { currentPassword: "not the password at all", newPassword: TEST_PASSWORD_2 });
  expect(res.status).toBe(422);
  expect(await errorType(res)).toBe("current-password");
  expect(await hashOf("wrong@example.com")).toBe(before);
  expect((await me(server(), token)).status).toBe(200);
});

test.skipIf(!DB)("guessing hits the login's limit, in both directions", async () => {
  await createUser("guess@example.com", TEST_PASSWORD, []);
  at(3);
  const token = await sessionToken("guess@example.com");
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    expect((await post(server(), token, { currentPassword: "wrong wrong wrong", newPassword: TEST_PASSWORD_2 })).status).toBe(422);
  }
  const limited = await post(server(), token, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2 });
  expect(limited.status).toBe(429);
  expect(await errorType(limited)).toBe("rate-limited");
  expect((await handleLogin(loginReq("guess@example.com", TEST_PASSWORD), SECRET, sql)).status).toBe(429);
});

test.skipIf(!DB)("a successful change clears the email window", async () => {
  await createUser("clear@example.com", TEST_PASSWORD, []);
  at(3);
  const token = await sessionToken("clear@example.com");
  for (let i = 0; i < 3; i++) await post(server(), token, { currentPassword: "wrong wrong wrong", newPassword: TEST_PASSWORD_2 });
  at(6);
  expect((await post(server(), token, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2 })).status).toBe(200);
  const rows = (await sql`SELECT 1 FROM login_attempts WHERE scope = 'email'`) as unknown[];
  expect(rows.length).toBe(0);
});

test.skipIf(!DB)("a federated actor has no password here", async () => {
  const fetch = createServer(createDataSourceRegistry(), createRegistry(), sql, devHeaderResolver, undefined, SECRET);
  const res = await fetch(
    new Request("http://x/account/password", {
      method: "POST",
      headers: { "content-type": "application/json", "x-actor-id": "ghost", "x-actor-roles": "employee" },
      body: JSON.stringify({ currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2 }),
    }),
  );
  expect(res.status).toBe(403);
});

// ---- A change token opens the change route alone ----

test.skipIf(!DB)("a change token reaches no other route", async () => {
  await createUser("only@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const token = await changeToken("only@example.com");
  expect((await me(server(), token)).status).toBe(401);
});

test.skipIf(!DB)("a change token works once", async () => {
  await createUser("once@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const token = await changeToken("once@example.com");
  expect((await post(server(), token, { newPassword: TEST_PASSWORD_2 })).status).toBe(200);
  const again = await post(server(), token, { newPassword: "another quiet meadow thread" });
  expect(again.status).toBe(401);
  expect(await errorType(again)).toBe("actor-resolution");
});

test.skipIf(!DB)("a change token expires", async () => {
  await createUser("late@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const token = await changeToken("late@example.com");
  at(3 + 11 * 60);
  const res = await post(server(), token, { newPassword: TEST_PASSWORD_2 });
  expect(res.status).toBe(401);
});

test.skipIf(!DB)("a change token issued in the second of an operator write is refused", async () => {
  const { userId } = await createUser("same@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const token = await changeToken("same@example.com");
  await setPasswordById(userId, TEST_PASSWORD_2, sql, { mustChange: true });
  expect((await post(server(), token, { newPassword: "another quiet meadow thread" })).status).toBe(401);
});

test.skipIf(!DB)("a disabled account's change token is refused", async () => {
  const { userId } = await createUser("off@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const token = await changeToken("off@example.com");
  await sql`UPDATE auth_users SET disabled = true WHERE user_id = ${userId}`;
  expect((await post(server(), token, { newPassword: TEST_PASSWORD_2 })).status).toBe(401);
});

test.skipIf(!DB)("two concurrent writes with one change token yield exactly one success", async () => {
  await createUser("race@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const token = await changeToken("race@example.com");
  const results = await Promise.all([
    post(server(), token, { newPassword: TEST_PASSWORD_2 }),
    post(server(), token, { newPassword: "another quiet meadow thread" }),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
});

// ---- A password write ends every older session of the account ----

test.skipIf(!DB)("an operator's set-password ends the session", async () => {
  const { userId } = await createUser("op@example.com", TEST_PASSWORD, []);
  at(3);
  const token = await sessionToken("op@example.com");
  expect((await me(server(), token)).status).toBe(200);
  at(5);
  await setPasswordById(userId, TEST_PASSWORD_2);
  expect((await me(server(), token)).status).toBe(401);
});

test.skipIf(!DB)("the holder's own change ends the other sessions and keeps the answered one", async () => {
  await createUser("two@example.com", TEST_PASSWORD, []);
  at(3);
  const a = await sessionToken("two@example.com");
  const b = await sessionToken("two@example.com");
  at(6);
  const res = await post(server(), a, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2 });
  expect(res.status).toBe(200);
  const fresh = ((await res.json()) as { token: string }).token;
  expect((await me(server(), a)).status).toBe(401);
  expect((await me(server(), b)).status).toBe(401);
  expect((await me(server(), fresh)).status).toBe(200);
});

test.skipIf(!DB)("setting the mark leaves the session open", async () => {
  const { userId } = await createUser("mark@example.com", TEST_PASSWORD, []);
  at(3);
  const token = await sessionToken("mark@example.com");
  at(6);
  await setPasswordState(userId, { mustChange: true });
  expect((await me(server(), token)).status).toBe(200);
});

test.skipIf(!DB)("the write itself refuses a spent change token inside its lock and writes nothing", async () => {
  const { userId } = await createUser("lock@example.com", TEST_PASSWORD, []);
  await setPasswordById(userId, TEST_PASSWORD_2);
  const before = await hashOf("lock@example.com");
  const cutoff = Math.floor((await readPasswordState(userId)).sessionsAfter!.getTime() / 1000);
  await expect(setPasswordById(userId, "another quiet meadow thread", sql, { changeTokenIssuedAt: cutoff })).rejects.toThrow("change token already used");
  expect(await hashOf("lock@example.com")).toBe(before);
  expect(await setPasswordById(userId, "another quiet meadow thread", sql, { changeTokenIssuedAt: cutoff + 1 })).toBeDefined();
});

test.skipIf(!DB)("a change token under another tenant is refused and writes nothing", async () => {
  await createUser("tenant@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const res = await handleLogin(loginReq("tenant@example.com", TEST_PASSWORD), SECRET, sql, undefined, "acme");
  const token = (res.body as { changeToken: string }).changeToken;
  const before = await hashOf("tenant@example.com");
  const other = createServer(createDataSourceRegistry(), createRegistry(), sql, resolveAuthResolver({ AUTH_JWT_SECRET: SECRET }), undefined, SECRET, undefined, undefined, undefined, () => "beta");
  expect((await post(other, token, { newPassword: TEST_PASSWORD_2 })).status).toBe(401);
  const none = server();
  expect((await post(none, token, { newPassword: TEST_PASSWORD_2 })).status).toBe(401);
  expect(await hashOf("tenant@example.com")).toBe(before);
});

test.skipIf(!DB)("a lowercase bearer scheme does not take the change path", async () => {
  await createUser("lower@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  const token = await changeToken("lower@example.com");
  const before = await hashOf("lower@example.com");
  const res = await server()(
    new Request("http://x/account/password", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `bearer ${token}` },
      body: JSON.stringify({ newPassword: TEST_PASSWORD_2 }),
    }),
  );
  expect(res.status).toBe(401);
  expect(await hashOf("lower@example.com")).toBe(before);
});

test.skipIf(!DB)("the session path clears the must-change mark", async () => {
  const { userId } = await createUser("clearmark@example.com", TEST_PASSWORD, []);
  at(3);
  const token = await sessionToken("clearmark@example.com");
  await setPasswordState(userId, { mustChange: true });
  expect((await readPasswordState(userId)).mustChange).toBe(true);
  at(6);
  expect((await post(server(), token, { currentPassword: TEST_PASSWORD, newPassword: TEST_PASSWORD_2 })).status).toBe(200);
  expect((await readPasswordState(userId)).mustChange).toBe(false);
});

// ---- A signed-in user can read the effective password rules ----

const getPolicy = (fetch: ReturnType<typeof server>, token?: string): Promise<Response> =>
  fetch(new Request("http://x/account/password-policy", { headers: token ? { Authorization: `Bearer ${token}` } : {} }));

test.skipIf(!DB)("a participant reads the six effective rules and nothing else", async () => {
  await createUser("reader@example.com", TEST_PASSWORD, ["employee"]);
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, minLength: 20, expiryDays: 90 }, "admin-1");
  at(3);
  const res = await getPolicy(server(), await sessionToken("reader@example.com"));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ...DEFAULT_PASSWORD_POLICY, minLength: 20, expiryDays: 90 });
});

test.skipIf(!DB)("a change token gets 401 from the policy route", async () => {
  await createUser("tokened@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  at(3);
  expect((await getPolicy(server(), await changeToken("tokened@example.com"))).status).toBe(401);
});

test.skipIf(!DB)("the policy route answers 401 to a request without a token", async () => {
  expect((await getPolicy(server())).status).toBe(401);
});
