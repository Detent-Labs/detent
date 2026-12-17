/**
 * User administration CLI. Every command below has an HTTP route too — see
 * `src/http/admin-routes.ts` (`GET /admin/users`, `POST /admin/users`, `POST
 * /admin/users/:userId/password`, `PATCH /admin/users/:userId/password-state`, `POST /admin/users/:userId/disable`, `POST
 * /admin/users/:userId/enable`, `PATCH /admin/users/:userId/roles`, `PATCH
 * /admin/users/:userId/manager`, `PATCH /admin/users/:userId/name`). The CLI stays:
 * `set-roles` and `set-manager` key on the email a human types, and the CLI is
 * the recovery path when no account holds `system:admin`. Usage:
 *
 *   bun run src/auth/cli.ts add-user <email> <password> [role,role,...] [display-name] [--must-change]
 *   bun run src/auth/cli.ts set-roles <email> <role,role,...>
 *   bun run src/auth/cli.ts set-password <email> <password> [--must-change]
 *   bun run src/auth/cli.ts must-change <email> on|off
 *   bun run src/auth/cli.ts exempt <email> on|off
 *   bun run src/auth/cli.ts set-manager <email> <manager-email|->
 *   bun run src/auth/cli.ts set-name <email> <display-name>
 *
 * Display name sits last, so a caller who wants no display name omits it. An
 * account with a display name and no roles passes an empty roles argument:
 * `add-user <email> <password> "" <display-name>`. A whitespace-only display
 * name stores as NULL, the same as an omitted one, and resolves to the email.
 *
 * `--must-change` may stand anywhere among the arguments of `add-user` and
 * `set-password`. With it the write marks the account for a password change at
 * its next login; without it the write clears the mark. `must-change` and
 * `exempt` set that state alone, with no new password and no session ended.
 * An account cannot hold both. A refused state, an unknown email or a value
 * other than `on` or `off` prints one line on stderr and exits non-zero.
 */
import { createUser, setRoles, setPassword, setManagerByEmail, setDisplayNameByEmail, setPasswordStateByEmail } from "./users.js";
import { initSchema } from "../engine/store.js";
import { PasswordPolicyError, type PasswordIssue } from "./password-policy.js";

/** One human line per broken rule. */
export function describeIssue(issue: PasswordIssue): string {
  switch (issue.rule) {
    case "min-length": return `password is too short: at least ${issue.min} characters required`;
    case "max-length": return `password is too long: at most ${issue.max} characters allowed`;
    case "classes": return `password needs ${issue.required} character classes (upper, lower, digit, other), found ${issue.found}`;
    case "common": return "password is on the list of common passwords";
    case "contains-name": return "password contains the account's email name or display name";
    case "same-as-current": return "password is the same as the current one";
    case "history": return `password matches one of the last ${issue.count} passwords`;
  }
}

async function main(argv: string[]): Promise<void> {
  // Every statement in initSchema is CREATE ... IF NOT EXISTS, so this is a
  // no-op against a database that already has the schema — and load-bearing
  // against a fresh one, since add-user is often the first thing run there.
  await initSchema();
  const [command, ...rest] = argv;
  const mustChange = rest.includes("--must-change");
  const args = rest.filter((a) => a !== "--must-change");
  switch (command) {
    case "add-user": {
      const [email, password, rolesArg, displayNameArg] = args;
      if (!email || !password) throw new Error("usage: add-user <email> <password> [role,role,...] [display-name] [--must-change]");
      const roles = rolesArg ? rolesArg.split(",").map((r) => r.trim()).filter(Boolean) : [];
      const { userId } = await createUser(email, password, roles, displayNameArg, undefined, { mustChange });
      console.log(`created ${userId} (${email}), roles: [${roles.join(", ")}]`);
      break;
    }
    case "set-roles": {
      const [email, rolesArg] = args;
      if (!email || !rolesArg) throw new Error("usage: set-roles <email> <role,role,...>");
      const roles = rolesArg.split(",").map((r) => r.trim()).filter(Boolean);
      await setRoles(email, roles);
      console.log(`${email} roles set to [${roles.join(", ")}]`);
      break;
    }
    case "set-password": {
      const [email, password] = args;
      if (!email || !password) throw new Error("usage: set-password <email> <password> [--must-change]");
      await setPassword(email, password, undefined, { mustChange });
      console.log(`${email} password updated`);
      break;
    }
    case "set-manager": {
      // "-" clears the pointer: an empty argv entry is indistinguishable from a
      // forgotten one, so the clear is spelled explicitly.
      const [email, managerArg] = args;
      if (!email || !managerArg) throw new Error("usage: set-manager <email> <manager-email|->");
      const managerEmail = managerArg === "-" ? null : managerArg;
      await setManagerByEmail(email, managerEmail);
      console.log(managerEmail ? `${email} manager set to ${managerEmail}` : `${email} manager cleared`);
      break;
    }
    case "set-name": {
      const [email, displayName] = args;
      if (!email || !displayName) throw new Error("usage: set-name <email> <display-name>");
      await setDisplayNameByEmail(email, displayName);
      // A whitespace-only argument normalizes to NULL rather than "", so the
      // report says cleared. Unlike set-manager, no "-" placeholder exists: the
      // CLI rejects nothing here, it only normalizes.
      const trimmed = displayName.trim();
      console.log(trimmed ? `${email} display name set to ${trimmed}` : `${email} display name cleared`);
      break;
    }
    case "must-change":
    case "exempt": {
      const [email, value] = args;
      if (!email || (value !== "on" && value !== "off")) throw new Error(`usage: ${command} <email> on|off`);
      await setPasswordStateByEmail(email, command === "exempt" ? { exempt: value === "on" } : { mustChange: value === "on" });
      console.log(`${email} ${command} ${value}`);
      break;
    }
    default:
      throw new Error(`unknown command: ${command ?? "(none)"} — expected add-user | set-roles | set-password | set-manager | set-name | must-change | exempt`);
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((err) => {
    if (err instanceof PasswordPolicyError) {
      for (const issue of err.issues) console.error(describeIssue(issue));
      process.exit(1);
    }
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
