# Tasks

## 1. Key derivation and pending input fixes

- [x] 1.1 Update `nextStepKey` in `packages/web/src/areas/studio/draft/deriveKey.ts` to return `""` when `newDerived === ""` without calling `dedupeKey`.
- [x] 1.2 Update `usePendingInput` in `packages/web/src/areas/studio/panels/shared/usePendingInput.ts` to keep `textRef` and `onCommitRef` current and commit unsettled non-empty text via `pendingInputAction` on unmount.

## 2. Header bar publish reason layout

- [x] 2.1 Update `packages/web/src/areas/studio/panels/ProcessHeaderBar.tsx` to render `PublishReasonLine` on its own wrapping sub-row inside `<header>` below `firstRow`, right-aligned, spanning full width at `@media (max-width: 30rem)`, with `whiteSpace: "normal"`, `overflowWrap: "anywhere"`, `maxWidth: "100%"`, and `minWidth: 0`.
- [x] 2.2 Keep `trailingCluster` wrapping `draftActions` and `headerBarMenu` with `marginLeft: "auto"` so buttons stay trailing-aligned without stranding at the left edge.

## 3. Tests and records

- [x] 3.1 Add unit tests under `packages/web/test/` for `nextStepKey` with `"审批"` beside sibling `""`, `usePendingInput` unmount commit behavior, and `ProcessHeaderBar` wrapping and sub-row placement.
- [x] 3.2 Remove `Open from studio-first-steps-stay-calm` (`FIRSTSTEP-1` to `FIRSTSTEP-4`) from `docs/decisions.md`. Record `studio-first-step-and-header-bar-fixes` in `docs/decisions-archive.md`.

## 4. Verification

- [x] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer and verify all exit 0.
- [x] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`, verifying both exit 0.
- [x] 4.3 Run `bun run e2e` in the devcontainer and verify all tests pass.
- [x] 4.4 Check the header bar in headless Chromium at 375px, 420px, 800px, 1024px, and 1280px in light and dark schemes. Verify zero horizontal overflow at 375px and stable `Publish` coordinates when a blocking check appears or clears.
- [x] 4.5 Run host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD` and verify all exit 0.
- [x] 4.6 Record the plain-language checklist (`.claude/rules/plain-language.md`) answer here.

Notes from the run on 2026-12-31:

- 4.4: Headless Chromium checked 320px, 375px, 420px, 760px, 800px, 850px, 900px, 1024px, and 1280px in light and dark modes. Zero page errors occurred. With `"Needs the publish permission for this process"` visible, `scrollWidth` equaled `innerWidth` at every width (320/320, 375/375, 420/420, 800/800, 1024/1024, 1280/1280). The reason stayed inside `<header>` below the buttons. Toggling a blocking check kept `Publish` at `top=215` (320px), `top=192.5` (375px, 420px), and `top=70` (760px to 1280px) with zero horizontal shift. Navigating away via browser Back committed a typed pending step name.
- 4.6: Plain-language checklist: no catalog strings changed. The `docs/decisions-archive.md` summary passes questions 1 through 9. For question 10, nobody apart from the writer tried it because it is an archive note.
