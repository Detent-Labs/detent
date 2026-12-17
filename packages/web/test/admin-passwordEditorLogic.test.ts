import { describe, expect, it } from "bun:test";
import {
  seedPasswordEditor,
  editorLocks,
  mustChangeToSend,
  stateChanges,
  isOwnRow,
  passwordStateLine,
  applyRowAnswer,
} from "../src/areas/admin/screens/passwordEditorLogic.js";
import type { UserSummary } from "../src/areas/admin/api/types.js";

const user = (over: Partial<UserSummary> = {}): UserSummary => ({
  userId: "user_1",
  email: "a@example.com",
  roles: [],
  disabled: false,
  mustChangePassword: false,
  passwordExempt: false,
  passwordChangedAt: null,
  ...over,
});

const NOW = Date.parse("2026-12-17T00:00:00Z");
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

describe("password editor seed and locks", () => {
  it("ticks the set-password box by default and seeds the state boxes from the account", () => {
    expect(seedPasswordEditor(user({ mustChangePassword: true }))).toEqual({ setMustChange: true, stateMustChange: true, stateExempt: false });
  });

  it("an ordinary account locks nothing", () => {
    expect(editorLocks(seedPasswordEditor(user()))).toEqual({ setMustChange: false, stateMustChange: false, stateExempt: false });
  });

  it("a ticked mark disables the exemption box", () => {
    expect(editorLocks({ setMustChange: true, stateMustChange: true, stateExempt: false }).stateExempt).toBe(true);
  });

  it("a ticked exemption disables both must-change boxes", () => {
    const locks = editorLocks({ setMustChange: false, stateMustChange: false, stateExempt: true });
    expect(locks.setMustChange).toBe(true);
    expect(locks.stateMustChange).toBe(true);
    expect(locks.stateExempt).toBe(false);
  });

  it("an exempt account starts with the set-password box unticked and a set password sends mustChange false", () => {
    const draft = seedPasswordEditor(user({ passwordExempt: true }));
    expect(draft.setMustChange).toBe(false);
    expect(mustChangeToSend(draft)).toBe(false);
  });

  it("a locked box sends false even when its stored draft is ticked", () => {
    expect(mustChangeToSend({ setMustChange: true, stateMustChange: false, stateExempt: true })).toBe(false);
  });

  it("an untouched box sends true", () => {
    expect(mustChangeToSend(seedPasswordEditor(user()))).toBe(true);
  });
});

describe("stateChanges", () => {
  it("is undefined until a flag differs from the account", () => {
    expect(stateChanges(user(), seedPasswordEditor(user()))).toBeUndefined();
  });

  it("sends only the exemption when only it changed", () => {
    expect(stateChanges(user(), { setMustChange: true, stateMustChange: false, stateExempt: true })).toEqual({ exempt: true });
  });

  it("sends both flags when both changed", () => {
    expect(stateChanges(user({ mustChangePassword: true }), { setMustChange: true, stateMustChange: false, stateExempt: true })).toEqual({
      mustChange: false,
      exempt: true,
    });
  });
});

describe("isOwnRow", () => {
  it("matches the signed-in actor only", () => {
    expect(isOwnRow(user(), "user_1")).toBe(true);
    expect(isOwnRow(user(), "user_2")).toBe(false);
    expect(isOwnRow(user(), undefined)).toBe(false);
  });
});

describe("passwordStateLine", () => {
  it("reads the mark on a marked account whose expiry has passed too", () => {
    expect(passwordStateLine(user({ mustChangePassword: true, passwordChangedAt: daysAgo(40) }), 30, NOW)).toBe("marked");
  });

  it("reads the exemption before an expiry", () => {
    expect(passwordStateLine(user({ passwordExempt: true, passwordChangedAt: daysAgo(40) }), 30, NOW)).toBe("exempt");
  });

  it("reads an expired password 40 days after a change under a 30 day expiry", () => {
    expect(passwordStateLine(user({ passwordChangedAt: daysAgo(40) }), 30, NOW)).toBe("expired");
  });

  it("counts the exact expiry instant as expired", () => {
    expect(passwordStateLine(user({ passwordChangedAt: daysAgo(30) }), 30, NOW)).toBe("expired");
  });

  it("reads nothing inside the expiry, with no expiry, or with no change on record", () => {
    expect(passwordStateLine(user({ passwordChangedAt: daysAgo(29) }), 30, NOW)).toBeUndefined();
    expect(passwordStateLine(user({ passwordChangedAt: daysAgo(400) }), null, NOW)).toBeUndefined();
    expect(passwordStateLine(user(), 30, NOW)).toBeUndefined();
  });
});

describe("applyRowAnswer", () => {
  it("replaces the answered row and leaves the others", () => {
    const rows = [user(), user({ userId: "user_2" })];
    const out = applyRowAnswer(rows, user({ mustChangePassword: true }));
    expect(out[0]?.mustChangePassword).toBe(true);
    expect(out[1]).toBe(rows[1]);
  });

  it("appends an answered row the list does not hold", () => {
    expect(applyRowAnswer([user()], user({ userId: "user_9" })).map((u) => u.userId)).toEqual(["user_1", "user_9"]);
  });
});
