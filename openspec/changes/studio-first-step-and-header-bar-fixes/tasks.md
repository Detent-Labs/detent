# Tasks

## 1. Key derivation and pending input fixes

- [ ] 1.1 Update `nextStepKey` in `packages/web/src/areas/studio/draft/deriveKey.ts` to return `""` when `newDerived === ""` without calling `dedupeKey`.
- [ ] 1.2 Update `usePendingInput` in `packages/web/src/areas/studio/panels/shared/usePendingInput.ts` to keep `textRef` and `onCommitRef` current and commit unsettled non-empty text via `pendingInputAction` on unmount.

## 2. Header bar publish reason layout

- [ ] 2.1 Update `packages/web/src/areas/studio/panels/ProcessHeaderBar.tsx` to render `PublishReasonLine` on its own wrapping sub-row inside `<header>` below `firstRow`, right-aligned, spanning full width at `@media (max-width: 30rem)`, with `whiteSpace: "normal"`, `overflowWrap: "anywhere"`, `maxWidth: "100%"`, and `minWidth: 0`.
- [ ] 2.2 Keep `trailingCluster` wrapping `draftActions` and `headerBarMenu` with `marginLeft: "auto"` so buttons stay trailing-aligned without stranding at the left edge.

## 3. Tests and records

- [ ] 3.1 Add unit tests under `packages/web/test/` for `nextStepKey` with `"审批"` beside sibling `""`, `usePendingInput` unmount commit behavior, and `ProcessHeaderBar` wrapping and sub-row placement.
- [ ] 3.2 Remove `Open from studio-first-steps-stay-calm` (`FIRSTSTEP-1` to `FIRSTSTEP-4`) from `docs/decisions.md`. Record `studio-first-step-and-header-bar-fixes` in `docs/decisions-archive.md`.

## 4. Verification

- [ ] 4.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer and verify all exit 0.
- [ ] 4.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`, verifying both exit 0.
- [ ] 4.3 Run `bun run e2e` in the devcontainer and verify all tests pass.
- [ ] 4.4 Check the header bar in headless Chromium at 375px, 420px, 800px, 1024px, and 1280px in light and dark schemes. Verify zero horizontal overflow at 375px and stable `Publish` coordinates when a blocking check appears or clears.
- [ ] 4.5 Run host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD` and verify all exit 0.
- [ ] 4.6 Record the plain-language checklist (`.claude/rules/plain-language.md`) answer here.
