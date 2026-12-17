/**
 * The password-change branch of `POST /auth/login` (`src/auth/login.ts`): the
 * state row a first login writes, the three reasons for a change and the
 * change answer. Delta specs password-lifecycle and password-policy.
 */
import { TEST_PASSWORD } from "./helpers/passwords.js";
import { test, expect, beforeAll, beforeEach, afterEach, setSystemTime } from "bun:test";
import { decodeJwt } from "jose";
import { sql, initSchema } from "../src/engine/store.js";
import { createUser, setPasswordState, readPasswordState } from "../src/auth/users.js";
import { writePasswordPolicy, DEFAULT_PASSWORD_POLICY } from "../src/auth/password-policy.js";
import { handleLogin, issueSession } from "../src/auth/login.js";
import { CHANGE_TOKEN_PURPOSE, LOCAL_ISSUER } from "../src/auth/jwt.js";
import { createServer, resolveAuthResolver } from "../src/http/server.js";
import { createRegistry, createDataSourceRegistry } from "../src/engine/registry.js";

const DB = !!process.env.DATABASE_URL;
const SECRET = "auth-login-change-test-secret-0123456789";
const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (DB) await sql`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy, login_attempts`;
});
afterEach(() => setSystemTime());

const req = (email: string, password: string): Request =>
  new Request("http://x/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });

const login = (email: string, password = TEST_PASSWORD, tenant?: string) => handleLogin(req(email, password), SECRET, sql, undefined, tenant);
type ChangeBody = {
  passwordChangeRequired: true;
  changeToken: string;
  expiresAt: string;
  reasons: string[];
  issues: { rule: string; min?: number }[];
  rules: Record<string, unknown>;
  token?: unknown;
  actor?: unknown;
};

test.skipIf(!DB)("the first login after the upgrade starts the expiry clock", async () => {
  const { userId } = await createUser("first@example.com", TEST_PASSWORD);
  await sql`DELETE FROM auth_password_state WHERE user_id = ${userId}`;
  expect((await readPasswordState(userId)).changedAt).toBeNull();
  setSystemTime(new Date("2026-03-01T10:00:00.700Z"));
  const res = await login("first@example.com");
  expect(res.status).toBe(200);
  const state = await readPasswordState(userId);
  expect(state.changedAt?.toISOString()).toBe("2026-03-01T10:00:00.000Z");
  expect(state.sessionsAfter).toBeNull();
});

test.skipIf(!DB)("a login leaves an existing state row alone", async () => {
  const { userId } = await createUser("keep@example.com", TEST_PASSWORD);
  const before = await readPasswordState(userId);
  setSystemTime(new Date(Date.now() + 5 * DAY));
  await login("keep@example.com");
  expect(await readPasswordState(userId)).toEqual(before);
});

test.skipIf(!DB)("the first login leaves other sessions open", async () => {
  const { userId } = await createUser("open@example.com", TEST_PASSWORD, ["employee"]);
  await sql`DELETE FROM auth_password_state WHERE user_id = ${userId}`;
  // The session predates any state row; the first login writes the row later.
  const first = (await issueSession(userId, ["employee"], "open", SECRET)).token;
  setSystemTime(new Date(Date.now() + 3000));
  expect((await login("open@example.com")).status).toBe(200);
  expect((await readPasswordState(userId)).sessionsAfter).toBeNull();
  const fetch = createServer(createDataSourceRegistry(), createRegistry(), sql, resolveAuthResolver({ AUTH_JWT_SECRET: SECRET }));
  const res = await fetch(new Request("http://x/instances?scope=mine", { headers: { Authorization: `Bearer ${first}` } }));
  expect(res.status).toBe(200);
});

test.skipIf(!DB)("the mark requires a change with the reason must-change", async () => {
  await createUser("mark@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  const res = await login("mark@example.com");
  expect(res.status).toBe(200);
  const body = res.body as ChangeBody;
  expect(body.passwordChangeRequired).toBe(true);
  expect(body.reasons).toEqual(["must-change"]);
  expect(body.issues).toEqual([]);
});

test.skipIf(!DB)("an old password requires a change with the reason expired", async () => {
  const { userId } = await createUser("old@example.com", TEST_PASSWORD);
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, expiryDays: 30 }, userId);
  await sql`UPDATE auth_password_state SET changed_at = ${new Date(Date.now() - 31 * DAY)} WHERE user_id = ${userId}`;
  const body = (await login("old@example.com")).body as ChangeBody;
  expect(body.reasons).toEqual(["expired"]);
  await sql`UPDATE auth_password_state SET changed_at = ${new Date(Date.now() - 29 * DAY)} WHERE user_id = ${userId}`;
  expect(((await login("old@example.com")).body as { token?: string }).token).toBeString();
});

test.skipIf(!DB)("no expiry setting, no expiry", async () => {
  const { userId } = await createUser("noexp@example.com", TEST_PASSWORD);
  await sql`UPDATE auth_password_state SET changed_at = ${new Date(Date.now() - 3 * 365 * DAY)} WHERE user_id = ${userId}`;
  expect(((await login("noexp@example.com")).body as { token?: string }).token).toBeString();
});

test.skipIf(!DB)("an account with no state row is not expired at its first login", async () => {
  const { userId } = await createUser("norow@example.com", TEST_PASSWORD);
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, expiryDays: 1 }, userId);
  await sql`DELETE FROM auth_password_state WHERE user_id = ${userId}`;
  expect(((await login("norow@example.com")).body as { token?: string }).token).toBeString();
});

test.skipIf(!DB)("a tightened policy requires a change with the reason policy", async () => {
  const { userId } = await createUser("tight@example.com", "sixteen chars ok!");
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, minLength: 20 }, userId);
  const body = (await login("tight@example.com", "sixteen chars ok!")).body as ChangeBody;
  expect(body.reasons).toEqual(["policy"]);
  expect(body.issues).toEqual([{ rule: "min-length", min: 20 }]);
});

test.skipIf(!DB)("the name rule reads the email and the stored display name", async () => {
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, blockName: false }, "admin");
  await createUser("rita@example.com", "my password is alvarez1", [], "Rita Alvarez");
  await writePasswordPolicy(sql, DEFAULT_PASSWORD_POLICY, "admin");
  const body = (await login("rita@example.com", "my password is alvarez1")).body as ChangeBody;
  expect(body.reasons).toEqual(["policy"]);
  expect(body.issues.map((i) => i.rule)).toEqual(["contains-name"]);
});

test.skipIf(!DB)("the history rule does not run at login", async () => {
  await createUser("same@example.com", TEST_PASSWORD);
  const { userId } = await createUser("admin-hist@example.com", TEST_PASSWORD);
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, historyCount: 5 }, userId);
  expect(((await login("same@example.com")).body as { token?: string }).token).toBeString();
});

test.skipIf(!DB)("an exempt account signs in", async () => {
  const { userId } = await createUser("exempt@example.com", TEST_PASSWORD);
  await setPasswordState(userId, { exempt: true });
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, minLength: 40 }, userId);
  const body = (await login("exempt@example.com")).body as { token?: string; passwordChangeRequired?: boolean };
  expect(body.token).toBeString();
  expect(body.passwordChangeRequired).toBeUndefined();
});

test.skipIf(!DB)("a wrong password stays a generic refusal", async () => {
  await createUser("wrong@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  const res = await login("wrong@example.com", "not the password at all");
  expect(res.status).toBe(401);
  expect(JSON.stringify(res.body)).not.toContain("changeToken");
});

test.skipIf(!DB)("the answer lists every reason that holds, in order", async () => {
  const { userId } = await createUser("both@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, expiryDays: 30 }, userId);
  await sql`UPDATE auth_password_state SET changed_at = ${new Date(Date.now() - 40 * DAY)} WHERE user_id = ${userId}`;
  const body = (await login("both@example.com")).body as ChangeBody;
  expect(body.reasons).toEqual(["must-change", "expired"]);
  expect(body.issues).toEqual([]);
});

test.skipIf(!DB)("all three reasons list in order with the issues", async () => {
  const { userId } = await createUser("all3@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  await writePasswordPolicy(sql, { ...DEFAULT_PASSWORD_POLICY, expiryDays: 30, minLength: 40 }, userId);
  await sql`UPDATE auth_password_state SET changed_at = ${new Date(Date.now() - 40 * DAY)} WHERE user_id = ${userId}`;
  const body = (await login("all3@example.com")).body as ChangeBody;
  expect(body.reasons).toEqual(["must-change", "expired", "policy"]);
  expect(body.issues.length).toBeGreaterThan(0);
});

test.skipIf(!DB)("the answer opens no session and carries a change token and the six rules", async () => {
  await createUser("tok@example.com", TEST_PASSWORD, ["employee"], null, sql, { mustChange: true });
  setSystemTime(new Date("2026-05-05T12:00:00.000Z"));
  const body = (await login("tok@example.com", TEST_PASSWORD, "acme")).body as ChangeBody;
  expect("token" in body).toBe(false);
  expect("actor" in body).toBe(false);
  expect(body.rules).toEqual({ ...DEFAULT_PASSWORD_POLICY });
  expect(Object.keys(body.rules).sort()).toEqual(["blockCommon", "blockName", "expiryDays", "historyCount", "minLength", "requiredClasses"]);
  const claims = decodeJwt(body.changeToken);
  expect(claims.iss).toBe(LOCAL_ISSUER);
  expect(claims.purpose).toBe(CHANGE_TOKEN_PURPOSE);
  expect(claims.tenant).toBe("acme");
  expect(claims.roles).toBeUndefined();
  expect(typeof claims.sub).toBe("string");
  expect(claims.exp! - claims.iat!).toBe(600);
  expect(body.expiresAt).toBe(new Date(claims.exp! * 1000).toISOString());
});

test.skipIf(!DB)("a change token reaches no other route", async () => {
  await createUser("route@example.com", TEST_PASSWORD, ["employee"], null, sql, { mustChange: true });
  const body = (await login("route@example.com")).body as ChangeBody;
  const fetch = createServer(createDataSourceRegistry(), createRegistry(), sql, resolveAuthResolver({ AUTH_JWT_SECRET: SECRET }));
  const res = await fetch(new Request("http://x/instances?scope=mine", { headers: { Authorization: `Bearer ${body.changeToken}` } }));
  expect(res.status).toBe(401);
});

test.skipIf(!DB)("issueSession signs the session the login signs", async () => {
  const out = await issueSession("u1", ["a"], "Name", SECRET, "t1");
  expect(out.actor).toEqual({ id: "u1", roles: ["a"], displayName: "Name" });
  const claims = decodeJwt(out.token);
  expect(claims).toMatchObject({ iss: LOCAL_ISSUER, sub: "u1", roles: ["a"], tenant: "t1" });
  expect(claims.exp! - claims.iat!).toBe(8 * 3600);
});
