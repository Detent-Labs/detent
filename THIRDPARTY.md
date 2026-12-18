# Third-Party Software Notices

This project is `workflow-engine`, licensed under the GNU Affero General
Public License v3.0-or-later (see `LICENSE`). It uses the open-source
packages listed below. `bun install` installs each one unmodified, under its
own license, per `bun.lock` / `package.json`.

`scripts/thirdparty.ts` builds the Direct dependencies table below. It
reads name and version from `bun.lock`, then reads the `license` field from
each resolved package's own `package.json`. The lockfile's `workspaces`
block names every direct dependency; the `frozen-lockfile` gate keeps that
block true to the manifests. Run `bun run scripts/thirdparty.ts --write`
after any dependency change.

Full license text for the SPDX identifiers below is the standard text
published at <https://spdx.org/licenses/> (e.g. `.../MIT.html`,
`.../Apache-2.0.html`).

## Container images

Pulled by `deploy/engine.Dockerfile`, `deploy/frontend.Dockerfile`, and
`scripts/dev-pod.sh` (the Pod spec it generates). Not npm packages, so
`bun.lock` does not list them.

### Base images for the shipped production containers

| Image | Software | License |
|---|---|---|
| `oven/bun:1.4.4-slim` | Bun runtime | MIT |
| `nginxinc/nginx-unprivileged:alpine` | nginx | BSD-2-Clause ("nginx license") |

### External services the deployment connects to, not bundled

| Image | Software | License |
|---|---|---|
| `postgres:16` | PostgreSQL | PostgreSQL License |

### Development-only, never shipped

| Image | Software | License |
|---|---|---|
| `axllent/mailpit:v1.27` | Mailpit (SMTP test catcher, devcontainer only) | MIT |
| `mcr.microsoft.com/devcontainers/typescript-node:22` | Node.js devcontainer base | MIT |
| `postgres:latest` | PostgreSQL (devcontainer and CI; the deployment pins 16) | PostgreSQL License |

These images each carry their own OS-level packages (Debian or Alpine system
libraries). This list does not enumerate those individually; see each
image's page on Docker Hub for its own bill of materials.

## Direct dependencies

Declared directly in a `package.json` (root or a `packages/*` workspace).

| Package | Version | License |
|---|---|---|
| `@dagrejs/dagre` | 3.1.3 | MIT |
| `@marcbachmann/cel-js` | 8.0.0 | MIT |
| `@panzoom/panzoom` | 4.6.2 | MIT |
| `@playwright/test` | 1.66.0 | Apache-2.0 |
| `@stylexjs/stylex` | 0.19.2 | MIT |
| `@stylexjs/unplugin` | 0.19.2 | MIT |
| `@types/bun` | 1.4.5 | MIT |
| `@types/react` | 19.3.0 | MIT |
| `@types/react-dom` | 19.3.0 | MIT |
| `@vitejs/plugin-react` | 6.3.0 | MIT |
| `jose` | 6.2.15 | MIT |
| `lucide-react` | 1.70.0 | ISC |
| `oxlint` | 1.92.0 | MIT |
| `react` | 19.3.1 | MIT |
| `react-dom` | 19.3.1 | MIT |
| `typescript` | 7.0.2 | Apache-2.0 |
| `vite` | 8.3.8 | MIT |
| `zod` | 4.6.7 | MIT |

`react` and `react-dom` resolve once, at 19.3.1. `packages/web` declares
`^19`, and `packages/form-ui` declares `^19` as a peer range. The two type
packages resolve once too. Both workspaces declare `@types/react` and
`@types/react-dom` at `^19`.

## Bundled data

### Common-password list

`src/auth/common-passwords.txt` derives from SecLists, file
`Passwords/Common-Credentials/xato-net-10-million-passwords-100000.txt`
(the top 100,000 entries of the Xato 10-million password list), licensed
MIT. Source: <https://github.com/danielmiessler/SecLists>, commit
`86cceb3007e1e45351dcc2c60233dc0d3734f8ff`, retrieved 2026-12-17. The file
lowercases, NFKC-normalizes and trims each entry, drops entries shorter than
8 code points, removes duplicates and sorts the rest.

## Transitive dependencies

<!-- antislop: allow sentence-length -->

Pulled in by the packages above, mostly Rolldown and Lightning CSS under
Vite plus small runtime helpers for React. Babel arrives with
`@stylexjs/unplugin`, which compiles the StyleX styles at build time.
`bun.lock` names every one, with its resolved version.

## Notes

- `rolldown` and `lightningcss` arrive with Vite. Each declares one optional
  binary package per operating system and architecture
  (`@rolldown/binding-*`, `lightningcss-*`). Each binary carries the same
  license as its parent package. `bun.lock` names them all. An install
  materializes only the variant its platform needs.
- `lightningcss` is the one MPL-2.0 package here. MPL-2.0 is file-level
  copyleft, and it binds whoever modifies a covered file. This project uses
  the published package unmodified, and only at build time. The obligation is
  attribution.
- `typescript`, `vite`, `@vitejs/plugin-react`, `@stylexjs/unplugin`, and
  everything under "Transitive dependencies" are build-time tooling. Bun
  installs them, but the build does not bundle them into the shipped
  application code.
- Runtime/bundled libraries are `@marcbachmann/cel-js`, `jose`, `zod`,
  `react`, `react-dom`, `@stylexjs/stylex`, `@panzoom/panzoom`,
  `lucide-react`, `@dagrejs/dagre` (plus their small runtime helpers
  `@dagrejs/graphlib`, `scheduler`, `loose-envify`, `js-tokens`).
