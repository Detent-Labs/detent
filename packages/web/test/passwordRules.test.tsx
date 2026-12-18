import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PasswordRules, passwordInvalid } from "../src/shell/PasswordRules.js";
import type { PasswordIssue } from "../src/api/types.js";

const issue: PasswordIssue = { rule: "min-length", min: 15 };

describe("PasswordRules refusal list", () => {
  it("prints the hint sentences in one hint paragraph", () => {
    const html = renderToStaticMarkup(<PasswordRules id="p" hint={["One.", "Two."]} refusals={[]} />);
    expect(html).toContain('id="p-hint"');
    expect(html).toContain("One. Two.");
  });

  it("announces itself as an alert while issues stand", () => {
    const html = renderToStaticMarkup(<PasswordRules id="p" hint={undefined} refusals={["The password needs at least 15 characters."]} />);
    expect(html).toContain('id="p-issues"');
    expect(html).toContain('role="alert"');
  });

  it("renders no list without issues", () => {
    const html = renderToStaticMarkup(<PasswordRules id="p" hint={undefined} refusals={[]} />);
    expect(html).not.toContain("alert");
    expect(html).not.toContain("p-issues");
  });

  it("marks the input invalid only while issues stand", () => {
    expect(passwordInvalid([issue])).toBe(true);
    expect(passwordInvalid([])).toBeUndefined();
  });
});
