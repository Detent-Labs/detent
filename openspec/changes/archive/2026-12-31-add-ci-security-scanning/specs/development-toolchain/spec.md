# Spec Delta

## MODIFIED Requirements

### Requirement: The CI workflow grants its token read access only

The hosted CI workflow SHALL grant its token read access to repository contents alone at workflow level. Every checkout step SHALL set `persist-credentials: false`. Every action SHALL pin to a full commit sha with a comment naming the release. Only the `codeql` job MAY add `security-events: write` and `actions: read` for SARIF upload. The workflow SHALL reference no secrets.

#### Scenario: The token reads contents alone

- **WHEN** a contributor reads the workflow file
- **THEN** top-level `permissions` declares `contents: read` alone
- **AND** no job other than `codeql` grants a wider permission

#### Scenario: The CodeQL job adds only SARIF upload permissions

- **WHEN** a contributor reads the `codeql` job permissions
- **THEN** the job declares `contents: read`, `security-events: write`, and `actions: read` alone

#### Scenario: A checkout leaves no token in the mounted repository

- **WHEN** a job checks out the repository
- **THEN** the step sets `persist-credentials: false`, keeping the token out of the checked-out `.git` directory

#### Scenario: Every action names a sha

- **WHEN** a step names an action with `uses`
- **THEN** the reference ends in a 40-character commit sha
- **AND** a trailing comment names the release that sha belongs to

#### Scenario: The workflow uses no secrets

- **WHEN** a contributor inspects `.github/workflows/check.yml`
- **THEN** no step or expression references `secrets.`

## ADDED Requirements

### Requirement: CI runs CodeQL static analysis

The hosted CI workflow SHALL run a `codeql` job on every push and pull request. The job SHALL analyze `javascript-typescript` with `build-mode: none` and upload results under category `/language:javascript-typescript`.

#### Scenario: CodeQL runs on every push and pull request

- **WHEN** a commit reaches GitHub through a push or a pull request
- **THEN** `.github/workflows/check.yml` runs the `codeql` job on `ubuntu-latest`
- **AND** the job checks out with `persist-credentials: false`
- **AND** the job runs pinned `github/codeql-action/init` and `github/codeql-action/analyze` actions for `javascript-typescript`

#### Scenario: CodeQL runs without a separate build step

- **WHEN** `github/codeql-action/init` initializes analysis
- **THEN** it passes `languages: javascript-typescript` and `build-mode: none`
- **AND** `github/codeql-action/analyze` passes `category: "/language:javascript-typescript"`

### Requirement: CI scans git history for leaked secrets

The hosted CI workflow SHALL run a `gitleaks` job on every push and pull request. The job SHALL fetch full git history and check a pinned MIT `gitleaks` archive against its SHA-256 digest before execution. It SHALL fail when `gitleaks git` finds an unallowlisted secret.

#### Scenario: Secret scanning covers full git history without secrets

- **WHEN** the `gitleaks` job runs on `ubuntu-latest`
- **THEN** checkout sets `fetch-depth: 0` and `persist-credentials: false`
- **AND** the job downloads the pinned `gitleaks` Linux x64 tarball, verifies its SHA-256 with `sha256sum -c`, and runs `gitleaks git --no-banner --redact .`
- **AND** the job references no `GITLEAKS_LICENSE` or other workflow secret

#### Scenario: Synthetic test fixtures stay narrowly allowlisted

- **WHEN** `.gitleaks.toml` allows a synthetic test fixture
- **THEN** the config extends the default ruleset with `useDefault = true`
- **AND** each allowlist entry scopes itself with `condition = "AND"` to the fixture path and exact commit or literal
- **AND** an unallowlisted credential anywhere in the repository fails the scan
