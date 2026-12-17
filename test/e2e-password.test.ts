import { test, expect } from "bun:test";
import { e2ePassword } from "../scripts/e2e-password.js";
import { checkPassword, DEFAULT_PASSWORD_POLICY } from "../src/auth/password-policy.js";

test("the e2e password passes the default policy for the suite account on every draw", () => {
  const account = { email: "e2e-operator@example.test", displayName: "E2E Operator" };
  for (let i = 0; i < 2000; i++) {
    expect(checkPassword(e2ePassword(), DEFAULT_PASSWORD_POLICY, account)).toEqual([]);
  }
});

test("a name token inside the e2e password would be refused, so the check above bites", () => {
  const account = { email: "e2e-operator@example.test", displayName: "E2E Operator" };
  expect(checkPassword("granite velvet 1e2e3456789", DEFAULT_PASSWORD_POLICY, account)).toEqual([{ rule: "contains-name" }]);
});
