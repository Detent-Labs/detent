<!-- antislop: allow-file passive-voice -->
# development-toolchain

## Purpose

Defines the project's standard runtime, package manager, test runner and
typecheck tool. Also defines how a contributor installs, tests, typechecks and
builds the project.

## Requirements

### Requirement: Bun is the standard toolchain
The project SHALL use Bun as its runtime, package manager and test runner. The
Bun workspace is rooted at the repository root. Dependencies MUST be installed
with `bun install`, and tests MUST run with `bun test`. The project
MUST NOT depend on pnpm, corepack, tsx, or vitest, in the root package or in
any workspace member.

#### Scenario: Installing dependencies
- **WHEN** a contributor runs `bun install`
- **THEN** dependencies resolve from the root `package.json` and every
  workspace member's `package.json`, and a single `bun.lock` file is
  produced at the repo root

#### Scenario: Running the test suite
- **WHEN** a contributor runs `bun test` from the repo root
- **THEN** the schema-invariant suite executes and passes

#### Scenario: No legacy tooling remains
- **WHEN** the root `package.json` or any workspace member's
  `package.json` is inspected
- **THEN** none declares a `packageManager` pin, and none declares a
  `tsx` or `vitest` dev dependency

#### Scenario: A workspace member's local dependency resolves without a registry fetch
- **WHEN** a workspace member declares a local, non-registry dependency
- **AND** that dependency is `workspace:*` on another member, or `file:` on the
  workspace root, which the `workspaces` glob does not match
- **THEN** `bun install` links it from the local filesystem rather than
  fetching it from a registry

### Requirement: The suite runs against a database no other process drives

A `bun test` run SHALL use a database of its own, separate from the one
`bun run serve`, `bun run seed` and the auth CLI use. The test database SHALL
be derived from `DATABASE_URL`, by appending `_test` to its database name. A
name that already ends in `_test` SHALL stay unchanged. The database SHALL be
created on demand when it does not exist.

The choice SHALL happen in a `bun test` preload, wired through the
repository-root `bunfig.toml`. It SHALL NOT depend on a caller running a
particular script name.

That wiring reaches every `bun test` started from the repository root, which
is what both gates and the documented workflow do. Bun reads `bunfig.toml`
from the working directory, so a run started inside a package directory does
not get the preload. No suite under `packages/*/test/` touches a database
today, and none SHALL: a DB-backed suite belongs in `test/`.

The reason is measured, not theoretical. The HTTP server starts background
pollers through `startEngine`, one claiming outbox rows every 500 ms. Against
one shared database those pollers take rows the suite is driving. Twenty runs
with a dev server up produced three red runs. Twenty with none produced zero.

Separation SHALL hold in both directions. A test run SHALL NOT truncate the
tables a dev server, a seed or a browser session is using.

When `DATABASE_URL` is unset, the preload SHALL leave it unset. The DB-backed
suites then skip, as they do today, rather than failing on a derived name.

#### Scenario: A test run does not touch the development database

- **WHEN** the suite runs while a dev server drives the development database
- **THEN** the suite's writes land in the `_test` database, and the
  development database keeps its rows

#### Scenario: The test database is created on demand

- **WHEN** the suite runs and the `_test` database does not exist
- **THEN** it is created, and the run proceeds

#### Scenario: No connection string still skips rather than fails

- **WHEN** the suite runs with `DATABASE_URL` unset
- **THEN** the DB-backed suites skip, and no derived database name is used

### Requirement: A run names the database it used

Each `bun test` run SHALL print the database it connected to, before the
first suite runs. A run against the wrong database is then visible at once,
in either direction.

#### Scenario: The run states its database

- **WHEN** the suite starts with `DATABASE_URL` set
- **THEN** its output names the database the run will use

### Requirement: The push gate runs against the checkout it pushes

The pre-push hook SHALL run its checks inside the devcontainer that
bind-mounts the checkout the push comes from. A hook reaching another
checkout's container reports on files the push does not carry. Its result then
says nothing about the branch it gates.

The hook SHALL take the container's identity from the derivation
`worktree-isolation` specifies. It SHALL NOT name a pod or a container itself.
The same rule holds for every gate the hook runs inside the container.

This refines the container placement "Every push runs the toolchain's checks
against a real database" already mandates. That requirement puts the checks in
a container. This one says which container.

#### Scenario: A worktree's push compiles that worktree

- **WHEN** a developer pushes from a linked worktree carrying a type error the
  main checkout lacks
- **THEN** the gate reports that type error and refuses the push

#### Scenario: Another checkout's state does not reach the gate

- **WHEN** a developer pushes from a linked worktree while another checkout
  carries a type error
- **THEN** the gate does not report the other checkout's type error

### Requirement: Typechecking remains tsc-based
Because Bun does not typecheck, type safety SHALL be enforced by
`tsc --noEmit`. The engine package keeps its own `typecheck` script
covering `src` and `test`. Every other workspace member SHALL declare its own
`typecheck` script and `tsconfig.json`. A member-specific compiler setting, a
DOM or JSX lib for example, SHALL NOT go in the engine's `tsconfig.json`.

The root `typecheck` script runs via `bun run typecheck`. It SHALL run the engine's
own check and every workspace member's `typecheck` script. It SHALL fail when
any one of them fails.

#### Scenario: Typecheck a valid tree
- **WHEN** a contributor runs `bun run typecheck` on a valid source tree
- **THEN** `tsc` checks `src` and `test` under strict mode and reports no error
- **AND** every workspace member's own `typecheck` script runs and reports none

#### Scenario: A workspace member's type error fails the root command
- **WHEN** `packages/web` (or any other workspace member) has a type
  error
- **THEN** running `bun run typecheck` from the repo root fails, even if
  the engine package's own `src`/`test` types are clean

### Requirement: Each frontend package serves on a fixed, distinct dev port

Every workspace package that ships a Vite dev server SHALL pin its own port in
its `vite.config.ts`. It SHALL fail to start rather than fall back to a
different one. Each package takes one port, and that port stays stable across
contributors and machines:

| package | port |
|---|---|
| `packages/web` | 5173 |

Exactly one package ships a dev server, so the table holds one row. The rule
stays per package rather than a single constant. A second browser package
would have to satisfy it too.

That port is the one the dev server listens on inside its container. Its host
address is the port `worktree-isolation` derives for the checkout. A main
checkout keeps the listening port as its host address.

Where the two numbers differ, the package's own config must carry one
consequence. The browser reaches the dev server on the host address, so the
hot-reload socket opens on that number. The package SHALL read that
number from the environment, as `PORT_VITE`. It SHALL NOT assume it equals the
listening port. The devcontainer SHALL carry `PORT_VITE` in the environment of
the container the dev server runs in.

Pinning alone is not enough. Without a strict-port setting, Vite serves on the
next free port whenever another process holds the configured one. That
reintroduces the start-order dependence the fixed assignment removes. A
conflict MUST surface as a startup error a contributor can act on.

#### Scenario: Starting one dev server

- **WHEN** a contributor runs `bun run dev` in the frontend package
- **THEN** the dev server listens on its assigned port, and on no other port

#### Scenario: Starting every dev server together

- **WHEN** a contributor starts every frontend dev server, which is now one
- **THEN** every area is reachable under its prefix on that one port, in any
  order
- **AND** no second dev server exists to start, so no start-order dependence
  remains

#### Scenario: An occupied port fails loudly

- **WHEN** the assigned port is already in use by another process
- **THEN** that dev server exits with a port-in-use error instead of binding
  a different port

#### Scenario: Hot reload reaches the published address

- **WHEN** a browser loads the dev server of a worktree whose host address
  differs from the listening port
- **THEN** the hot-reload socket connects to the host address, and a saved
  file reaches the browser with no manual reload

### Requirement: The devcontainer permits every frontend dev origin

The devcontainer's `CORS_ALLOWED_ORIGINS` value SHALL list the
`http://localhost:<port>` origin of every frontend package's dev server. Each
of them can then call the engine's HTTP wrapper from a browser, with no
per-contributor setting change.

It SHALL list the `http://127.0.0.1:<port>` origin of that same dev server too.
The manual checklist mandates that address. The bring-up publishes every port
on the IPv4 loopback address alone. A browser following the checklist sends an
origin the first form does not cover. One browser package therefore
contributes two entries.

In a checkout whose host address differs from the listening port, the
allowlisted origin SHALL carry the host address `worktree-isolation` derives.
The browser reaches the dev server there, so that address is the origin the
request arrives with.

The value MUST use the allowlist form that `configurable-cors-origins` already
specifies, a comma-separated origin list. It MUST NOT use the `*` wildcard.
That wildcard would work today. It is also mutually exclusive with the
credentialed CORS a future cookie-backed `ActorResolver` would need.

A change that alters a package's assigned port SHALL carry the matching
allowlist change. So SHALL one that adds or removes a frontend package.

#### Scenario: Any frontend calls the engine from a browser

- **WHEN** a browser on the assigned dev origin issues a
  cross-origin request to the engine running in the devcontainer
- **THEN** the response carries `Access-Control-Allow-Origin` echoing that
  origin, along with `Vary: Origin`

#### Scenario: An unlisted origin is still refused

- **WHEN** a browser on an origin absent from the allowlist issues the same
  request
- **THEN** no `Access-Control-Allow-Origin` header is emitted and the browser
  blocks the response, unchanged from the behavior
  `configurable-cors-origins` specifies

#### Scenario: Adding a frontend package

- **WHEN** a frontend workspace package is added
- **THEN** its assigned dev origin is added to `CORS_ALLOWED_ORIGINS` in the
  same change that adds it

#### Scenario: Removing a frontend package

- **WHEN** a frontend workspace package is deleted
- **THEN** its origin is removed from `CORS_ALLOWED_ORIGINS` in the same
  change that deletes it

#### Scenario: The allowlist carries a worktree's browser origin

- **WHEN** a checkout whose derived host address differs from the listening
  port brings its stack up
- **THEN** `CORS_ALLOWED_ORIGINS` names that host address, under both
  `localhost` and `127.0.0.1`

### Requirement: The frontend's production bundle builds

The repository SHALL carry a root `build` script. That script SHALL build every
workspace package that ships a bundle. Today one package does, `packages/web`.

The root `check` command SHALL run that build. It SHALL run it after the
typecheck and before the suite. Cheapest first is the order the pre-push hook
already keeps across its three stages, and this holds to it.

The placement in `check` covers both paths at once. The hook runs `check` in
the devcontainer, so a push runs the build. A contributor runs the same command
by hand, so manual verification runs it too.

A build that stops SHALL stop the push, on the terms of a failing typecheck.

The build SHALL be the command that ships the frontend, rather than a detector
beside it. No script for this belongs under `scripts/gates/`. Those scripts hold
detectors this repository wrote, each because no off-the-shelf command covers
its class. Here one does, and it names the file, the line and the reason.

Nothing else in the repository bundles. `tsc` typechecks and emits no bundle.
`bun test` resolves modules by its own rules. So a construct the build target
lacks passes both of them.

On 2026-08-06 that gap let a frontend reach `main` that does not build.
`packages/web/src/main.tsx` carried a top-level `await`. Vite's default target
is `es2020` and `chrome87`, and neither one has it. The typecheck reported
green. The full suite reported green, all 2070 tests. All six push gates
reported green.

A build script SHALL NOT run for a package that ships source only. One such
package is `packages/form-ui`, and the workspace filter skips it.

#### Scenario: A push builds the frontend

- **WHEN** a contributor pushes with the devcontainer up
- **THEN** the hook runs the production build in the container, after the
  typecheck and before the suite

#### Scenario: A construct the target lacks blocks the push

- **WHEN** a change adds source the build target cannot carry, and the
  typecheck and the suite both report green
- **THEN** the build stops, and the push does not proceed

#### Scenario: Manual verification runs the same build

- **WHEN** a contributor runs `bun run check` by hand
- **THEN** that run builds the frontend, the same way the hook does

#### Scenario: A source-only package needs no build

- **WHEN** the root build script runs over the workspace
- **THEN** it builds `packages/web`, skips `packages/form-ui`, and reports
  success

### Requirement: Every push runs the toolchain's checks against a real database

The repository SHALL carry a `pre-push` hook, under a committed hooks
directory. It SHALL run five things before a push leaves the machine. Those
are the linter, the repo-wide typecheck, the production build, the full test
suite, and the mechanical gates `push-gate-checks` specifies.

The repository SHALL enable that hook itself. A `prepare` script in the root
`package.json` SHALL point `core.hooksPath` at the committed hooks directory,
and `bun install` SHALL run it. No clone SHALL need a contributor to type
that configuration by hand. A clone where nobody typed it is a clone that
pushes with no gate, and reports nothing about it.

The script SHALL succeed where no git repository exists, and where `git` is
absent. The production image builds from a copied tree with no `.git`
directory, and its `bun install` must not fail on this.

The script SHALL ask `git` for the repository. It SHALL NOT test the
filesystem for a `.git` directory. In a linked worktree `.git` is a file
holding a pointer, so a directory test answers false inside a real repository.
This repository works in such worktrees.

`core.hooksPath` SHALL point at the whole hooks directory, so it arms
`post-commit` beside `pre-push`. The script SHALL print what it wrote, so an
install that arms both says so.

The hook SHALL run the checks **inside the devcontainer**. It SHALL NOT run them on the host.
That placement is what makes the checks meaningful. The gates that need only git
and a shell are the exception. They run on the host, before the container starts,
as `push-gate-checks` specifies.

Two properties come with it. `DATABASE_URL` is already set there, so the
DB-backed suites run instead of skipping. The Bun version is the one
`BUN_VERSION` pins in `container/Dockerfile`, so a push cannot pass under
a different runtime than the project's.

The silent-skip hazard is why placement matters. The DB-backed suites are
`test.skipIf(!DB)` at hundreds of sites, most of the suite. A run without the
variable reports a pass count that omits most of what the suite covers. It looks
identical to a genuine green. Placement alone no longer carries that guarantee.
`push-gate-checks` adds a gate that reads the run's own skip count. That gate
checks the property rather than assuming it.

The hook SHALL run the preflight's `core` profile before the checks. That
profile is what refuses a push when the devcontainer is down, and it names the
command that starts it. The hook SHALL NOT fall back to the host. A gate that
quietly degrades to a weaker environment is the error this rule exists to
prevent.

The hook SHALL NOT run the preflight's `serve` profile. That profile restarts
the HTTP server, whose outbox poller claims rows the suite is driving. The
measurement stands at 3 red runs of 20 with a dev server up, and 0 of 20 with
none. A gate that starts a server would manufacture the failures it exists to
catch.

The typecheck SHALL be a step of its own. Bun does not typecheck, so a type
error passes `bun test` cleanly.

The build SHALL be a step of its own too, for the matching reason. Neither the
typecheck nor the suite bundles anything, so a construct the build target lacks
passes both. The build requirement above records the measurement.

A gate that rejects a push SHALL block that push. The terms are those of a
failing typecheck or a failing suite. The hook has one bypass, `--no-verify`.
That flag disables every check at once. A contributor cannot skip one check alone.

The repository SHALL carry one hosted-CI workflow, on GitHub-hosted runners.
It SHALL run the same checks and gates the hook runs, on every push and
every pull request. CI SHALL NOT replace the hook. The hook stops an error
before it leaves the machine, and CI catches a push that bypassed the hook.

#### Scenario: A fresh clone gains the gate from its first install

- **WHEN** a contributor clones the repository and runs `bun install`, and
  types no git configuration
- **THEN** `core.hooksPath` points at the committed hooks directory, and the
  next push runs the hook

#### Scenario: An install inside a linked worktree arms the hook

- **WHEN** `bun install` runs in a linked worktree, where `.git` is a file
  rather than a directory
- **THEN** `core.hooksPath` points at the committed hooks directory

#### Scenario: An install with no git repository still succeeds

- **WHEN** `bun install` runs against a copied tree that has no `.git`
  directory, as the production image build does
- **THEN** the install succeeds, and the missing hooks configuration fails
  nothing

#### Scenario: A push runs typecheck, the build and the full suite

- **WHEN** a contributor pushes with the devcontainer up
- **THEN** the hook runs the repo-wide typecheck, then the production build,
  then the full test suite. All three run in the container
- **AND** the push proceeds only when every one of them passes

#### Scenario: A push runs the mechanical gates

- **WHEN** a contributor pushes with the devcontainer up
- **THEN** the hook also runs the gates `push-gate-checks` specifies, and the
  push proceeds only when every one of them passes

#### Scenario: A stopped devcontainer blocks the push

- **WHEN** a contributor pushes while the devcontainer is not running
- **THEN** the preflight `core` profile fails, names the command that starts
  the devcontainer, and runs no check on the host

#### Scenario: The gate starts no HTTP server

- **WHEN** the hook runs its preflight step before the suite
- **THEN** no HTTP server runs during the suite, so the outbox poller claims
  none of the rows the suite drives

#### Scenario: A lint finding blocks the push

- **WHEN** a change adds code the linter flags, or a disable directive that
  suppresses nothing
- **THEN** the lint step fails and the push does not proceed

#### Scenario: CI runs the hook's checks

- **WHEN** a commit reaches GitHub through a push or a pull request
- **THEN** the hosted workflow runs the linter, the typecheck, the build, the
  full suite with `DATABASE_URL` set, and the mechanical gates
- **AND** a gate whose tool the runner lacks prints a named skip, as the prose
  gate does

#### Scenario: A type error blocks the push

- **WHEN** a change introduces a type error that no test exercises
- **THEN** the typecheck step fails and the push does not proceed

#### Scenario: The database-backed suites run

- **WHEN** the hook runs the suite in the container
- **THEN** that run carries `DATABASE_URL`, so the DB-backed suites execute
  rather than skipping

### Requirement: A clone's push connection survives its own pre-push hook

The repository SHALL arm an SSH keepalive for its own pushes. The script the
root `prepare` step runs SHALL set `core.sshCommand` to an `ssh` invocation
carrying `ServerAliveInterval` and `ServerAliveCountMax`. It sets that beside
the `core.hooksPath` it already sets, in the same run of `bun install`. No
clone SHALL need a contributor to type it.

Git opens the connection to the remote before it runs `pre-push`. The hook's
standard input carries a remote object name per ref. Only the remote supplies
that name. The hook then runs the gates, the typecheck and the full suite.
That takes minutes. No byte crosses the connection in that time, so the
remote closes it.

The hook then exits 0, and git writes the pack into a dead socket. The push
stops at exit 141, which is 128 + 13 for SIGPIPE.

That exit code is the reason this rule is mechanical. No gate rejected
anything. So 141 reads as a broken pipe inside the hook, and it sends the
reader to the wrong file. The line that names the cause is
`Connection to github.com closed by remote host`. It reached one failing log
of four.

`ServerAliveInterval` SHALL be short enough to keep traffic on the connection
while the hook runs. The value answers the remote's idle tolerance, not the
hook's runtime. Each reply resets the clock, so one interval under that
tolerance holds the connection for any duration.

<!-- antislop: allow synonym-rotation -->
<!-- The build requirement above uses "stop" for a failed build; "kill" here
     names ssh dropping the connection, an unrelated concept the linter
     otherwise pairs with it across the file. -->
`ServerAliveCountMax` multiplied by the interval SHALL exceed the hook's
wall-clock runtime. ssh disconnects once that many probes go unanswered. A
product under the runtime lets a short network drop inside the hook window
kill the connection this rule protects. The values in force are
`ServerAliveInterval=20` and `ServerAliveCountMax=30`. ssh therefore
tolerates 600 seconds.

The script SHALL NOT overwrite a `core.sshCommand` that a contributor already
set. Such a value may carry an identity file, a `ProxyCommand`, or a
different ssh binary. Overwriting it breaks that contributor's access to
every remote. The script SHALL print the two options to add, and SHALL
exit 0.

The script SHALL keep out where the environment carries `GIT_SSH`. Only the
`ssh` variant takes `-o option`. A `plink`, `putty` or `tortoiseplink`
contributor given `ssh -o ...` gets a different program. The script SHALL
print the two options to add there too.

The script SHALL leave the setting alone where the value already matches what
it writes. It SHALL say so. `bun install` runs the script at every install,
not only the first.

Where no git repository answers, the script SHALL exit 0 and set nothing.
`core.hooksPath` already follows that rule, for the same reason.
The production image builds from a copied tree with no `.git` directory.

`GIT_SSH_COMMAND` needs no rule. It wins over `core.sshCommand`, so a
contributor who exports it keeps what they exported.

#### Scenario: A fresh clone gains the keepalive from its first install

- **WHEN** a contributor clones the repository and runs `bun install`, with no
  `core.sshCommand` set and no `GIT_SSH` in the environment
- **THEN** `core.sshCommand` carries `ServerAliveInterval` and
  `ServerAliveCountMax`, and the script prints the value it wrote

#### Scenario: A contributor's own ssh command survives the install

- **WHEN** `bun install` runs in a clone whose `core.sshCommand` already names
  a different command, such as one carrying an identity file
- **THEN** that value stays as it is, the script prints the two options to
  add, and it exits 0

#### Scenario: A GIT_SSH contributor keeps their own ssh program

- **WHEN** `bun install` runs with `GIT_SSH` set in the environment
- **THEN** the script writes no `core.sshCommand`, prints the two options to
  add, and exits 0

#### Scenario: A second install writes nothing new

- **WHEN** `bun install` runs again in a clone the script already armed
- **THEN** `core.sshCommand` holds the same value as before, and the script
  says the clone already carries it

#### Scenario: An install with no git repository still succeeds

- **WHEN** `bun install` runs against a copied tree that holds no `.git`
  directory, as the production image build does
- **THEN** the install succeeds and the script writes no setting

#### Scenario: A push outlives the hook it runs

- **WHEN** a contributor pushes, and the hook runs the gates, the typecheck
  and the full suite for minutes
- **THEN** the connection to the remote carries keepalive traffic throughout.
  Git writes the pack to a live socket when the hook exits 0

### Requirement: A wandering test result counts as a defect

`bun run check` gates every push, through `.githooks/pre-push`. That gate
reads a pass as evidence that the tree is sound.

Take an unchanged tree. A test that fails on one run and passes on the next
SHALL count as a defect. It lives in the suite, in the code it covers, or in
the environment the run shares. It is never noise to rerun past.

A defect of that kind SHALL NOT be answered by a retry wrapper, a widened
timeout, or a skipped test. Each of those leaves the gate green over the same
defect. The suite is the only evidence either gate has.

Diagnosis SHALL rest on a captured assertion, not on a test name alone. A name
records that something broke. Only the assertion, with its expected and
received values, says what.

#### Scenario: A wandering result is not rerun past

- **WHEN** a test fails on one run and passes on the next, against an
  unchanged tree
- **THEN** it is treated as a defect to diagnose, and neither a retry nor a
  skip closes it

#### Scenario: A name alone does not close a diagnosis

- **WHEN** a run reports a failing test but its assertion text goes uncaptured
- **THEN** the diagnosis stays open until a run captures the assertion

### Requirement: A runtime import is a declared runtime dependency of the package that imports it

Every package SHALL declare, in its own manifest, the packages it imports as
runtime values. It declares each one as a `dependency`. It uses a
`peerDependency` where the package is source-only, and its consumer compiles
it. A package SHALL NOT rely on workspace hoisting to supply a runtime import
it does not declare. A runtime import SHALL NOT sit in `devDependencies`.

The rule exists because the error is not theoretical. `bun install --production`
yields `Cannot find module "zod"` on the first import of the schema module. So
does a slim engine image. The error would first appear in whichever change
builds that image, not in the change that mis-declared it.

`zod` is the case that produced the rule, in both directions. It sat as a root
`devDependency` behind a public `exports` map. Browser packages imported it
while declaring it nowhere.

A dependency the contract rests on SHALL be pinned exactly. The pin on
`typescript` already shows that treatment.

One such dependency is `@marcbachmann/cel-js`, by explicit design. One CEL
library backs both the publish-time type-check and runtime evaluation.

Its error mode is silent. Guard evaluation is total, so an error becomes
`false`. The transform path degrades to a recorded drop. An
evaluation-semantics change therefore reroutes or parks already-published,
immutable definitions instead of throwing.

The reason SHALL sit next to the "one CEL library" rule it protects. An upgrade
is then a deliberate commit that re-runs the CEL suite.

`zod` is the second such dependency, and it carries the same treatment for a
different reason. `src/schema/definition.ts` is the contract itself. A package
that resolves zod SHALL name one exact version, so one workspace resolves one
zod.

A source-only package names a `peerDependency` range instead, under the rule
above. Its range SHALL admit the resolved version, and SHALL exclude every
earlier major. The contract's types reach that package as `z.infer` types, so a
range admitting two majors resolves one type against two zods.

`definitionHash` is the JCS hash of the parsed `ProcessBody`, not of the source
text. A zod release can emit one key more than the pinned release, or one key
less. Such a release changes the identity of an already-published version.
Every instance pins `{processId, version, definitionHash}`, so a changed
identity stops a pinned instance rehydrating.

A caret range admits that release without a commit. An exact pin makes the
upgrade a deliberate commit, which re-runs the hash test over `examples/`.

#### Scenario: A production install can start the engine

- **WHEN** dependencies are installed without development dependencies
- **THEN** importing the engine's public entry points succeeds

#### Scenario: A workspace package declares what it imports

- **WHEN** a workspace package imports a third-party package as a runtime
  value
- **THEN** that package appears in its own manifest, rather than being
  resolved from a hoisted root install

#### Scenario: A contract-critical dependency is pinned

- **WHEN** the manifest is inspected for the CEL library
- **THEN** it names an exact version, and the reason is recorded beside the
  rule that makes it load-bearing

#### Scenario: The schema library is pinned where it resolves, and ranged where it is a peer

- **WHEN** the engine root, `packages/web` and `packages/form-ui` manifests are
  inspected for zod
- **THEN** the engine root and `packages/web` name one exact version as a
  `dependency`
- **AND** `packages/form-ui` names a `peerDependency` range admitting that
  version, and no earlier major

#### Scenario: A published body keeps its hash across a schema-library upgrade

- **WHEN** a change upgrades the pinned zod version
- **THEN** each `examples/` body still hashes to the value the test records,
  and no recorded value changes

### Requirement: Every action type the shipped examples name resolves in the default registry

Every action `type` that a file under `examples/` names SHALL resolve in
`createDefaultRegistry()`. A contributor SHALL reach a terminal step in the
running dev server without registering a handler by hand.

`scripts/seed.ts` SHALL register no placeholder handler. Its registry
publishes and drives the same examples the server runs. A placeholder
there hides a type the server cannot dispatch.

#### Scenario: The seed script needs no placeholder handler

- **WHEN** `scripts/seed.ts` publishes every file under `examples/` against
  `createDefaultRegistry()` alone
- **THEN** publish-time registry validation passes for all of them

#### Scenario: An example gains an unregistered action type

- **WHEN** a change points an example at an action type
  `createDefaultRegistry()` does not register
- **THEN** the change registers a real handler for it, or picks a type that
  already resolves

### Requirement: The devcontainer permits the shipped example's HTTP target

The devcontainer's `HTTP_ACTION_ALLOWED_HOSTS` value SHALL hold the host of
every `http.request` target the repository's own examples and scripts name.
Today that is one host, `localhost:8080`. It is the port the in-container
sink listens on, the sink that "The devcontainer pod runs a webhook sink"
describes.
An entry carries its port whenever the port is not the scheme default, because
`egressRefusal` compares `URL.host`.

The list SHALL hold no host that no target names. A stale entry permits egress
to an address nothing in the repository uses.

The devcontainer SHALL also set `HTTP_ACTION_ALLOW_INSECURE` to `1`. The sink
speaks plain HTTP, and the `https:` rule would otherwise refuse it. The same
setting covers a target a contributor starts by hand.

A change that points an example at a new host SHALL add that host here. The
same holds for a script. Without the entry the action still publishes. It
still reaches the outbox. It then dead-letters, so nothing fails until an
operator reads the dead-letter view.

#### Scenario: The shipped example's escalation reaches its target

- **WHEN** the demo script drives `examples/expense-approval.json` to its
  escalation step inside the devcontainer
- **THEN** the `http.request` action's delivery reaches the in-container
  sink rather than dead-lettering on the egress policy

#### Scenario: An example gains a new target host

- **WHEN** a change points an example or a script at an `http.request` host
  the list does not name
- **THEN** that host joins `HTTP_ACTION_ALLOWED_HOSTS` in the same commit

#### Scenario: An example stops naming a host

- **WHEN** a change removes the last `http.request` target naming a host on
  the list
- **THEN** that host leaves `HTTP_ACTION_ALLOWED_HOSTS` in the same commit

#### Scenario: A contributor tests against a local target

- **WHEN** a contributor starts a target on `http://localhost:<port>` and
  points an `http.request` action at it, with that host in the list
- **THEN** the plain-HTTP scheme does not refuse the delivery

#### Scenario: The example's action targets resolve to the in-container sink

- **WHEN** `examples/expense-approval.json`'s `book` and `escalated_review`
  steps' `http.request` actions run inside the devcontainer
- **THEN** each target's host matches the `localhost` port
  `HTTP_ACTION_ALLOWED_HOSTS` names, and the sink running inside the `app`
  container answers it

### Requirement: A browser check lands in one of three homes

`CLAUDE.md` requires a real browser for any UI change. A change SHALL give
every browser check it writes one of three homes.

A check SHALL become a `bun:test` assertion when both conditions hold. This
repository already produced the defect the check catches, and the change names
the file and line that record it. And an assertion can observe the property
with no browser.

A check SHALL become a flow in the smoke suite when three conditions hold.
This repository already produced the defect the check catches, and the change
names the file and line that record it. No `bun:test` assertion can observe the
property. And the flow can observe it without a visual judgment.
That covers rendering, focus, dialog stacking, and UI state after a mutation.

Every other check SHALL become an entry in `docs/browser-checks.md`. That
covers a browser vendor's own behavior, a pointer gesture, and a visual
judgment.

A change that moves a check into the smoke suite SHALL remove the matching
entry from `docs/browser-checks.md`. When the suite covers only part of an
entry, the change SHALL remove only the covered steps.

A change SHALL NOT leave a browser check unchecked in its own `tasks.md` at
archive time. The archive hides it. The checklist keeps it.

An assertion this rule produces SHALL NOT open a listening socket.
`CLAUDE.md` records why. A running HTTP server corrupts test runs. Three red
runs of twenty against zero of twenty. `test/http-static.test.ts` shows the
shape. It calls `createServer`'s handler with no port. The smoke suite opens a
socket, so it runs outside `bun test` and against its own database.

#### Scenario: A repeating check becomes an assertion

- **WHEN** a UI change writes a browser check for a defect this repository
  already produced
- **AND** a `bun:test` assertion can observe the same property
- **THEN** the change ships that assertion
- **AND** the change names the file and line recording the defect

#### Scenario: A repeating check that needs a page becomes a smoke flow

- **WHEN** a UI change writes a browser check for a defect this repository
  already produced
- **AND** only a real page can observe the property
- **AND** the check does not need a visual judgment
- **THEN** the change adds a flow to the smoke suite
- **AND** the change names the file and line recording the defect

#### Scenario: A covered entry leaves the checklist

- **WHEN** a change adds a smoke flow that covers a `docs/browser-checks.md`
  entry
- **THEN** the change removes that entry, or its covered steps, from the
  checklist

#### Scenario: A check with no defect record stays manual

- **WHEN** a contributor proposes an assertion or a smoke flow for a defect
  nobody has seen here
- **THEN** the check stays in `docs/browser-checks.md` instead

#### Scenario: An assertion opens no socket

- **WHEN** an assertion needs an HTTP response
- **THEN** it calls the server's handler directly, with no port
- **AND** `bun test` stays free of a second process driving the same database

#### Scenario: An unchecked browser task blocks the archive

- **WHEN** a change reaches archive with a browser task still unchecked
- **THEN** that task moves into `docs/browser-checks.md` first

### Requirement: An audit's findings, evidence and method each land in a named home

A code review, a security audit or a documentation audit produces two kinds of
output. Its open findings are live state. Its evidence, its method and its
confidence bounds are frozen history. An audit SHALL give each kind its own
home, and SHALL leave neither in a tracked file under `docs/`.

Every open finding SHALL land in `docs/decisions.md`. An entry names the
finding, its anchor in the tree, and its risk in one factual sentence. A
finding a later pass closes SHALL say so rather than persist as open. A
security finding SHALL describe no exploitation path.

The audit document itself SHALL land in an archived OpenSpec change, under
`openspec/changes/archive/`. That document keeps its date, the commit it read,
the method it used and the limits of that method. The archive is this
repository's only frozen home, so a dated claim there stays true. No push gate
rewrites archived prose. The prose gate reads a renamed file's base count at
the old path, so the move itself costs nothing.

A tracked, mutable file under `docs/` SHALL NOT hold an audit record. A
regenerable snapshot SHALL stay untracked instead, the way
`PONYTAIL-AUDIT.md` and `PONYTAIL-DEBT.md` do at `.gitignore:51-52`.

An audit's own change SHALL name both homes in its `tasks.md`. The review before
archive SHALL refuse the change while either home stays unwritten. That refusal
is a reviewer obligation. No script enforces it.

#### Scenario: A finished audit splits along its two homes

- **WHEN** an audit pass produces a dated review document with open findings
- **THEN** the change carrying it appends every open finding to
  `docs/decisions.md`
- **AND** the change moves the review document into its own archived OpenSpec
  entry
- **AND** no tracked file under `docs/` holds the review

#### Scenario: A finding the tree already closed reads as closed

- **WHEN** a carry-over re-checks a finding against the tree and finds it
  closed
- **THEN** the entry states that the tree closes it, and names what closed it
- **AND** the entry does not read as open work

#### Scenario: A regenerable snapshot stays untracked

- **WHEN** a tool regenerates its own report on demand
- **THEN** that report stays untracked
- **AND** the durable record lives at the site the tool reads

#### Scenario: An unhomed audit waits at the archive review

- **WHEN** an audit change reaches its archive review with its findings missing
  from `docs/decisions.md`
- **THEN** the reviewer refuses the archive until the findings land there
- **AND** the review names the section the findings belong in

### Requirement: The per-subsystem map names files, never exported symbols

`docs/current-state.md` SHALL describe each subsystem in a short entry. An
entry says what the subsystem does, which directories and files hold it, and
which spec capabilities own its rules.

The map SHALL NOT name an exported symbol: a callable, type, class or constant. A rename
of such a symbol then leaves the map correct. A reader who needs symbol detail
goes to the knowledge graph, the code or `docs/openapi.yaml`. The map SHALL
say so in its opening paragraph.

#### Scenario: A symbol rename leaves the map correct

- **WHEN** a change renames an exported symbol and moves no file
- **THEN** every line of `docs/current-state.md` stays correct

#### Scenario: A reader looks for symbol detail

- **WHEN** a reader opens `docs/current-state.md` for one symbol's behavior
- **THEN** the opening paragraph sends the reader to the knowledge graph, the
  code or `docs/openapi.yaml`

### Requirement: Reasoning for a shipped decision lives in the decisions archive

`docs/decisions.md` SHALL hold open questions, decisions not yet built, open
review findings and refused simplifications. The reasoning behind a decision
that has shipped SHALL live in `docs/decisions-archive.md`.
`docs/decisions.md` SHALL link that file.

A change that builds a decided entry of `docs/decisions.md` SHALL move that
entry into `docs/decisions-archive.md`. The move keeps the entry's text
word for word.

#### Scenario: A decision ships

- **WHEN** a change builds an entry that `docs/decisions.md` lists as decided
  and not yet built
- **THEN** the same change moves the entry into `docs/decisions-archive.md`
- **AND** `docs/decisions.md` no longer lists it

#### Scenario: A reader looks for the reasoning behind a shipped feature

- **WHEN** a reader opens `docs/decisions.md` for a shipped decision
- **THEN** a link in that file leads to `docs/decisions-archive.md`

### Requirement: Reader-facing text has a plain-language checklist

`.claude/rules/plain-language.md` SHALL hold a checklist for reader-facing text,
grouped by four principles: relevant, findable, understandable and usable. Its
`paths:` list SHALL cover `README.md`, `docs/authoring-guide.md`,
`docs/runbooks/`, `docs/articles/`, the UI catalogs and the `packages/form-ui`
messages. `CLAUDE.md` SHALL name the file. The table in `AGENTS.md` SHALL list it
with its paths.

#### Scenario: A covered file loads the checklist

- **WHEN** Claude Code opens a file under `docs/runbooks/` with its `Read`,
  `Write` or `Edit` tool
- **THEN** the checklist loads into that session

#### Scenario: An internal document stays outside

- **WHEN** Claude Code opens `docs/decisions.md` or a file under `openspec/`
- **THEN** that file does not load the checklist
- **AND** no question of the checklist applies to it

### Requirement: A change answers the checklist for the text it touches

A change that adds or rewrites covered text SHALL answer each question that
applies, before somebody reviews that text. For a generated article under
`docs/articles/`, the person who reviews it SHALL answer instead. The change's
`tasks.md` SHALL name every question the text still fails, or say that none
does. A change with no `tasks.md` SHALL name them in its commit body. Where
question 10 applies, the note SHALL say who tried the text: a person, an agent
or nobody. No gate enforces this duty.

#### Scenario: A new runbook section

- **WHEN** a change adds a section to a file under `docs/runbooks/`
- **THEN** the writer answers all ten questions for that section
- **AND** the note says who tried the steps

#### Scenario: A one-sentence change

- **WHEN** a change rewrites one sentence of a covered document
- **THEN** the writer answers only the questions that sentence can fail

#### Scenario: A catalog string changes

- **WHEN** a change adds or rewrites a string in a UI catalog
- **THEN** the writer answers questions 1, 2, 6, 8 and 9 for it
- **AND** the note may leave out who tried it

### Requirement: Live specs and fixed terms win over the checklist

A requirement under `openspec/specs/` on a text's content or wording SHALL win
over every question. A term that `CLAUDE.md` or `.claude/rules/ui-glossary.md`
fixes SHALL stay where a familiar word exists. A question the text cannot meet
for one of these reasons SHALL NOT count as failed.

#### Scenario: A live requirement keeps a message generic

- **WHEN** a question asks the login failure for a cause, and `end-user-app`
  requires a generic failure
- **THEN** the message stays generic
- **AND** the note lists no failed question for it

#### Scenario: A live requirement asks a runbook for a reason

- **WHEN** `deployment-runbook` requires a reason beside its rule
- **THEN** the reason stays in the runbook

#### Scenario: A familiar word competes with a fixed term in a document

- **WHEN** a familiar word would replace a fixed term in a covered document
- **THEN** the fixed term stays
- **AND** the document explains it at its first use

#### Scenario: A studio string names a contract concept

- **WHEN** a studio string names a concept the glossary's vocabulary table lists
- **THEN** the string prints the author's word
- **AND** the contract word stands only in a Developer view

### Requirement: The checklist claims no conformity to ISO 24495-1

The checklist SHALL name ISO 24495-1 as its orientation. It SHALL NOT claim that
a text or the project conforms to the standard. It SHALL word each question in
this project's own words and SHALL NOT quote the standard's text.

#### Scenario: A reader asks where the questions come from

- **WHEN** a reader opens the checklist
- **THEN** it names ISO 24495-1 as the orientation
- **AND** it says that passing the questions proves no conformity

### Requirement: The manual checklist states its address and its one conflict

`docs/browser-checks.md` SHALL open with the operating rules a manual run
needs.

It SHALL name `127.0.0.1` as the address, never `localhost`. The bring-up
binds every published port on the IPv4 loopback address alone, and `localhost`
can resolve to `::1` first, where nothing listens. The port itself is
per checkout. The bring-up publishes the ports `worktree-isolation` derives,
through the Pod spec it generates. It prints them at the end of its run. The
checklist SHALL say so, and SHALL name the generated spec.

It SHALL also say the engine serves the bundle from `WEB_ROOT`.

It SHALL state that a contributor must build the frontend bundle first. The
engine serves `packages/web/dist`, a build output the repository does not
track. It answers every navigation with a JSON 404 when that directory is
absent.

It SHALL state that no `bun test` run may overlap a manual run. The dev
server's outbox poller claims rows the suite drives.

Each entry SHALL state what to open, what to do, and what a pass looks like.
Each entry SHALL name the change that first asked for it.

#### Scenario: A contributor opens an area

- **WHEN** a contributor follows the checklist
- **THEN** the file gives `127.0.0.1`, not `localhost`, and says the bring-up
  prints the port

#### Scenario: A reader learns where the port comes from

- **WHEN** a contributor reads the operating rules
- **THEN** the file names the bring-up as what publishes the ports, and names
  the generated Pod spec

#### Scenario: A manual run needs a build

- **WHEN** a contributor has not run the frontend build
- **THEN** the checklist says to build it first, and names why: the engine
  serves `packages/web/dist`

#### Scenario: A manual run and a test run do not overlap

- **WHEN** a dev server answers the published port
- **THEN** the checklist forbids a `bun test` run until that server stops

#### Scenario: An entry keeps its origin

- **WHEN** a reader asks why an entry exists
- **THEN** the entry names the change that first asked for the check

### Requirement: A test that spawns a server takes an ephemeral port and reaps its child

A test that spawns a listening process SHALL let the operating system choose
its port. It SHALL NOT hardcode one.

The reason is a measured failure, not a preference. A run that dies abnormally
leaves its child alive, still holding the bind. A later run asking for that
same number then fails at startup. That failure names a port, rather than
whatever orphaned the child.

The test SHALL read the port the child bound, from what the child itself
reports. A port the test picks in advance is the thing this rule removes.

An operating system does not assign a port that something currently holds. A
stray child therefore cannot redden a later run.

A test that spawns such a process SHALL stop it on every path out, including a
failed assertion. A leaked server holds resources the suite shares, a database
connection among them.

This rule cannot cover a runner that dies abnormally. Its `finally` never
runs. The ephemeral port is what makes that survivable, rather than the
cleanup.

#### Scenario: Two runs of the same suite do not collide

- **WHEN** a run leaves a spawned server alive, and the suite runs again
- **THEN** the second run spawns its own server and passes

#### Scenario: A failed assertion leaves no server behind

- **WHEN** an assertion fails between the spawn and the child's exit
- **THEN** the test stops the child before it reports the failure

#### Scenario: The test reads the bound port rather than choosing it

- **WHEN** a spawned server starts
- **THEN** the test learns its port from the child, and the suite declares no
  port for a listener it spawns

### Requirement: The frontend build compiles component styles

The frontend production build SHALL run the style compiler as part of
`vite build`. The compiler SHALL run before the React transform.
`packages/web` SHALL pin the compiler to an exact version. The
`frozen-lockfile` gate then covers every upgrade.

The build SHALL name the stylesheet that receives compiled rules. It SHALL
carry a browserslist declaration that matches `build.target`. The compiler's
own CSS pass and Vite then agree on the browsers they serve.

The build SHALL assert that the stylesheet `index.html` links contains a
known compiled rule. A build whose compiled rules land elsewhere SHALL fail.

This requirement covers the build pipeline's own gate. `web-styling`'s "The
compiled stylesheet lands where the page links it" describes the same
assertion, from the styling model's side. Keep both in step if the
assertion changes.

#### Scenario: A push compiles the styles

- **WHEN** a contributor pushes with the devcontainer up
- **THEN** the hook's build step compiles every component style into the
  entry stylesheet

#### Scenario: A misplaced stylesheet blocks the push

- **WHEN** a chunking change moves the compiled rules into another stylesheet
- **THEN** the build fails, names the stylesheet it checked, and the push
  does not proceed

#### Scenario: A style upgrade needs a lock change

- **WHEN** a manifest raises the compiler's version without a matching lock
- **THEN** the `frozen-lockfile` gate rejects the push

### Requirement: A test preload never reaches the engine's test process

`bunfig.toml` registers a preload for every `bun test` process, engine
suites included. A preload that exists for a frontend concern SHALL
transform no engine file: nothing under the root `src/` or `test/`. At its
own module scope it SHALL import only the test runner's plugin API. It
SHALL import no frontend compiler, transpiler or shim. It MAY mock a
module, provided no engine module imports that module. The engine carries
no UI dependency, and its test process SHALL run no frontend-specific logic
through that preload.

#### Scenario: An engine test loads no frontend preload logic

- **WHEN** `bun test test/` runs an engine suite
- **THEN** no engine module resolves the mocked frontend module
- **AND** no engine module passes through a frontend transform

#### Scenario: A preload that reaches engine files fails review

- **WHEN** a preload's transform would match a path under the root `src/`
  or `test/`
- **THEN** review rejects the change before merge

### Requirement: A linter checks the code and its suppressions

The root `package.json` SHALL carry a `lint` script. It SHALL lint the
engine, both frontend packages, the tests and the scripts. Any finding SHALL
fail it, a warning included.

The linter SHALL report a disable directive that suppresses nothing, and that
report SHALL fail the script too. A directive for a tool that never runs
tells the reader a check exists where none does.

`bun run check` SHALL run `lint` before the typecheck. The linter needs no
build and no database, so it fails fastest.

The linter SHALL be a pinned dev dependency. A new release on the registry
then cannot change the lint result on a commit.

#### Scenario: A lint warning fails the script

- **WHEN** a file under `src`, `packages`, `test`, `scripts` or `e2e`, or
  `playwright.config.ts`, holds code the linter reports as a warning
- **THEN** `bun run lint` exits non-zero and names the file, line and rule

#### Scenario: A dead directive fails the script

- **WHEN** a file carries a disable directive and the line it covers draws no
  finding
- **THEN** `bun run lint` exits non-zero and names the directive's file and
  line

#### Scenario: The check runs the linter first

- **WHEN** `bun run check` runs on a tree with a lint finding
- **THEN** it stops at the lint step, before the typecheck starts

### Requirement: CI audits the dependency tree

The hosted CI workflow SHALL run `bun audit` against the committed lockfile
on every push and every pull request. An advisory of high or critical
severity SHALL fail the job. A low or moderate advisory SHALL NOT fail it.

The workflow SHALL excuse an advisory with no fixed release by its id, one
id at a time. The workflow file SHALL carry a comment at the excuse that names the
advisory and says why no fix applies. A blanket severity raise SHALL NOT
stand in for an excuse.

The audit SHALL run in CI and not in the pre-push hook. It needs the
registry, and a push must not fail because the network does.

#### Scenario: A high advisory fails CI

- **WHEN** the lockfile resolves a package with a high or critical advisory
- **THEN** the CI audit step fails and names the package and the advisory

#### Scenario: A moderate advisory passes CI

- **WHEN** the lockfile resolves a package whose worst advisory is moderate
- **THEN** the CI audit step passes

#### Scenario: An excused advisory passes CI

- **WHEN** a high advisory has no fixed release
- **AND** the workflow excuses its id, with a comment that states the reason
- **THEN** the CI audit step passes

#### Scenario: A push offline still runs its checks

- **WHEN** a contributor pushes with no route to the package registry
- **THEN** the pre-push hook runs no audit, and its checks decide the push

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

### Requirement: Dependabot updates the root lockfile from one bun entry

`.github/dependabot.yml` SHALL declare the `bun` package ecosystem for the root
directory, whose `bun.lock` covers every workspace manifest. It SHALL NOT declare
a `bun` entry for a workspace directory. It SHALL NOT declare the `npm`
ecosystem. The `github-actions` ecosystem stays.

The root `bun` entry SHALL hold one group that names `react`, `react-dom`,
`@types/react` and `@types/react-dom`. The four then share one pull request.

#### Scenario: Only the root carries a bun entry

- **WHEN** a contributor reads `.github/dependabot.yml`
- **THEN** exactly one entry declares `package-ecosystem: "bun"`, with `directory: "/"`
- **AND** no entry names `npm`

#### Scenario: A workspace directory entry is rejected

- **WHEN** `.github/dependabot.yml` gains a `bun` entry for `/packages/web`
- **THEN** the Dependabot rule test fails and names that directory

#### Scenario: React and its DOM renderer share one pull request

- **WHEN** a contributor reads the root `bun` entry
- **THEN** one group lists `react`, `react-dom`, `@types/react` and `@types/react-dom`

### Requirement: The test preload leaves no standing credential

A test preload that creates a login role SHALL give it a password drawn fresh
for each run. It SHALL NOT use a fixed password. It SHALL hand the password to
the suite through the process environment. A suite that needs the role SHALL
skip when the environment has no password.

#### Scenario: The server refuses the retired fixed password

- **WHEN** a login as the audit probe role uses the password `probe`
- **THEN** the server refuses the login

#### Scenario: A run without the password skips the probe suite

- **WHEN** the preload could not set the role's password
- **THEN** the privileges suite skips, as it does when the role is absent

### Requirement: A guard test reads the set it guards from the tree

A test that guards every member of a set kept in the tree SHALL read that set
from the tree. It SHALL NOT keep its own list. The sets are the files of a
directory and the example definitions under `examples/`. A test that scans
source text SHALL fail when the scan finds no file. A list kept by hand goes
stale without a signal.

#### Scenario: A new example needs a change to neither guard

- **WHEN** a contributor adds a wrapper under `examples/` with a correct
  `definitionHash`
- **THEN** the hash guard and the `stripCompiledContent` round trip cover it
- **AND** neither test file changes

#### Scenario: A SQL reader in a new runtime file gets scanned

- **WHEN** a contributor adds a file under `src/runtime/` that filters
  `instances` on `body->>'status'`
- **THEN** the index guard fails and names the file and the key

#### Scenario: An empty scan fails

- **WHEN** the index guard finds no file to scan
- **THEN** the guard fails instead of passing on an empty set

### Requirement: The hash guard covers every example

The hash guard SHALL cover every file under `examples/`. A wrapper that holds a
`definitionHash` SHALL store the hash of its compiled body. A bare body SHALL
have a row in the table of recorded hashes. A file with neither SHALL fail the
guard.

#### Scenario: A stale wrapper hash fails

- **WHEN** a wrapper under `examples/` holds a `definitionHash` that differs
  from the hash of its compiled body
- **THEN** the hash guard fails and names the file

#### Scenario: A bare body outside the recorded table fails

- **WHEN** a file under `examples/` has no wrapper and no row in the table of
  recorded hashes
- **THEN** the hash guard fails and names the file

### Requirement: A test asserts the outcome its name claims

A test SHALL fail when the behavior its name states is absent. An assertion
that every outcome but one satisfies does not meet this. A test with an empty
body does not meet it either. A test whose name claims how a route answers
SHALL pin that answer's status and `error.type`. A test of a list that a spec
requires SHALL iterate that list.

#### Scenario: A missing route fails the body-size test

- **WHEN** the route that the body-size test posts to answers 404, 401 or 500
- **THEN** the test fails, since it pins the status and the `error.type` of the
  malformed-body answer

#### Scenario: A frozen plan stays frozen

- **WHEN** a migration has run for plan (1→4)
- **THEN** a registration for (1→4) fails
- **AND** a registration for (2→4) replaces that plan's spec

#### Scenario: A required route missing from the document fails

- **WHEN** `docs/openapi.yaml` lacks one route of the `http-api-documentation`
  list
- **THEN** the documentation test fails and names the route

### Requirement: Every invariant has a test that rejects a violating input

Each authoring invariant of the validation layer SHALL have a test. The test
feeds it a violating input and expects a refusal. The input SHALL differ from a valid
one in the single respect that the invariant names. The same test file SHALL
hold the nearest valid input, which the validation accepts. A refusal test that
fails for another reason proves nothing. The valid twin shows the reason.

The scenarios below name the invariants that carry this test.

#### Scenario: A terminal step with an outgoing path fails

- **WHEN** a body declares a terminal step that owns a path
- **THEN** validation refuses the body
- **AND** the same body without that path validates

#### Scenario: A timer naming a foreign path fails

- **WHEN** a timer's `targetPath` names a path that another step owns
- **THEN** validation refuses the body

#### Scenario: A timer with both limits or neither fails

- **WHEN** a timer declares both `duration` and `deadline`, or neither
- **THEN** validation refuses the body

#### Scenario: A pinned reference without a version fails

- **WHEN** a subprocess reference binds `pinned` and omits `pinnedVersion`
- **THEN** validation refuses the body
- **AND** a `latest-at-spawn` reference that names `pinnedVersion` fails too

#### Scenario: A latest-at-spawn reference without a contract reference fails

- **WHEN** a subprocess reference binds `latest-at-spawn` and omits
  `contractRef`
- **THEN** validation refuses the body

#### Scenario: A contracted terminal step without an outcome fails

- **WHEN** a body declares a contract and a terminal step without an outcome
- **THEN** validation refuses the body

#### Scenario: A declared outcome that no step binds fails

- **WHEN** a contract declares an outcome that no terminal step names
- **THEN** validation refuses the body

#### Scenario: A string past its length bound fails

- **WHEN** a `Plugin.type`, a duration, a `FieldDef.key` or a `columnMapping`
  key exceeds its bound by one character
- **THEN** validation refuses the body
- **AND** a string of exactly the bound validates

#### Scenario: A mismatched unmappable step fails

- **WHEN** `unmappableStep` appears without `onUnmappable: "route-to-step"`, or
  the route-to-step value appears without it
- **THEN** validation refuses the migration spec

#### Scenario: A duplicate step id fails

- **WHEN** two steps share one id
- **THEN** validation refuses the body

#### Scenario: The reserved sink key alone fails

- **WHEN** an authored body carries a step with the reserved cancel-sink `key`
  and another id
- **THEN** validation refuses the body

### Requirement: The devcontainer pod provides an SMTP catcher

The devcontainer pod SHALL run an SMTP catcher container beside the Postgres
container. The catcher SHALL come from a pinned off-the-shelf image with no
custom build. The `app` container SHALL receive `SMTP_HOST`, `SMTP_PORT` and
`SMTP_FROM` pointing at it. The containers of one pod share the loopback
address, so `SMTP_HOST` names `localhost`. The generated Pod spec SHALL
publish the catcher's web interface alone, at the derived port, on the
loopback address.

#### Scenario: The engine can send mail inside the devcontainer

- **WHEN** a contributor starts the devcontainer and runs the test suite
- **THEN** `SMTP_HOST` and `SMTP_PORT` are already set, and the end-to-end
  send test delivers a message to the catcher instead of skipping

#### Scenario: The Pod spec publishes the catcher's web interface alone

- **WHEN** a reader inspects the generated Pod spec
- **THEN** the catcher publishes its web interface on the loopback address
- **AND** no container publishes an SMTP or a Postgres port

#### Scenario: A contributor inspects a delivered message

- **WHEN** a contributor opens the catcher's web interface at the address the
  bring-up printed
- **THEN** they read a delivered message there

### Requirement: The mail test round-trips through the catcher

The `notification.email` handler's end-to-end test SHALL send a real message
to the catcher. It follows the pattern of a real dependency instead of a mock.
The DB-backed suites use that pattern against Postgres. It SHALL skip when `SMTP_HOST` is
unset, matching the `test.skipIf(!DB)` convention. It SHALL read the message
back over the catcher's HTTP API inside the pod. So it never depends on a
host binding.

#### Scenario: A run without SMTP_HOST skips instead of failing

- **WHEN** the test suite runs outside the devcontainer with `SMTP_HOST`
  unset
- **THEN** the end-to-end send test skips, and the config-validation and
  failure-classification tests still run

#### Scenario: The test reads the message inside the pod

- **WHEN** the end-to-end send test runs in the devcontainer
- **THEN** it reads the delivered message from the catcher's API on
  `localhost`, with no host port involved

### Requirement: The devcontainer pod runs a webhook sink

The devcontainer SHALL run a service that answers an `http.request` action
with `200`. The service SHALL echo a JSON request body back as its response
body. So an `Action.output` expression reads a value the definition sent. The service
SHALL run inside the `app` container as a script tracked in `scripts/`. It
SHALL NOT run as a separate container, add a third-party image, or declare a
probe of its own. The generated Pod spec SHALL publish no host port for it.

#### Scenario: The shipped example books through the sink

- **WHEN** a contributor seeds the devcontainer database and walks
  `examples/expense-approval.json` from capture through review and approval
- **THEN** the `book` step's `http.request` action reaches the sink, the sink
  echoes the authored booking status, and `Action.output` writes it into
  `booking_status`
- **AND** the instance leaves `book` over its `booked` path and reaches a
  terminal step

#### Scenario: The escalation webhook reaches a target that answers

- **WHEN** an `expense_approval` instance enters `escalated_review`
- **THEN** the `http.request` action on that step's `onEntry` receives a `200`
  and the outbox row succeeds

#### Scenario: A contributor reads what the sink received

- **WHEN** the sink answers a request
- **THEN** it writes the method and the path to stdout, where `podman logs`
  on this checkout's `app` container shows them

#### Scenario: The Pod spec publishes no port for the sink

- **WHEN** a contributor reads the generated Pod spec
- **THEN** it declares no separate sink container, and the `app` container
  publishes no host port for the sink it runs internally
