import { afterEach, describe, expect, it } from "bun:test";
import { createUser, setUserPassword } from "../src/areas/admin/api/client.js";
import {
  seedPasswordEditor,
  draftAfterPasswordSet,
  editorLocks,
  mustChangeToSend,
  stateChanges,
  isOwnRow,
  passwordStateLine,
  applyRowAnswer,
  NEW_ACCOUNT_MUST_CHANGE,
} from "../src/areas/admin/screens/passwordEditorLogic.js";
import type { UserSummary } from "../src/areas/admin/api/types.js";

const user = (over: Partial<UserSummary> = {}): UserSummary => ({
  userId: "user_1",
  email: "a@example.com",
  displayName: "a@example.com",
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

  it("the operator's own row starts with the set-password box unticked", () => {
    expect(seedPasswordEditor(user(), true)).toEqual({ setMustChange: false, stateMustChange: false, stateExempt: false });
    expect(seedPasswordEditor(user(), false).setMustChange).toBe(true);
  });

  it("a password set keeps an unsaved second-group edit and closes the editor otherwise", () => {
    const edited = { setMustChange: true, stateMustChange: false, stateExempt: true };
    expect(draftAfterPasswordSet(user(), edited)).toEqual(edited);
    expect(draftAfterPasswordSet(user(), seedPasswordEditor(user()))).toBeUndefined();
  });

  it("an ordinary account locks nothing", () => {
    expect(editorLocks(user(), seedPasswordEditor(user()))).toEqual({ setMustChange: false, stateMustChange: false, stateExempt: false });
  });

  it("a ticked mark disables the exemption box", () => {
    expect(editorLocks(user(), { setMustChange: true, stateMustChange: true, stateExempt: false }).stateExempt).toBe(true);
  });

  it("a ticked exemption in the second group locks its mark box and leaves the first group's box unlocked", () => {
    const draft = { setMustChange: true, stateMustChange: false, stateExempt: true };
    const locks = editorLocks(user(), draft);
    expect(locks.stateMustChange).toBe(true);
    expect(locks.stateExempt).toBe(false);
    expect(locks.setMustChange).toBe(false);
    expect(mustChangeToSend(user(), draft)).toBe(true);
  });

  it("an exempt account starts with the set-password box unticked and locked, and a set password sends mustChange false", () => {
    const exempt = user({ passwordExempt: true });
    const draft = seedPasswordEditor(exempt);
    expect(draft.setMustChange).toBe(false);
    expect(editorLocks(exempt, draft).setMustChange).toBe(true);
    expect(mustChangeToSend(exempt, draft)).toBe(false);
  });

  it("an exempt account with the exemption unticked but unsaved keeps the first group locked and sends false", () => {
    const exempt = user({ passwordExempt: true });
    const draft = { ...seedPasswordEditor(exempt), stateExempt: false, setMustChange: true };
    expect(editorLocks(exempt, draft).setMustChange).toBe(true);
    expect(mustChangeToSend(exempt, draft)).toBe(false);
  });

  it("an untouched box on an ordinary account sends true", () => {
    expect(mustChangeToSend(user(), seedPasswordEditor(user()))).toBe(true);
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

describe("the mustChange key on the wire", () => {
  const realFetch = globalThis.fetch;
  let body: unknown;
  const stub = () => {
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(user()), { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
  };
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("starts a new account marked", () => {
    expect(NEW_ACCOUNT_MUST_CHANGE).toBe(true);
  });

  it("sends the creation form's default as mustChange true", async () => {
    stub();
    await createUser("a@example.com", "pw", [], "tok", NEW_ACCOUNT_MUST_CHANGE);
    expect((body as { mustChange?: boolean }).mustChange).toBe(true);
  });

  it("omits the key when the caller passes none", async () => {
    stub();
    await createUser("a@example.com", "pw", [], "tok");
    expect("mustChange" in (body as object)).toBe(false);
    await setUserPassword("user_1", "pw", "tok");
    expect("mustChange" in (body as object)).toBe(false);
  });
});
