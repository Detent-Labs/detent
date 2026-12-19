/**
 * `liveSessionRoles` (`src/auth/users.ts`): the per-request account read behind a
 * locally issued token (`jwt-authentication`: "The resolver refuses a token
 * issued before the account's session cutoff"). DB-backed, skips when
 * DATABASE_URL is unset.
 */
import { test, expect, beforeAll, beforeEach, afterEach, setSystemTime } from "bun:test";
import { sql, initSchema } from "../src/engine/store.js";
import { createUser, setDisabled, setPasswordById, liveSessionRoles } from "../src/auth/users.js";
import { TEST_PASSWORD, TEST_PASSWORD_2 } from "./helpers/passwords.js";

const DB = !!process.env.DATABASE_URL;

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (DB) await sql`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy`;
});
afterEach(() => setSystemTime());

const T0 = Math.floor(Date.now() / 1000);

test.skipIf(!DB)("an enabled account with no cutoff accepts a token of any issue time", async () => {
  const { userId } = await createUser("live@example.com", TEST_PASSWORD);
  await sql`UPDATE auth_password_state SET sessions_after = NULL WHERE user_id = ${userId}`;
  expect(await liveSessionRoles(userId, T0)).toBeDefined();
  expect(await liveSessionRoles(userId, 0)).toBeDefined();
});

test.skipIf(!DB)("an enabled account with no state row accepts a token", async () => {
  const { userId } = await createUser("norow@example.com", TEST_PASSWORD);
  await sql`DELETE FROM auth_password_state WHERE user_id = ${userId}`;
  expect(await liveSessionRoles(userId, T0)).toBeDefined();
});

test.skipIf(!DB)("a token issued before the cutoff is refused", async () => {
  const { userId } = await createUser("old@example.com", TEST_PASSWORD);
  setSystemTime(new Date((T0 + 100) * 1000));
  await setPasswordById(userId, TEST_PASSWORD_2);
  expect(await liveSessionRoles(userId, T0 + 99)).toBeUndefined();
});

test.skipIf(!DB)("a token issued in the cutoff's own second, or after it, is accepted", async () => {
  const { userId } = await createUser("same@example.com", TEST_PASSWORD);
  setSystemTime(new Date((T0 + 100) * 1000 + 400));
  await setPasswordById(userId, TEST_PASSWORD_2);
  expect(await liveSessionRoles(userId, T0 + 100)).toBeDefined();
  expect(await liveSessionRoles(userId, T0 + 101)).toBeDefined();
});

test.skipIf(!DB)("a token with no issue time counts as issued before any cutoff", async () => {
  const { userId } = await createUser("noiat@example.com", TEST_PASSWORD);
  setSystemTime(new Date((T0 + 100) * 1000));
  await setPasswordById(userId, TEST_PASSWORD_2);
  expect(await liveSessionRoles(userId, 0)).toBeUndefined();
});

test.skipIf(!DB)("a disabled account is refused whatever the cutoff", async () => {
  const { userId } = await createUser("off@example.com", TEST_PASSWORD);
  await setDisabled(userId, true);
  expect(await liveSessionRoles(userId, T0 + 1000)).toBeUndefined();
  await setDisabled(userId, false);
  expect(await liveSessionRoles(userId, T0 + 1000)).toBeDefined();
});

test.skipIf(!DB)("a deleted or unknown account is refused", async () => {
  const { userId } = await createUser("gone@example.com", TEST_PASSWORD);
  await sql`DELETE FROM auth_users WHERE user_id = ${userId}`;
  expect(await liveSessionRoles(userId, T0)).toBeUndefined();
  expect(await liveSessionRoles("user_unknown", T0)).toBeUndefined();
});

test.skipIf(!DB)("a live account answers its stored roles", async () => {
  const { userId } = await createUser("roles@example.com", TEST_PASSWORD);
  await sql`UPDATE auth_users SET roles = ARRAY['system:admin', 'employee']::text[] WHERE user_id = ${userId}`;
  expect(await liveSessionRoles(userId, T0)).toEqual(["system:admin", "employee"]);
  await sql`UPDATE auth_users SET roles = ARRAY[]::text[] WHERE user_id = ${userId}`;
  expect(await liveSessionRoles(userId, T0)).toEqual([]);
});
