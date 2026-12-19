## ADDED Requirements

### Requirement: A role change reaches the account's next request

A role assignment SHALL take effect on the account's next request. A token
issued before the assignment SHALL resolve to the account's current roles. The
`jwt-authentication` requirement "The account read supplies a local token's
roles" states how. A removed role SHALL refuse at once, and a granted role
SHALL admit at once.

The next login SHALL carry the current roles in the issued token's `roles`
claim too. A request already past the resolver keeps the rights it resolved.

#### Scenario: A token issued before a grant carries the new role

- **WHEN** a user logs in and then has a role granted
- **AND** that user presents the token issued before the grant to a route
  gated by that role
- **THEN** the route admits the request

#### Scenario: A token issued before a removal loses the role

- **WHEN** a user logs in holding a role, and then loses it
- **AND** that user presents the token issued before the removal to a route
  gated by that role
- **THEN** the response is `403`

#### Scenario: The next login carries the new roles

- **WHEN** that user logs in again after the grant
- **THEN** the issued token's `roles` claim holds the granted role

## REMOVED Requirements

### Requirement: A role change does not reach an already-issued token

**Reason**: The owner decided on 2026-09-23 (`decide-security-findings-before-1-0`, SEC-9) that a removed role must not stay effective until the token expires. The resolver now reads the roles of a locally issued token from the account on every request.

**Migration**: None. A grant or a removal now reaches the account's next request. "A role change reaches the account's next request" replaces this requirement.
