# Tasks

## 1. Kept stash revision on repair (`KEPT-1`)

- [x] 1.1 Add `followStashRevision` in `packages/web/src/areas/studio/draft/draftStash.ts` to move a stored stash's revision while keeping its body and layout.
- [x] 1.2 Call `followStashRevision(tabStorage(), actorId, processId, record.revision)` inside `onRepaired` in `packages/web/src/areas/studio/screens/EditScreen.tsx` before entering `"loaded"`.

## 2. Schema walk guards (`WALK-1`, `WALK-2`)

- [x] 2.1 Add `KNOWN_LEAF_TYPES` in `packages/web/test/zodContainerPaths.ts` and throw an `Error` naming `def.type` and `path` on unhandled Zod types.
- [x] 2.2 Walk every object-union member's child schema for each shared key in `packages/web/test/zodContainerPaths.ts` and deduplicate recorded `(path, kind)` rows.

## 3. JSON refusal path, range, reveal, and scroll checks (`READ-1` to `READ-5`)

- [x] 3.1 Format empty segments as `""` in `src/schema/draft-shape.ts` and check `issue.segments.length > 0` in `packages/web/src/areas/studio/panels/shared/DraftShapeIssueList.tsx`.
- [x] 3.2 Clamp EOF `json` syntax offsets in `issueRange` (`packages/web/src/areas/studio/panels/shared/DraftTextInput.tsx`) to the last character of non-empty text.
- [x] 3.3 Add sticky-header clipping (`READ-3`) and tall-list reveal mode (`READ-4`) in `packages/web/src/areas/studio/panels/shared/revealIssueList.ts`.
- [x] 3.4 Keep existing assertions in `e2e/json-surface-refusal.e2e.ts` and add a mid-draft broken key test verifying unclamped `scrollTop` (`READ-5`).

## 4. Tests and decision records

- [x] 4.1 Add unit tests under `packages/web/test/` covering `KEPT-1`, `WALK-1`, `WALK-2`, `READ-1`, `READ-2`, `READ-3`, and `READ-4`.
- [x] 4.2 Remove `KEPT-1`, `WALK-1`, `WALK-2`, and `READ-1` to `READ-5` from `docs/decisions.md` while keeping `REPAIR-4` and `REPAIR-5`. Record this change in `docs/decisions-archive.md`.

## 5. Verification

- [x] 5.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer.
- [x] 5.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`.
- [x] 5.3 Run `bun run e2e` in the devcontainer and confirm `e2e/json-surface-refusal.e2e.ts` passes.
- [x] 5.4 Run the host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD`.
- [x] 5.5 Record the plain-language checklist (`.claude/rules/plain-language.md`) note here.

Notes from the run on 2026-12-31:

- 5.1-5.3: `bun run lint` found 0 warnings and 0 errors. `bun run typecheck` and `bun run build` exited 0. Full gated `bun test` passed 9739 tests with 1 skip and 0 failures across 417 files. `bun run test:tz` passed 73 tests with 0 failures. `bun run e2e` passed 109 tests, including both tests in `e2e/json-surface-refusal.e2e.ts`.
- 5.5: Plain-language checklist fails no question. This change adds no new catalog keys or reader documentation. Question 10 does not apply. The `""` path button reuses the existing `draftIssue.unknownField` sentence beside the empty JSON key token.
