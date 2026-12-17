import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ChangeStepForm } from "../src/shell/LoginScreen.js";
import type { ChangeStep } from "../src/shell/passwordFlow.js";

const step: ChangeStep = {
  token: "chg_1",
  email: "a@example.com",
  reasons: ["must-change", "policy"],
  issues: [{ rule: "min-length", min: 15 }],
  rules: { minLength: 15, requiredClasses: 0, historyCount: 0, blockCommon: false, blockName: false, expiryDays: null },
};

const html = renderToStaticMarkup(<ChangeStepForm step={step} locale="en" onChanged={() => {}} onBack={() => {}} onExpired={() => {}} />);

describe("the login change step markup", () => {
  it("makes the heading focusable by script", () => {
    expect(html).toMatch(/<h1\b[^>]*tabindex="-1"[^>]*>Choose a new password<\/h1>/);
  });

  it("holds two new-password fields", () => {
    expect(html.match(/autoComplete="new-password"|autocomplete="new-password"/gi)?.length).toBe(2);
  });

  it("holds a read-only username input beside the plain email", () => {
    expect(html).toMatch(/<input\b(?=[^>]*autocomplete="username")(?=[^>]*readonly)(?=[^>]*value="a@example\.com")[^>]*>/i);
    expect(html).toContain("<p");
  });

  it("lists the broken rules after the policy sentence and before the new-password field", () => {
    const policy = html.indexOf("Your password no longer meets the password rules.");
    const list = html.indexOf('id="login-current-issues"');
    const field = html.indexOf("New password");
    expect(policy).toBeGreaterThan(-1);
    expect(list).toBeGreaterThan(policy);
    expect(field).toBeGreaterThan(list);
  });
});
