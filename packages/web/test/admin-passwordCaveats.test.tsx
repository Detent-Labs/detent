import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { OwnRowNote } from "../src/areas/admin/screens/UsersScreen.js";
import { BUILTIN_CATALOGS } from "../src/i18n/catalogs/index.js";

const catalog = (locale: "en" | "de", key: string): string | undefined => {
  for (const area of Object.values(BUILTIN_CATALOGS)) {
    const text = area[locale]?.[key];
    if (text !== undefined) return text;
  }
  return undefined;
};

const WORDING: Array<[string, string, string]> = [
  ["users.disableConfirmSessions", "Their open sessions end at their next request.", "Seine offenen Sitzungen enden mit der nächsten Anfrage."],
  ["users.resetCaveat", "A new password ends every session the account holds.", "Ein neues Passwort beendet jede Sitzung, die das Konto offen hat."],
  ["users.ownRowCaveat", "Setting your own password here ends your session too.", "Wenn Sie hier Ihr eigenes Passwort setzen, endet auch Ihre Sitzung."],
  ["users.ownRowCaveatProfile", "The profile page changes it and keeps you signed in.", "Die Profilseite ändert es und lässt Sie angemeldet."],
  ["login.change.tokenExpired", "The time to choose a new password ran out.", "Die Zeit zum Wählen eines neuen Passworts ist abgelaufen."],
];

describe("the session and token caveat wording", () => {
  for (const [key, en, de] of WORDING) {
    it(`${key} reads the same in English and German as the spec states`, () => {
      expect(catalog("en", key)).toBe(en);
      expect(catalog("de", key)).toBe(de);
    });
  }
});

describe("the own-row line of the password editor", () => {
  it("appears on the operator's own row", () => {
    const html = renderToStaticMarkup(<OwnRowNote user={{ userId: "u1" }} actorId="u1" locale="en" />);
    expect(html).toContain("Setting your own password here ends your session too.");
    expect(html).toContain("The profile page changes it and keeps you signed in.");
  });

  it("is absent on another row", () => {
    expect(renderToStaticMarkup(<OwnRowNote user={{ userId: "u2" }} actorId="u1" locale="en" />)).toBe("");
  });

  it("is absent when the actor is unknown", () => {
    expect(renderToStaticMarkup(<OwnRowNote user={{ userId: "u1" }} actorId={undefined} locale="en" />)).toBe("");
  });
});
