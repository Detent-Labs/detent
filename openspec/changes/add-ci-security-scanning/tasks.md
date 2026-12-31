# Tasks

## 1. CI workflow and gitleaks config

- [ ] 1.1 Add the `codeql` and `gitleaks` jobs to `.github/workflows/check.yml` with pinned 40-character action SHAs, `persist-credentials: false`, `codeql` job permissions (`contents: read`, `security-events: write`, `actions: read`), and SHA-256 verified MIT `gitleaks` `v8.30.1`.
- [ ] 1.2 Add `.gitleaks.toml` with `useDefault = true` and `condition = "AND"` entries for the four synthetic test fixtures. Verify locally with `gitleaks` `v8.30.1` on the repo and on a planted fake AWS key in a temp dir.

## 2. Tests and records

- [ ] 2.1 Extend `test/gates.test.ts` to assert `codeql` and `gitleaks` jobs, exact `codeql` permissions, `fetch-depth: 0`, SHA-256 verification, SHA pins, `persist-credentials: false`, and zero `secrets.` references. Add rejecting fixtures for each rule.
- [ ] 2.2 Remove DEP-1 from `docs/decisions.md` and update the intro paragraph noting CQ-1, ARCH-1, TEST-1, and DEP-1 are all resolved. Move the DEP-1 entry word for word into `docs/decisions-archive.md`. Update `docs/current-state.md` Tooling summary and paths.

## 3. Verification

- [ ] 3.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer. All exit 0.
- [ ] 3.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped), `bun run test:tz`, and `bun run e2e`. Record exact results.
- [ ] 3.3 Run host gates `whitespace.sh`, `prose.sh`, and `machine-paths.sh` over `origin/main..HEAD`. All exit 0.
- [ ] 3.4 Answer the plain-language checklist (`.claude/rules/plain-language.md`) for any covered text touched, or state that none changed. Record the note here.
