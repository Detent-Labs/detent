# Design

## Context

`EditScreen.tsx` mounts `DraftRepairScreen` in place of `ProcessSurface` when a draft fails `checkDraftShape`. Because `ProcessSurface` unmounts during repair, `followStash` inside `ProcessSurface` does not run when repair saves.

`DraftShapeIssueList.tsx`, `DraftTextInput.tsx`, and `revealIssueList.ts` back refusal handling on the JSON surface and repair screen. `packages/web/test/zodContainerPaths.ts` ties `DRAFT_SHAPE` to `processBody`.

## Goals / Non-Goals

**Goals:**

- Keep a kept copy's stored revision aligned with the saved record after draft repair (`KEPT-1`).
- Make `zodContainerPaths` reject unhandled Zod types and inspect every union member's shared container keys (`WALK-1`, `WALK-2`).
- Make an unknown empty top-level key `""` clickable and selectable (`READ-1`).
- Make an EOF JSON syntax refusal select the last character of non-empty text (`READ-2`).
- Keep `revealIssueList` clear of sticky headers and keep focused Apply reachable on tall lists (`READ-3`, `READ-4`).
- Verify unclamped mid-document scroll placement in `e2e/json-surface-refusal.e2e.ts` (`READ-5`).

**Non-Goals:**

- Changing `REPAIR-4` (repair banner focus vs alert) or `REPAIR-5` (repair screen leave prompt).
- Changing `src/schema/definition.ts`, API routes, or `definitionHash`.
- Adding new studio catalog keys or visual restyling.

## Decisions

### D1: Advance kept stash revision in `draftStash.ts` from `EditScreen.tsx`

`followStashRevision(storage, actorId, processId, revision)` reads the stored stash envelope for `(actorId, processId)`. A valid stash keeps its `body` and `layout` under the new `revision`. A missing or corrupt stash triggers no write. `EditScreen`'s `onRepaired` callback calls this helper before switching to `"loaded"`. The freshly mounted `ProcessSurface` then reads the new revision.

### D2: Strict leaf allowlist and full union child traversal in `zodContainerPaths.ts`

`KNOWN_LEAF_TYPES` lists the scalar leaf types that `processBody` uses (`string`, `number`, `boolean`, `enum`, `literal`, `null`). `walk()` skips mixed unions and unmerged object unions. On any other unhandled type, `walk()` throws an `Error` naming `def.type` and `path`. For a merged object union, `collect()` walks every member's child schema for each shared key. It deduplicates recorded `(path, kind)` rows while descending into differing children.

### D3: Empty key segments format as `""` and place checks read `segments.length`

`pathOf` in `src/schema/draft-shape.ts` formats an empty string segment as `""`. `checkDraftShape` builds unknown top-level key paths through `pathOf`. `DraftShapeIssueList.tsx` checks `issue.segments.length > 0` instead of `issue.path !== ""`. It falls back to `""` when `issue.path` is empty. `locateInJsonText` already decodes `""` and returns the key token's range.

### D4: Clamp EOF syntax offsets in `issueRange`

When `issue.kind === "json"` and `offset >= text.length`, `issueRange` clamps the range. Non-empty text returns `{ start: text.length - 1, end: text.length }`. Empty text returns `{ start: 0, end: 0 }`.

### D5: Pure viewport clipping and tall-list reveal mode in `revealIssueList.ts`

The helper `computeVisibleSpan` narrows a viewport by each container's scroll padding and pinned top sticky headers. The helper `visibleSpan` gathers sticky siblings along the element's ancestor chain. The helper `revealMode` checks whether the list, input, and Apply fit in `view`.

If they fit and either end stands outside, `revealMode` returns `"list-start"`. If `apply.bottom - list.top` exceeds `view.bottom - view.top`, `revealMode` returns `"apply-end"`. It returns `"none"` when Apply aligns with `view.bottom` within 1 px. `revealIssueList` nudges the nearest scrolling ancestor when a sticky header lacks `scroll-padding-top`.

### D6: Mid-document scroll check in `e2e/json-surface-refusal.e2e.ts`

Keep all existing assertions in `e2e/json-surface-refusal.e2e.ts`. Add a test case with a malformed field key in the middle of a long wrapped draft. Assert that `placed.scrollTop` stands strictly between `0` and `scrollHeight - clientHeight`. Also assert that `placed.top` stands inside the visible scroll band.

## Risks / Trade-offs

- **Empty key formatting reaches server messages.** `RequestShapeError` now names `""` instead of dropping the key name before the message text.
- **Sticky header scanning could see a sticky footer.** Requiring `header.top <= top + 1` and `header.bottom < container.bottom` excludes sticky footers and full-height wrappers.

## Migration Plan

This is a client and shared shape-helper change only. No database migration, API contract change, or `definitionHash` change applies. Rollback reverts the commit.

## Open Questions

None.
