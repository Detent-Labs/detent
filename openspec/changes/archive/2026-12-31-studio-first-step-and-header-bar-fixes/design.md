# Design

## Context

The review of `studio-first-steps-stay-calm` recorded four open items in `docs/decisions.md` (`FIRSTSTEP-1` through `FIRSTSTEP-4`):

- `nextStepKey` passes an empty derived slug into `dedupeKey`. With a sibling keyed `""`, `nextStepKey` returns `"_2"` for non-Latin labels like `"审批"`.
- `usePendingInput` commits on Enter or blur. Browser Back or Forward switches tabs without firing blur on every removed input. An unsettled typed step name then drops silently.
- `ProcessHeaderBar` places `PublishReasonLine` inline ahead of the buttons inside `trailingCluster`. Toggling the reason wraps `trailingCluster` at 760px to 900px and inside itself at 320px to 430px. That moves `Publish` vertically.
- `styles.publishReason` sets `whiteSpace: "nowrap"`. At 375px, `"Needs the publish permission for this process"` stretches to 444px and pushes the buttons past the viewport edge.

No schema, database, or definition contract change belongs here.

## Goals / Non-Goals

**Goals:**

- Return `""` from `nextStepKey` whenever the derived base-locale slug is empty, regardless of sibling keys.
- Commit any non-empty unsettled pending step name when `usePendingInput` unmounts, using the blur rule.
- Keep `Publish` at a fixed horizontal and vertical position when `publishReason` toggles across 320px, 375px, 420px, 760px to 900px, 1024px, and 1280px.
- Wrap `publishReason` cleanly inside the header bar so 375px has zero horizontal overflow while buttons remain trailing-aligned.

**Non-Goals:**

- Changing `dedupeKey` for non-empty slugs or field-key derivation.
- Adding new catalog strings or changing existing publish reason copy.
- Redesigning the header bar's back control, name input, state line, or overflow menu.

## Shape Brief

Mode: Author, inside Detent's process surface header bar (`DESIGN.md` Layout and Buttons).

- `headerBar` stays a two-column CSS grid (`auto minmax(0, 1fr)`) above its 2px bottom divider.
- Row 1 holds the back control and `firstRow` (`leading` plus `trailingCluster` holding `Test`, `Publish`, and `⋮`). Toggling `publishReason` never changes Row 1's contents or width.
- Row 2 renders `PublishReasonLine` directly inside `<header>` when `gate.look !== "ready"`. It aligns right (`justifySelf: "end"`, `textAlign: "right"`), uses `gridColumn: 2` by default, and spans `1 / -1` at `@media (max-width: 30rem)` like `sentences`.
- `publishReason` sets `whiteSpace: "normal"`, `overflowWrap: "anywhere"`, `maxWidth: "100%"`, and `minWidth: 0`, keeping 11px uppercase tracked type and its existing muted or refusal tone.

## Decisions

### D1: Guard empty derived slugs in `nextStepKey` (`FIRSTSTEP-1`)

`nextStepKey` returns `""` before calling `dedupeKey` whenever `newDerived === ""`. Both step-naming routes (`newNamedStep` and `StepPage`) read `nextStepKey`. Both stay consistent with non-base content locales.

### D2: Commit unsettled pending text in unmount cleanup (`FIRSTSTEP-2`)

`usePendingInput` stores the latest `text` and `onCommit` in `textRef` and `onCommitRef`. An unmount cleanup `useEffect(() => () => { ... }, [])` checks `!settled.current`. It calls `pendingInputAction({ type: "blur", windowFocused: true }, textRef.current, false)`. If `action.do === "commit"`, the cleanup sets `settled.current = true` and invokes `onCommitRef.current(action.name, "blur")`. Inputs settled by Enter, Esc, or blur stay silent. Blank inputs do nothing.

### D3: Place `PublishReasonLine` on its own header grid sub-row (`FIRSTSTEP-3`, `FIRSTSTEP-4`)

Moving `PublishReasonLine` out of `trailingCluster` into `<header>` after `firstRow` decouples its width from `firstRow` wrapping. `trailingCluster` keeps `marginLeft: "auto"` around `draftActions` and `headerBarMenu` alone. Buttons never strand at the left edge. `PublishReasonLine` sits above the 2px bottom border and aligns right below the buttons. Below `30rem`, the reason spans `1 / -1` so long reasons wrap without horizontal scroll.

## Risks / Trade-offs

- **Updating existing placement assertions in `studio-processHeaderBar-publishGate.test.tsx`.** Two tests checked the old inline placement ahead of `Test`. Updating them aligns unit tests with the sub-row layout.
- **Unmounting commits pending text.** This follows D3 and stops browser Back from dropping a typed name.

## Migration Plan

Web-only UI and logic fix with no database, API, or `definitionHash` impact. Rollback reverts the three source files and their test updates.

## Open Questions

None.
