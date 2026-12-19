## MODIFIED Requirements

### Requirement: A grant takes effect on the next authorization call

A written grant SHALL take effect on the next gated call, with no restart and
no re-login. A revoked grant SHALL refuse on the next gated call.

The engine SHALL NOT cache a grant across requests. A grant rides in no token,
so nothing stale holds it.

A role change on a local account reaches the next request the same way. The
`admin-user-management` capability states that rule. A token from an external
issuer keeps the roles its claim carries until it expires.

#### Scenario: A fresh grant admits at once

- **WHEN** an operator writes a grant
- **AND** the holder at once calls the gated operation with an unchanged session
- **THEN** the engine authorizes the call

#### Scenario: A revoke refuses at once

- **WHEN** an operator revokes that grant
- **AND** the holder at once repeats the call with the same session
- **THEN** the response is `403`
