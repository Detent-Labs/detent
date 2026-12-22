# Design

## Context

See `proposal.md` for the motivation. Commit `78002bc7` already ships most of
the layout in `StepsRail.tsx`, `StepPage.tsx` and
`shared/PluginEnvelopeEditor.tsx`. This change keeps that code where the owner
kept the design. It corrects the code where an owner decision or a project
rule says otherwise.

Four causes turned 44 tests red:

1. The section header's name span now leads with a chevron `<svg>`. The
   parser in `studio-stepPage.test.tsx` reads the first `<span>` whose
   content is plain text, so it reads the summary span instead. About 40
   tests follow from that.
2. Description is now a `<textarea>`. The test "stands a description check
   directly under Description" counts `<input`.
3. The plugin envelope's `<legend>` now carries a compiled class. The data
   sources panel test matches `<legend>What kind of source</legend>` as a
   literal.
4. `StepsRail.tsx` prints "Filter steps", "Filter steps…" and "No matching
   steps." as literals. The literal-text scan refuses them, and the design
   language says every string a person reads comes from a catalog.

## Design brief (`/impeccable shape`)

The owner already decided the layout in code. Discovery was the three
questions below, answered on 2026-12-22. The brief records the result.

- **Job and audience:** a process author working one step at a time. This is
  Operate mode: the author scans, so the page stays precise and quiet. A long
  process (20+ steps) must stay easy to move through.
- **Direction:** the incumbent register world stays. The rail gains wayfinding
  (filter, kind marks, a foot that stays in view). The page gains density
  where it saves scrolling: Name beside the kind picker, set-first in the
  kicker row. No new color, radius, shadow or motion.
- **States:** a rail with five or fewer steps has no filter. A filter with
  no match says so in words. A filter never hides the step the page holds
  after an outside move (D5).
- **Anti-goals:** no visible keys and no machine chips in the rail. An icon
  never carries a fact a screen reader cannot read.
- **Constraints:** catalog strings only, the 4-point space scale, the type
  scale in `DESIGN.md`, and layout caps from tokens.

## Goals / Non-Goals

**Goals:**

- `main` passes the full suite again, and the specs describe the shipped
  layout.
- The three owner decisions (D1 to D3) land in code, spec and `DESIGN.md`.

**Non-Goals:**

- No new step page section and no change to section order or open rules.
- No change to the canvas, the Forms tab or the form editor.
- No change to the definition contract or any API.

## Decisions

### D1. The reading column takes the narrow layout cap (owner decision)

The step page column and the Fields view card both cap at `layout.capNarrow`
(`--layout-cap-narrow`, 61rem). The commit's 64rem is no token, and
`DESIGN.md` couples the card to the step page's column. Alternatives were
64rem for both, or 64rem for the page alone. The owner picked the token. The
checks rail keeps its own 52rem cap; nothing couples it to the step page.

### D2. Rail kind icons carry hidden text (owner decision)

Each kind icon stays `aria-hidden`. A visually hidden span with catalog text
sits beside it, inside the row's button. The text then joins the row's
accessible name.

The keys are `stepsRail.kindInitial` ("First step"),
`stepsRail.kindSubprocess` ("Calls another process") and `stepsRail.kindEnd`
("End"). The rail already compiles a `visuallyHidden` style; the spans reuse
it. A call step that is also the first step carries both marks. Alternatives
were pure decoration or no icons at all.

### D3. The filter matches the visible name only (owner decision)

The filter compares the trimmed, lowercased query with the row's printed
label, the one `stepText` returns. That includes the "(unnamed step)"
placeholder. It never reads `step.key`. Every match then shows the typed text
on screen. The owner turned down the alternative, name plus key, because the
rail prints no key.

### D4. The filter applies only while its bar shows (my call)

The commit keeps the query in state when the step count drops to five or
fewer. The bar then disappears while the query still hides rows. Nothing can
clear it. The filter therefore applies only while the draft holds more
than five steps. A typed query that outlives the bar hides nothing.

### D5. The filter clears where it would hide the step the author goes to (my call)

The rail's foot focuses a new step's row after Enter. A walk, a Fix or the
canvas can move the current step to any step. A filtered rail would hide
that row. Focus would fall nowhere, and the rail could not keep the current
row in view.

Two events therefore clear the filter. One is a step added from
the foot. The other is a change of the current step to a step the query does
not match. Typing a query that excludes the current step does not clear it.
That event changes only the query; the current step stays.

### D6. Grips stay disabled while filtering (kept from the commit)

A filtered list numbers rows by their place in the whole draft. A drag or a
keyboard move between two visible rows would land at a hidden position. The
grips therefore stay disabled while the filter holds a query, as in the
commit.

### D7. Typography follows the scale (my call)

The filter input drops the commit's `fontSize: 13` and takes the body control
text (15px), as every other studio input does. The plugin envelope's legend
takes the Legend style (0.06em tracking, not 0.1em). Its field captions keep
the Label style (0.1em), which they already match.

### D8. Section headers show their state twice, by design (kept from the commit)

A `ChevronDown` (open) or `ChevronRight` (closed) leads each section name, at
18px and a 1.75 stroke, `aria-hidden`. The button's `aria-expanded` stays the
state a screen reader reads. The open header keeps the current mark and adds
the ledger wash (`colors.surfaceMuted`).

### D9. Tests read structure over exact markup (my call)

The section parser takes the name span's text after stripping any `<svg>`
element. It still reads the first span of the header. The description test
counts one text control, `<input` or `<textarea`. The legend test matches
`<legend[^>]*>What kind of source</legend>`.

Each repaired test must still
fail when the behavior it names breaks. The implementer proves this once per
test, with a mutation on a copy of the tree. The shared tree stays untouched.

## Risks / Trade-offs

- [The sticky bar hides a focus ring] → The browser check tabs to the first
  row. The `spa-accessibility` spec requires the whole ring in view.
- [A cleared filter surprises an author] → It clears only on a hidden step. A
  visible match keeps the query.
- [61rem is narrower than 64rem] → Each masthead column loses about 1.5rem.
  The browser check reads a long German step name at 1280px.

## Migration Plan

UI only, no stored data. Rollback is a revert of the merge commit.

## Open Questions

None.
