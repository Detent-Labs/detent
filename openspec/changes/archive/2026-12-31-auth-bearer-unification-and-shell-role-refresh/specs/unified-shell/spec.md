# Spec Delta

## ADDED Requirements

### Requirement: Stale session writes never overwrite a rotated stored session

Before persisting an updated session from hydration, locale change, or profile save, the shell SHALL read storage again. If storage is empty, names another actor, or holds another token, the shell SHALL skip the write. Fresh logins and same-tab password replacements still write directly to storage.

#### Scenario: A tab with an older token skips writing back to storage

- **GIVEN** storage already holds a newer token for the signed-in actor
- **WHEN** another tab still holding the older token updates its locale or finishes account hydration
- **THEN** the shell leaves the newer token in storage unchanged

#### Scenario: A tab skips writing after storage was cleared

- **GIVEN** storage holds no session after a logout in another tab
- **WHEN** a stale tab finishes account hydration or saves a profile change
- **THEN** storage remains empty

#### Scenario: A matching stored session still receives updates

- **GIVEN** storage holds the same actor and token as the held session
- **WHEN** the actor changes locale or finishes account hydration
- **THEN** the shell writes the updated session to storage

### Requirement: The shell refreshes account roles on route change and HTTP 403

While signed in, the shell SHALL call `GET /account/me` on each route change. It SHALL also call it after an authenticated `403` response. Overlapping triggers for one token SHALL coalesce into a single request. When `roles`, `displayName`, or `locale` changes, the shell SHALL update the session and persist it if held. Unchanged responses SHALL keep the existing session reference.

#### Scenario: Removing a role on the server updates shell access on route change

- **GIVEN** a signed-in actor whose `system:admin` role is removed on the server
- **WHEN** the actor navigates to another route
- **THEN** the shell refreshes `GET /account/me` and updates the session's `roles`
- **AND** the account menu and route guard drop admin access without a reload

#### Scenario: An authenticated 403 triggers a role refresh

- **GIVEN** a signed-in actor whose role was removed on the server
- **WHEN** an authenticated API call answers `403`
- **THEN** the shell refreshes `GET /account/me` and updates the session's `roles`

#### Scenario: Unchanged account responses cause no extra session update

- **GIVEN** a signed-in actor whose `roles`, `displayName`, and `locale` match `GET /account/me`
- **WHEN** the actor navigates to another route
- **THEN** the shell keeps the existing session reference and performs no storage write
