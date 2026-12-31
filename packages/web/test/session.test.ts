import { describe, expect, it } from "bun:test";
import {
  loadSession,
  persistSession,
  persistIfHeld,
  clearSession,
  hydrateSession,
  sameRoles,
  needsHydration,
  planSessionChange,
  planReplacement,
  planUnauthorized,
  storageChangeFor,
  replacedSession,
  withNewestToken,
  clearIfHeld,
  SESSION_STORAGE_KEY,
} from "../src/shell/session.js";
import { landingArea, mayEnter, permittedAreas } from "../src/shell/areas.js";

function fakeStorage() {
  const store = new Map<string, string>();
  return { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
}

const session = {
  token: "tok_abc",
  actorId: "user_1",
  roles: ["system:admin"],
  displayName: "Ada Lovelace",
  locale: "de" as const,
};

describe("session persistence", () => {
  it("round-trips a persisted session, roles and both hydrated fields included", () => {
    // `loadSession` rebuilds the object field by field, so a field absent from
    // that literal is dropped on every reload rather than on none.
    const storage = fakeStorage();
    persistSession(session, storage);
    expect(loadSession(storage)).toEqual(session);
  });

  it("returns undefined with nothing stored", () => {
    expect(loadSession(fakeStorage())).toBeUndefined();
  });

  it("returns undefined for corrupt stored JSON", () => {
    const storage = fakeStorage();
    storage.setItem(SESSION_STORAGE_KEY, "{not json");
    expect(loadSession(storage)).toBeUndefined();
  });

  it("returns undefined when roles are absent, so a pre-consolidation shape is not half-read", () => {
    const storage = fakeStorage();
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: "tok_abc", actorId: "user_1" }));
    expect(loadSession(storage)).toBeUndefined();
  });

  it("clearSession removes the persisted session", () => {
    const storage = fakeStorage();
    persistSession(session, storage);
    clearSession(storage);
    expect(loadSession(storage)).toBeUndefined();
  });

  it("uses one storage key for every area", () => {
    expect(SESSION_STORAGE_KEY).toBe("web.session");
  });

  it("does not read the four keys it replaces", () => {
    const storage = fakeStorage();
    for (const old of ["app.session", "admin.session", "studio.session", "reporting.session"]) {
      storage.setItem(old, JSON.stringify(session));
    }
    expect(loadSession(storage)).toBeUndefined();
  });

  it("loads a session stored before hydration existed, and marks it for hydration", () => {
    const storage = fakeStorage();
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ token: "tok_abc", actorId: "user_1", roles: ["system:admin"] }));
    const loaded = loadSession(storage);
    expect(loaded?.actorId).toBe("user_1");
    expect(loaded?.displayName).toBeUndefined();
    expect(loaded?.locale).toBeUndefined();
    expect(needsHydration(loaded!)).toBe(true);
  });

  it("drops a stored locale the catalogs do not cover", () => {
    const storage = fakeStorage();
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ ...session, locale: "fr" }));
    expect(loadSession(storage)?.locale).toBeUndefined();
  });
});

describe("session hydration", () => {
  const fresh = { token: "tok_abc", actorId: "user_1", roles: ["system:admin"] };

  it("fills in displayName and locale from a GET /account/me response", () => {
    const hydrated = hydrateSession(fresh, { displayName: "Ada Lovelace", locale: "de" });
    expect(hydrated.displayName).toBe("Ada Lovelace");
    expect(hydrated.locale).toBe("de");
    expect(hydrated.token).toBe("tok_abc");
    expect(needsHydration(hydrated)).toBe(false);
  });

  it("leaves a federated actor's session as it was — that response carries neither field", () => {
    expect(hydrateSession(fresh, {})).toEqual(fresh);
  });

  it("keeps a name already on the session where the account carries no locale", () => {
    const hydrated = hydrateSession({ ...fresh, displayName: "Ada Lovelace" }, { displayName: "Ada Lovelace" });
    expect(hydrated.displayName).toBe("Ada Lovelace");
    expect(hydrated.locale).toBeUndefined();
    expect(needsHydration(hydrated)).toBe(true);
  });

  it("reports a session carrying both fields as hydrated", () => {
    expect(needsHydration(session)).toBe(false);
  });

  it("merges changed roles from GET /account/me into a new session copy", () => {
    const roles = ["system:developer"];
    const hydrated = hydrateSession(session, { roles, displayName: session.displayName, locale: session.locale });
    expect(hydrated).not.toBe(session);
    expect(hydrated.roles).toEqual(["system:developer"]);
    roles.push("system:admin");
    expect(hydrated.roles).toEqual(["system:developer"]);
  });

  it("returns the same session reference when roles, displayName and locale did not change", () => {
    const multi = { ...session, roles: ["system:admin", "system:developer"] };
    expect(hydrateSession(multi, { roles: ["system:admin", "system:developer"], displayName: "Ada Lovelace", locale: "de" })).toBe(multi);
    expect(hydrateSession(multi, { roles: ["system:developer", "system:admin"], displayName: "Ada Lovelace", locale: "de" })).toBe(multi);
    expect(hydrateSession(fresh, {})).toBe(fresh);
  });
});

describe("sameRoles", () => {
  it("treats equal role lists as the same regardless of order", () => {
    expect(sameRoles([], [])).toBe(true);
    expect(sameRoles(["system:admin"], ["system:admin"])).toBe(true);
    expect(sameRoles(["system:admin", "system:developer"], ["system:developer", "system:admin"])).toBe(true);
  });

  it("distinguishes added, removed or changed roles", () => {
    expect(sameRoles(["system:admin"], [])).toBe(false);
    expect(sameRoles(["system:admin"], ["system:developer"])).toBe(false);
    expect(sameRoles(["system:admin", "system:admin"], ["system:admin", "system:developer"])).toBe(false);
  });
});

describe("area gating", () => {
  it("lets any session into the app area and gates the other three on a role", () => {
    expect(mayEnter("app", [])).toBe(true);
    expect(mayEnter("admin", [])).toBe(false);
    expect(mayEnter("admin", ["system:admin"])).toBe(true);
    expect(mayEnter("studio", ["system:developer"])).toBe(true);
    expect(mayEnter("reporting", ["system:reports"])).toBe(true);
  });

  it("lists exactly the areas the actor may see", () => {
    expect(permittedAreas([])).toEqual(["app"]);
    expect(permittedAreas(["system:admin"])).toEqual(["app", "admin"]);
    expect(permittedAreas(["system:admin", "system:developer", "system:reports"])).toEqual([
      "app",
      "admin",
      "studio",
      "reporting",
    ]);
  });

  it("lands a role-holder in their gated area, not the inbox everyone can see", () => {
    // Caught by a browser walk: "first permitted area" put an operator on the
    // task inbox, because every actor may see the app area.
    expect(landingArea(["system:admin"])).toBe("admin");
    expect(landingArea(["system:developer"])).toBe("studio");
    expect(landingArea(["system:reports"])).toBe("reporting");
  });

  it("always has somewhere to land, so / is never a dead end", () => {
    expect(landingArea([])).toBe("app");
    expect(landingArea(["system:publish"])).toBe("app");
  });

  it("admits a data list maintainer to the admin area and nowhere else gated", () => {
    // The screens live in the admin area, so entry admits either role; each
    // screen inside keeps its own check.
    expect(mayEnter("admin", ["system:datalists"])).toBe(true);
    expect(mayEnter("studio", ["system:datalists"])).toBe(false);
    expect(mayEnter("reporting", ["system:datalists"])).toBe(false);
    expect(permittedAreas(["system:datalists"])).toEqual(["app", "admin"]);
  });

  it("still prefers a gated area for a data list maintainer", () => {
    expect(landingArea(["system:datalists"])).toBe("admin");
  });

  it("admits an author to the studio area and nowhere else gated", () => {
    // The authoring screens live in the studio area, so entry admits the role;
    // `ROUTE_ROLE` inside keeps migration planning and Tools out of reach.
    expect(mayEnter("studio", ["system:author"])).toBe(true);
    expect(mayEnter("admin", ["system:author"])).toBe(false);
    expect(mayEnter("reporting", ["system:author"])).toBe(false);
    expect(permittedAreas(["system:author"])).toEqual(["app", "studio"]);
  });

  it("lands an author in the studio area", () => {
    expect(landingArea(["system:author"])).toBe("studio");
  });

  it("offers the admin area in the switcher of a data list maintainer standing in the app area", () => {
    // Chrome.tsx's switcher is exactly `permittedAreas(roles)` minus the open area.
    const others = permittedAreas(["system:datalists"]).filter((a) => a !== "app");
    expect(others).toEqual(["admin"]);
  });
});

describe("storageChangeFor", () => {
  it("rotates when the same actor stored a new token", () => {
    expect(storageChangeFor(session, { ...session, token: "tok_new" })).toBe("rotate");
  });

  it("ends when the stored session is gone or names another actor", () => {
    expect(storageChangeFor(session, undefined)).toBe("end");
    expect(storageChangeFor(session, { ...session, actorId: "user_2" })).toBe("end");
    expect(storageChangeFor(session, { ...session, actorId: "user_2", token: "tok_new" })).toBe("end");
  });

  it("keeps on the same token, whatever else changed, and with no session held", () => {
    expect(storageChangeFor(session, { ...session, displayName: "Ada L." })).toBe("keep");
    expect(storageChangeFor(undefined, session)).toBe("keep");
    expect(storageChangeFor(undefined, undefined)).toBe("keep");
  });
});

describe("the plan for a session change", () => {
  const stored = { ...session, token: "tok_new" };

  it("rotates a same-actor token and carries no new React session", () => {
    const plan = planSessionChange(session, stored);
    expect(plan).toEqual({ action: "rotate", held: stored, rotate: ["tok_abc", "tok_new"] });
    expect(Object.keys(plan).sort()).toEqual(["action", "held", "rotate"]);
  });

  it("ends for a gone session or another actor, and keeps for the same token or no session held", () => {
    expect(planSessionChange(session, undefined)).toEqual({ action: "end" });
    expect(planSessionChange(session, { ...stored, actorId: "user_2" })).toEqual({ action: "end" });
    expect(planSessionChange(session, session)).toEqual({ action: "keep" });
    expect(planSessionChange(undefined, stored)).toEqual({ action: "keep" });
  });

  it("plans a same-tab replacement as a token pair and a held session", () => {
    const plan = planReplacement(session, { token: "tok_new", actorId: "user_1", roles: ["system:admin"] });
    expect(plan.rotate).toEqual(["tok_abc", "tok_new"]);
    expect(plan.held).toEqual({ ...stored });
    expect(Object.keys(plan).sort()).toEqual(["held", "rotate"]);
  });

  it("keeps the session on a late 401 while storage holds the same actor's new token", () => {
    expect(planUnauthorized(session, stored)).toEqual({ action: "rotate", held: stored, rotate: ["tok_abc", "tok_new"] });
  });

  it("ends on a 401 when storage is empty, names another actor, or holds the same token", () => {
    expect(planUnauthorized(session, undefined)).toEqual({ action: "end" });
    expect(planUnauthorized(session, { ...stored, actorId: "user_2" })).toEqual({ action: "end" });
    expect(planUnauthorized(session, session)).toEqual({ action: "end" });
  });
});

describe("a replaced session", () => {
  it("takes the new token and keeps the hydrated fields the new one lacks", () => {
    const next = { token: "tok_new", actorId: "user_1", roles: ["system:admin"] };
    expect(replacedSession(session, next)).toEqual({ ...next, displayName: "Ada Lovelace", locale: "de" });
  });

  it("resolves a session's token to the newest without changing the original", () => {
    const resolved = withNewestToken(session, (t) => (t === "tok_abc" ? "tok_new" : t));
    expect(resolved.token).toBe("tok_new");
    expect(session.token).toBe("tok_abc");
    expect(withNewestToken(session, (t) => t)).toBe(session);
  });
});

describe("clearIfHeld", () => {
  it("clears the stored session when it carries the held token", () => {
    const storage = fakeStorage();
    persistSession(session, storage);
    expect(clearIfHeld(session, storage)).toBe(true);
    expect(loadSession(storage)).toBeUndefined();
  });

  it("keeps a stored session that carries another token", () => {
    const storage = fakeStorage();
    const foreign = { ...session, token: "tok_other", actorId: "user_2" };
    persistSession(foreign, storage);
    expect(clearIfHeld(session, storage)).toBe(false);
    expect(loadSession(storage)).toEqual(foreign);
  });

  it("clears nothing when nothing is stored", () => {
    expect(clearIfHeld(session, fakeStorage())).toBe(false);
  });
});

describe("persistIfHeld", () => {
  it("writes next when storage still holds the same actor and token", () => {
    const storage = fakeStorage();
    persistSession(session, storage);
    const next = { ...session, locale: "en" as const, roles: [] };
    expect(persistIfHeld(session, next, storage)).toBe(true);
    expect(loadSession(storage)).toEqual(next);
  });

  it("skips writing when storage holds a newer token for the same actor", () => {
    const storage = fakeStorage();
    const rotated = { ...session, token: "tok_new" };
    persistSession(rotated, storage);
    expect(persistIfHeld(session, { ...session, locale: "en" }, storage)).toBe(false);
    expect(loadSession(storage)).toEqual(rotated);
  });

  it("skips writing when storage holds another actor or was cleared", () => {
    const storage = fakeStorage();
    expect(persistIfHeld(session, { ...session, locale: "en" }, storage)).toBe(false);
    expect(loadSession(storage)).toBeUndefined();

    const foreign = { ...session, actorId: "user_2" };
    persistSession(foreign, storage);
    expect(persistIfHeld(session, { ...session, locale: "en" }, storage)).toBe(false);
    expect(loadSession(storage)).toEqual(foreign);
  });
});
