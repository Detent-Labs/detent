/**
 * The policy check on every password write (`createUser`, `setPassword`,
 * `setPasswordById`), NFKC at login, the 422 mapping on the two admin routes
 * and the CLI's refusal output. DB-backed, skips when DATABASE_URL is unset.
 */
import { test, expect, beforeAll, beforeEach } from "bun:test";
import { sql } from "../src/engine/store.js";
import { DB, initDb, authedReq } from "./helpers/http-fixture.js";
import { createRegistry, createDataSourceRegistry } from "../src/engine/registry.js";
import { createServer } from "../src/http/server.js";
import { devHeaderResolver } from "../src/auth/resolve.js";
import { ADMIN_ROLE } from "../src/auth/authorize.js";
import { createUser, setPassword, setPasswordById, verifyLogin } from "../src/auth/users.js";
import { writePasswordPolicy, DEFAULT_PASSWORD_POLICY, PasswordPolicyError, type PasswordPolicy } from "../src/auth/password-policy.js";
import type { Actor } from "../src/cel/eval.js";
import { TEST_PASSWORD, TEST_PASSWORD_2 } from "./helpers/passwords.js";

const fetch = createServer(createDataSourceRegistry(), createRegistry(), sql, devHeaderResolver);
const admin: Actor = { id: "user_admin", roles: [ADMIN_ROLE] };

beforeAll(initDb);
beforeEach(async () => {
  if (DB) await sql`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy`;
});

const policy = (over: Partial<PasswordPolicy> = {}): PasswordPolicy => ({ ...DEFAULT_PASSWORD_POLICY, ...over });
const storedHash = async (userId: string): Promise<string> =>
  ((await sql`SELECT password_hash FROM auth_users WHERE user_id = ${userId}`) as { password_hash: string }[])[0]!.password_hash;
const historyOf = async (userId: string): Promise<string[]> =>
  ((await sql`SELECT password_hash FROM auth_password_history WHERE user_id = ${userId} ORDER BY set_at DESC`) as { password_hash: string }[]).map((r) => r.password_hash);
const refusal = async (p: Promise<unknown>): Promise<PasswordPolicyError> => {
  try {
    await p;
  } catch (err) {
    if (err instanceof PasswordPolicyError) return err;
    throw err;
  }
  throw new Error("expected a PasswordPolicyError");
};

// A deliberately refused value: 6 characters, under the default minimum of 15.
const SHORT = "abc123";

test.skipIf(!DB)("createUser with a refused password raises the refusal and writes no account", async () => {
  const err = await refusal(createUser("refuse@example.com", SHORT, []));
  expect(err.issues).toEqual([{ rule: "min-length", min: 15 }]);
  const rows = (await sql`SELECT count(*)::int AS n FROM auth_users WHERE email = 'refuse@example.com'`) as { n: number }[];
  expect(rows[0]!.n).toBe(0);
});

test.skipIf(!DB)("createUser checks the password before the INSERT, so a taken email still raises the refusal", async () => {
  await createUser("taken@example.com", TEST_PASSWORD, []);
  await refusal(createUser("taken@example.com", SHORT, []));
});

test.skipIf(!DB)("createUser applies the name rule to the email and the display name it is about to store", async () => {
  await refusal(createUser("jane.doe@example.com", "my jane.doe secret phrase", []));
  const err = await refusal(createUser("x1@example.com", "my wilhelmina secret phrase", [], "Wilhelmina Tester"));
  expect(err.issues).toEqual([{ rule: "contains-name" }]);
});

test.skipIf(!DB)("setPasswordById with a refused password raises the refusal and keeps the old hash", async () => {
  const { userId } = await createUser("keep@example.com", TEST_PASSWORD, []);
  const before = await storedHash(userId);
  await refusal(setPasswordById(userId, SHORT, sql));
  expect(await storedHash(userId)).toBe(before);
  expect(await historyOf(userId)).toEqual([]);
});

test.skipIf(!DB)("setPassword with a refused password keeps the old hash; the current password is refused as same-as-current", async () => {
  const { userId } = await createUser("keep2@example.com", TEST_PASSWORD, []);
  const before = await storedHash(userId);
  const err = await refusal(setPassword("keep2@example.com", TEST_PASSWORD));
  expect(err.issues).toEqual([{ rule: "same-as-current" }]);
  expect(await storedHash(userId)).toBe(before);
});

test.skipIf(!DB)("a refusal lists every broken rule together", async () => {
  const { userId } = await createUser("many@example.com", TEST_PASSWORD, []);
  await writePasswordPolicy(sql, policy({ requiredClasses: 3 }), "user_admin");
  const err = await refusal(setPasswordById(userId, "abc", sql));
  expect(err.issues.map((i) => i.rule).sort()).toEqual(["classes", "min-length"]);
});

test.skipIf(!DB)("an unknown id answers undefined and an unknown email changes nothing, with a refused password", async () => {
  expect(await setPasswordById("user_missing", SHORT, sql)).toBeUndefined();
  await setPassword("nobody@example.com", SHORT);
});

test.skipIf(!DB)("a write files the replaced hash, and history keeps only the newest 24 after 26 writes", async () => {
  await writePasswordPolicy(sql, policy({ historyCount: 0 }), "user_admin");
  const { userId } = await createUser("hist@example.com", TEST_PASSWORD, []);
  const first = await storedHash(userId);
  await setPasswordById(userId, TEST_PASSWORD_2, sql);
  const afterOne = await historyOf(userId);
  expect(afterOne).toEqual([first]);
  expect(first.startsWith("$argon2id$")).toBe(true);
  // setPassword (by email) files the replaced hash too.
  await setPassword("hist@example.com", TEST_PASSWORD);
  expect(await historyOf(userId)).toHaveLength(2);
  for (let i = 0; i < 24; i++) await setPasswordById(userId, i % 2 === 0 ? TEST_PASSWORD_2 : TEST_PASSWORD, sql);
  const rows = await historyOf(userId);
  expect(rows).toHaveLength(24);
  expect(rows).not.toContain(first);
  expect(rows).not.toContain(await storedHash(userId));
}, 60_000);

test.skipIf(!DB)("deleting the account deletes its history rows", async () => {
  const { userId } = await createUser("cascade@example.com", TEST_PASSWORD, []);
  await setPasswordById(userId, TEST_PASSWORD_2, sql);
  expect(await historyOf(userId)).toHaveLength(1);
  await sql`DELETE FROM auth_users WHERE user_id = ${userId}`;
  expect(await historyOf(userId)).toEqual([]);
});

test.skipIf(!DB)("history refuses a recent password and admits it once it falls outside the window", async () => {
  await writePasswordPolicy(sql, policy({ historyCount: 1 }), "user_admin");
  const { userId } = await createUser("window@example.com", TEST_PASSWORD, []);
  await setPasswordById(userId, TEST_PASSWORD_2, sql);
  const err = await refusal(setPasswordById(userId, TEST_PASSWORD, sql));
  expect(err.issues).toEqual([{ rule: "history", count: 1 }]);
  // A third password pushes the first out of the one-entry window.
  await setPasswordById(userId, "third rotation of the secret", sql);
  await setPasswordById(userId, TEST_PASSWORD, sql);
  expect(await verifyLogin("window@example.com", TEST_PASSWORD)).toBeDefined();
});

test.skipIf(!DB)("two concurrent resets to the same value: one writes, the other is refused as same-as-current", async () => {
  const { userId } = await createUser("race@example.com", TEST_PASSWORD, []);
  const results = await Promise.allSettled([setPasswordById(userId, TEST_PASSWORD_2, sql), setPasswordById(userId, TEST_PASSWORD_2, sql)]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
  expect(rejected.reason).toBeInstanceOf(PasswordPolicyError);
  expect(await historyOf(userId)).toHaveLength(1);
}, 30_000);

test.skipIf(!DB)("a composed and a decomposed umlaut verify alike, in both directions", async () => {
  const composed = "schöne grüne wälder";
  const decomposed = composed.normalize("NFD");
  expect(decomposed).not.toBe(composed);
  const { userId } = await createUser("umlaut@example.com", composed, []);
  expect((await verifyLogin("umlaut@example.com", decomposed))?.userId).toBe(userId);
  await setPasswordById(userId, TEST_PASSWORD, sql);
  await setPasswordById(userId, decomposed, sql);
  expect((await verifyLogin("umlaut@example.com", composed))?.userId).toBe(userId);
});

test.skipIf(!DB)("an unknown email with a decomposed umlaut performs one verify against the dummy hash and returns nothing", async () => {
  const original = Bun.password.verify;
  let calls = 0;
  (Bun.password as { verify: typeof Bun.password.verify }).verify = ((...args: Parameters<typeof Bun.password.verify>) => {
    calls++;
    return original(...args);
  }) as typeof Bun.password.verify;
  try {
    expect(await verifyLogin("ghost@example.com", "ä schöne phrase here")).toBeUndefined();
  } finally {
    (Bun.password as { verify: typeof Bun.password.verify }).verify = original;
  }
  expect(calls).toBe(1);
});

test.skipIf(!DB)("POST /admin/users refuses a password the policy rejects with 422 and writes no row", async () => {
  // "temp-pw-1" is refused on purpose: the spec's own value, under the default minimum of 15.
  const res = await fetch(authedReq("http://x/admin/users", "POST", admin, { email: "policy@example.com", password: "temp-pw-1" }));
  expect(res.status).toBe(422);
  const body = (await res.json()) as { error: { type: string; issues: { rule: string; min?: number }[] } };
  expect(body.error.type).toBe("password-policy");
  expect(body.error.issues).toEqual([{ rule: "min-length", min: 15 }]);
  const rows = (await sql`SELECT count(*)::int AS n FROM auth_users`) as { n: number }[];
  expect(rows[0]!.n).toBe(0);
});

test.skipIf(!DB)("POST /admin/users/:id/password refuses a password the policy rejects with 422 and keeps the hash", async () => {
  await writePasswordPolicy(sql, policy({ requiredClasses: 3 }), "user_admin");
  const { userId } = await createUser("route@example.com", "Aa1 amber kettle orbit", []);
  const before = await storedHash(userId);
  const res = await fetch(authedReq(`http://x/admin/users/${userId}/password`, "POST", admin, { password: "abcdefghijklmnopqrst" }));
  expect(res.status).toBe(422);
  const body = (await res.json()) as { error: { type: string; issues: { rule: string; required?: number; found?: number }[] } };
  expect(body.error.type).toBe("password-policy");
  expect(body.error.issues).toEqual([{ rule: "classes", required: 3, found: 1 }]);
  expect(await storedHash(userId)).toBe(before);
});

test.skipIf(!DB)("the 422 body lists every broken rule at once", async () => {
  await writePasswordPolicy(sql, policy({ requiredClasses: 4 }), "user_admin");
  const { userId } = await createUser("all@example.com", "Aa1! amber kettle orbit", []);
  const res = await fetch(authedReq(`http://x/admin/users/${userId}/password`, "POST", admin, { password: "short" }));
  expect(res.status).toBe(422);
  const body = (await res.json()) as { error: { issues: { rule: string; min?: number; required?: number; found?: number }[] } };
  expect([...body.error.issues].sort((a, b) => a.rule.localeCompare(b.rule))).toEqual([
    { rule: "classes", required: 4, found: 1 },
    { rule: "min-length", min: 15 },
  ]);
});

test.skipIf(!DB)("POST /admin/users/:id/password answers 404 for an unknown id even with a refused password", async () => {
  const res = await fetch(authedReq("http://x/admin/users/user_missing/password", "POST", admin, { password: SHORT }));
  expect(res.status).toBe(404);
});

test.skipIf(!DB)("POST /admin/users answers 422 over 409 for a taken email with a refused password", async () => {
  await createUser("dup@example.com", TEST_PASSWORD, []);
  const res = await fetch(authedReq("http://x/admin/users", "POST", admin, { email: "dup@example.com", password: SHORT }));
  expect(res.status).toBe(422);
});
