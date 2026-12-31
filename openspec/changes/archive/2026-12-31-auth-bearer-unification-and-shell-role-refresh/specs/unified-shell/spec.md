# Spec Delta

## ADDED Requirements

### Requirement: Stale session writes never overwrite a rotated stored session

Before persisting a changed session from hydration, locale choice, or profile save, the shell SHALL read storage again. If storage is empty, names another actor, or carries another token, the shell SHALL skip the write. Fresh logins and same-tab password replacements still write directly to storage.

#### Scenario: A tab with an older token skips writing back to storage

- **GIVEN** storage already holds a newer token for the signed-in actor
- **WHEN** another tab still holding the older token picks a locale or finishes account hydration
- **THEN** the shell leaves the newer token in storage unchanged

#### Scenario: A tab skips writing after logout clears storage

- **GIVEN** storage has no session after a logout in another tab
- **WHEN** a stale tab finishes account hydration or saves a profile change
- **THEN** storage remains empty

#### Scenario: A matching stored session still receives writes

- **GIVEN** storage holds the same actor and token as the held session
- **WHEN** the actor changes locale or finishes account hydration
- **THEN** the shell writes the changed session to storage

### Requirement: The shell refreshes account roles on route change and HTTP 403

While signed in, the shell SHALL call `GET /account/me` on each route change. It SHALL also call it after an authenticated `403` response. Overlapping triggers for one token SHALL coalesce into a single request. When `roles`, `displayName`, or `locale` changes, the shell SHALL replace the session and persist it if held. Unchanged responses SHALL keep the existing session reference.

#### Scenario: Removing a role on the server refreshes shell access on route change

- **GIVEN** an operator removes `system:admin` from a signed-in actor on the server
- **WHEN** the actor navigates to another route
- **THEN** the shell refreshes `GET /account/me` and replaces the session's `roles`
- **AND** the account menu and route guard drop admin access without a reload

#### Scenario: An authenticated 403 triggers a role refresh

- **GIVEN** an operator removes a role from a signed-in actor on the server
- **WHEN** an authenticated API call answers `403`
- **THEN** the shell refreshes `GET /account/me` and replaces the session's `roles`

#### Scenario: Unchanged account responses cause no extra session write

- **GIVEN** a signed-in actor whose `roles`, `displayName`, and `locale` match `GET /account/me`
- **WHEN** the actor navigates to another route
- **THEN** the shell keeps the existing session reference and performs no storage write
