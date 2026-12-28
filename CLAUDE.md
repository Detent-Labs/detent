# Workflow / BPM Platform: Project Context

## What this is
<!-- antislop: allow sentence-length negation-habit - other files cite the operator and surface sentence word for word -->

A TypeScript workflow/BPM platform for structured, form- and approval-driven
processes with explicit states: the engine plus its browser UI (`packages/web`).
Four areas serve the participant, the operator, the developer and the process
owner. Two terms carry no synonym: an **operator** is the admin area's audience,
and an authoring **surface** is what the studio presents.

The engine is headless and API-first, with no UI dependency. `packages/web`
reaches it only via the HTTP wrapper and exports map. An integration drives a
process with no browser. Keep UI concerns out of `src/`.

Direction: no-code and low-code authoring (`ROADMAP.md` stage 27). Builders
(canvas, form editor, plugin config, path guards, view overrides, migration
plans, templates) aim for no-code. An author types no CEL or JSON there.
Low-code stays first-class permanently: JSON surface, CEL input and
hand-authored bodies.

Three sites keep a raw input on purpose. A timer deadline infers to `string`.
An `Action.output` value reads `result` alone. The JSON surface is the escape
hatch for what no builder expresses. This direction relaxes no definition
contract rule. Every authoring surface produces the same JSON definition.

Paradigm: state-based FSM (NOT BPMN token flow). Steps (states) link via
explicit Paths (transitions). Engine, studio canvas and (rare) hand-authoring
share one serialized JSON artifact, the **definition contract**
(`src/schema/definition.ts`). Bare `contract` means a subprocess's
`ProcessContract`. Write `definition contract` when you mean the whole JSON
definition.

### Stage: pre-1.0, nothing deployed
No deployment, outside instance, or external `examples/` depends on this
engine. Conflicting with today's definition contract, Zod schema, or invariants
is fine when it yields a better shape. Changing one takes an OpenSpec change
plus a sweep of `examples/`, tests and `docs/authoring-guide.md`. Where the
right shape needs a contract change, propose it.

Two things stay fixed. Published versions are immutable, and instances pin
`{processId, version, definitionHash}`; engine correctness rests on it. The
mechanical gates stay mandatory.

### Hard v1 boundaries (need a deliberate decision to cross)
- One active step per instance (single FSM): no parallelism, AND-split/join, or multi-instance steps.
- Subprocesses are synchronous call-and-return only; no fan-out.
- Actions run async (post-commit). `blocking` stays reserved and unbuilt.

## The definition contract in brief
Full detail: `.claude/rules/process-contract.md` and
`.claude/rules/authoring-invariants.md`. They load for `src/schema`,
`src/engine`, `src/cel`, `src/validate.ts`, studio, `examples/` and `openspec/`.
Read both before proposing definition changes.
- The opaque `id` anchors stored references and instance state. A `key` is a
  slug with two readers. CEL reads a field as `data.<key>`. A view entry's
  `group` names a group field's `key`, and its `tab` names a key in the same
  view's `tabs`. A `label` is display text.
- `definitionHash` is the JCS hash of `ProcessBody` only. Published versions are
  immutable; instances pin `{processId, version, definitionHash}`.
- All conditions are CEL (`{ lang: "cel", src }`): pure, total, no `now()`; a
  raising guard means "no match", never a throw.
- State commits first; side effects dispatch via transactional outbox
  (at-least-once + idempotency key = effectively-once).
- A step's paths are all-manual XOR all-automatic. With 2+ automatic paths, each
  needs a unique `priority`; at most one guardless default, at the highest
  priority.
- Plugins (actions, data sources, assignment strategies) sit behind
  `{ type, config }` and resolve through a registry at PUBLISH time.

## Change workflow (OpenSpec)
Every non-trivial change goes through OpenSpec in `openspec/`:
propose -> specs/tasks -> implement -> verify -> archive. That covers new
capabilities, contract/schema changes and tooling/infra switches. Drive it with
`openspec-new-change` / `openspec-propose`, `openspec-apply-change` and
`openspec-archive-change`. Keep `openspec/config.yaml`'s `context:` current.

**`.claude/commands/opsx/` stays deleted.** Keep the skills; delete that folder
after each `openspec update` (no opt-out flag).

**Trivial fix = one file, no spec, no test.** Count files first.

**A UI change is never trivial.** Its delta targets the touched area's spec.
The area specs are `end-user-app` (`areas/app/`), `admin-app` (`areas/admin/`),
`reporting-app` (`areas/reporting/`), `unified-shell` (shell, login, routing,
chrome) and `form-ui` (renderer). Studio work uses specific specs
(`studio-canvas`, `studio-json-view`, `studio-form-editor`, `studio-publish`,
and the rest). `studio-app` owns the frame, nav and process list. Cross-cutting:
`spa-accessibility`, `ui-string-overrides`, `authored-content-localization`.
When a screen needs new data, add the API spec too (for example
`instance-query`, `admin-operations-api`).

**No phase is optional** (including `openspec-propose` and brainstorming). Run
`openspec-review-change` before `openspec-apply-change`, every time; apply
starts at zero open findings.

### Apply runs on subagent-driven-development
`superpowers:subagent-driven-development` replaces `openspec-apply-change` step
6 (no inline loop). The change's `tasks.md` is its plan. Each task gets one
fresh implementer and one reviewer; a fix loop caps at 5 rounds. A ledger sits
in `.superpowers/sdd/`, and a whole-branch review closes the run.

Every other phase stays OpenSpec's, and that final review replaces none of the
Verification checks. Finish verify -> sync -> archive before
`superpowers:finishing-a-development-branch` (archive precedes push). Carry five
facts in the dispatch:
- **Thin brief:** a `tasks.md` checkbox line is not enough; include the task text,
  `design.md`, and delta spec under `openspec/changes/<name>/specs/`. Exact
  values stay in those files.
- **No single-file test rerun** (see Conventions): run full `bun test` with
  `DATABASE_URL` set in the devcontainer; read verdicts off named failing tests.
- **Rulings stop at the definition contract:** `src/schema/definition.ts` and
  delta-spec rules need their own OpenSpec change, never a ruling.
- **Controller owns the branch:** create worktree/branch before Task 1. No
  subagent calls `EnterWorktree` (re-pins siblings).
- **Cut briefs with `awk` on `## N.`:** OpenSpec headings do not match the
  skill's `task-brief` script (`### Task N`).

## Verification (the gate before "done")
Call a change done only after every check below passes. Report each check's
actual output, never a bare "ran it":
- `bun run typecheck`, `bun run build`, then **full** `bun test` with
  `DATABASE_URL` set (both Conventions rules apply). `bun run check` runs
  `lint`, typecheck, build, suite, and `test:tz` (`TZ=Europe/Zurich`).
- Keep `bun test` (and phrases `scripts/openspec-review-check.ts` matches) on
  one unwrapped line in `tasks.md` Verification tasks; wrapping causes false
  Criticals.
- Prose and whitespace gates over the push range:
  `sh scripts/gates/range.sh < /dev/null | sh scripts/gates/prose.sh` and the
  same with `whitespace.sh`. Keep `< /dev/null` (`range.sh` falls back to
  `origin/main..HEAD`). Antislop skips `docs/articles/`; whitespace covers it.
  Empty stdin checks nothing (`prose.sh` exits 0). Run the gate rather than its
  probes by hand. Plain `git diff --check` misses CRLF because `.gitattributes`
  sets `eol=lf`; the script reads `git ls-files --eol`.
- Real browser for any UI change. Green suites missed an error dialog behind a
  modal, a stale result row and an `/admin/*` route collision. The file
  `docs/browser-checks.md` holds manual checks. The split rule of
  `development-toolchain` picks a `bun:test` assertion, an `e2e/` flow or a
  checklist entry.

## Enforced mechanically. Do not re-litigate these.
`.githooks/pre-push` runs these gates on every push. Never weaken patterns,
raise thresholds, or pass `--no-verify` (bypasses all gates at once). Fix the
file, or silence one wrong line in place with a reason.

| Rule | Script | Rejects |
|---|---|---|
| `pushed-whitespace` | `gates/whitespace.sh` | CR byte, trailing space, blank line at EOF in range |
| `changed-markdown-prose` | `gates/prose.sh` | rising antislop count in changed Markdown (except `docs/articles/`) |
| `no-machine-paths` | `gates/machine-paths.sh` | absolute home-directory path in a tracked file |
| `frozen-lockfile` | `gates/lockfile.sh` | manifest `bun.lock` cannot satisfy |
| `no-silent-green` | `gates/silent-green.sh` | no DB, too many skips/todos, too few passes, or unreadable summary |

First three run on the host (git + shell); last two run in the devcontainer.

`scripts/gates/skip-floor.txt` is a ratchet. Raise it only in the commit
adding the skip, naming why; todos count as skips.
`scripts/gates/pass-floor.txt` sets the minimum passing count. Lower it only in
a commit deleting tests. `no-silent-green` rejects missing `pass` or `Ran N
tests` lines, counts not matching N, or count lines after the last `Ran` line.

### Prose debt ratchet
`changed-markdown-prose` compares base vs tip antislop counts and blocks only
rises (live `openspec/specs/` carry thousands of old findings). Cleaning a
touched file stays the norm where cheap, but it is advisory. Prefer `<!-- antislop: allow <rule> -->` with a reason over
`allow-file`.

Four defect classes stay ungated on purpose. They are stale UI state after a
mutation, orphaned exports, stale roadmap status and off-by-one bounds. The
browser check covers the first. Reasoning: `openspec/changes/archive/*gate-recurring-defects*/design.md`.

## Repository layout
```
container/        Dockerfile; scripts/dev-pod.sh generates the Pod spec
src/schema/       the definition contract (Zod) and its compile helpers
src/cel/          CEL checking and evaluation
src/engine/       executor: store, outbox, transitions, timers, subprocess, drafts, migration
src/runtime/      Runtime API Layer (api.ts barrel)
src/http/         REST/JSON wrapper over Bun.serve, one route file per surface
src/auth/         ActorResolver seam, local accounts, login, roles, CLI
src/tenancy/      SaaS control plane: provisioning, tenant connections, CLI
src/handlers/     action handlers
packages/web/     the one browser package: shell, api, i18n, the four areas
packages/form-ui/ the shared step-form renderer; stays its own package
examples/ test/ e2e/  example definitions, bun:test suites, smoke flows
deploy/           engine and frontend images, nginx.conf
scripts/ docs/ openspec/  tooling and push gates; documentation; live specs and changes
package.json      Bun workspace root and the engine's exports map
```

## Where the rest lives
- `.claude/rules/`: `process-contract.md` (definition contract),
  `authoring-invariants.md` (validation), `ui-glossary.md` (one word per UI part),
  `plain-language.md` (reader-facing text).
- `docs/current-state.md`: subsystem paths and owning specs (no exported symbols).
- `docs/decisions.md`: open questions, unbuilt decisions, open review findings,
  refused simplifications. `docs/decisions-archive.md`: shipped reasoning.
  Dated reviews: `openspec/changes/archive/` (`2026-08-18-code-review-record/`,
  `2026-10-10-audit-record/`).
- `docs/authoring-guide.md`: definition contract guide for process authors.
- `ROADMAP.md`: stage status; `docs/roadmap-history.md` describes done stages
  (read it only for a stage the table sends you to).
- `README.md` (install, develop, deploy), `PRODUCT.md` (four audiences).
- `THIRDPARTY.md`: license notice (`bun run scripts/thirdparty.ts --write` after dep changes).
- `docs/openapi.yaml`: customer-facing HTTP surface (excluded routes too).
- `docs/runbooks/`: deployment config; backup/restore per tenant DB.
- `openspec/changes/archive/2026-08-30-field-model-type-format-control/field-model-redesign.md`:
  field model design record (no requirements).
- `DESIGN.md` (design tokens), `docs/browser-checks.md` (manual browser checks).

Code is the source of truth; prefer the knowledge graph below for "what does X do".

## Codebase memory (knowledge graph)
Index into `codebase-memory-mcp` with `index_repository` in `full` mode
(respects `.gitignore`). Index state is per-machine and outside the repo. Run
`list_projects` first: absent means "index it now", never "not found". Resolve
`project` from `list_projects` by `root_path`; never hardcode the slug.

For multi-file "who calls X" / "what does Y touch" queries, prefer `search_graph`,
`trace_path`, `get_code_snippet`, `query_graph`. Use `detect_changes` for
impact since a ref. After substantial changes, re-run `index_repository` in
`full` mode (never incremental).

## Conventions
- TypeScript strict, ESM.
- **Keep scratch files out of `tmp/`** (shared across worktrees). Use the
  session scratchpad. `tmp/` holds only the deploy stack, design-language
  reference, and `tmp/briefs/<change-name>.md`.
- Deliberate shortcuts in `src/` or `packages/` carry a `ponytail:` comment
  naming shortcut, ceiling, and upgrade entry point (`git grep -n 'ponytail:' -- src packages`;
  rule in `openspec/specs/push-gate-checks/spec.md`).
- **UI work in `packages/web` or `packages/form-ui` uses design skills first.**
  `impeccable` owns visual direction:
  - Proposal: `/impeccable shape <screen>` writes UX and layout to `design.md`.
  - Apply: the detector hook runs after `Edit`/`Write` under `packages/web/**`.
  - Browser check: `/impeccable critique <route>` and
    `/impeccable audit <route>`. `audit` automates a11y, responsive and perf
    checks. It leaves human-eye checks to you.
  - Skip `init`/`document` per change. Run `extract` on a second occurrence
    and `doctor` on `DESIGN.md` drift.
  - `.gitignore` excludes `impeccable` and both `.claude/settings*.json`; the
    detector hook lives in `settings.local.json`. Fresh machines and worktrees
    need `/impeccable hooks on`.
  - Also use Vercel skills (`web-design-guidelines`,
    `vercel-react-best-practices`, `vercel-composition-patterns`); do not
    default to plain React/CSS choices. Prefer semantic HTML5 elements
    (`<nav>`, `<main>`, `<button>`, `<dialog>`) over `<div>`/`<span>` soup.
  - Authority: `DESIGN.md` (tokens) and `.claude/rules/design-language.md`
    (prose). The `tmp/` reference may lag.
- Runtime/package manager/test runner: `bun` only (never npm/pnpm). Typecheck
  uses `tsc --noEmit` (`bun run typecheck`). `BUN_VERSION` in
  `container/Dockerfile`. Run all tooling in the devcontainer via
  `sh scripts/dev-exec.sh <cmd>` (see `devcontainer-exec` skill).
- **No `cd` prefix or shell variables in Bash commands.** Both trigger Claude
  Code manual approval (`Contains simple_expansion` / "cd-compound"). Bash
  starts at repo root. Use absolute paths outside repo and relative paths
  inside. Paste values directly instead of variables.
- PostgreSQL via `Bun.sql` (no driver dep); `DATABASE_URL` set by Pod spec.
- **Always run `bun test` with `DATABASE_URL` set.** DB suites are
  `test.skipIf(!DB)` and skip silently without it. Check skip and pass counts.
  Outside devcontainer, use Pod spec's `postgres:latest` major and credentials.
  Host gated run:
  `rtk test sh scripts/dev-exec.sh sh scripts/test-gated.sh bun test`. Exit 1
  with `0 fail` means the gate rejected (see `devcontainer-exec`).
- **Run the full suite, never single-file reruns.** DB suites share one DB and
  truncate in `beforeEach`. Concurrent runs contend and rotate the probe role
  password (`28P01`). Read verdicts off a *named* failing test.
- **Preload isolates the test DB.** `bunfig.toml` (`test/preload-db.ts`) appends
  `_test` to `DATABASE_URL` in `bun test`. It prints the name and creates the
  DB on demand. The dev server keeps the database `DATABASE_URL` names. The
  suite's `beforeEach` truncation of `definitions`, `instances`, `outbox`,
  `auth_users` and more never touches demo state.
- **Stop `bun run serve` before `bun test`.** Its outbox poller steals rows
  (measured: 3 red of 20 with server up, 0 of 20 without). Never point a server
  or seed at `_test`; keep the preload.
- **Never mutate, stash, or `git checkout` the shared working tree to test.**
  Mutation testing belongs on a copy.
- **Never use `git stash`, for any purpose.** Agents share this tree; commit to
  a branch.
- **Keep local merges into `main` fast-forward.** Post-commit hook rewrites
  `VERSION`; stray bumps or staged files block 3-way merges. Add no commit of
  your own to `main` first. Revert the local bump with
  `git checkout -- VERSION`, never commit it.
- **History rewrites state branch list first.** Before `git filter-branch` /
  `git filter-repo`, print `git branch -a` and name affected refs. Exclude
  backup branches explicitly.
- Comments state facts concisely; omit process history.
- Change the definition contract (`src/schema/definition.ts` / Zod)
  deliberately, in its own OpenSpec change. Write the rule delta down there.
  Never change it as a side effect of another task.
- New `ProcessBody` / `Step` fields need hand-kept mirrors in the same change.
  They include `KNOWN_KEYS` and `DRAFT_SHAPE` (`src/schema/draft-shape.ts`,
  test-enforced). They also include `PROPERTY_WORDS` and `OWNED_LISTS`
  (`changeSet.ts`) and the `sectionsFor.ts` arrays. Extend every test that
  lists keys or sections too.
  A `toContain` loop stays green when its list goes stale.
- If a change alters a rule `docs/authoring-guide.md` states, change the guide
  in the same commit.
- Every invariant ships with a test rejecting a violating input.
