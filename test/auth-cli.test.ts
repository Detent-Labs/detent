/**
 * `src/auth/cli.ts` — no HTTP surface, exercised by calling `main` (not
 * re-exported since `import.meta.main` is the only entry point today; this
 * suite imports the module and drives it the same way the shell invocation
 * does, via `process.argv`-shaped args passed straight through by hand).
 */
import { TEST_PASSWORD, TEST_PASSWORD_2 } from "./helpers/passwords.js";
import { test, expect, beforeAll, beforeEach } from "bun:test";
import { sql, initSchema } from "../src/engine/store.js";
import { describeIssue } from "../src/auth/cli.js";
import { verifyLogin, DISPLAY_NAME_MAX_LENGTH, readPasswordState } from "../src/auth/users.js";

const DB = !!process.env.DATABASE_URL;

beforeAll(async () => {
  if (DB) await initSchema();
});
beforeEach(async () => {
  if (DB) await sql`TRUNCATE auth_users, auth_password_history, auth_password_state, password_policy`;
});

test("describeIssue names each rule with its value", () => {
  expect(describeIssue({ rule: "min-length", min: 15 })).toContain("at least 15");
  expect(describeIssue({ rule: "max-length", max: 128 })).toContain("at most 128");
  expect(describeIssue({ rule: "classes", required: 3, found: 1 })).toContain("3 character classes");
  expect(describeIssue({ rule: "common" })).toContain("common");
  expect(describeIssue({ rule: "contains-name" })).toContain("email name");
  expect(describeIssue({ rule: "same-as-current" })).toContain("same as the current");
  expect(describeIssue({ rule: "history", count: 4 })).toContain("last 4");
});

/** One CLI invocation, through the actual binary. Returns its exit code. */
const runCli = async (...args: string[]): Promise<number> => (await runCliFull(...args)).code;

/** As `runCli`, with the captured stderr. */
const runCliFull = async (...args: string[]): Promise<{ code: number; stderr: string }> => {
  const proc = Bun.spawn(["bun", "run", "src/auth/cli.ts", ...args], {
    env: { ...process.env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stderr, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
  return { code, stderr };
};

const storedDisplayName = async (email: string): Promise<string | null> => {
  const rows = (await sql`SELECT display_name FROM auth_users WHERE email = ${email}`) as { display_name: string | null }[];
  return rows[0]!.display_name;
};

// The CLI's subcommands are thin wrappers over users.ts (createUser/setRoles/
// setPassword) already covered end-to-end by test/auth-users.test.ts; this
// suite checks the one thing specific to the CLI itself — that `add-user`
// produces a row whose hash verifies the given password, run through the
// actual binary rather than the underlying function.
test.skipIf(!DB)("bun run src/auth/cli.ts add-user creates a row whose hash verifies the given password", async () => {
  expect(await runCli("add-user", "cli-e2e@example.com", TEST_PASSWORD, "employee,admin")).toBe(0);

  const result = await verifyLogin("cli-e2e@example.com", TEST_PASSWORD);
  expect(result?.roles).toEqual(["employee", "admin"]);
});

test.skipIf(!DB)(
  "add-user refuses an address with no domain, exits non-zero and writes no row",
  async () => {
    expect(await runCli("add-user", "max.muster", TEST_PASSWORD, "employee")).not.toBe(0);
    const rows = (await sql`SELECT count(*)::int AS n FROM auth_users`) as { n: number }[];
    expect(rows[0]!.n).toBe(0);
  },
  30_000,
);

// Each case below is one `bun` process plus one argon2 hash, past the 5s default.
test.skipIf(!DB)(
  "add-user stores a trailing display name and leaves display_name NULL without one",
  async () => {
    expect(await runCli("add-user", "cli-named@example.com", TEST_PASSWORD, "employee", "  Rita Alvarez  ")).toBe(0);
    expect(await storedDisplayName("cli-named@example.com")).toBe("Rita Alvarez");

    expect(await runCli("add-user", "cli-unnamed@example.com", TEST_PASSWORD, "employee")).toBe(0);
    expect(await storedDisplayName("cli-unnamed@example.com")).toBeNull();
    expect((await verifyLogin("cli-unnamed@example.com", TEST_PASSWORD))?.displayName).toBe("cli-unnamed@example.com");
  },
  30_000,
);

// The empty roles argument is the documented form for a named account with no
// roles: display name sits last, so the position has to be filled.
test.skipIf(!DB)(
  "add-user with an empty roles argument keeps the display name in its own position, and a whitespace-only one stores NULL",
  async () => {
    expect(await runCli("add-user", "cli-noroles@example.com", TEST_PASSWORD, "", "Rita Alvarez")).toBe(0);
    expect(await storedDisplayName("cli-noroles@example.com")).toBe("Rita Alvarez");
    expect((await verifyLogin("cli-noroles@example.com", TEST_PASSWORD))?.roles).toEqual([]);

    expect(await runCli("add-user", "cli-blank@example.com", TEST_PASSWORD, "", "   ")).toBe(0);
    expect(await storedDisplayName("cli-blank@example.com")).toBeNull();
    expect((await verifyLogin("cli-blank@example.com", TEST_PASSWORD))?.displayName).toBe("cli-blank@example.com");
  },
  30_000,
);

test.skipIf(!DB)(
  "set-name sets the trimmed value on an existing account, and a whitespace-only argument clears it",
  async () => {
    expect(await runCli("add-user", "cli-setname@example.com", TEST_PASSWORD, "employee")).toBe(0);

    expect(await runCli("set-name", "cli-setname@example.com", "  Rita Alvarez  ")).toBe(0);
    expect(await storedDisplayName("cli-setname@example.com")).toBe("Rita Alvarez");

    expect(await runCli("set-name", "cli-setname@example.com", "   ")).toBe(0);
    expect(await storedDisplayName("cli-setname@example.com")).toBeNull();
    expect((await verifyLogin("cli-setname@example.com", TEST_PASSWORD))?.displayName).toBe("cli-setname@example.com");
  },
  30_000,
);

// The bound lives in normalizeDisplayName, so the CLI enforces the same 200
// characters both HTTP routes do. Before that, `set-name` stored a value
// neither route would accept back, and the operator could not re-save the row
// without shortening it first.
test.skipIf(!DB)(
  "add-user and set-name refuse a display name past the bound, exit non-zero, and change no column",
  async () => {
    const tooLong = "x".repeat(DISPLAY_NAME_MAX_LENGTH + 1);

    expect(await runCli("add-user", "cli-toolong@example.com", TEST_PASSWORD, "", tooLong)).not.toBe(0);
    const rows = (await sql`SELECT count(*)::int AS n FROM auth_users WHERE email = 'cli-toolong@example.com'`) as { n: number }[];
    expect(rows[0]!.n).toBe(0);

    expect(await runCli("add-user", "cli-bound@example.com", TEST_PASSWORD, "", "Rita Alvarez")).toBe(0);
    expect(await runCli("set-name", "cli-bound@example.com", tooLong)).not.toBe(0);
    expect(await storedDisplayName("cli-bound@example.com")).toBe("Rita Alvarez");

    // The bound itself is accepted, so the rejection is past it and not at it.
    const atBound = "y".repeat(DISPLAY_NAME_MAX_LENGTH);
    expect(await runCli("set-name", "cli-bound@example.com", atBound)).toBe(0);
    expect(await storedDisplayName("cli-bound@example.com")).toBe(atBound);
  },
  45_000,
);

// A deliberately refused value: 6 characters, under the default minimum of 15.
test.skipIf(!DB)(
  "set-password refuses a short password: prints the minimum-length rule, exits non-zero, keeps the hash",
  async () => {
    expect(await runCli("add-user", "cli-short@example.com", TEST_PASSWORD)).toBe(0);
    const before = ((await sql`SELECT password_hash FROM auth_users WHERE email = 'cli-short@example.com'`) as { password_hash: string }[])[0]!.password_hash;
    const { code, stderr } = await runCliFull("set-password", "cli-short@example.com", "abc123");
    expect(code).not.toBe(0);
    expect(stderr.trim().split("\n")).toHaveLength(1);
    expect(stderr).toContain("at least 15 characters");
    const after = ((await sql`SELECT password_hash FROM auth_users WHERE email = 'cli-short@example.com'`) as { password_hash: string }[])[0]!.password_hash;
    expect(after).toBe(before);
  },
  30_000,
);

test.skipIf(!DB)(
  "add-user prints one line per broken rule and writes no account",
  async () => {
    await sql`INSERT INTO password_policy (singleton, min_length, required_classes, history_count, block_common, block_name, expiry_days, updated_by)
      VALUES (true, 15, 4, 0, true, true, NULL, 'user_admin')`;
    const { code, stderr } = await runCliFull("add-user", "cli-many@example.com", "short");
    expect(code).not.toBe(0);
    expect(stderr.trim().split("\n")).toHaveLength(2);
    const rows = (await sql`SELECT count(*)::int AS n FROM auth_users`) as { n: number }[];
    expect(rows[0]!.n).toBe(0);
  },
  30_000,
);

test.skipIf(!DB)(
  "set-password accepts a password the policy admits and the new password verifies",
  async () => {
    expect(await runCli("add-user", "cli-ok@example.com", TEST_PASSWORD)).toBe(0);
    expect(await runCli("set-password", "cli-ok@example.com", TEST_PASSWORD_2)).toBe(0);
    expect(await verifyLogin("cli-ok@example.com", TEST_PASSWORD_2)).toBeDefined();
  },
  30_000,
);

// ---- The CLI sets the must-change mark and the exemption ----

test.skipIf(!DB)(
  "add-user --must-change marks the new account wherever the flag stands",
  async () => {
    expect(await runCli("add-user", "--must-change", "cli-mark@example.com", TEST_PASSWORD, "employee")).toBe(0);
    const user = (await sql`SELECT user_id FROM auth_users WHERE email = 'cli-mark@example.com'`) as { user_id: string }[];
    expect((await readPasswordState(user[0]!.user_id)).mustChange).toBe(true);
    expect(await runCli("add-user", "cli-plain@example.com", TEST_PASSWORD)).toBe(0);
    const plain = (await sql`SELECT user_id FROM auth_users WHERE email = 'cli-plain@example.com'`) as { user_id: string }[];
    expect((await readPasswordState(plain[0]!.user_id)).mustChange).toBe(false);
  },
  30_000,
);

test.skipIf(!DB)(
  "set-password --must-change marks the account, and a later set-password without it clears the mark",
  async () => {
    expect(await runCli("add-user", "cli-sp@example.com", TEST_PASSWORD)).toBe(0);
    const id = ((await sql`SELECT user_id FROM auth_users WHERE email = 'cli-sp@example.com'`) as { user_id: string }[])[0]!.user_id;
    expect(await runCli("set-password", "cli-sp@example.com", TEST_PASSWORD_2, "--must-change")).toBe(0);
    expect((await readPasswordState(id)).mustChange).toBe(true);
    expect(await runCli("set-password", "cli-sp@example.com", TEST_PASSWORD)).toBe(0);
    expect((await readPasswordState(id)).mustChange).toBe(false);
  },
  30_000,
);

test.skipIf(!DB)(
  "exempt on exempts an unmarked account and exits 0",
  async () => {
    expect(await runCli("add-user", "cli-ex@example.com", TEST_PASSWORD)).toBe(0);
    const id = ((await sql`SELECT user_id FROM auth_users WHERE email = 'cli-ex@example.com'`) as { user_id: string }[])[0]!.user_id;
    expect(await runCli("exempt", "cli-ex@example.com", "on")).toBe(0);
    expect((await readPasswordState(id)).exempt).toBe(true);
    expect(await runCli("exempt", "cli-ex@example.com", "off")).toBe(0);
    expect((await readPasswordState(id)).exempt).toBe(false);
  },
  30_000,
);

test.skipIf(!DB)(
  "must-change on refuses an exempt account with one line and leaves it unmarked",
  async () => {
    expect(await runCli("add-user", "cli-both@example.com", TEST_PASSWORD)).toBe(0);
    const id = ((await sql`SELECT user_id FROM auth_users WHERE email = 'cli-both@example.com'`) as { user_id: string }[])[0]!.user_id;
    expect(await runCli("exempt", "cli-both@example.com", "on")).toBe(0);
    const { code, stderr } = await runCliFull("must-change", "cli-both@example.com", "on");
    expect(code).not.toBe(0);
    expect(stderr.trim().split("\n")).toHaveLength(1);
    expect((await readPasswordState(id)).mustChange).toBe(false);
  },
  30_000,
);

test.skipIf(!DB)(
  "must-change refuses an unknown email and a value other than on or off",
  async () => {
    expect(await runCli("add-user", "cli-val@example.com", TEST_PASSWORD)).toBe(0);
    const unknown = await runCliFull("must-change", "ghost@example.com", "on");
    expect(unknown.code).not.toBe(0);
    expect(unknown.stderr.trim().split("\n")).toHaveLength(1);
    const bad = await runCliFull("exempt", "cli-val@example.com", "maybe");
    expect(bad.code).not.toBe(0);
    expect(bad.stderr.trim().split("\n")).toHaveLength(1);
  },
  30_000,
);
