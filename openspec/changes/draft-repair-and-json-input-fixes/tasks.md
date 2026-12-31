# Tasks

## 1. Kept stash revision on repair (`KEPT-1`)

- [ ] 1.1 Add `followStashRevision` in `packages/web/src/areas/studio/draft/draftStash.ts` to move a stored stash's revision while keeping its body and layout.
- [ ] 1.2 Call `followStashRevision(tabStorage(), actorId, processId, record.revision)` inside `onRepaired` in `packages/web/src/areas/studio/screens/EditScreen.tsx` before entering `"loaded"`.

## 2. Schema walk guards (`WALK-1`, `WALK-2`)

- [ ] 2.1 Add `KNOWN_LEAF_TYPES` in `packages/web/test/zodContainerPaths.ts` and throw an `Error` naming `def.type` and `path` on unhandled Zod types.
- [ ] 2.2 Walk every object-union member's child schema for each shared key in `packages/web/test/zodContainerPaths.ts` and deduplicate recorded `(path, kind)` rows.

## 3. JSON refusal path, range, reveal, and scroll checks (`READ-1` to `READ-5`)

- [ ] 3.1 Format empty segments as `""` in `src/schema/draft-shape.ts` and check `issue.segments.length > 0` in `packages/web/src/areas/studio/panels/shared/DraftShapeIssueList.tsx`.
- [ ] 3.2 Clamp EOF `json` syntax offsets in `issueRange` (`packages/web/src/areas/studio/panels/shared/DraftTextInput.tsx`) to the last character of non-empty text.
- [ ] 3.3 Add sticky-header clipping (`READ-3`) and tall-list reveal mode (`READ-4`) in `packages/web/src/areas/studio/panels/shared/revealIssueList.ts`.
- [ ] 3.4 Keep existing assertions in `e2e/json-surface-refusal.e2e.ts` and add a mid-draft broken key test verifying unclamped `scrollTop` (`READ-5`).

## 4. Tests and decision records

- [ ] 4.1 Add unit tests under `packages/web/test/` covering `KEPT-1`, `WALK-1`, `WALK-2`, `READ-1`, `READ-2`, `READ-3`, and `READ-4`.
- [ ] 4.2 Remove `KEPT-1`, `WALK-1`, `WALK-2`, and `READ-1` to `READ-5` from `docs/decisions.md` while keeping `REPAIR-4` and `REPAIR-5`. Record this change in `docs/decisions-archive.md`.

## 5. Verification

- [ ] 5.1 Run `bun run lint`, `bun run typecheck`, and `bun run build` in the devcontainer.
- [ ] 5.2 Run the full `bun test` suite with `DATABASE_URL` set via `scripts/test-gated.sh` (with `bun run serve` stopped) and `bun run test:tz`.
- [ ] 5.3 Run `bun run e2e` in the devcontainer and confirm `e2e/json-surface-refusal.e2e.ts` passes.
- [ ] 5.4 Run the host `whitespace.sh`, `prose.sh`, and `machine-paths.sh` gates over `origin/main..HEAD`.
- [ ] 5.5 Record the plain-language checklist (`.claude/rules/plain-language.md`) note here.
