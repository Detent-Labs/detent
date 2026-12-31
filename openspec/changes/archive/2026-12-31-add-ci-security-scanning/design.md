# Design

## Context

`docs/decisions.md` tracks one open finding from the 2026-08-18 code review: DEP-1. `.github/workflows/check.yml` stays the repository's single hosted CI workflow. Today it defines `host-gates`, `check`, and `e2e`.

`Detent-Labs` is a GitHub Organization. The official `gitleaks/gitleaks-action@v2` wrapper requires a commercial `GITLEAKS_LICENSE` secret on organization repositories. Adding a secret would break `check.yml`'s no-secrets invariant for fork pull requests. The upstream `gitleaks` CLI binary carries an MIT license and runs with zero secrets.

Running `gitleaks v8.30.1` across all 3,216 historical commits flags four pre-existing synthetic test fixtures:

- `test/fixtures/smtp-tls/key.pem` in commits `828e5786c2e8be260c028e0499c8e90cfa58aab5` and `1bbb9516e562a711959f88cdbba2da6a966bdaa6`: a self-signed `127.0.0.1` test key for STARTTLS handshake tests.
- `test/health.test.ts:80` in commit `30d0021d7430771bef709f7ae6e47b60312e51e6`: the literal `health-test-secret-0123456789abcd`.
- `test/auth-jwt.test.ts:13` in commit `d8aee9ea77baabe4990d7822eb38c1c6fb9db13a`: the literal `test-signing-secret-at-least-32-bytes-long`.

## Goals / Non-Goals

**Goals:**

- Run CodeQL static analysis for JavaScript and TypeScript on every push and pull request.
- Scan full git history for leaked credentials on every push and pull request.
- Keep `.github/workflows/check.yml` as the single hosted CI workflow with zero secrets.
- Guard the new jobs, permissions, pins, and no-secrets rule in `test/gates.test.ts`.

**Non-Goals:**

- Adding a second workflow file under `.github/workflows/`.
- Running `gitleaks` or CodeQL inside `.githooks/pre-push` or the devcontainer.
- Rewriting git history to remove the synthetic test fixtures.

## Decisions

**D1. Keep both jobs inside `.github/workflows/check.yml`.** `development-toolchain` requires one hosted CI workflow. Both jobs run on `ubuntu-latest` with no `needs:` dependency. Neither job delays `host-gates`, `check`, or `e2e`.

**D2. Narrow job-level permissions on `codeql` alone.** Top-level `permissions` stays `contents: read`. CodeQL SARIF upload needs `security-events: write` and `actions: read`. Only the `codeql` job declares that block. Every other job inherits `contents: read` alone. `test/gates.test.ts` enforces the exact set on `codeql` and rejects wider permissions on other jobs.

**D3. Use `build-mode: none` for `javascript-typescript`.** CodeQL analyzes JavaScript and TypeScript without a build step, avoiding a second Bun install on the runner. Both `github/codeql-action/init` and `github/codeql-action/analyze` pin to commit `536ab0cf61cdc964bbc218ac93b5274e7c297b2c` (`v4.39.7`).

**D4. Download and hash-verify the MIT `gitleaks` binary.** The `gitleaks` job checks out with `fetch-depth: 0` and `persist-credentials: false`. It downloads `gitleaks_8.30.1_linux_x64.tar.gz` into `$RUNNER_TEMP`, verifies SHA-256 `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb` with `sha256sum -c`, extracts `gitleaks`, and runs `gitleaks git --no-banner --redact .`. This avoids `GITLEAKS_LICENSE` and protects the runner from a tampered release archive.

**D5. Allowlist only the four synthetic test fixtures in `.gitleaks.toml`.** The file extends the default ruleset (`[extend] useDefault = true`). Each `[[allowlists]]` entry sets `condition = "AND"`. The TLS fixture matches both its exact path and its two commits. Each JWT test fixture matches both its exact path and its exact synthetic string. Any real secret added to those same files still triggers a failure.

**D6. Guard workflow invariants in `test/gates.test.ts`.** The existing `workflowProblems` checker extends to enforce `codeql` and `gitleaks`. It permits only the exact `codeql` permissions block. It checks `fetch-depth: 0` and SHA-256 verification on `gitleaks`, and forbids `secrets.` references in the workflow text.

## Risks / Trade-offs

- [GitHub Default Setup Code Scanning conflicts with workflow-based CodeQL.] If the repository enables Default Setup, the `codeql` job fails SARIF upload until an administrator switches to Advanced Setup.
- [Pinned `gitleaks` version does not auto-bump via Dependabot.] Dependabot bumps `actions/checkout` and `github/codeql-action`. `gitleaks` CLI bumps need a manual version and SHA-256 change.
- [A future synthetic test secret triggers `gitleaks`.] Contributors either choose a non-secret test placeholder or add a narrowly scoped `condition = "AND"` entry in `.gitleaks.toml` with a description.

## Migration Plan

This change alters no runtime code, schema, or database state. Merging activates the `codeql` and `gitleaks` jobs on every push and pull request. Rollback reverts the merge commit.

## Open Questions

None.
