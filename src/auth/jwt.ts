/**
 * Production-capable `ActorResolver`: reads `Authorization: Bearer <jwt>`,
 * dispatches on the token's `iss` claim to a verifier, and maps claims to
 * `Actor`. `iss: "bps"` verifies against the local signing key
 * (`AUTH_JWT_SECRET`, HS256); any other configured issuer verifies against
 * that issuer's JWKS via `jose`'s remote JWKS (fetched once per URL, then
 * cached and re-fetched by `jose` itself on a key-not-found miss). Both
 * branches produce the same `Actor { id, roles }`, so local and IdP-issued
 * identities are indistinguishable downstream and accepted simultaneously.
 *
 * The local branch also asks the account directory whether that subject is
 * still live, whether the token's `iat` falls at or after the account's
 * session cutoff, and which roles it holds now, when configured with a
 * `liveAccountRoles` callback. That is what makes an operator's disable, a
 * password write or a role change take effect on the next request.
 * A local token with a `purpose` claim resolves no actor.
 */
import type { SQL } from "bun";
import { decodeJwt, jwtVerify, createRemoteJWKSet } from "jose";
import { ActorResolutionError, type ActorResolver } from "./resolve.js";

export const LOCAL_ISSUER = "bps";

/** The `purpose` claim of the token the login answer hands to a person who must change the password. */
export const CHANGE_TOKEN_PURPOSE = "password-change";

/** The lifetime of a change token, as `jose`'s `maxTokenAge`. */
const CHANGE_TOKEN_MAX_AGE = "10m";

const BEARER_PREFIX = "Bearer ";

/**
 * The raw remainder after the exact `Bearer ` prefix on `credential`'s
 * `Authorization` header, or `undefined` when absent or another spelling. An
 * empty `"Bearer "` returns `""` so `hasBearer` keeps distinguishing malformed
 * Bearer headers from requests without one.
 */
function rawBearerOf(credential: unknown): string | undefined {
  const authorization = (credential as Headers | undefined)?.get?.("Authorization");
  if (!authorization || !authorization.startsWith(BEARER_PREFIX)) return undefined;
  return authorization.slice(BEARER_PREFIX.length);
}

/**
 * The tenant a request belongs to, or `undefined` for a single-tenant
 * deployment. Read BEFORE verification, because it decides which database the
 * request runs against, and the verification that follows is what proves it: a
 * `tenant` claim sits inside the signed payload, so an edited one fails the
 * signature and the request is refused before it reads anything.
 *
 * A locally-issued token carries the claim, since `LOCAL_ISSUER` is one
 * constant every deployment shares and so cannot name a tenant. An externally
 * issued token resolves through `tenantsByIssuer`: the tenant is the one its
 * issuer's `AUTH_ISSUERS` entry names. An issuer the map lacks, or no map,
 * answers `undefined`. A `tenant` claim inside an external token is never read,
 * so that token cannot move itself to another tenant.
 */
export function tenantKeyOf(credential: unknown, byIssuer?: ReadonlyMap<string, string>): string | undefined {
  const token = bearerTokenOf(credential as Headers);
  if (!token) return undefined;
  try {
    const payload = decodeJwt(token) as { iss?: unknown; tenant?: unknown };
    if (payload.iss === LOCAL_ISSUER) return typeof payload.tenant === "string" ? payload.tenant : undefined;
    return typeof payload.iss === "string" ? byIssuer?.get(payload.iss) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The token after the exact `Bearer ` prefix of `headers`' Authorization, or
 * `undefined` when the header is absent, uses another spelling or holds no token.
 * The tenant dispatcher and the resolver read the header the same way.
 */
export function bearerTokenOf(headers: Headers): string | undefined {
  return rawBearerOf(headers)?.trim() || undefined;
}

/**
 * Whether the request carries an `Authorization: Bearer ...` header. A request
 * that does takes its tenant from the token alone, so the host it arrived on
 * can never stand in for a token whose tenant does not resolve.
 */
export function hasBearer(credential: unknown): boolean {
  return rawBearerOf(credential) !== undefined;
}

/** `iss` to tenant for every issuer entry that names one. */
export function tenantsByIssuer(issuers: readonly IssuerConfig[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const i of issuers) if (i.tenant !== undefined) map.set(i.iss, i.tenant);
  return map;
}

/** The local branch signs and verifies with one shared secret: HS256 only. */
const LOCAL_ALGORITHMS = ["HS256"];

/** An external issuer signs with a private key; no HMAC algorithm is accepted. */
const EXTERNAL_ALGORITHMS = [
  "RS256", "RS384", "RS512",
  "PS256", "PS384", "PS512",
  "ES256", "ES384", "ES512",
  "EdDSA", "Ed25519",
];

/** One `AUTH_ISSUERS` entry: an externally-issued token verified via JWKS. */
export interface IssuerConfig {
  iss: string;
  jwksUrl: string;
  audience: string;
  rolesClaim: string;
  /** The tenant this issuer's tokens belong to. Required in SaaS mode, ignored otherwise. */
  tenant?: string;
}

export interface JwtResolverConfig {
  /** `AUTH_JWT_SECRET`. Omitted: the `"bps"` issuer verifies nothing. */
  localSecret?: string;
  /** Roles claim on a locally-issued token. `login.ts` embeds `roles` directly. Read only when `liveAccountRoles` is omitted. */
  localRolesClaim?: string;
  /** `AUTH_ISSUERS`, parsed. */
  issuers?: IssuerConfig[];
  /**
   * Answers the roles the local account directory holds for `userId`, or
   * `undefined` when the account is not live: deleted, disabled, or the token,
   * issued at `issuedAt` (`iat` in seconds, `0` when absent), is older than the
   * account's session cutoff. Called on every LOCALLY issued token, after the
   * signature verifies. `undefined` ends the session on its next request rather
   * than at its token's `exp`. An array replaces the token's roles claim, so a
   * grant or a removal applies on the next request too.
   *
   * A callback rather than a database handle, so this file keeps holding no
   * SQL. `resolveAuthResolver` (`src/http/server.ts`) supplies the real one.
   * Omitted, this resolver reads no directory and keeps the token's roles
   * claim — the shape a unit test uses, and the shape any caller holding no
   * database uses.
   *
   * Never called for an externally issued token: that issuer owns revocation,
   * and this engine holds no row for its subjects.
   */
  liveAccountRoles?: (userId: string, issuedAt: number, db: SQL) => Promise<string[] | undefined>;
}

function claimToRoles(payload: Record<string, unknown>, rolesClaim: string): string[] {
  const value = payload[rolesClaim];
  return Array.isArray(value) ? value.filter((r): r is string => typeof r === "string") : [];
}

function toActor(payload: Record<string, unknown>, rolesClaim: string): { id: string; roles: string[] } {
  if (typeof payload.sub !== "string" || !payload.sub) throw new ActorResolutionError("token carries no subject claim");
  return { id: payload.sub, roles: claimToRoles(payload, rolesClaim) };
}

export function jwtResolver(config: JwtResolverConfig): ActorResolver {
  const localKey = config.localSecret ? new TextEncoder().encode(config.localSecret) : undefined;
  const localRolesClaim = config.localRolesClaim ?? "roles";
  const jwksSets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

  return async (credential, db) => {
    if (!hasBearer(credential)) {
      throw new ActorResolutionError("missing or malformed Authorization header");
    }
    const token = bearerTokenOf(credential as Headers);
    if (!token) throw new ActorResolutionError("missing bearer token");

    let iss: string | undefined;
    try {
      ({ iss } = decodeJwt(token));
    } catch {
      throw new ActorResolutionError("malformed token");
    }

    try {
      if (iss === LOCAL_ISSUER) {
        if (!localKey) throw new ActorResolutionError(`unconfigured issuer: ${iss}`);
        const { payload } = await jwtVerify(token, localKey, { issuer: LOCAL_ISSUER, algorithms: LOCAL_ALGORITHMS });
        if ("purpose" in payload) throw new ActorResolutionError("token is issued for a purpose, not a session");
        const actor = toActor(payload, localRolesClaim);
        if (config.liveAccountRoles) {
          // The stored roles replace the token's claim, so a grant or a removal applies at once.
          const roles = await config.liveAccountRoles(actor.id, payload.iat ?? 0, db);
          if (!roles) throw new ActorResolutionError("account is disabled, no longer exists or has a newer password");
          return { id: actor.id, roles };
        }
        return actor;
      }
      const issuerConfig = config.issuers?.find((i) => i.iss === iss);
      if (!issuerConfig) throw new ActorResolutionError(`unconfigured issuer: ${iss ?? "(none)"}`);
      let jwks = jwksSets.get(issuerConfig.jwksUrl);
      if (!jwks) {
        jwks = createRemoteJWKSet(new URL(issuerConfig.jwksUrl));
        jwksSets.set(issuerConfig.jwksUrl, jwks);
      }
      const { payload } = await jwtVerify(token, jwks, {
        issuer: issuerConfig.iss,
        audience: issuerConfig.audience,
        algorithms: EXTERNAL_ALGORITHMS,
        requiredClaims: ["exp"],
      });
      return toActor(payload, issuerConfig.rolesClaim);
    } catch (err) {
      if (err instanceof ActorResolutionError) throw err;
      throw new ActorResolutionError(err instanceof Error ? err.message : "token verification failed");
    }
  };
}

/**
 * Verifies a change token (`purpose: "password-change"`, local key, HS256) and
 * returns its subject, issue time and `tenant` claim (`undefined` when absent). Requires `sub`, `iat` and `exp` and
 * refuses a token older than 10 minutes. Raises `ActorResolutionError` on any
 * refusal. Reads no database: the caller compares `issuedAt` with the
 * account's cutoff.
 */
export async function verifyChangeToken(token: string, secret: string): Promise<{ userId: string; issuedAt: number; tenant: string | undefined }> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      issuer: LOCAL_ISSUER,
      algorithms: LOCAL_ALGORITHMS,
      requiredClaims: ["sub", "iat", "exp"],
      maxTokenAge: CHANGE_TOKEN_MAX_AGE,
    });
    if (payload.purpose !== CHANGE_TOKEN_PURPOSE) throw new ActorResolutionError("token is not a change token");
    if (typeof payload.sub !== "string" || !payload.sub || typeof payload.iat !== "number") {
      throw new ActorResolutionError("change token carries no subject or issue time");
    }
    return { userId: payload.sub, issuedAt: payload.iat, tenant: typeof payload.tenant === "string" ? payload.tenant : undefined };
  } catch (err) {
    if (err instanceof ActorResolutionError) throw err;
    throw new ActorResolutionError(err instanceof Error ? err.message : "token verification failed");
  }
}
