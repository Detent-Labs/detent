/**
 * The tenant's password rules: the policy row, its defaults and bounds, and the
 * check every password write runs (`openspec/changes/password-policy`).
 *
 * `checkPassword` is pure and synchronous and covers every rule that needs no
 * stored hash. `checkAgainstStoredHashes` adds the two that do, same-as-current
 * and history. Both return the same `PasswordIssue` shape, and the write paths
 * merge the two lists so a refusal names every broken rule.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SQL } from "bun";
import { z } from "zod";
import { sql } from "../engine/store.js";

/** The longest password in code points, whatever the policy says. */
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_POLICY_BOUNDS = {
  minLength: { min: 8, max: 64 },
  requiredClasses: { min: 0, max: 4 },
  historyCount: { min: 0, max: 24 },
  expiryDays: { min: 1, max: 3650 },
} as const;

/** The six settings, as the wire carries them. `expiryDays: null` means no expiry. */
export interface PasswordPolicy {
  minLength: number;
  requiredClasses: number;
  historyCount: number;
  blockCommon: boolean;
  blockName: boolean;
  expiryDays: number | null;
}

/** NIST SP 800-63B: length over composition, a blocklist, no forced rotation. */
export const DEFAULT_PASSWORD_POLICY: Readonly<PasswordPolicy> = Object.freeze({
  minLength: 15,
  requiredClasses: 0,
  historyCount: 0,
  blockCommon: true,
  blockName: true,
  expiryDays: null,
});

const B = PASSWORD_POLICY_BOUNDS;

/** Every key is required: a PUT replaces the whole policy. Unknown keys fail. */
export const passwordPolicySchema = z.strictObject({
  minLength: z.number().int().min(B.minLength.min).max(B.minLength.max),
  requiredClasses: z.number().int().min(B.requiredClasses.min).max(B.requiredClasses.max),
  historyCount: z.number().int().min(B.historyCount.min).max(B.historyCount.max),
  blockCommon: z.boolean(),
  blockName: z.boolean(),
  expiryDays: z.number().int().min(B.expiryDays.min).max(B.expiryDays.max).nullable(),
});

export type PasswordIssue =
  | { rule: "min-length"; min: number }
  | { rule: "max-length"; max: number }
  | { rule: "classes"; required: number; found: number }
  | { rule: "common" }
  | { rule: "contains-name" }
  | { rule: "same-as-current" }
  | { rule: "history"; count: number };

/** A password the policy refuses. `issues` names every broken rule. */
export class PasswordPolicyError extends Error {
  constructor(public readonly issues: PasswordIssue[]) {
    super(`password refused by policy: ${issues.map((i) => i.rule).join(", ")}`);
    this.name = "PasswordPolicyError";
  }
}

/** A policy write whose values fall outside the bounds. The stored row stays as it was. */
export class PasswordPolicyBoundsError extends Error {
  constructor(public readonly zodIssues: { path: string; message: string }[]) {
    super(`password policy out of bounds: ${zodIssues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
    this.name = "PasswordPolicyBoundsError";
  }
}

export function normalizePassword(s: string): string {
  return s.normalize("NFKC");
}

function codePoints(s: string): number {
  let n = 0;
  for (const _ of s) n++;
  return n;
}

function countClasses(s: string): number {
  let upper = false;
  let lower = false;
  let digit = false;
  let other = false;
  for (const ch of s) {
    if (/^\p{Lu}$/u.test(ch)) upper = true;
    else if (/^\p{Ll}$/u.test(ch)) lower = true;
    else if (/^\p{Nd}$/u.test(ch)) digit = true;
    else if (!/^\p{L}$/u.test(ch)) other = true; // a caseless letter counts toward no class
  }
  return [upper, lower, digit, other].filter(Boolean).length;
}

let commonSet: Set<string> | undefined;
/** Loaded on first use. The file is lowercase, NFKC and one entry per line. */
function commonPasswords(): Set<string> {
  commonSet ??= new Set(
    readFileSync(fileURLToPath(new URL("./common-passwords.txt", import.meta.url)), "utf8")
      .split("\n")
      .filter((l) => l !== ""),
  );
  return commonSet;
}

/** One character of a name word. Anchored to a single character: a split pattern over runs would also match an ISO duration, which `test/duration.test.ts` forbids outside the schema. */
const isWordChar = (ch: string): boolean => /^[\p{L}\p{N}]$/u.test(ch);

function words(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const ch of s) {
    if (isWordChar(ch)) cur += ch;
    else if (cur) {
      out.push(cur);
      cur = "";
    }
  }
  if (cur) out.push(cur);
  return out;
}
const NAME_MIN = 3;

function nameTokens(account: { email: string; displayName: string | null }): string[] {
  const at = account.email.lastIndexOf("@");
  const local = (at >= 0 ? account.email.slice(0, at) : account.email).normalize("NFKC").toLowerCase();
  const tokens: string[] = [];
  if (codePoints(local) >= NAME_MIN) tokens.push(local);
  if (account.displayName) {
    for (const w of words(account.displayName.normalize("NFKC").toLowerCase())) {
      if (codePoints(w) >= NAME_MIN) tokens.push(w);
    }
  }
  return tokens;
}

/**
 * Every rule that needs no stored hash. The candidate is normalized here, so a
 * caller may pass the raw string. Returns every broken rule, `[]` when none.
 */
export function checkPassword(
  candidate: string,
  policy: PasswordPolicy,
  account: { email: string; displayName: string | null },
): PasswordIssue[] {
  const pw = normalizePassword(candidate);
  const issues: PasswordIssue[] = [];
  const length = codePoints(pw);
  if (length < policy.minLength) issues.push({ rule: "min-length", min: policy.minLength });
  if (length > PASSWORD_MAX_LENGTH) issues.push({ rule: "max-length", max: PASSWORD_MAX_LENGTH });
  if (policy.requiredClasses > 0) {
    const found = countClasses(pw);
    if (found < policy.requiredClasses) issues.push({ rule: "classes", required: policy.requiredClasses, found });
  }
  const lower = pw.toLowerCase();
  if (policy.blockCommon && commonPasswords().has(lower)) issues.push({ rule: "common" });
  if (policy.blockName && nameTokens(account).some((t) => lower.includes(t))) issues.push({ rule: "contains-name" });
  return issues;
}

/**
 * Same-as-current and history. `candidate` is already normalized.
 * `currentHash` is null for a new account. The verifies run one at a time,
 * newest first, at most `policy.historyCount` of them: argon2id is
 * memory-hard, and parallel verifies would each claim their memory at once.
 */
export async function checkAgainstStoredHashes(
  db: SQL,
  candidate: string,
  currentHash: string | null,
  userId: string | null,
  policy: PasswordPolicy,
): Promise<PasswordIssue[]> {
  const issues: PasswordIssue[] = [];
  if (currentHash !== null && (await Bun.password.verify(candidate, currentHash))) issues.push({ rule: "same-as-current" });
  if (userId !== null && policy.historyCount > 0) {
    const rows = (await db`SELECT password_hash FROM auth_password_history WHERE user_id = ${userId} ORDER BY set_at DESC LIMIT ${policy.historyCount}`) as {
      password_hash: string;
    }[];
    for (const row of rows) {
      if (await Bun.password.verify(candidate, row.password_hash)) {
        issues.push({ rule: "history", count: policy.historyCount });
        break;
      }
    }
  }
  return issues;
}

export interface StoredPasswordPolicy {
  policy: PasswordPolicy;
  /** True when no row exists and the defaults apply. */
  isDefault: boolean;
  updatedAt: Date | null;
  updatedBy: string | null;
}

export async function readPasswordPolicy(db: SQL = sql): Promise<StoredPasswordPolicy> {
  const rows = (await db`SELECT min_length, required_classes, history_count, block_common, block_name, expiry_days, updated_at, updated_by FROM password_policy`) as {
    min_length: number;
    required_classes: number;
    history_count: number;
    block_common: boolean;
    block_name: boolean;
    expiry_days: number | null;
    updated_at: Date;
    updated_by: string;
  }[];
  const r = rows[0];
  if (!r) return { policy: { ...DEFAULT_PASSWORD_POLICY }, isDefault: true, updatedAt: null, updatedBy: null };
  return {
    policy: {
      minLength: r.min_length,
      requiredClasses: r.required_classes,
      historyCount: r.history_count,
      blockCommon: r.block_common,
      blockName: r.block_name,
      expiryDays: r.expiry_days,
    },
    isDefault: false,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
  };
}

/**
 * Validates the whole policy against the bounds, then upserts the one row.
 * Throws `PasswordPolicyBoundsError` for a violation and leaves the row as it was.
 */
export async function writePasswordPolicy(db: SQL, policy: unknown, actorId: string): Promise<StoredPasswordPolicy> {
  const parsed = passwordPolicySchema.safeParse(policy);
  if (!parsed.success) {
    throw new PasswordPolicyBoundsError(parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  }
  const p = parsed.data;
  await db`INSERT INTO password_policy (singleton, min_length, required_classes, history_count, block_common, block_name, expiry_days, updated_at, updated_by)
    VALUES (true, ${p.minLength}, ${p.requiredClasses}, ${p.historyCount}, ${p.blockCommon}, ${p.blockName}, ${p.expiryDays}, now(), ${actorId})
    ON CONFLICT (singleton) DO UPDATE SET min_length = EXCLUDED.min_length, required_classes = EXCLUDED.required_classes,
      history_count = EXCLUDED.history_count, block_common = EXCLUDED.block_common, block_name = EXCLUDED.block_name,
      expiry_days = EXCLUDED.expiry_days, updated_at = now(), updated_by = EXCLUDED.updated_by`;
  return readPasswordPolicy(db);
}
