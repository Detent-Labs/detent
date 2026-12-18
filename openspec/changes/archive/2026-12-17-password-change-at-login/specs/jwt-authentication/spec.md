## ADDED Requirements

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
