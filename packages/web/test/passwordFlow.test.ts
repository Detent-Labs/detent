import { describe, expect, it } from "bun:test";
import { AppClientError } from "../src/api/client.js";
import type { PasswordChangeRequired } from "../src/api/types.js";
import { t } from "../src/shell/catalog.js";
import {
  afterPasswordChange,
  changeFailure,
  profileFailure,
  reasonKeys,
  repeatMismatch,
  sessionFromChange,
  stepFromAnswer,
} from "../src/shell/passwordFlow.js";

const issue = { rule: "min-length", min: 15 } as const;

describe("the login change step", () => {
  it("names one sentence per reason, in the order the server listed them", () => {
    expect(reasonKeys(["must-change", "expired", "policy"]).map((key) => t("en", key))).toEqual([
      "Your administrator asks you to choose a new password.",
      "Your password has expired.",
      "Your password no longer meets the password rules.",
    ]);
    expect(reasonKeys(["policy"])).toEqual(["login.change.policy"]);
  });

  it("detects a repeat that differs and accepts a match", () => {
    expect(repeatMismatch("correct horse", "correct hors")).toBe(true);
    expect(repeatMismatch("correct horse", "correct horse")).toBe(false);
  });

  it("opens the step from the change answer with the typed email and keeps the token", () => {
    const answer: PasswordChangeRequired = {
      passwordChangeRequired: true,
      changeToken: "chg_1",
      expiresAt: "2026-01-01T00:00:00Z",
      reasons: ["policy"],
      issues: [issue],
      rules: { minLength: 15, requiredClasses: 0, historyCount: 0, blockCommon: false, blockName: false, expiryDays: null },
    };
    const step = stepFromAnswer(answer, "a@example.com");
    expect(step).toMatchObject({ token: "chg_1", email: "a@example.com", reasons: ["policy"], issues: [issue] });
  });

  it("returns to the sign-in form on a 401", () => {
    expect(changeFailure(new AppClientError({ type: "internal", message: "x" }, 401))).toEqual({ kind: "expired" });
  });

  it("keeps the step open with the issues on a password-policy refusal", () => {
    expect(changeFailure(new AppClientError({ type: "password-policy", issues: [issue] }, 422))).toEqual({ kind: "refused", issues: [issue] });
  });

  it("answers anything else with the generic line", () => {
    expect(changeFailure(new AppClientError({ type: "internal", message: "x" }, 500))).toEqual({ kind: "generic" });
    expect(changeFailure(new Error("boom"))).toEqual({ kind: "generic" });
  });

  it("stores the session the change route answers", () => {
    expect(sessionFromChange({ token: "tok", expiresAt: "x", actor: { id: "u1", roles: ["r"] } } as never)).toEqual({ token: "tok", actorId: "u1", roles: ["r"] });
  });
});

describe("the profile password section", () => {
  it("maps the three refusals to their own outcome", () => {
    expect(profileFailure(new AppClientError({ type: "current-password", message: "m" }, 422))).toEqual({ kind: "current-password" });
    expect(profileFailure(new AppClientError({ type: "password-policy", issues: [issue] }, 422))).toEqual({ kind: "refused", issues: [issue] });
    expect(profileFailure(new AppClientError({ type: "rate-limited", message: "m" }, 429))).toEqual({ kind: "rate-limited" });
  });

  it("hands a 401 to the shell and other errors to the generic line", () => {
    expect(profileFailure(new AppClientError({ type: "internal", message: "x" }, 401))).toEqual({ kind: "unauthorized" });
    expect(profileFailure(new AppClientError({ type: "internal", message: "x" }, 500))).toEqual({ kind: "generic" });
  });

  it("empties all three fields after a success and keeps them after every failure", () => {
    const typed = { current: "old", next: "new", repeat: "new" };
    expect(afterPasswordChange(typed, { kind: "changed" })).toEqual({ current: "", next: "", repeat: "" });
    for (const kind of ["current-password", "rate-limited", "unauthorized", "generic"] as const) {
      expect(afterPasswordChange(typed, { kind })).toEqual(typed);
    }
    expect(afterPasswordChange(typed, { kind: "refused", issues: [issue] })).toEqual(typed);
  });

  it("words the three refusal lines in English and German", () => {
    expect(t("en", "profile.password.currentWrong")).toBe("The current password is wrong.");
    expect(t("en", "profile.password.rateLimited")).toBe("Too many attempts.");
    expect(t("en", "profile.password.changed")).toBe("Password changed.");
    expect(t("de", "profile.password.currentWrong")).not.toBe(t("en", "profile.password.currentWrong"));
  });
});
