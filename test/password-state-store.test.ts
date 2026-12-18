/**
 * `auth_password_state` (`initSchema`) and its writers in `src/auth/users.ts`
 * (`password-lifecycle`: "Each local account carries a password state" and
 * "A password write records the change"). DB-backed, skips when DATABASE_URL is unset.
 */
import { test, expect, beforeAll, beforeEach, afterEach, setSystemTime } from "bun:test";
import { sql, initSchema } from "../src/engine/store.js";
import {
  createUser,
  setPassword,
  setPasswordById,
  setPasswordState,
  setPasswordStateByEmail,
  readPasswordState,
  PasswordStateConflictError,
} from "../src/auth/users.js";
import { TEST_PASSWORD, TEST_PASSWORD_2 } from "./helpers/passwords.js";

const DB = !!process.env.DATABASE_URL;

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (DB) await sql`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy`;
});
afterEach(() => setSystemTime());

const rowCount = async (userId: string): Promise<number> =>
  ((await sql`SELECT count(*)::int AS n FROM auth_password_state WHERE user_id = ${userId}`) as { n: number }[])[0]!.n;
const hashOf = async (userId: string): Promise<string> =>
  ((await sql`SELECT password_hash FROM auth_users WHERE user_id = ${userId}`) as { password_hash: string }[])[0]!.password_hash;

test.skipIf(!DB)("initSchema on a database without it creates auth_password_state", async () => {
  await sql`DROP TABLE IF EXISTS auth_password_state`;
  await initSchema();
  const t = (await sql`SELECT table_name FROM information_schema.tables WHERE table_name = 'auth_password_state'`) as unknown[];
  expect(t.length).toBe(1);
});

test.skipIf(!DB)("the database refuses a row with both the mark and the exemption", async () => {
  const { userId } = await createUser("both@example.com", TEST_PASSWORD);
  let caught: unknown;
  try {
    await sql`UPDATE auth_password_state SET must_change = true, exempt = true WHERE user_id = ${userId}`;
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeDefined();
  expect(String((caught as Error).message)).toContain("auth_password_state_mark_or_exempt");
});

test.skipIf(!DB)("deleting an account deletes its state row", async () => {
  const { userId } = await createUser("gone@example.com", TEST_PASSWORD);
  expect(await rowCount(userId)).toBe(1);
  await sql`DELETE FROM auth_users WHERE user_id = ${userId}`;
  expect(await rowCount(userId)).toBe(0);
});

test.skipIf(!DB)("a missing row reads as unmarked, not exempt and never changed", async () => {
  const { userId } = await createUser("legacy@example.com", TEST_PASSWORD);
  await sql`DELETE FROM auth_password_state WHERE user_id = ${userId}`;
  expect(await readPasswordState(userId)).toEqual({ mustChange: false, exempt: false, changedAt: null, sessionsAfter: null });
});

test.skipIf(!DB)("a creation records the creation time as change time and no session cutoff", async () => {
  setSystemTime(new Date("2030-01-02T03:04:05.678Z"));
  const { userId } = await createUser("new@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  const state = await readPasswordState(userId);
  expect(state.changedAt).toEqual(new Date("2030-01-02T03:04:05.000Z"));
  expect(state.sessionsAfter).toBeNull();
  expect(state.mustChange).toBe(true);
  expect(state.exempt).toBe(false);
});

test.skipIf(!DB)("a set-password records the time as change time and cutoff, and clears the mark", async () => {
  const { userId } = await createUser("mark@example.com", TEST_PASSWORD, [], null, sql, { mustChange: true });
  setSystemTime(new Date("2031-05-06T07:08:09.999Z"));
  await setPasswordById(userId, TEST_PASSWORD_2);
  const at = new Date("2031-05-06T07:08:09.000Z");
  expect(await readPasswordState(userId)).toEqual({ mustChange: false, exempt: false, changedAt: at, sessionsAfter: at });
});

test.skipIf(!DB)("setPassword with mustChange sets the mark", async () => {
  const { userId } = await createUser("m2@example.com", TEST_PASSWORD);
  await setPassword("m2@example.com", TEST_PASSWORD_2, sql, { mustChange: true });
  expect((await readPasswordState(userId)).mustChange).toBe(true);
});

test.skipIf(!DB)("a set-password creates the row of an account that has none", async () => {
  const { userId } = await createUser("norow@example.com", TEST_PASSWORD);
  await sql`DELETE FROM auth_password_state WHERE user_id = ${userId}`;
  setSystemTime(new Date("2034-04-05T06:07:08.900Z"));
  await setPasswordById(userId, TEST_PASSWORD_2);
  const at = new Date("2034-04-05T06:07:08.000Z");
  expect(await readPasswordState(userId)).toMatchObject({ changedAt: at, sessionsAfter: at });
});

test.skipIf(!DB)("a set-password keeps the exemption", async () => {
  const { userId } = await createUser("ex@example.com", TEST_PASSWORD);
  await setPasswordState(userId, { exempt: true });
  await setPasswordById(userId, TEST_PASSWORD_2);
  expect((await readPasswordState(userId)).exempt).toBe(true);
});

test.skipIf(!DB)("mustChange on an exempt account is refused and leaves the hash and state unchanged", async () => {
  const { userId } = await createUser("ex2@example.com", TEST_PASSWORD);
  await setPasswordState(userId, { exempt: true });
  const before = await hashOf(userId);
  const stateBefore = await readPasswordState(userId);
  let caught: unknown;
  try {
    // The current password also breaks same-as-current, so only a check that runs first yields the conflict.
    await setPasswordById(userId, TEST_PASSWORD, sql, { mustChange: true });
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(PasswordStateConflictError);
  expect(await hashOf(userId)).toBe(before);
  expect(await readPasswordState(userId)).toEqual(stateBefore);
});

test.skipIf(!DB)("setPasswordState writes the flags alone and leaves change time and cutoff", async () => {
  setSystemTime(new Date("2032-01-01T00:00:00Z"));
  const { userId } = await createUser("flags@example.com", TEST_PASSWORD);
  setSystemTime(new Date("2032-06-01T00:00:00Z"));
  const state = await setPasswordState(userId, { mustChange: true });
  expect(state).toEqual({ mustChange: true, exempt: false, changedAt: new Date("2032-01-01T00:00:00Z"), sessionsAfter: null });
});

test.skipIf(!DB)("setPasswordState creates a missing row with the write time as change time", async () => {
  const { userId } = await createUser("late@example.com", TEST_PASSWORD);
  await sql`DELETE FROM auth_password_state WHERE user_id = ${userId}`;
  setSystemTime(new Date("2033-03-03T03:03:03.900Z"));
  const state = await setPasswordState(userId, { exempt: true });
  expect(state).toEqual({ mustChange: false, exempt: true, changedAt: new Date("2033-03-03T03:03:03.000Z"), sessionsAfter: null });
});

test.skipIf(!DB)("setPasswordState refuses a resulting state with both flags", async () => {
  const { userId } = await createUser("conf@example.com", TEST_PASSWORD);
  await setPasswordState(userId, { exempt: true });
  let caught: unknown;
  try {
    await setPasswordState(userId, { mustChange: true });
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(PasswordStateConflictError);
  expect(await readPasswordState(userId)).toMatchObject({ mustChange: false, exempt: true });
  await expect(setPasswordState(userId, { mustChange: true, exempt: true })).rejects.toBeInstanceOf(PasswordStateConflictError);
});

test.skipIf(!DB)("setPasswordState answers undefined for an unknown account", async () => {
  expect(await setPasswordState("user_missing", { exempt: true })).toBeUndefined();
});

test.skipIf(!DB)("setPasswordStateByEmail writes by email and throws for an unknown email", async () => {
  const { userId } = await createUser("byemail@example.com", TEST_PASSWORD);
  await setPasswordStateByEmail("byemail@example.com", { exempt: true });
  expect((await readPasswordState(userId)).exempt).toBe(true);
  await expect(setPasswordStateByEmail("nobody@example.com", { exempt: true })).rejects.toThrow("no such user: nobody@example.com");
});

test.skipIf(!DB)("setPasswordState with no change writes nothing", async () => {
  const { userId } = await createUser("empty@example.com", TEST_PASSWORD);
  await sql`DELETE FROM auth_password_state WHERE user_id = ${userId}`;
  expect(await setPasswordState(userId, {})).toEqual({ mustChange: false, exempt: false, changedAt: null, sessionsAfter: null });
  expect(await rowCount(userId)).toBe(0);
  expect(await setPasswordState("user_missing", {})).toBeUndefined();
});
