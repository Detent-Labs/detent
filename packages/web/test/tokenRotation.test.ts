import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  AppClientError,
  changePassword,
  clearForbiddenListeners,
  clearRotations,
  fetchPasswordRules,
  isChangeRequired,
  login,
  newestToken,
  onForbidden,
  parseErrorBody,
  request,
  rotateToken,
} from "../src/api/client.js";
import { withNewestToken, type Session } from "../src/shell/session.js";

const realFetch = globalThis.fetch;
let calls: { path: string; auth: string | null; body: string | undefined }[] = [];

function stubFetch(answer: (auth: string | null, call: number) => Response) {
  calls = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    calls.push({ path: String(input), auth: headers.get("Authorization"), body: typeof init?.body === "string" ? init.body : undefined });
    return answer(headers.get("Authorization"), calls.length);
  }) as typeof fetch;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  clearRotations();
  clearForbiddenListeners();
});
afterEach(() => {
  globalThis.fetch = realFetch;
  clearRotations();
  clearForbiddenListeners();
});

describe("token rotation", () => {
  it("resolves a rotated token to the newest and leaves the original session object as it was", () => {
    const session: Session = { token: "tok_a", actorId: "u1", roles: [] };
    rotateToken("tok_a", "tok_b");
    expect(session.token).toBe("tok_a");
    expect(newestToken(session.token)).toBe("tok_b");
    expect(withNewestToken(session, newestToken).token).toBe("tok_b");
    expect(session.token).toBe("tok_a");
  });

  it("follows a chain of rotations and survives a cycle", () => {
    rotateToken("a", "b");
    rotateToken("b", "c");
    expect(newestToken("a")).toBe("c");
    rotateToken("c", "a");
    expect(["a", "b", "c"]).toContain(newestToken("a"));
  });

  it("sends the newest token for the one a caller passes", async () => {
    stubFetch(() => json(200, {}));
    rotateToken("tok_a", "tok_b");
    await request("/x", "tok_a");
    expect(calls.map((c) => c.auth)).toEqual(["Bearer tok_b"]);
  });

  it("retries once with the newest token after a 401 on a token rotated meanwhile", async () => {
    stubFetch((auth, n) => {
      if (n === 1) {
        // The change lands while the first request is in flight.
        rotateToken("tok_a", "tok_b");
        return json(401, { error: { type: "actor-resolution", message: "no" } });
      }
      return auth === "Bearer tok_b" ? json(200, {}) : json(401, { error: { type: "actor-resolution", message: "no" } });
    });
    const res = await request("/x", "tok_a");
    expect(res.status).toBe(200);
    expect(calls.map((c) => c.auth)).toEqual(["Bearer tok_a", "Bearer tok_b"]);
  });

  it("retries only once when the newest token answers 401 too", async () => {
    stubFetch((_auth, n) => {
      if (n === 1) rotateToken("tok_a", "tok_b");
      return json(401, { error: { type: "actor-resolution", message: "no" } });
    });
    await expect(request("/x", "tok_a")).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(2);
  });

  it("lets a 401 on the newest token reach the caller with no retry", async () => {
    stubFetch(() => json(401, { error: { type: "actor-resolution", message: "no" } }));
    rotateToken("tok_a", "tok_b");
    let caught: unknown;
    try {
      await request("/x", "tok_a");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(AppClientError);
    expect((caught as AppClientError).status).toBe(401);
    expect(calls).toHaveLength(1);
  });

  it("does not retry a 401 when no rotation happened", async () => {
    stubFetch(() => json(401, { error: { type: "actor-resolution", message: "no" } }));
    await expect(request("/x", "tok_a")).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(1);
  });
});

describe("password routes of the client", () => {
  const change = {
    passwordChangeRequired: true as const,
    changeToken: "chg",
    expiresAt: "2030-01-01T00:00:00Z",
    reasons: ["must-change" as const],
    issues: [{ rule: "min-length" as const, min: 15 }],
    rules: { minLength: 15, requiredClasses: 0, historyCount: 0, blockCommon: true, blockName: true, expiryDays: null },
  };
  const session = { token: "t", expiresAt: "2030-01-01T00:00:00Z", actor: { id: "u1", roles: ["system:admin"] } };

  it("decodes both login answers and tells them apart", async () => {
    stubFetch(() => json(200, change));
    const a = await login("a@b.c", "pw");
    expect(isChangeRequired(a)).toBe(true);
    if (isChangeRequired(a)) expect(a.rules.minLength).toBe(15);
    stubFetch(() => json(200, session));
    const b = await login("a@b.c", "pw");
    expect(isChangeRequired(b)).toBe(false);
  });

  it("posts a change token's body and a session token's body to /account/password", async () => {
    stubFetch(() => json(200, session));
    expect((await changePassword("chg", { newPassword: "n" })).actor.id).toBe("u1");
    await changePassword("sess", { currentPassword: "c", newPassword: "n" });
    expect(calls.map((c) => [c.path, c.auth, c.body])).toEqual([
      ["/account/password", "Bearer chg", '{"newPassword":"n"}'],
      ["/account/password", "Bearer sess", '{"currentPassword":"c","newPassword":"n"}'],
    ]);
  });

  it("reads the effective rules", async () => {
    stubFetch(() => json(200, change.rules));
    expect(await fetchPasswordRules("sess")).toEqual(change.rules);
    expect(calls[0]).toMatchObject({ path: "/account/password-policy", auth: "Bearer sess" });
  });

  it("decodes the new error bodies", async () => {
    for (const type of ["current-password", "password-state-conflict", "rate-limited"] as const) {
      const err = await parseErrorBody(json(422, { error: { type, message: "m" } }));
      expect(err).toEqual({ type, message: "m" });
    }
    expect(await parseErrorBody(json(422, { error: { type: "password-policy", issues: [{ rule: "common" }] } }))).toEqual({
      type: "password-policy",
      issues: [{ rule: "common" }],
    });
  });
});

describe("onForbidden", () => {
  it("notifies listeners on authenticated 403 responses and still throws AppClientError", async () => {
    stubFetch(() => json(403, { error: { type: "authorization", message: "forbidden" } }));
    let count = 0;
    const off = onForbidden(() => {
      count += 1;
    });
    await expect(request("/admin/users", "tok_a")).rejects.toMatchObject({ status: 403 });
    expect(count).toBe(1);
    off();
    await expect(request("/admin/users", "tok_a")).rejects.toMatchObject({ status: 403 });
    expect(count).toBe(1);
  });

  it("ignores unauthenticated 403 responses and non-403 statuses", async () => {
    let count = 0;
    onForbidden(() => {
      count += 1;
    });
    stubFetch(() => json(403, { error: { type: "authorization", message: "forbidden" } }));
    await expect(request("/auth/login", undefined)).rejects.toMatchObject({ status: 403 });
    stubFetch(() => json(401, { error: { type: "actor-resolution", message: "nope" } }));
    await expect(request("/admin/users", "tok_a")).rejects.toMatchObject({ status: 401 });
    stubFetch(() => json(200, {}));
    await request("/admin/users", "tok_a");
    expect(count).toBe(0);
  });
});
