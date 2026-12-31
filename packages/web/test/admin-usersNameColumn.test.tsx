import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { USERS_COLUMN_COUNT, UsersTableHead } from "../src/areas/admin/screens/UsersScreen.js";
import { applyRowAnswer } from "../src/areas/admin/screens/passwordEditorLogic.js";
import { BUILTIN_CATALOGS } from "../src/i18n/catalogs/index.js";
import type { UserSummary } from "../src/areas/admin/api/types.js";

const account = (over: Partial<UserSummary> = {}): UserSummary => ({
  userId: "user_1",
  email: "a@example.com",
  displayName: "Alice Example",
  roles: [],
  disabled: false,
  mustChangePassword: false,
  passwordExempt: false,
  passwordChangedAt: null,
  ...over,
});

const headers = (html: string): string[] =>
  [...html.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1] ?? "");

describe("Users screen Name column", () => {
  it("declares users.colName as Name in both English and German", () => {
    expect(BUILTIN_CATALOGS.admin!.en!["users.colName"]).toBe("Name");
    expect(BUILTIN_CATALOGS.admin!.de!["users.colName"]).toBe("Name");
  });

  it("renders six headers with Name before Email in English", () => {
    const html = renderToStaticMarkup(
      <table>
        <UsersTableHead locale="en" />
      </table>,
    );
    const cols = headers(html);
    expect(cols).toHaveLength(USERS_COLUMN_COUNT);
    expect(cols).toEqual(["Name", "Email", "Roles", "Manager", "Status", ""]);
  });

  it("renders six headers with Name before E-Mail in German", () => {
    const html = renderToStaticMarkup(
      <table>
        <UsersTableHead locale="de" />
      </table>,
    );
    const cols = headers(html);
    expect(cols).toHaveLength(USERS_COLUMN_COUNT);
    expect(cols).toEqual(["Name", "E-Mail", "Rollen", "Vorgesetzte Person", "Zustand", ""]);
  });

  it("keeps displayName when applyRowAnswer updates or appends a row", () => {
    const updated = applyRowAnswer([account()], account({ displayName: "Alice Renamed" }));
    expect(updated[0]?.displayName).toBe("Alice Renamed");

    const appended = applyRowAnswer(
      [account()],
      account({ userId: "user_2", email: "b@example.com", displayName: "b@example.com" }),
    );
    expect(appended[1]?.displayName).toBe("b@example.com");
  });
});
