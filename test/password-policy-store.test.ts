/**
 * `password_policy` and `auth_password_history` (`initSchema`), plus the
 * database-facing parts of `src/auth/password-policy.ts`. DB-backed, skips
 * when DATABASE_URL is unset.
 */
import { test, expect, beforeAll, beforeEach } from "bun:test";
import { sql, initSchema } from "../src/engine/store.js";
import {
  readPasswordPolicy,
  writePasswordPolicy,
  checkAgainstStoredHashes,
  PasswordPolicyBoundsError,
  DEFAULT_PASSWORD_POLICY,
  type PasswordPolicy,
} from "../src/auth/password-policy.js";
import { createUser } from "../src/auth/users.js";
import { TEST_PASSWORD, TEST_PASSWORD_2 } from "./helpers/passwords.js";

const DB = !!process.env.DATABASE_URL;

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (DB) await sql`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy`;
});

const policy = (over: Partial<PasswordPolicy> = {}): PasswordPolicy => ({ ...DEFAULT_PASSWORD_POLICY, ...over });

test.skipIf(!DB)("initSchema creates both tables, the history index and the cascading key on a database without them", async () => {
  // Other suites expect both tables, so initSchema recreates them in the same test.
  await sql`DROP TABLE IF EXISTS auth_password_history, password_policy`;
  await initSchema();
  const tables = (await sql`SELECT table_name FROM information_schema.tables WHERE table_name IN ('password_policy', 'auth_password_history')`) as { table_name: string }[];
  expect(tables.map((t) => t.table_name).sort()).toEqual(["auth_password_history", "password_policy"]);
  const idx = (await sql`SELECT indexdef FROM pg_indexes WHERE tablename = 'auth_password_history' AND indexname = 'auth_password_history_user_idx'`) as { indexdef: string }[];
  expect(idx).toHaveLength(1);
  expect(idx[0]!.indexdef).toContain("(user_id, set_at DESC)");
  const fk = (await sql`SELECT confdeltype FROM pg_constraint WHERE conrelid = 'auth_password_history'::regclass AND contype = 'f'`) as { confdeltype: string }[];
  expect(fk.map((f) => f.confdeltype)).toEqual(["c"]);
});

test.skipIf(!DB)("the constraints refuse a second row and a min_length of 7", async () => {
  await sql`INSERT INTO password_policy (min_length, required_classes, history_count, block_common, block_name, updated_by) VALUES (15, 0, 0, true, true, 'a')`;
  await expect(
    sql`INSERT INTO password_policy (singleton, min_length, required_classes, history_count, block_common, block_name, updated_by) VALUES (false, 15, 0, 0, true, true, 'a')`,
  ).rejects.toThrow();
  await expect(
    sql`INSERT INTO password_policy (min_length, required_classes, history_count, block_common, block_name, updated_by) VALUES (15, 0, 0, true, true, 'a')`,
  ).rejects.toThrow();
  await sql`TRUNCATE password_policy`;
  await expect(
    sql`INSERT INTO password_policy (min_length, required_classes, history_count, block_common, block_name, updated_by) VALUES (7, 0, 0, true, true, 'a')`,
  ).rejects.toThrow();
  await expect(
    sql`INSERT INTO password_policy (min_length, required_classes, history_count, block_common, block_name, expiry_days, updated_by) VALUES (15, 0, 0, true, true, 0, 'a')`,
  ).rejects.toThrow();
});

test.skipIf(!DB)("a fresh database reads the defaults", async () => {
  const r = await readPasswordPolicy(sql);
  expect(r).toEqual({ policy: DEFAULT_PASSWORD_POLICY, isDefault: true, updatedAt: null, updatedBy: null });
});

test.skipIf(!DB)("a second write replaces the one row", async () => {
  await writePasswordPolicy(sql, policy({ minLength: 20 }), "user_a");
  const r = await writePasswordPolicy(sql, policy({ minLength: 30, historyCount: 5, expiryDays: 90 }), "user_b");
  const rows = (await sql`SELECT count(*)::int AS n FROM password_policy`) as { n: number }[];
  expect(rows[0]!.n).toBe(1);
  expect(r.policy).toEqual(policy({ minLength: 30, historyCount: 5, expiryDays: 90 }));
  expect(r.isDefault).toBe(false);
  expect(r.updatedBy).toBe("user_b");
  expect(r.updatedAt).toBeInstanceOf(Date);
});

test.skipIf(!DB)("a write outside the bounds throws and leaves the stored row as it was", async () => {
  await writePasswordPolicy(sql, policy({ minLength: 20 }), "user_a");
  for (const bad of [{ minLength: 7 }, { historyCount: 25 }, { expiryDays: 0 }]) {
    await expect(writePasswordPolicy(sql, { ...policy(), ...bad }, "user_b")).rejects.toBeInstanceOf(PasswordPolicyBoundsError);
  }
  const r = await readPasswordPolicy(sql);
  expect(r.policy.minLength).toBe(20);
  expect(r.updatedBy).toBe("user_a");
});

// --- same-as-current and history --------------------------------------------

test.skipIf(!DB)("a repeat of the current password is refused whatever the history count", async () => {
  const hash = await Bun.password.hash(TEST_PASSWORD);
  const issues = await checkAgainstStoredHashes(sql, TEST_PASSWORD, hash, "user_x", policy({ historyCount: 0 }));
  expect(issues).toEqual([{ rule: "same-as-current" }]);
  expect(await checkAgainstStoredHashes(sql, TEST_PASSWORD_2, hash, "user_x", policy())).toEqual([]);
});

test.skipIf(!DB)("a new account has no current hash and no history to check", async () => {
  expect(await checkAgainstStoredHashes(sql, TEST_PASSWORD, null, null, policy({ historyCount: 3 }))).toEqual([]);
});

async function seedHistory(userId: string, passwords: string[]): Promise<void> {
  // passwords[0] is the oldest replaced hash.
  for (const [i, pw] of passwords.entries()) {
    const hash = await Bun.password.hash(pw);
    await sql`INSERT INTO auth_password_history (user_id, password_hash, set_at) VALUES (${userId}, ${hash}, now() - ${(passwords.length - i) * 60}::int * interval '1 second')`;
  }
}

test.skipIf(!DB)("history 3 refuses a password from two changes ago, history 0 does not", async () => {
  const { userId } = await createUser("hist@example.test", TEST_PASSWORD, []);
  // A -> B -> C: history holds A and B, the account holds C.
  await seedHistory(userId, ["history alpha one", "history bravo two"]);
  const current = await Bun.password.hash("history charlie three");
  expect(await checkAgainstStoredHashes(sql, "history alpha one", current, userId, policy({ historyCount: 3 }))).toEqual([
    { rule: "history", count: 3 },
  ]);
  expect(await checkAgainstStoredHashes(sql, "history alpha one", current, userId, policy({ historyCount: 0 }))).toEqual([]);
});

test.skipIf(!DB)("history checks only the newest N rows", async () => {
  const { userId } = await createUser("hist2@example.test", TEST_PASSWORD, []);
  await seedHistory(userId, ["history alpha one", "history bravo two", "history delta four"]);
  const current = await Bun.password.hash("history charlie three");
  const p = policy({ historyCount: 2 });
  expect(await checkAgainstStoredHashes(sql, "history alpha one", current, userId, p)).toEqual([]);
  expect(await checkAgainstStoredHashes(sql, "history bravo two", current, userId, p)).toEqual([{ rule: "history", count: 2 }]);
});

test.skipIf(!DB)("a history row holds an argon2id hash and deleting the account deletes its rows", async () => {
  const { userId } = await createUser("hist3@example.test", TEST_PASSWORD, []);
  await seedHistory(userId, [TEST_PASSWORD_2]);
  const rows = (await sql`SELECT password_hash FROM auth_password_history WHERE user_id = ${userId}`) as { password_hash: string }[];
  expect(rows[0]!.password_hash.startsWith("$argon2id$")).toBe(true);
  expect(rows[0]!.password_hash).not.toContain(TEST_PASSWORD_2);
  await sql`DELETE FROM auth_users WHERE user_id = ${userId}`;
  const left = (await sql`SELECT count(*)::int AS n FROM auth_password_history WHERE user_id = ${userId}`) as { n: number }[];
  expect(left[0]!.n).toBe(0);
});
