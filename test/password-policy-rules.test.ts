/**
 * `src/auth/password-policy.ts`, the pure rules: `checkPassword`,
 * `normalizePassword` and the bounds schema. Needs no database.
 */
import { test, expect } from "bun:test";
import {
  checkPassword,
  normalizePassword,
  passwordPolicySchema,
  DEFAULT_PASSWORD_POLICY,
  type PasswordPolicy,
} from "../src/auth/password-policy.js";
import { TEST_PASSWORD, TEST_PASSWORD_2 } from "./helpers/passwords.js";
import { statSync } from "node:fs";

const account = { email: "someone@example.test", displayName: null as string | null };
const policy = (over: Partial<PasswordPolicy> = {}): PasswordPolicy => ({ ...DEFAULT_PASSWORD_POLICY, ...over });
const rules = (issues: { rule: string }[]) => issues.map((i) => i.rule);

test("the defaults are the NIST values", () => {
  expect(DEFAULT_PASSWORD_POLICY).toEqual({
    minLength: 15,
    requiredClasses: 0,
    historyCount: 0,
    blockCommon: true,
    blockName: true,
    expiryDays: null,
  });
});

test("the test constants and the demo seed password pass the defaults", () => {
  for (const pw of [TEST_PASSWORD, TEST_PASSWORD_2]) expect(checkPassword(pw, policy(), account)).toEqual([]);
  expect(checkPassword("seed-demo-password", policy({ minLength: 8 }), { email: "demo-admin@example.test", displayName: null })).toEqual([]);
});

// --- bounds -----------------------------------------------------------------

test("the schema accepts the bounds and refuses a step beyond each", () => {
  const ok = { ...DEFAULT_PASSWORD_POLICY };
  expect(passwordPolicySchema.safeParse(ok).success).toBe(true);
  expect(passwordPolicySchema.safeParse({ ...ok, minLength: 8, requiredClasses: 4, historyCount: 24, expiryDays: 3650 }).success).toBe(true);
  expect(passwordPolicySchema.safeParse({ ...ok, minLength: 64, requiredClasses: 0, historyCount: 0, expiryDays: 1 }).success).toBe(true);
  for (const bad of [
    { minLength: 7 },
    { minLength: 65 },
    { requiredClasses: 5 },
    { requiredClasses: -1 },
    { historyCount: 25 },
    { expiryDays: 0 },
    { expiryDays: 3651 },
    { expiryDays: 1.5 },
    { blockCommon: "yes" },
  ]) {
    expect(passwordPolicySchema.safeParse({ ...ok, ...bad }).success).toBe(false);
  }
});

test("the schema refuses a body missing a key or holding an unknown one", () => {
  const { historyCount: _h, ...missing } = DEFAULT_PASSWORD_POLICY;
  expect(passwordPolicySchema.safeParse(missing).success).toBe(false);
  expect(passwordPolicySchema.safeParse({ ...DEFAULT_PASSWORD_POLICY, extra: 1 }).success).toBe(false);
});

// --- normalization ----------------------------------------------------------

test("NFKC makes a composed and a decomposed umlaut one password", () => {
  expect(normalizePassword("ä")).toBe("ä");
  expect(normalizePassword("Ａ")).toBe("A");
});

test("checks run on the normalized password", () => {
  const open = policy({ minLength: 8, blockCommon: false, blockName: false });
  // 128 decomposed umlauts are 256 raw code points, 128 once composed: with the
  // identity this reads max-length.
  expect(checkPassword("a\u0308".repeat(128), open, account)).toEqual([]);
  // Raw, U+0308 counts as a second class (other); composed, the password holds one.
  expect(checkPassword("a\u0308".repeat(10), policy({ ...open, requiredClasses: 2 }), account)).toEqual([
    { rule: "classes", required: 2, found: 1 },
  ]);
  // Fullwidth text equals the listed `password123` only after NFKC.
  expect(checkPassword("\uff30\uff41\uff53\uff53\uff57\uff4f\uff52\uff44\uff11\uff12\uff13", policy({ minLength: 8 }), account)).toEqual([{ rule: "common" }]);
});

// --- length -----------------------------------------------------------------

test("an emoji counts as one character", () => {
  const pw = "abcdefg\u{1F600}";
  expect([...pw].length).toBe(8);
  expect(rules(checkPassword(pw, policy({ minLength: 8 }), account))).not.toContain("min-length");
});

test("a 14-character password is refused at the default, 15 is not", () => {
  expect(checkPassword("a".repeat(14), policy({ blockName: false }), account)).toEqual([{ rule: "min-length", min: 15 }]);
  expect(checkPassword("lantern quarry ribbon", policy(), account)).toEqual([]);
});

test("a password of 129 code points is refused, 128 is admitted", () => {
  const p = policy({ minLength: 8, blockCommon: false });
  expect(checkPassword("x".repeat(129), p, account)).toEqual([{ rule: "max-length", max: 128 }]);
  expect(checkPassword("x".repeat(128), p, account)).toEqual([]);
  expect(checkPassword("\u{1F600}".repeat(129), p, account)).toEqual([{ rule: "max-length", max: 128 }]);
});

// --- classes ----------------------------------------------------------------

test("three classes pass a policy that requires three", () => {
  expect(checkPassword("lantern quarry 123{", policy({ requiredClasses: 3 }), account)).toEqual([]);
});

test("one class fails a policy that requires three, and an umlaut is lowercase", () => {
  expect(checkPassword("lantern quarry ää", policy({ requiredClasses: 3 }), account)).toEqual([
    { rule: "classes", required: 3, found: 2 },
  ]);
  expect(checkPassword("lanternquarryäää", policy({ requiredClasses: 3 }), account)).toEqual([
    { rule: "classes", required: 3, found: 1 },
  ]);
});

test("a caseless letter counts toward no class", () => {
  const pw = "中文字中文字中文字中文字中文字";
  expect(checkPassword(pw, policy({ requiredClasses: 1 }), account)).toEqual([{ rule: "classes", required: 1, found: 0 }]);
});

test("every character is accepted, and four classes are countable", () => {
  expect(checkPassword("Abcdefgh1jklmn! \u{1F600}", policy({ requiredClasses: 4 }), account)).toEqual([]);
});

// --- common password --------------------------------------------------------

test("a listed password is refused in any case", () => {
  expect(checkPassword("Password123", policy({ minLength: 8 }), account)).toEqual([{ rule: "common" }]);
});

test("the blocklist off admits a listed password", () => {
  expect(checkPassword("password123", policy({ minLength: 8, blockCommon: false }), account)).toEqual([]);
});

test("a listed entry inside a longer password does not match", () => {
  expect(checkPassword("password123 lantern quarry", policy(), account)).toEqual([]);
});

test("the shipped list stays under 1 MB", () => {
  expect(statSync(new URL("../src/auth/common-passwords.txt", import.meta.url)).size).toBeLessThan(1_000_000);
});

// --- name rule --------------------------------------------------------------

test("a password holding the email local part is refused", () => {
  const acct = { email: "anna.meier@co.com", displayName: null };
  expect(checkPassword("my Anna.Meier secret", policy(), acct)).toEqual([{ rule: "contains-name" }]);
});

test("a password holding a display-name word is refused", () => {
  const acct = { email: "jb@co.com", displayName: "Jo Brandt" };
  expect(checkPassword("my brandt secret!!", policy(), acct)).toEqual([{ rule: "contains-name" }]);
});

test("a two-letter word, and a local part under three characters, are not checked", () => {
  const acct = { email: "jb@co.com", displayName: "Jo Brandt" };
  expect(checkPassword("my jo and jb secret", policy(), acct)).toEqual([]);
});

test("the name setting off admits the name", () => {
  const acct = { email: "anna.meier@co.com", displayName: null };
  expect(checkPassword("my anna.meier secret", policy({ blockName: false }), acct)).toEqual([]);
});

// --- every broken rule ------------------------------------------------------

test("a refusal names every broken rule", () => {
  expect(checkPassword("abc", policy({ requiredClasses: 3, blockName: false }), account)).toEqual([
    { rule: "min-length", min: 15 },
    { rule: "classes", required: 3, found: 1 },
  ]);
});
