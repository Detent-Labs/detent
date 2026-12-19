<!-- antislop: allow-file passive-voice run-ons em-dash sentence-length paragraph-length trailing-negation negation-habit -->
<!-- The two MODIFIED blocks copy live jwt-authentication requirements, whose passive scenarios, dashes and long sentences predate this change. -->

## MODIFIED Requirements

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

## ADDED Requirements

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
