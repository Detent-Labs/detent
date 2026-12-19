## Context

The shared draft shape check, `checkDraftShape` in `src/schema/draft-shape.ts`,
returns issues of the form `{ path, message }`. The server joins them into the
message of its 400. The studio shows them in two places.

- The JSON surface (`panels/JsonView.tsx`) joins them into one string through
  `parseDraftText` and prints it in a `<p>` under the Apply row. That `<p>` has
  no live region. The 24-row input has no `aria-invalid` and no
  `aria-describedby`. The string stays after an edit.
- The repair screen (`screens/DraftRepairScreen.tsx`) prints a list above its
  24-row input: the path in mono, then the message. A count sentence in a live
  region stands under the controls.

The messages speak schema: `must be an array if present`, `must be a string`.
The path is a dotted string such as `workflow.steps[14].paths[2].guard`. A
`LocalizedText` key may hold a dot, so the string cannot be split back into its
parts.

No helper in the repository maps a path to a place in JSON text.

The owner ruled on 2026-12-19:

- The studio words each issue from its catalog. The server's 400 stays
  technical.
- The list stays after an edit, marked as found before the latest edits.
- The list stands above the input, and the input grows with its text. A press
  on a path selects its place in the text.

## Goals / Non-Goals

**Goals:**

- One issue list and one input behavior for the JSON surface and the repair
  screen.
- A refusal that shows at 375 by 667 and that a screen reader announces.
- Author words for every issue kind, from the studio catalog.
- A path that leads to its place in the text.

**Non-Goals:**

- The check's rules and the server's message stay as they are.
- No line numbers in the input, and no syntax colors.
- REPAIR-4 (the banner's double announcement) and REPAIR-5 (typed repair text
  leaving without a prompt) stay open.
- The checks rail and its issues stay as they are.

## Decisions

### Decision 1: each issue carries a kind and its path segments

`DraftShapeIssue` becomes `{ path, segments, kind, message }`.

- `segments` is the path as an array of keys and indexes, for example
  `["workflow", "steps", 14, "paths", 2, "guard"]`. The root issue has `[]`.
- `kind` is one of `"array"`, `"object"`, `"string"`, `"localized-text"`,
  `"unknown-field"` and `"root"`. The first four name the type the place needs.
  A `LocalizedText` site that is no object takes `"localized-text"`. A value
  inside one that is no string takes `"string"`.
- `path` and `message` stay as they are. The server's 400 reads them alone.

The studio adds two kinds of its own, outside the check. The kind `"json"` marks
text that does not parse. The kind `"empty"` marks an empty text on the repair
screen. The type
`DraftTextIssue` in `panels/draftJsonLogic.ts` is `DraftShapeIssue` plus those
two. A `"json"` issue carries the parser's own text as `detail`. When that text
names a position, or a line and a column, the issue carries the offset too.

`ParsedDraft` becomes `{ draft } | { issues: DraftTextIssue[] }`. The joined
`error` string goes, since no reader of it remains.

Alternative: word the messages in the check. The owner chose the catalog, so an
API client keeps the technical text.

### Decision 2: the catalog words each kind

`draftIssues.ts` in `panels/` maps a kind to one catalog key, under
`draftIssue.*`, except `empty`. The catalog strings have no backticks:
`This needs a list in square brackets: [ ].` The English text:

| Kind | Sentence |
|---|---|
| `array` | This needs a list in square brackets: `[ ]`. |
| `object` | This needs named values in braces: `{ }`. |
| `string` | This needs text in quotes. |
| `localized-text` | This needs text for each language, such as `{ "en": "…" }`. |
| `unknown-field` | A process has no setting by this name. Check the spelling. |
| `root` | The definition needs to start with `{` and end with `}`. |
| `json` | This is not valid JSON. The browser says: {detail} |
| `empty` | Enter the definition to save. |

The `json` sentence keeps the parser's text, since it names the token. The
`empty` sentence keeps the key `draftRepair.emptyText` it has today.

### Decision 3: a path press selects its place in the text

`draft/locateInJsonText.ts` exports `locateInJsonText(text, segments)`. It
returns `{ start, end }` offsets into `text`, or `undefined`.

- It scans the text token by token and tracks the path of each value. It needs
  no valid parse, so it works on edited text.
- For a key it selects the key's string token, quotes included. For an array
  index it selects the first token of that element.
- Among equal keys in one object it selects the last, as `JSON.parse` keeps
  the last.
- It may no longer hold the full path. It then returns the deepest part it
  found. It returns `undefined` when it finds no part.

A press on the path focuses the input and sets that selection. With `undefined`
the press only focuses the input. A `json` issue with an offset selects one
character there.

After `setSelectionRange`, the press sets `scrollTop` so the selection's line sits
mid-box. It reads that line's top from a hidden copy of the input's box. The copy
takes the input's width, font and padding. It holds
`text.slice(0, start)` and a marker. The marker's `offsetTop` is the true
position, soft wraps included. Each engine scrolls a textarea on its own
terms after `setSelectionRange`, so the press sets the scroll itself.

### Decision 4: one shared list and one shared input

`panels/shared/DraftShapeIssueList.tsx` holds the list. Both screens mount it
above their input.

- The list takes the issues, a `label`, a stale flag, a `refusal` number and a
  locate callback. The repair screen passes `draftRepair.issuesLabel`. The JSON
  surface passes a new key `jsonView.issuesLabel`, "Issues in the draft body".
- Its head is a count sentence. The number `refusal` counts the refused
  Applies. At 0 the count prints in a plain `<p>`. Above 0 it prints in
  `<p role="alert" key={refusal}>`, so a repeated refusal announces again. The
  repair screen opens at 0, so only the banner speaks on open.
- The count reads from new keys: `draftIssue.countOne` "1 issue to fix" and
  `draftIssue.countMany` "{count} issues to fix". The function
  `issueCountSentence` moves to `panels/draftIssues.ts`, and the two
  `draftRepair.count*` keys go.
- After an edit, a line in slate follows the count: "Found before your latest
  edits. Apply to check again." That line is a sibling `<p>` after the alert,
  outside any live region. The list keeps its rows.
- Each row prints the path first, then the sentence in the body face. The path
  is an authoring command: slate mono at 11px, weight 600. A row with an empty path prints the sentence alone. A `json` issue
  with an offset prints a mono button `line {line}, column {column}`
  (`draftIssue.jsonAt`) before its sentence. Its press selects one character
  at the offset.
- The locate callback takes the issue, so it can read the segments or the
  offset.
- The row style comes from `IssueList.tsx`. Move `item` into its own exported
  `stylex.create` block, `calloutRow`, which `IssueList.tsx` reads too. The
  list cannot reuse `IssueItems` itself, which reads `EditorIssue`.
- With no issues it prints nothing, so the Fix note stays the first thing above
  the input.

Both screens mount `panels/shared/DraftTextInput.tsx`, a labelled `<textarea>`.
It sets the look: mono and `field-sizing: content`. It forwards a ref, so a path
press can set the selection. It keeps the id the caller passes, such as
`JSON_SURFACE_INPUT_ID`.

- The floor of 12 rows comes from `minHeight: "calc(12lh + 2 * <padding>)"`,
  since `field-sizing: content` ignores `rows`. The padding is today's
  `space.s2`. The input keeps `rows={12}` for browsers without `field-sizing`.
- Its cap is `max(<12 rows>, calc(100dvh - 20rem))`, so on a 375 by 667 phone
  the list's head, the input and Apply share one viewport. 20rem stands for
  the header, the header bar and the list's head. The browser check
  measures that stack at 375 by 667 and corrects the constant.
- A browser with no `field-sizing` keeps 12 rows and scrolls.
- While issues stand the input carries `aria-invalid="true"` and
  `aria-describedby` naming the list.

The repair screen moves its count sentence from under the controls into the
list's head. Its own list markup goes.

The base requirement "The JSON surface renders from compiled styles" pins the
old layout declaration for declaration. The `studio-json-view` delta removes it.
An added requirement covers the compiled styles of the three files instead.

### Decision 5: the design brief, from `/impeccable shape`

1. **Job and audience.** A process author on the JSON surface, or on the repair
   screen after a broken draft. They pressed Apply, and nothing happened that
   they could see. They need to learn what is wrong and where. The mode is
   Operate.
2. **Outcome.** The author sees the refusal without scrolling. They read it in
   their own words and reach each place with one press.
3. **Direction.** The incumbent studio world. The list reuses the warning
   callout: refusal text beside a 3px advisory rule. The path stays a machine
   value in mono. Each path is an authoring command in slate, and the accent
   marks only Apply. No new token, no new stamp tone and no motion.
4. **Layout, top to bottom.** On the JSON surface: any Fix note, the issue list,
   the input, the Apply row. On the repair screen: the heading,
   the banner, the issue list, the input, the controls. At 375 by 667 the count
   and the first row stand in the first viewport.
5. **States.** No issue: no list. A refused Apply: the list with its count. An
   edit after it: the stale line. A passing Apply: the list goes. A refusal
   calls `scrollIntoView({ block: "start" })` on the list when its head stands
   above the view or Apply ends below it. Focus stays on Apply.
6. **Constraints.** Catalog strings in English only. A path wraps anywhere at
   320px. Every path button keeps the 2px focus ring.

## Risks / Trade-offs

- **The scanner can miss in heavily edited text.** It falls back to the
  deepest part found. The author sees where the selection lands.
- **The parser's text differs between browsers.** V8 names a position, and
  newer V8 a line and a column too. Firefox names a line and a column. JSC, in
  Bun and Safari, names none. Without one, the `json` row has no line button.
- **The cap's 20rem is an estimate.** The browser check measures the stack
  above the input at 375 by 667 and corrects it.
- **`field-sizing` lacks support in some browsers.** They keep 12 rows and
  scroll, which still fits a phone better than 24.
- **One-way door.** None. The new fields are additive, and the server reads
  neither.

## Migration Plan

No data migration. The server keeps its message. Both screens ship in one
release.

## Open Questions

None. The owner settled the wording site, the stale list and the layout on
2026-12-19.
