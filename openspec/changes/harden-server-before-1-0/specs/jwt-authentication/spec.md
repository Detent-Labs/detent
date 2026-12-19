<!-- antislop: allow-file passive-voice run-ons -->
<!-- The MODIFIED block copies the live jwt-authentication requirement, whose passive scenarios and joined clauses predate this change. -->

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
