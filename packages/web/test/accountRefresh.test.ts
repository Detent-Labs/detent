import { describe, expect, it } from "bun:test";
import { createAccountRefresher } from "../src/shell/accountRefresh.js";
import { loadSession, persistSession, type Session } from "../src/shell/session.js";
import { LOCALE_STORAGE_KEY, type UiLocale } from "../src/i18n/locale.js";

function fakeStorage() {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
}

describe("createAccountRefresher", () => {
  const base: Session = {
    token: "tok_1",
    actorId: "user_1",
    roles: ["system:admin", "system:developer"],
    displayName: "Ada Lovelace",
    locale: "en",
  };

  it("updates session roles and persists when storage still holds the session", async () => {
    const storage = fakeStorage();
    persistSession(base, storage);
    let session: Session | undefined = base;
    let held: Session | undefined = base;
    const updates: Session[] = [];

    const refresh = createAccountRefresher({
      getHeld: () => held,
      getSession: () => session,
      newestToken: (t) => t,
      fetchAccount: async () => ({ roles: ["system:developer"], displayName: "Ada Lovelace", locale: "en" }),
      setSession: (next) => {
        session = next;
        held = next;
        updates.push(next);
      },
      setLocale: () => {},
      storage,
    });

    await refresh();
    expect(updates).toHaveLength(1);
    expect(session.roles).toEqual(["system:developer"]);
    expect(loadSession(storage)?.roles).toEqual(["system:developer"]);
  });

  it("skips setSession and storage writes when account fields are unchanged", async () => {
    const storage = fakeStorage();
    persistSession(base, storage);
    storage.setItem(LOCALE_STORAGE_KEY, "en");
    let sessionWrites = 0;
    let storageWrites = 0;
    const watchedStorage = {
      ...storage,
      setItem: (k: string, v: string) => {
        storageWrites += 1;
        storage.setItem(k, v);
      },
    };

    const refresh = createAccountRefresher({
      getHeld: () => base,
      getSession: () => base,
      newestToken: (t) => t,
      fetchAccount: async () => ({ roles: ["system:developer", "system:admin"], displayName: "Ada Lovelace", locale: "en" }),
      setSession: () => {
        sessionWrites += 1;
      },
      setLocale: () => {},
      storage: watchedStorage,
    });

    await refresh();
    expect(sessionWrites).toBe(0);
    expect(storageWrites).toBe(0);
  });

  it("coalesces overlapping triggers for the same token and allows a new call once settled", async () => {
    const storage = fakeStorage();
    persistSession(base, storage);
    let calls = 0;
    let resolveFirst!: (value: { roles: string[] }) => void;

    const refresh = createAccountRefresher({
      getHeld: () => base,
      getSession: () => base,
      newestToken: (t) => t,
      fetchAccount: () => {
        calls += 1;
        if (calls === 1) {
          return new Promise((resolve) => {
            resolveFirst = resolve;
          });
        }
        return Promise.resolve({ roles: base.roles });
      },
      setSession: () => {},
      setLocale: () => {},
      storage,
    });

    const first = refresh();
    const overlapped = refresh();
    expect(calls).toBe(1);
    resolveFirst({ roles: base.roles });
    await Promise.all([first, overlapped]);

    await refresh();
    expect(calls).toBe(2);
  });

  it("skips writing back to storage when another tab rotated the stored token", async () => {
    const storage = fakeStorage();
    const rotated = { ...base, token: "tok_2" };
    persistSession(rotated, storage);
    let session: Session | undefined = base;

    const refresh = createAccountRefresher({
      getHeld: () => base,
      getSession: () => session,
      newestToken: (t) => t,
      fetchAccount: async () => ({ roles: [], displayName: "Ada Lovelace", locale: "en" }),
      setSession: (next) => {
        session = next;
      },
      setLocale: () => {},
      storage,
    });

    await refresh();
    expect(session.roles).toEqual([]);
    expect(loadSession(storage)).toEqual(rotated);
  });

  it("keeps login-time React token while persisting the newest token after mid-flight rotation", async () => {
    const storage = fakeStorage();
    let newest = "tok_1";
    let session: Session | undefined = base;
    let held: Session | undefined = base;
    let resolveFetch!: (value: { roles: string[] }) => void;

    const refresh = createAccountRefresher({
      getHeld: () => held,
      getSession: () => session,
      newestToken: (t) => (t === "tok_1" ? newest : t),
      fetchAccount: () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
      setSession: (next) => {
        session = next;
      },
      setLocale: () => {},
      storage,
    });

    const pending = refresh();
    newest = "tok_2";
    held = { ...base, token: "tok_2" };
    persistSession(held, storage);
    resolveFetch({ roles: ["system:admin"] });
    await pending;

    expect(session?.token).toBe("tok_1");
    expect(session?.roles).toEqual(["system:admin"]);
    expect(loadSession(storage)?.token).toBe("tok_2");
    expect(loadSession(storage)?.roles).toEqual(["system:admin"]);
  });

  it("adopts an account locale only when the browser has no stored locale", async () => {
    const storage = fakeStorage();
    persistSession({ token: "tok_1", actorId: "user_1", roles: [] }, storage);
    const locales: UiLocale[] = [];

    const refresh = createAccountRefresher({
      getHeld: () => ({ token: "tok_1", actorId: "user_1", roles: [] }),
      getSession: () => ({ token: "tok_1", actorId: "user_1", roles: [] }),
      newestToken: (t) => t,
      fetchAccount: async () => ({ roles: [], displayName: "Ada", locale: "de" }),
      setSession: () => {},
      setLocale: (loc) => locales.push(loc),
      storage,
    });

    await refresh();
    expect(locales).toEqual(["de"]);
    expect(storage.store.get(LOCALE_STORAGE_KEY)).toBe("de");

    await refresh();
    expect(locales).toEqual(["de"]);
  });

  it("drops late responses after sign-out and recovers after fetch failure", async () => {
    const storage = fakeStorage();
    persistSession(base, storage);
    let held: Session | undefined = base;
    let session: Session | undefined = base;
    let updates = 0;
    let failNext = true;

    const refresh = createAccountRefresher({
      getHeld: () => held,
      getSession: () => session,
      newestToken: (t) => t,
      fetchAccount: async () => {
        if (failNext) {
          failNext = false;
          throw new Error("offline");
        }
        held = undefined;
        session = undefined;
        return { roles: [] };
      },
      setSession: () => {
        updates += 1;
      },
      setLocale: () => {},
      storage,
    });

    await refresh();
    await refresh();
    expect(updates).toBe(0);
  });
});
