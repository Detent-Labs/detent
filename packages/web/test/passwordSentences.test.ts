import { describe, expect, it } from "bun:test";
import { hintSentences, issueSentence } from "../src/shell/passwordSentences.js";
import { shellTranslate } from "../src/shell/catalog.js";
import { adminTranslate } from "../src/areas/admin/screens/passwordPolicyLogic.js";
import type { PasswordIssue, PasswordRulesView } from "../src/api/types.js";

const DEFAULTS: PasswordRulesView = { minLength: 15, requiredClasses: 0, historyCount: 0, blockCommon: true, blockName: true, expiryDays: null };

// The admin and the shell catalog hold the same sentences; both run every case.
const catalogs = [
  { name: "shell", translate: shellTranslate },
  { name: "admin", translate: adminTranslate },
] as const;

for (const { name, translate } of catalogs) {
  describe(`the password hint from the ${name} catalog`, () => {
    it("states the defaults", () => {
      expect(hintSentences(DEFAULTS, translate("en"))).toEqual(["At least 15 characters.", "Not a common password.", "Does not contain the account's name or email."]);
    });

    it("adds a sentence for each rule the policy switches on", () => {
      const hint = hintSentences({ ...DEFAULTS, requiredClasses: 3, historyCount: 5, blockCommon: false, blockName: false }, translate("en"));
      expect(hint).toEqual([
        "At least 15 characters.",
        "At least 3 of the four character types: lowercase, uppercase, digits and symbols.",
        "Not one of the last 5 passwords.",
      ]);
    });

    it("words the hint in German", () => {
      expect(hintSentences(DEFAULTS, translate("de"))[0]).toBe("Mindestens 15 Zeichen.");
    });
  });

  describe(`each broken rule reads as one ${name} catalog sentence`, () => {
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
        expect(issueSentence(c.issue, translate("en"))).toBe(c.en);
        expect(issueSentence(c.issue, translate("de"))).toBe(c.de);
        // No machine key, no unfilled placeholder.
        for (const text of [c.en, c.de]) expect(text).not.toMatch(/[{}]|-length|same-as/);
      });
    }
  });
}
