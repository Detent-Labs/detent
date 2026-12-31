/**
 * `src/auth/jwt.ts::jwtResolver` — pure crypto/HTTP, no DB. The JWKS branch
 * is exercised end-to-end against a real ephemeral HTTP server serving a
 * generated keypair's public JWK, matching how `jose`'s `createRemoteJWKSet`
 * actually fetches (no fetch mocking, since that would only prove the mock
 * shape, not the real fetch/JWKS-parse path).
 */
import type { SQL } from "bun";
import { test, expect, describe } from "bun:test";
import { SignJWT, generateKeyPair, exportJWK } from "jose";
import {
  jwtResolver,
  verifyChangeToken,
  CHANGE_TOKEN_PURPOSE,
  bearerTokenOf,
  hasBearer,
  tenantKeyOf,
  tenantsByIssuer,
  LOCAL_ISSUER,
  type IssuerConfig,
} from "../src/auth/jwt.js";
import { parseAuthIssuers } from "../src/http/server.js";
import { ActorResolutionError } from "../src/auth/resolve.js";

/**
 * These suites are pure: no resolver under test here reads a database except
 * through an injected `liveAccountRoles`, which the cases below supply
 * themselves. The handle is a stand-in that satisfies the required parameter.
 */
const noDb = (() => Promise.resolve([])) as unknown as SQL;


const SECRET = "test-signing-secret-at-least-32-bytes-long";

function headers(authorization?: string): Headers {
  const h = new Headers();
  if (authorization !== undefined) h.set("Authorization", authorization);
  return h;
}

async function localToken(opts: { secret?: string; roles?: string[]; expired?: boolean; rolesClaim?: string } = {}): Promise<string> {
  const key = new TextEncoder().encode(opts.secret ?? SECRET);
  const claim = opts.rolesClaim ?? "roles";
  return new SignJWT({ [claim]: opts.roles ?? [] })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(LOCAL_ISSUER)
    .setSubject("user_1")
    .setIssuedAt()
    .setExpirationTime(opts.expired ? Math.floor(Date.now() / 1000) - 60 : "8h")
    .sign(key);
}

/**
 * Stands in for `liveSessionRoles`, so these stay the pure, DB-free tests the rest
 * of this file is. `test/auth-login.test.ts` proves the real lookup end to end,
 * through the resolver the server builds itself. `seen` records which subjects
 * the resolver actually asked about, which is how a test asserts that a branch
 * consulted no directory.
 */
function calls(answer: string[] | undefined): { seen: string[]; issued: number[]; liveAccountRoles: (userId: string, issuedAt: number) => Promise<string[] | undefined> } {
  const seen: string[] = [];
  const issued: number[] = [];
  return {
    seen,
    issued,
    liveAccountRoles: async (userId, issuedAt) => {
      seen.push(userId);
      issued.push(issuedAt);
      return answer;
    },
  };
}

describe("local (bps) issuer", () => {
  test("a valid locally-signed token resolves to the expected Actor", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    const token = await localToken({ roles: ["employee", "finance-approver"] });
    const actor = await resolver(headers(`Bearer ${token}`), noDb);
    expect(actor).toEqual({ id: "user_1", roles: ["employee", "finance-approver"] });
  });

  test("a missing Authorization header is rejected", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    await expectRejects(() => resolver(headers(), noDb));
  });

  test("a malformed bearer value is rejected", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    await expectRejects(() => resolver(headers("NotBearer abc"), noDb));
    await expectRejects(() => resolver(headers("Bearer not-a-jwt"), noDb));
  });

  test("an expired token is rejected", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    const token = await localToken({ expired: true });
    await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
  });

  test("a wrongly-signed token is rejected", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    const token = await localToken({ secret: "a-completely-different-secret-value" });
    await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
  });

  test("a token signed with HS512 by the configured key is rejected", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    const token = await new SignJWT({ roles: [] })
      .setProtectedHeader({ alg: "HS512" })
      .setIssuer(LOCAL_ISSUER)
      .setSubject("user_1")
      .setExpirationTime("8h")
      .sign(new TextEncoder().encode(SECRET));
    await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
  });

  test("an unknown issuer is rejected", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    const token = await new SignJWT({ roles: [] })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("some-other-issuer")
      .setSubject("user_1")
      .setExpirationTime("8h")
      .sign(new TextEncoder().encode(SECRET));
    await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
  });

  test("iss: bps is rejected when no local secret is configured", async () => {
    const resolver = jwtResolver({});
    const token = await localToken();
    await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
  });

  test("the configured roles claim populates Actor.roles", async () => {
    const resolver = jwtResolver({ localSecret: SECRET, localRolesClaim: "groups" });
    const token = await localToken({ rolesClaim: "groups", roles: ["employee"] });
    const actor = await resolver(headers(`Bearer ${token}`), noDb);
    expect(actor.roles).toEqual(["employee"]);
  });

  test("a token with no roles claim resolves to empty roles", async () => {
    const key = new TextEncoder().encode(SECRET);
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(LOCAL_ISSUER)
      .setSubject("user_1")
      .setExpirationTime("8h")
      .sign(key);
    const resolver = jwtResolver({ localSecret: SECRET });
    const actor = await resolver(headers(`Bearer ${token}`), noDb);
    expect(actor.roles).toEqual([]);
  });
});

describe("JWKS-backed external issuer", () => {
  async function withJwksServer(fn: (issuer: IssuerConfig, privateKey: CryptoKey) => Promise<void>, alg = "RS256"): Promise<void> {
    const { publicKey, privateKey } = await generateKeyPair(alg);
    const jwk = await exportJWK(publicKey);
    const server = Bun.serve({
      port: 0,
      fetch: () => Response.json({ keys: [{ ...jwk, alg, use: "sig" }] }),
    });
    try {
      const issuer: IssuerConfig = {
        iss: "https://login.microsoftonline.com/tenant/v2.0",
        jwksUrl: `http://localhost:${server.port}/jwks`,
        audience: "api://bps",
        rolesClaim: "roles",
      };
      await fn(issuer, privateKey);
    } finally {
      server.stop(true);
    }
  }

  test("a JWKS-issued token resolves through the JWKS branch", async () => {
    await withJwksServer(async (issuer, privateKey) => {
      const token = await new SignJWT({ roles: ["employee"] })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(issuer.iss)
        .setSubject("oid-abc-123")
        .setAudience(issuer.audience)
        .setExpirationTime("8h")
        .sign(privateKey);

      const resolver = jwtResolver({ issuers: [issuer] });
      const actor = await resolver(headers(`Bearer ${token}`), noDb);
      expect(actor).toEqual({ id: "oid-abc-123", roles: ["employee"] });
    });
  });

  test("a token with no exp claim is rejected", async () => {
    await withJwksServer(async (issuer, privateKey) => {
      const token = await new SignJWT({ roles: ["employee"] })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(issuer.iss)
        .setSubject("oid-abc-123")
        .setAudience(issuer.audience)
        .sign(privateKey);

      const resolver = jwtResolver({ issuers: [issuer] });
      await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
    });
  });

  test("a token with a future exp claim still resolves", async () => {
    await withJwksServer(async (issuer, privateKey) => {
      const token = await new SignJWT({ roles: ["employee"] })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(issuer.iss)
        .setSubject("oid-abc-123")
        .setAudience(issuer.audience)
        .setExpirationTime(Math.floor(Date.now() / 1000) + 3600)
        .sign(privateKey);

      const resolver = jwtResolver({ issuers: [issuer] });
      expect(await resolver(headers(`Bearer ${token}`), noDb)).toEqual({ id: "oid-abc-123", roles: ["employee"] });
    });
  });

  test("REGRESSION GUARD: a token with an HS256 header is rejected", async () => {
    // jose already refuses an HMAC header against a remote key set, so this
    // proves nothing about the `algorithms` option; it pins that behavior.
    await withJwksServer(async (issuer) => {
      const token = await new SignJWT({ roles: ["employee"] })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuer(issuer.iss)
        .setSubject("oid-abc-123")
        .setAudience(issuer.audience)
        .setExpirationTime("8h")
        .sign(new TextEncoder().encode(SECRET));

      const resolver = jwtResolver({ issuers: [issuer] });
      await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
    });
  });

  test("an Ed25519 token resolves", async () => {
    await withJwksServer(async (issuer, privateKey) => {
      const token = await new SignJWT({ roles: ["employee"] })
        .setProtectedHeader({ alg: "Ed25519" })
        .setIssuer(issuer.iss)
        .setSubject("oid-abc-123")
        .setAudience(issuer.audience)
        .setExpirationTime("8h")
        .sign(privateKey);

      const resolver = jwtResolver({ issuers: [issuer] });
      expect(await resolver(headers(`Bearer ${token}`), noDb)).toEqual({ id: "oid-abc-123", roles: ["employee"] });
    }, "Ed25519");
  });

  test("a token with the wrong audience is rejected", async () => {
    await withJwksServer(async (issuer, privateKey) => {
      const token = await new SignJWT({ roles: [] })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(issuer.iss)
        .setSubject("oid-abc-123")
        .setAudience("api://someone-else")
        .setExpirationTime("8h")
        .sign(privateKey);

      const resolver = jwtResolver({ issuers: [issuer] });
      await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
    });
  });

  test("local and external issuers are accepted in the same configuration", async () => {
    await withJwksServer(async (issuer, privateKey) => {
      const resolver = jwtResolver({ localSecret: SECRET, issuers: [issuer] });

      const localTok = await localToken({ roles: ["employee"] });
      expect(await resolver(headers(`Bearer ${localTok}`), noDb)).toEqual({ id: "user_1", roles: ["employee"] });

      const externalTok = await new SignJWT({ roles: ["finance-approver"] })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(issuer.iss)
        .setSubject("oid-xyz")
        .setAudience(issuer.audience)
        .setExpirationTime("8h")
        .sign(privateKey);
      expect(await resolver(headers(`Bearer ${externalTok}`), noDb)).toEqual({ id: "oid-xyz", roles: ["finance-approver"] });
    });
  });

  test("an externally issued token reads no directory entry", async () => {
    await withJwksServer(async (issuer, privateKey) => {
      const { seen, liveAccountRoles } = calls(undefined);
      const token = await new SignJWT({ roles: ["employee"] })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(issuer.iss)
        .setSubject("oid-abc-123")
        .setAudience(issuer.audience)
        .setExpirationTime("8h")
        .sign(privateKey);

      // The callback answers "not live" for everything. An external subject
      // must resolve anyway: that issuer owns revocation, and this engine holds
      // no row for it.
      const resolver = jwtResolver({ issuers: [issuer], liveAccountRoles });
      expect(await resolver(headers(`Bearer ${token}`), noDb)).toEqual({ id: "oid-abc-123", roles: ["employee"] });
      expect(seen).toEqual([]);
    });
  });

  test("an external token with a purpose claim still resolves", async () => {
    await withJwksServer(async (issuer, privateKey) => {
      const token = await new SignJWT({ roles: ["employee"], purpose: "password-change" })
        .setProtectedHeader({ alg: "RS256" })
        .setIssuer(issuer.iss)
        .setSubject("oid-p")
        .setAudience(issuer.audience)
        .setExpirationTime("8h")
        .sign(privateKey);
      const resolver = jwtResolver({ issuers: [issuer] });
      expect(await resolver(headers(`Bearer ${token}`), noDb)).toEqual({ id: "oid-p", roles: ["employee"] });
    });
  });
});

describe("the account directory behind a locally issued token", () => {
  test("a live account resolves to the Actor it always did", async () => {
    const { seen, liveAccountRoles } = calls(["employee"]);
    const resolver = jwtResolver({ localSecret: SECRET, liveAccountRoles });
    const actor = await resolver(headers(`Bearer ${await localToken({ roles: ["employee"] })}`), noDb);
    expect(actor).toEqual({ id: "user_1", roles: ["employee"] });
    expect(seen).toEqual(["user_1"]); // asked about the token's `sub`, once
  });

  test("a disabled or deleted account is rejected", async () => {
    const { seen, liveAccountRoles } = calls(undefined);
    const resolver = jwtResolver({ localSecret: SECRET, liveAccountRoles });
    const token = await localToken();
    await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
    expect(seen).toEqual(["user_1"]);
  });

  test("the directory's roles replace the token's claim", async () => {
    const resolver = jwtResolver({ localSecret: SECRET, liveAccountRoles: async () => ["stored-role"] });
    const actor = await resolver(headers(`Bearer ${await localToken({ roles: ["claim-role"] })}`), noDb);
    expect(actor.roles).toEqual(["stored-role"]);
  });

  test("an empty answer leaves the actor no roles", async () => {
    const resolver = jwtResolver({ localSecret: SECRET, liveAccountRoles: async () => [] });
    const actor = await resolver(headers(`Bearer ${await localToken({ roles: ["claim-role"] })}`), noDb);
    expect(actor.roles).toEqual([]);
  });

  test("a resolver configured without the callback keeps the token's claim", async () => {
    // The shape a unit test uses, and the shape any caller holding no database
    // uses. It must keep resolving exactly as it did before this change.
    const resolver = jwtResolver({ localSecret: SECRET });
    expect(await resolver(headers(`Bearer ${await localToken({ roles: ["employee"] })}`), noDb)).toEqual({ id: "user_1", roles: ["employee"] });
  });

  test("an unverifiable token is rejected before the directory is consulted", async () => {
    // A wrong signature must not become a directory probe: `jwtVerify` runs
    // first, so the callback never sees that subject.
    const { seen, liveAccountRoles } = calls(["employee"]);
    const resolver = jwtResolver({ localSecret: SECRET, liveAccountRoles });
    const token = await localToken({ secret: "a-different-secret-at-least-32-bytes!!" });
    await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
    expect(seen).toEqual([]);
  });
});

/** A locally signed token with free claims, for the purpose and change-token cases. */
async function claimsToken(claims: Record<string, unknown>, opts: { iat?: number | null; exp?: string | number; secret?: string } = {}): Promise<string> {
  const jwt = new SignJWT(claims).setProtectedHeader({ alg: "HS256" }).setIssuer(LOCAL_ISSUER).setSubject("user_1").setExpirationTime(opts.exp ?? "10m");
  if (opts.iat !== null) jwt.setIssuedAt(opts.iat);
  return jwt.sign(new TextEncoder().encode(opts.secret ?? SECRET));
}

describe("a locally signed token that names a purpose", () => {
  test("a valid change token resolves no actor", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    const token = await claimsToken({ purpose: CHANGE_TOKEN_PURPOSE });
    await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
  });

  test("any purpose value, even an empty one, resolves no actor and reads no directory", async () => {
    const { seen, liveAccountRoles } = calls(["employee"]);
    const resolver = jwtResolver({ localSecret: SECRET, liveAccountRoles });
    for (const purpose of ["other", "", null]) {
      const token = await claimsToken({ purpose, roles: ["admin"] });
      await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
    }
    expect(seen).toEqual([]);
  });
});

describe("the issue time handed to the account read", () => {
  test("the token's iat reaches the callback in seconds", async () => {
    const { issued, liveAccountRoles } = calls(["employee"]);
    const resolver = jwtResolver({ localSecret: SECRET, liveAccountRoles });
    const iat = Math.floor(Date.now() / 1000) - 30;
    await resolver(headers(`Bearer ${await claimsToken({ roles: [] }, { iat, exp: "8h" })}`), noDb);
    expect(issued).toEqual([iat]);
  });

  test("a token with no iat passes 0", async () => {
    const { issued, liveAccountRoles } = calls(["employee"]);
    const resolver = jwtResolver({ localSecret: SECRET, liveAccountRoles });
    await resolver(headers(`Bearer ${await claimsToken({ roles: [] }, { iat: null, exp: "8h" })}`), noDb);
    expect(issued).toEqual([0]);
  });

  test("a callback that refuses the issue time rejects the token", async () => {
    const resolver = jwtResolver({ localSecret: SECRET, liveAccountRoles: async (_u, issuedAt) => (issuedAt >= 2_000_000_000 ? [] : undefined) });
    const token = await localToken();
    await expectRejects(() => resolver(headers(`Bearer ${token}`), noDb));
  });
});

describe("verifyChangeToken", () => {
  test("a valid change token yields its subject and issue time", async () => {
    const iat = Math.floor(Date.now() / 1000) - 5;
    const token = await claimsToken({ purpose: CHANGE_TOKEN_PURPOSE }, { iat });
    expect(await verifyChangeToken(token, SECRET)).toEqual({ userId: "user_1", issuedAt: iat, tenant: undefined });
  });

  test("a wrong purpose is refused", async () => {
    await expectRejects(() => claimsToken({ purpose: "other" }).then((t) => verifyChangeToken(t, SECRET)));
  });

  test("a session token with no purpose is refused", async () => {
    await expectRejects(async () => verifyChangeToken(await localToken(), SECRET));
  });

  test("a token with no iat is refused", async () => {
    const token = await claimsToken({ purpose: CHANGE_TOKEN_PURPOSE }, { iat: null });
    await expectRejects(() => verifyChangeToken(token, SECRET));
  });

  test("a token issued more than 10 minutes ago is refused even when its exp lies ahead", async () => {
    const token = await claimsToken({ purpose: CHANGE_TOKEN_PURPOSE }, { iat: Math.floor(Date.now() / 1000) - 11 * 60, exp: "1h" });
    await expectRejects(() => verifyChangeToken(token, SECRET));
  });

  test("a wrong signature is refused", async () => {
    const token = await claimsToken({ purpose: CHANGE_TOKEN_PURPOSE }, { secret: "a-different-secret-at-least-32-bytes!!" });
    await expectRejects(() => verifyChangeToken(token, SECRET));
  });

  test("a token with a foreign issuer is refused", async () => {
    const token = await new SignJWT({ purpose: CHANGE_TOKEN_PURPOSE })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("someone-else")
      .setSubject("user_1")
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(new TextEncoder().encode(SECRET));
    await expectRejects(() => verifyChangeToken(token, SECRET));
  });

  test("garbage is refused", async () => {
    await expectRejects(() => verifyChangeToken("not-a-jwt", SECRET));
  });
});

async function expectRejects(fn: () => Promise<unknown>): Promise<void> {
  let caught: unknown;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(ActorResolutionError);
}

describe("tenantKeyOf and tenantsByIssuer", () => {
  const issuer = (iss: string, tenant?: string): IssuerConfig => ({
    iss, jwksUrl: `${iss}jwks`, audience: "detent", rolesClaim: "roles", ...(tenant !== undefined ? { tenant } : {}),
  });
  const byIssuer = tenantsByIssuer([issuer("https://login.acme.example/", "acme"), issuer("https://other.example/")]);

  /** Only decoded, never verified, so any signing key serves. */
  async function tokenFrom(iss: string, claims: Record<string, unknown> = {}): Promise<Headers> {
    const jwt = await new SignJWT(claims).setProtectedHeader({ alg: "HS256" }).setIssuer(iss).setSubject("u").sign(new TextEncoder().encode(SECRET));
    return headers(`Bearer ${jwt}`);
  }

  test("tenantsByIssuer keeps only entries that name a tenant", () => {
    expect([...byIssuer]).toEqual([["https://login.acme.example/", "acme"]]);
  });

  test("a mapped external issuer resolves to its tenant", async () => {
    expect(tenantKeyOf(await tokenFrom("https://login.acme.example/"), byIssuer)).toBe("acme");
  });

  test("an unmapped external issuer resolves to no tenant", async () => {
    expect(tenantKeyOf(await tokenFrom("https://stranger.example/"), byIssuer)).toBeUndefined();
    expect(tenantKeyOf(await tokenFrom("https://other.example/"), byIssuer)).toBeUndefined();
  });

  test("an external issuer resolves to no tenant when no map is passed", async () => {
    expect(tenantKeyOf(await tokenFrom("https://login.acme.example/"))).toBeUndefined();
  });

  test("a local token still returns its tenant claim", async () => {
    expect(tenantKeyOf(await tokenFrom(LOCAL_ISSUER, { tenant: "globex" }), byIssuer)).toBe("globex");
    expect(tenantKeyOf(await tokenFrom(LOCAL_ISSUER, { tenant: "globex" }))).toBe("globex");
    expect(tenantKeyOf(await tokenFrom(LOCAL_ISSUER), byIssuer)).toBeUndefined();
  });

  test("an external token claiming another tenant stays on its issuer's tenant", async () => {
    expect(tenantKeyOf(await tokenFrom("https://login.acme.example/", { tenant: "globex" }), byIssuer)).toBe("acme");
    expect(tenantKeyOf(await tokenFrom("https://stranger.example/", { tenant: "globex" }), byIssuer)).toBeUndefined();
  });
});

describe("AUTH_ISSUERS tenant field", () => {
  const entry = { iss: "https://login.acme.example/", jwksUrl: "https://login.acme.example/jwks", audience: "detent", rolesClaim: "roles" };

  test("an entry parses with and without a tenant", () => {
    const [withTenant] = parseAuthIssuers(JSON.stringify([{ ...entry, tenant: "acme" }]))!;
    const [without] = parseAuthIssuers(JSON.stringify([entry]))!;
    expect(withTenant!.tenant).toBe("acme");
    expect(without!.tenant).toBeUndefined();
  });

  test("a numeric tenant is rejected with an error naming AUTH_ISSUERS", () => {
    expect(() => parseAuthIssuers(JSON.stringify([{ ...entry, tenant: 7 }]))).toThrow(/AUTH_ISSUERS\[0\]/);
  });
});

describe("unified Bearer header parsing", () => {
  /** Plain header reader that preserves trailing whitespace, unlike `Headers.set`. */
  function rawHeaders(authorization?: string): Headers {
    return {
      get: (name: string) => (name.toLowerCase() === "authorization" ? (authorization ?? null) : null),
    } as unknown as Headers;
  }

  async function expectRejectMessage(fn: () => Promise<unknown>, message: string): Promise<void> {
    let caught: unknown;
    try {
      await fn();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ActorResolutionError);
    expect((caught as ActorResolutionError).message).toBe(message);
  }

  test("all four helpers agree on absent and non-Bearer headers", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    for (const h of [headers(), headers("Basic abc"), headers("bearer tok"), rawHeaders("Bearer")]) {
      expect(hasBearer(h)).toBe(false);
      expect(bearerTokenOf(h)).toBeUndefined();
      expect(tenantKeyOf(h)).toBeUndefined();
      await expectRejectMessage(() => resolver(h, noDb), "missing or malformed Authorization header");
    }
  });

  test("all four helpers agree on empty and whitespace-only Bearer headers", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    for (const h of [rawHeaders("Bearer "), rawHeaders("Bearer   \t ")]) {
      expect(hasBearer(h)).toBe(true);
      expect(bearerTokenOf(h)).toBeUndefined();
      expect(tenantKeyOf(h)).toBeUndefined();
      await expectRejectMessage(() => resolver(h, noDb), "missing bearer token");
    }
  });

  test("all four helpers agree on trimmed Bearer tokens", async () => {
    const resolver = jwtResolver({ localSecret: SECRET });
    const jwt = await claimsToken({ roles: ["employee"], tenant: "globex" }, { exp: "8h" });
    for (const h of [headers(`Bearer   ${jwt}`), rawHeaders(`Bearer  ${jwt}  `)]) {
      expect(hasBearer(h)).toBe(true);
      expect(bearerTokenOf(h)).toBe(jwt);
      expect(tenantKeyOf(h)).toBe("globex");
      expect(await resolver(h, noDb)).toEqual({ id: "user_1", roles: ["employee"] });
    }
  });
});
