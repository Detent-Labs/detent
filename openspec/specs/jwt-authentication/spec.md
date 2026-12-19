# jwt-authentication Specification

## Purpose

The production-capable `ActorResolver` (`src/auth/jwt.ts`): bearer-token
extraction, `iss`-based verifier dispatch (the local signing key for
`iss: "bps"`, JWKS for any other configured issuer), signature/`exp`/`aud`
verification via `jose`, and claim-to-`Actor` mapping including a
per-issuer configurable roles claim. Both the local and JWKS branches
produce the same `Actor { id, roles }` shape, so a project-local account
(see the `local-user-accounts` capability) and an externally-issued
identity (e.g. Entra ID) are indistinguishable to everything downstream of
the resolver and are accepted simultaneously — adding an external IdP is a
config entry in `AUTH_ISSUERS`, not a rewrite. `AUTH_JWT_SECRET` /
`AUTH_ISSUERS`, read in the composition root (`src/http/server.ts`), select
this resolver over the non-production dev header resolver (see the
`actor-resolution` capability); the two are never active simultaneously.

## Requirements

### Requirement: A JWT ActorResolver ships as a production-capable implementation

The engine SHALL ship `jwtResolver(config)` in `src/auth/jwt.ts`, an
`ActorResolver` implementation suitable for production use. Given a request's
`Headers`, it SHALL read the bearer token from the `Authorization` header,
verify it, and resolve it to an `Actor { id, roles }`. It SHALL throw
`ActorResolutionError` for every credential it cannot verify, and SHALL NOT
return a placeholder or default `Actor`.

#### Scenario: A valid locally-signed token resolves to an Actor

- **WHEN** `jwtResolver` is called with headers carrying
  `Authorization: Bearer <token>` where the token is signed with the configured
  local key and is unexpired
- **THEN** it resolves to an `Actor` whose `id` is the token's `sub` claim
- **AND** with an account lookup, its `roles` come from the account read
- **AND** without one, its `roles` come from the token's roles claim

#### Scenario: A missing Authorization header is rejected

- **WHEN** `jwtResolver` is called with headers carrying no `Authorization`
  header
- **THEN** it throws `ActorResolutionError`

#### Scenario: A malformed bearer token is rejected

- **WHEN** `jwtResolver` is called with an `Authorization` header whose value is
  not a well-formed `Bearer <jwt>`
- **THEN** it throws `ActorResolutionError`

#### Scenario: An expired token is rejected

- **WHEN** `jwtResolver` is called with a correctly-signed token whose `exp`
  claim is in the past
- **THEN** it throws `ActorResolutionError`

#### Scenario: A wrongly-signed token is rejected

- **WHEN** `jwtResolver` is called with a token whose signature does not verify
  against the key configured for its `iss`
- **THEN** it throws `ActorResolutionError`

#### Scenario: A token with the wrong audience is rejected

- **WHEN** `jwtResolver` is called with a correctly-signed token whose `aud`
  claim does not match the audience configured for its issuer
- **THEN** it throws `ActorResolutionError`

### Requirement: The resolver dispatches on the token's iss claim

`jwtResolver` SHALL select its verifier from the token's `iss` claim. The
issuer `"bps"` SHALL verify against the local signing key. Any other issuer
SHALL verify against the JWKS configured for that issuer in `AUTH_ISSUERS`. An
`iss` matching no configured issuer SHALL throw `ActorResolutionError`. Both
branches SHALL produce the same `Actor { id, roles }` shape, so that local and
externally-issued identities are indistinguishable to everything downstream of
the resolver and are accepted simultaneously.

#### Scenario: An unknown issuer is rejected

- **WHEN** `jwtResolver` is called with a well-formed token whose `iss` is
  neither `"bps"` nor a configured issuer
- **THEN** it throws `ActorResolutionError`

#### Scenario: A JWKS-issued token resolves through the JWKS branch

- **WHEN** a keypair is generated, a JWKS is built from its public key, an
  issuer entry pointing at that JWKS is configured, and a token is issued with
  the private key
- **THEN** `jwtResolver` verifies that token through the JWKS branch and
  resolves it to the expected `Actor`

#### Scenario: Local and external issuers are accepted in the same configuration

- **WHEN** the resolver is configured with both a local signing key and an
  external issuer entry
- **THEN** a token from either issuer resolves to an `Actor`, with no
  configuration switch selecting one over the other

### Requirement: Claims map to Actor via a configurable roles claim

`jwtResolver` SHALL map the token's `sub` claim to `Actor.id` and the claim
named by the issuer's configured `rolesClaim` to `Actor.roles`. A token
carrying no such claim SHALL resolve to `roles: []` rather than being rejected.
The `sub` mapping applies identically to every issuer, local or external —
`IssuerConfig`
(`src/auth/jwt.ts`) has no per-issuer subject-claim field, only `iss`,
`jwksUrl`, `audience`, `rolesClaim` and `tenant`. NOT YET BUILT: for an external identity
provider whose `sub` is not a stable, non-PII subject identifier (e.g. Entra
ID, where the stable identifier is the `oid` claim, not `sub`), `Actor.id`
today is whatever that provider's `sub` contains — there is no configurable
subject-claim override to point at `oid` instead. A deployment integrating
such a provider must currently ensure its `sub` claim is already the value
this system should use as the actor's identity; this is a known gap, not a
guarantee the code enforces.

The roles mapping applies to every external issuer. It applies to a locally
issued token only when the resolver has no account lookup. With one, the
requirement "The account read supplies a local token's roles" sets
`Actor.roles`.

#### Scenario: The configured roles claim populates Actor.roles

- **WHEN** an issuer is configured with `rolesClaim: "groups"` and a token
  carries `groups: ["employee", "finance-approver"]`
- **THEN** the resolved `Actor.roles` is `["employee", "finance-approver"]`

#### Scenario: A token with no roles claim resolves to empty roles

- **WHEN** a valid token carries no claim under the configured `rolesClaim`
- **THEN** the resolved `Actor.roles` is `[]`

### Requirement: Environment configuration selects the JWT resolver over the dev resolver

The composition root (`src/http/server.ts`) SHALL read `AUTH_JWT_SECRET` (the
local signing key) and `AUTH_ISSUERS` (a JSON array of
`{iss, jwksUrl, audience, rolesClaim}` plus an optional `tenant`), following the same convention as
`DATABASE_URL` and `CORS_ALLOWED_ORIGINS`. If either variable is set, the JWT
resolver SHALL be the server's `ActorResolver` and `devHeaderResolver` SHALL
NOT be. The two SHALL NEVER be active simultaneously. A malformed
`AUTH_ISSUERS` value SHALL fail server startup rather than silently disabling
issuers.

If **neither** variable is set, the server SHALL fail to start unless
`ALLOW_INSECURE_DEV_AUTH=1` is set explicitly. That flag — and only that
flag — selects `devHeaderResolver`. Doing so SHALL emit a startup warning
naming the trusted headers and stating that authentication is disabled.
Selecting the unsigned-header resolver is therefore always a recorded
decision, never the consequence of an omitted variable. The error message
SHALL name `AUTH_JWT_SECRET`, `AUTH_ISSUERS` and the flag. This lets the
operator tell which of the three they meant.

No call site SHALL be able to reach `devHeaderResolver` by omission.
`createServer`'s `resolver` parameter SHALL have no default. Whoever
constructs a server SHALL always pass a resolver deliberately.

When `AUTH_JWT_SECRET` is set, it SHALL encode (UTF-8) to at least 32 bytes.
This is the output size of the HMAC-SHA-256 the local `HS256` tokens use. A shorter
value SHALL fail startup with an error naming the variable. This is the same
fail-loud treatment a malformed `AUTH_ISSUERS` value already gets. The same
validated value SHALL also be the login route's signing key. The
verification key and the issuing key therefore cannot diverge.

#### Scenario: No auth environment and no flag fails startup

- **WHEN** the server starts with neither `AUTH_JWT_SECRET` nor `AUTH_ISSUERS`
  set, and `ALLOW_INSECURE_DEV_AUTH` unset or not `1`
- **THEN** startup fails with an error naming both variables and the flag, and
  no server listens

#### Scenario: The explicit flag selects the dev resolver, loudly

- **WHEN** the server starts with no auth variables and
  `ALLOW_INSECURE_DEV_AUTH=1`
- **THEN** the active resolver is `devHeaderResolver`, a warning is emitted at
  startup stating that authentication is disabled and that `X-Actor-*` headers
  are trusted verbatim, and header-based requests behave exactly as before

#### Scenario: A signing key activates the JWT resolver

- **WHEN** the server starts with `AUTH_JWT_SECRET` set to a value of at least
  32 encoded bytes
- **THEN** the active resolver is the JWT resolver, and a request carrying only
  `X-Actor-Id` is rejected

#### Scenario: A too-short signing key fails startup

- **WHEN** the server starts with `AUTH_JWT_SECRET` set to a value shorter
  than 32 encoded bytes
- **THEN** startup fails with an error naming `AUTH_JWT_SECRET`, and no server
  listens — the value is not accepted with a warning

#### Scenario: Issuers alone activate the JWT resolver

- **WHEN** the server starts with `AUTH_ISSUERS` set and `AUTH_JWT_SECRET`
  unset
- **THEN** the active resolver is the JWT resolver and only externally-issued
  tokens are accepted

#### Scenario: Malformed issuer configuration fails startup

- **WHEN** the server starts with an `AUTH_ISSUERS` value that is not a JSON
  array of valid issuer entries
- **THEN** startup fails with an error naming the configuration variable

#### Scenario: An issuer entry may name a tenant

- **WHEN** the server starts with an `AUTH_ISSUERS` entry that carries
  `tenant: "acme"`
- **THEN** startup parses the entry and keeps the tenant

#### Scenario: A tenant that is not a string fails startup

- **WHEN** the server starts with an `AUTH_ISSUERS` entry whose `tenant` is a
  number
- **THEN** startup fails with an error naming the configuration variable

#### Scenario: A server cannot be constructed without choosing a resolver

- **WHEN** `createServer` is called
- **THEN** its `resolver` argument is required — omitting it is a type error,
  not a silent selection of the unsigned-header resolver

### Requirement: The resolver re-reads the account behind every locally issued token

For a token whose `iss` is the local issuer, the resolver SHALL look the
subject up in the account directory. It SHALL do so on every resolution. A
subject the directory holds as disabled SHALL raise `ActorResolutionError`.
The HTTP wrapper answers that error with `401`. A subject the directory does
not hold at all SHALL raise the same error. A deleted account is not a live
one.

The lookup is one indexed read by `user_id`, against a table that stays small
by construction. The resolver SHALL NOT cache the answer. A cached answer
would restore the gap this requirement closes. It would hold that gap open
for as long as the entry lives.

An externally issued token SHALL keep today's behavior. Its identity provider
owns revocation, and this engine holds no directory entry for that subject.

The window this closes is not zero. The resolver runs once per request, ahead
of the route handler. A request that has already passed it SHALL run to the
end under the rights it resolved. Every request that starts after the disable
commits SHALL get `401`.

The window is therefore the duration of one request in flight. This design
cannot make it shorter. A shorter one would need a second directory read
partway through a request, and no such read exists.

An action already in the outbox SHALL keep delivering after the disable. The
delivery worker resolves no actor. It claims a due row and calls that row's
handler (`src/engine/outbox.ts`). The disable reaches the requests an account
makes. It does not reach the side effects that account's earlier requests
enqueued.

#### Scenario: A disabled account loses a live session

- **WHEN** an operator disables an account, and a request then arrives
  carrying that account's unexpired locally issued token
- **THEN** the resolver raises `ActorResolutionError`, and the request gets
  `401`

#### Scenario: An enabled account keeps its session

- **WHEN** a request arrives carrying a valid locally issued token for an
  account the directory holds as enabled
- **THEN** the resolver returns the `Actor` it returns today

#### Scenario: A deleted account loses a live session

- **WHEN** a request arrives carrying a valid locally issued token whose
  subject no longer appears in the directory
- **THEN** the resolver raises `ActorResolutionError`

#### Scenario: An externally issued token skips the directory

- **WHEN** a request arrives carrying a token from a configured external
  issuer
- **THEN** the resolver verifies it against that issuer's key set alone, and
  reads no directory entry

#### Scenario: A request already past the resolver keeps its rights

- **WHEN** an actor holding `system:admin` disables its own account through
  `POST /admin/users/:id/disable`
- **THEN** that request answers `200` and writes the row, and the next request
  carrying the same token answers `401`

#### Scenario: An action enqueued before the disable still delivers

- **WHEN** an account's submission enqueues an outbox row, and an operator
  disables that account before the worker claims it
- **THEN** the worker delivers that row, and no directory read stands between
  the row and its handler

### Requirement: The composition root wires the account lookup

`resolveAuthResolver` (`src/http/server.ts`) SHALL take the database handle.
It SHALL give the resolver it builds a lookup that reads `auth_users` through
that handle. A resolver this function returns SHALL therefore apply the
requirement above. Without this, that requirement states a capability
`jwtResolver` carries and no deployment uses.

`jwtResolver` without such a lookup SHALL keep today's behavior and read no
directory. That is the shape a unit test uses. It is also the shape any
caller holding no database uses.

#### Scenario: The server's own resolver reads the directory

- **WHEN** `resolveAuthResolver` builds a resolver from `AUTH_JWT_SECRET`,
  and a request carries a locally issued token for a disabled account
- **THEN** the resolver raises `ActorResolutionError`

#### Scenario: A resolver built without the lookup reads no directory

- **WHEN** a caller builds a resolver from `jwtResolver` with a local signing
  key and no account lookup
- **AND** a request carries a valid locally issued token
- **THEN** the resolver returns an `Actor` and issues no query

### Requirement: A locally-issued token names its tenant

A token this engine issues SHALL carry a `tenant` claim holding the key of the
tenant whose database authenticated the account.

`LOCAL_ISSUER` SHALL stay one constant. Every deployment issues under the same
issuer, so the issuer cannot name a tenant and the claim must.

An externally-issued token SHALL NOT select its tenant through any claim. It
SHALL resolve to the tenant that its issuer's `AUTH_ISSUERS` entry names.

A token whose `tenant` claim names no listed tenant SHALL fail the same way an
unverifiable token fails.

#### Scenario: A local token carries the tenant that authenticated it

- **WHEN** an account in tenant `acme` logs in
- **THEN** its token carries `tenant` set to `acme`

#### Scenario: An external token resolves by issuer

- **WHEN** a token arrives from a configured external issuer
- **THEN** its tenant is the one that issuer's `AUTH_ISSUERS` entry names, whatever claims the token carries

#### Scenario: A single-tenant deployment ignores the claim

- **WHEN** the server runs with SaaS mode off
- **THEN** a token verifies whether or not it carries the claim

### Requirement: The account-liveness check takes its database per call

The resolver's account-liveness callback SHALL take the database as an argument
of the call, not of the resolver's construction.

An actor's liveness is a fact of that actor's own tenant. A callback bound to
one database at construction would check the wrong directory for every tenant
but one.

#### Scenario: The check reads the actor's own tenant

- **WHEN** an actor from tenant `acme` presents a locally-issued token
- **THEN** the liveness check reads `acme`'s account directory

#### Scenario: A disabled account still ends its session
- **WHEN** an operator disables an account whose token has not expired
- **THEN** the server refuses that account's next request

### Requirement: The resolver fixes the signature algorithms it accepts

The local branch SHALL accept `HS256` only. The external branch SHALL accept
the asymmetric algorithms only: `RS256`, `RS384`, `RS512`, `PS256`, `PS384`,
`PS512`, `ES256`, `ES384`, `ES512`, `EdDSA` and `Ed25519`. A token signed with
any other algorithm SHALL throw `ActorResolutionError`.

#### Scenario: A locally-issued token signed with HS512

- **WHEN** `jwtResolver` gets a token of the local issuer
- **AND** its header names `HS512` and the configured local key signed it
- **THEN** it throws `ActorResolutionError`

#### Scenario: An external token signed with an HMAC algorithm

- **WHEN** `jwtResolver` gets a token of a configured external issuer
- **AND** its header names `HS256`
- **THEN** it throws `ActorResolutionError`

### Requirement: An external token needs an expiry

The external branch SHALL need the `exp` claim. A token of a configured
external issuer with no `exp` SHALL throw `ActorResolutionError`. An identity
provider that omits `exp` then cannot produce a token that never expires.

#### Scenario: An external token with no exp

- **WHEN** `jwtResolver` gets a correctly-signed token of a configured
  external issuer
- **AND** the token has no `exp` claim
- **THEN** it throws `ActorResolutionError`

#### Scenario: An external token with exp still resolves

- **WHEN** the same token has an `exp` in the future
- **THEN** it resolves to an `Actor`

### Requirement: The resolver refuses a locally signed token that names a purpose

The resolver SHALL raise `ActorResolutionError` for a locally signed token
that carries a `purpose` claim, whatever the claim's value. The HTTP wrapper
answers it with `401`. A token with a purpose serves one route, and
that route verifies it itself.

An externally issued token SHALL keep today's behavior. The resolver reads no
`purpose` claim from it.

#### Scenario: A change token resolves no actor

- **WHEN** a request carries a valid locally signed token with
  `purpose: "password-change"`
- **THEN** the resolver raises `ActorResolutionError`

#### Scenario: An external token with a purpose claim still resolves

- **WHEN** a valid token from a configured external issuer carries a
  `purpose` claim
- **THEN** the resolver returns its `Actor`

### Requirement: The resolver refuses a token issued before the account's session cutoff

The per-request account read SHALL also compare the token's `iat` claim with
the account's session cutoff from `password-lifecycle`. A token issued before
the cutoff SHALL raise `ActorResolutionError`, as a disabled account does. A token with no
`iat` claim SHALL count as issued before any cutoff.

The comparison SHALL stay inside the one indexed read the resolver already
makes, with no cache. An account with no cutoff SHALL keep today's behavior.

#### Scenario: The resolver refuses a token from before a password write

- **WHEN** an account's session cutoff lies after its token's `iat` claim
- **THEN** the resolver raises `ActorResolutionError`

#### Scenario: A token from the cutoff's own second resolves

- **WHEN** a token's `iat` claim equals the account's session cutoff
- **THEN** the resolver returns the `Actor`

#### Scenario: An account with no cutoff keeps its sessions

- **WHEN** an enabled account has no session cutoff
- **THEN** a valid token of that account resolves

### Requirement: The account read supplies a local token's roles

For a locally issued token, the per-request account read SHALL return the
account's stored roles as well. The resolved `Actor.roles` SHALL be those
roles, and the token's own roles claim SHALL count for nothing. The roles
SHALL come from the same indexed read that checks liveness, with no cache.

An externally issued token SHALL keep the roles its issuer's claim carries.
A resolver with no account lookup SHALL keep the token's claim, the shape a
unit test uses.

#### Scenario: A role removed after login no longer admits

- **WHEN** an account logs in holding `system:admin`
- **AND** an operator removes `system:admin` from that account
- **AND** the account presents the token issued before the removal to a route
  gated by `system:admin`
- **THEN** the response is `403`

#### Scenario: A role granted after login admits at once

- **WHEN** an account logs in without `system:developer`
- **AND** an operator grants it `system:developer`
- **AND** the account presents the token issued before the grant to a route
  gated by `system:developer`
- **THEN** the route admits the request

#### Scenario: An external token keeps its claim

- **WHEN** a token from a configured external issuer resolves
- **THEN** `Actor.roles` holds the issuer's claim, and the resolver reads no
  account directory
