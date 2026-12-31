# Proposal

## Why

The 2026-08-18 code review opened finding DEP-1 because `.github/workflows/check.yml` runs no static analysis and no secret scanning. Dependabot checks dependency version drift alone. A leaked credential or a JavaScript and TypeScript vulnerability pattern can reach `main` without a CI failure.

## What Changes

- Add a `codeql` job to `.github/workflows/check.yml` for `javascript-typescript` with `build-mode: none`. Grant that job `contents: read`, `security-events: write`, and `actions: read` for SARIF upload.
- Add a `gitleaks` job to `.github/workflows/check.yml`. Fetch full git history (`fetch-depth: 0`). Download official MIT `gitleaks` `v8.30.1` and check its SHA-256 digest. Run `gitleaks git --no-banner --redact .`.
- Add `.gitleaks.toml` extending the default ruleset with three narrowly scoped allowlist entries for four pre-existing synthetic test fixtures in git history.
- Keep top-level workflow permissions at `contents: read`. Pin every action to a 40-character commit SHA with a release comment. Set `persist-credentials: false` on every checkout. Reference zero workflow secrets.
- Extend `test/gates.test.ts` to assert both jobs, the exact `codeql` permission exception, checkout settings, SHA pins, and the absence of `secrets.` references.
- Resolve DEP-1 in `docs/decisions.md`, move its entry word for word into `docs/decisions-archive.md`, and update `docs/current-state.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `development-toolchain`: add CodeQL static analysis and `gitleaks` secret scanning jobs to `.github/workflows/check.yml`, and allow job-level `security-events: write` and `actions: read` on `codeql` alone.

## Impact

- `.github/workflows/check.yml`
- `.gitleaks.toml`
- `test/gates.test.ts`
- `docs/decisions.md`, `docs/decisions-archive.md`, and `docs/current-state.md`
