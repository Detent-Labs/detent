## Why

The studio refuses a malformed draft body in two places: the JSON surface's
Apply and the repair screen. Both refusals read poorly. Four open findings in
`docs/decisions.md` describe how.

- **REFUSE-1.** The JSON surface prints its refusal under a 24-row input and the
  Apply row. At 375 by 667 none of it shows, so Apply looks like a no-op. A
  screen reader hears nothing: the text has no live region, and the input has no
  `aria-invalid` and no `aria-describedby`. The text stays after an edit.
- **REPAIR-1.** A path such as `workflow.steps[14].paths[2].guard` leads
  nowhere. The author finds the place by hand.
- **REPAIR-2.** Each issue speaks schema: `must be an array if present`.
- **REPAIR-3.** On a phone the 24-row input pushes Apply far below the issues.

The owner ruled on 2026-12-19. The studio words each issue from its catalog,
and the server's 400 stays technical. The list stays after an edit, marked as
found before the latest edits. The list stands above the input. The input
grows with its text up to a cap. A press on a path selects its place in the text.

## What Changes

- Each issue of the shared draft shape check gains a `kind` and the path as an
  array of `segments`. The `message` and the server's 400 stay as they are.
- One shared issue list serves the JSON surface and the repair screen. It stands
  above the input. A count sentence in a live region leads it. Each row prints
  the path in mono as a button, then the author's sentence for the issue's kind.
- A press on a path moves the input's selection to that place in the text. When
  the text no longer holds the path, the selection goes to the nearest part that
  still exists.
- After an edit the list stays and gains a line saying that the check ran
  before the latest edits.
- The input starts at 12 rows and grows with its text up to a cap. On a phone
  the cap keeps the list's head, the input and Apply in one viewport. While
  issues stand the input carries `aria-invalid` and `aria-describedby`.
- A refused Apply scrolls the list's head into view. Focus stays on Apply.
- `docs/decisions.md` moves REFUSE-1, REPAIR-1, REPAIR-2 and REPAIR-3 to
  `docs/decisions-archive.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `process-drafts`: each shape issue carries a kind and its path segments.
- `studio-json-view`: the refusal stands above the input in the shared issue
  list. It reads in the author's words. A live region announces it, and it stays
  after an edit. The requirement that pinned the old layout goes. A new one
  covers the compiled styles of the list, the input and the surface.
- `studio-app`: the repair screen uses the same issue list and input.

## Impact

- `src/schema/draft-shape.ts`.
- `packages/web/src/areas/studio/panels/JsonView.tsx`,
  `panels/draftJsonLogic.ts`, `panels/shared/IssueList.tsx`,
  `screens/DraftRepairScreen.tsx`, `screens/draftRepairLogic.ts`,
  `packages/web/src/i18n/catalogs/studio.ts`.
- New: `panels/draftIssues.ts`, `panels/shared/DraftShapeIssueList.tsx`,
  `panels/shared/DraftTextInput.tsx`, `draft/locateInJsonText.ts`,
  `panels/refusalState.ts`, `panels/shared/revealIssueList.ts`.
- Tests: `test/drafts.test.ts`, `packages/web/test/studio-load-guard.test.ts`,
  `studio-draftJsonLogic.test.ts`, `studio-draftRepairScreen.test.tsx`,
  `studio-draftRepairLogic.test.ts`, `studio-jsonView-note.test.tsx`,
  `studio-jsonView-unapplied.test.ts`, new unit tests,
  `e2e/draft-repair.e2e.ts` and the new `e2e/json-surface-refusal.e2e.ts`.
- Docs: `docs/decisions.md`, `docs/decisions-archive.md`,
  `docs/browser-checks.md`, `.claude/rules/ui-glossary.md`.
- The definition contract stays as it is: `definition.ts`, `compile.ts` and
  `validate.ts` do not move. No `definitionHash` moves.
