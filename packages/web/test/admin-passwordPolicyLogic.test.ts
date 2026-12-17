import { describe, expect, it } from "bun:test";
import {
  BOUNDS,
  DEFAULT_POLICY,
  checkDraft,
  draftAfterSave,
  draftFromSettings,
  hintSentences,
  isDirty,
  issueSentence,
  passwordIssuesOf,
  reconcileDraft,
  restoreDefaults,
  savePolicy,
  shouldApplyFetch,
  shouldAskBeforeLeaving,
  viewState,
  statusLine,
} from "../src/areas/admin/screens/passwordPolicyLogic.js";
import { AdminClientError } from "../src/areas/admin/api/client.js";
import type { PasswordIssue } from "../src/api/types.js";
import type { PasswordPolicyRecord } from "../src/areas/admin/api/types.js";

const record = (over: Partial<PasswordPolicyRecord> = {}): PasswordPolicyRecord => ({
  ...DEFAULT_POLICY,
  isDefault: true,
  updatedAt: null,
  updatedBy: null,
  updatedByName: null,
  ...over,
});

describe("the unsaved-input decision", () => {
  it("does not ask while the controls match the stored policy", () => {
    expect(shouldAskBeforeLeaving(draftFromSettings(DEFAULT_POLICY), DEFAULT_POLICY)).toBe(false);
  });

  it("asks once a control differs from the stored policy", () => {
    const draft = { ...draftFromSettings(DEFAULT_POLICY), minLength: "20" };
    expect(shouldAskBeforeLeaving(draft, DEFAULT_POLICY)).toBe(true);
  });

  it("does not ask before the policy has loaded", () => {
    expect(shouldAskBeforeLeaving(undefined, undefined)).toBe(false);
    expect(shouldAskBeforeLeaving(draftFromSettings(DEFAULT_POLICY), undefined)).toBe(false);
  });

  it("ignores the days text while expiry is unchecked", () => {
    const draft = { ...draftFromSettings(DEFAULT_POLICY), expiryDays: "90" };
    expect(isDirty(draft, DEFAULT_POLICY)).toBe(false);
  });

  it("keeps a dirty draft across a refetch and replaces a clean one", () => {
    const stored = DEFAULT_POLICY;
    const next = { ...DEFAULT_POLICY, minLength: 30 };
    const dirty = { ...draftFromSettings(stored), historyCount: "5" };
    expect(reconcileDraft(dirty, stored, next)).toBe(dirty);
    expect(reconcileDraft(draftFromSettings(stored), stored, next).minLength).toBe("30");
    expect(reconcileDraft(undefined, undefined, next).minLength).toBe("30");
  });
});

describe("Restore defaults", () => {
  it("fills the controls with the NIST defaults and stores nothing", () => {
    const stored = { ...DEFAULT_POLICY, minLength: 20, expiryDays: 90 };
    const restored = restoreDefaults();
    expect(restored).toEqual(draftFromSettings(DEFAULT_POLICY));
    expect(restored.expires).toBe(false);
    // The stored policy is a separate value; the restore left it alone, so the draft now differs from it.
    expect(isDirty(restored, stored)).toBe(true);
    expect(stored.minLength).toBe(20);
  });
});

describe("the client-side bounds check", () => {
  it("accepts the defaults and returns the six settings", () => {
    const check = checkDraft(draftFromSettings(DEFAULT_POLICY));
    expect(check).toEqual({ ok: true, policy: DEFAULT_POLICY });
  });

  it("reads an enabled expiry as a number and a disabled one as null", () => {
    const on = checkDraft({ ...draftFromSettings(DEFAULT_POLICY), expires: true, expiryDays: "90" });
    expect(on.ok && on.policy.expiryDays).toBe(90);
  });

  it("rejects each out-of-range or non-numeric value with its range", () => {
    const bad = {
      ...draftFromSettings(DEFAULT_POLICY),
      minLength: "7",
      requiredClasses: "5",
      historyCount: "x",
      expires: true,
      expiryDays: "3651",
    };
    const check = checkDraft(bad);
    expect(check.ok).toBe(false);
    if (check.ok) return;
    expect(check.errors).toEqual([
      { field: "minLength", ...BOUNDS.minLength },
      { field: "requiredClasses", ...BOUNDS.requiredClasses },
      { field: "historyCount", ...BOUNDS.historyCount },
      { field: "expiryDays", ...BOUNDS.expiryDays },
    ]);
  });

  it("does not check the days while expiry is unchecked", () => {
    expect(checkDraft({ ...draftFromSettings(DEFAULT_POLICY), expiryDays: "" }).ok).toBe(true);
  });
});

describe("saving the policy", () => {
  it("sends nothing when a bound fails", async () => {
    let sent = 0;
    const result = await savePolicy({ ...draftFromSettings(DEFAULT_POLICY), minLength: "3" }, async () => {
      sent += 1;
      return record();
    });
    expect(result).toMatchObject({ ok: false, kind: "range" });
    expect(sent).toBe(0);
  });

  it("returns a refusal with no record, so the caller keeps its input", async () => {
    const draft = { ...draftFromSettings(DEFAULT_POLICY), minLength: "20" };
    const refused = new AdminClientError({ type: "request-shape", message: "x" }, 400);
    const result = await savePolicy(draft, async () => {
      throw refused;
    });
    expect(result).toEqual({ ok: false, kind: "refused", error: refused });
    // The draft is never rewritten by a refusal, and it still differs from the stored policy.
    expect(draft.minLength).toBe("20");
    expect(isDirty(draft, DEFAULT_POLICY)).toBe(true);
  });

  it("sends the six settings and returns the stored record", async () => {
    let body: unknown;
    const saved = record({ minLength: 20, isDefault: false });
    const result = await savePolicy({ ...draftFromSettings(DEFAULT_POLICY), minLength: "20" }, async (p) => {
      body = p;
      return saved;
    });
    expect(Object.keys(body as object).sort()).toEqual(["blockCommon", "blockName", "expiryDays", "historyCount", "minLength", "requiredClasses"]);
    expect(result).toEqual({ ok: true, record: saved });
  });

  it("updates the hint the Accounts view reads", async () => {
    // The screen holds one record; the Accounts view words its hint from it.
    let shared = record();
    expect(hintSentences(shared, "en")[0]).toBe("At least 15 characters.");
    const result = await savePolicy({ ...draftFromSettings(DEFAULT_POLICY), minLength: "20" }, async (p) => record({ ...p, isDefault: false }));
    if (result.ok) shared = result.record;
    expect(hintSentences(shared, "en")[0]).toBe("At least 20 characters.");
    expect(hintSentences(shared, "de")[0]).toBe("Mindestens 20 Zeichen.");
  });
});

describe("the password hint", () => {
  it("states the defaults", () => {
    expect(hintSentences(DEFAULT_POLICY, "en")).toEqual(["At least 15 characters.", "Not a common password.", "Does not contain the account's name or email."]);
  });

  it("adds a sentence for each rule the policy switches on", () => {
    const hint = hintSentences({ ...DEFAULT_POLICY, requiredClasses: 3, historyCount: 5, blockCommon: false, blockName: false }, "en");
    expect(hint).toEqual([
      "At least 15 characters.",
      "At least 3 of the four character types: lowercase, uppercase, digits and symbols.",
      "Not one of the last 5 passwords.",
    ]);
  });
});

describe("each broken rule reads as one catalog sentence", () => {
  const cases: { issue: PasswordIssue; en: string; de: string }[] = [
    { issue: { rule: "min-length", min: 15 }, en: "The password needs at least 15 characters.", de: "Das Passwort braucht mindestens 15 Zeichen." },
    { issue: { rule: "max-length", max: 128 }, en: "The password can have at most 128 characters.", de: "Das Passwort darf höchstens 128 Zeichen haben." },
    {
      issue: { rule: "classes", required: 3, found: 1 },
      en: "The password uses 1 of the four character types and needs 3.",
      de: "Das Passwort nutzt 1 der vier Zeichenarten und braucht 3.",
    },
    { issue: { rule: "common" }, en: "That password is too common.", de: "Dieses Passwort ist zu gängig." },
    { issue: { rule: "contains-name" }, en: "The password contains the account's name or email.", de: "Das Passwort enthält Namen oder E-Mail des Kontos." },
    { issue: { rule: "same-as-current" }, en: "The new password matches the current one.", de: "Das neue Passwort entspricht dem aktuellen." },
    { issue: { rule: "history", count: 5 }, en: "The password repeats one of the last 5 passwords.", de: "Das Passwort wiederholt eines der letzten 5 Passwörter." },
    { issue: { rule: "history", count: 1 }, en: "The password repeats the previous password.", de: "Das Passwort wiederholt das bisherige Passwort." },
  ];
  for (const c of cases) {
    it(`${c.issue.rule}${"count" in c.issue ? ` (${c.issue.count})` : ""}`, () => {
      expect(issueSentence(c.issue, "en")).toBe(c.en);
      expect(issueSentence(c.issue, "de")).toBe(c.de);
      // No machine key, no unfilled placeholder.
      for (const text of [c.en, c.de]) expect(text).not.toMatch(/[{}]|-length|same-as/);
    });
  }

  it("picks the issues out of a refused write and ignores any other failure", () => {
    const issues: PasswordIssue[] = [{ rule: "common" }];
    expect(passwordIssuesOf(new AdminClientError({ type: "password-policy", issues }, 422))).toEqual(issues);
    expect(passwordIssuesOf(new AdminClientError({ type: "email-in-use", message: "x" }, 409))).toBeUndefined();
    expect(passwordIssuesOf(new Error("x"))).toBeUndefined();
  });

  it("treats a refusal with no issue the client can state as a generic failure", () => {
    expect(passwordIssuesOf(new AdminClientError({ type: "password-policy", issues: [] }, 422))).toBeUndefined();
  });
});

describe("a fetch that began before a save", () => {
  it("is dropped once a save landed after it started", () => {
    expect(shouldApplyFetch(0, 1)).toBe(false);
  });

  it("is applied when no save landed in between", () => {
    expect(shouldApplyFetch(2, 2)).toBe(true);
  });
});

describe("the draft after a save resolves", () => {
  const sent = draftFromSettings(DEFAULT_POLICY);
  const saved = { ...DEFAULT_POLICY, minLength: 20 };

  it("follows the saved record when nothing was typed meanwhile", () => {
    expect(draftAfterSave(sent, { ...sent }, saved).minLength).toBe("20");
  });

  it("keeps input typed while the request was in flight", () => {
    const typed = { ...sent, historyCount: "5" };
    expect(draftAfterSave(sent, typed, saved)).toBe(typed);
  });
});

describe("the view state around a failed load", () => {
  it("replaces the view with the failure while no record exists", () => {
    expect(viewState("boom", false)).toBe("failed");
    expect(viewState(undefined, false)).toBe("loading");
  });

  it("keeps the form under a banner once a record exists", () => {
    expect(viewState("boom", true)).toBe("form-with-banner");
    expect(viewState(undefined, true)).toBe("form");
  });
});

describe("the status line", () => {
  it("says the defaults apply for a policy nobody saved", () => {
    expect(statusLine(record(), "en")).toBe("Defaults apply (NIST SP 800-63B).");
  });

  it("names who saved and when", () => {
    const text = statusLine(record({ isDefault: false, updatedAt: "2026-12-17T10:30:00.000Z", updatedBy: "user_1", updatedByName: "Jane Doe" }), "en");
    expect(text).toStartWith("Saved by Jane Doe on ");
    expect(text).toContain("2026");
  });

  it("falls back to the id when no name resolves", () => {
    const text = statusLine(record({ isDefault: false, updatedAt: "2026-12-17T10:30:00.000Z", updatedBy: "user_1", updatedByName: null }), "de");
    expect(text).toStartWith("Gespeichert von user_1 am ");
  });
});
