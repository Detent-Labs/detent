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
names a line and a column, the issue carries the offset too.

Alternative: word the messages in the check. The owner chose the catalog, so an
API client keeps the technical text.

### Decision 2: the catalog words each kind

`draftIssues.ts` in `panels/` maps a kind to one catalog key, under
`draftIssue.*`. The English text:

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
- It may no longer hold the full path. It then returns the deepest part it
  found. It returns `undefined` when it finds no part.

A press on the path focuses the input, sets that selection and scrolls the input
so the selection shows. With `undefined` the press only focuses the input. A
`json` issue with an offset selects one character there.

### Decision 4: one shared list and one shared input

`panels/shared/DraftShapeIssueList.tsx` renders the list. Both screens mount it
above their input.

- Its head is a count sentence in a live region, `role="alert"`, keyed so a
  repeated refusal announces again. It reads "1 issue to fix" or "{count} issues
  to fix".
- After an edit, a line in slate follows the count: "Found before your latest
  edits. Apply to check again." The list keeps its rows.
- Each row prints the path as a button in mono at 12px, then the sentence in the
  body face. A row with an empty path prints the sentence alone.
- With no issues it renders nothing, so the Fix note stays the first thing above
  the input.

Both screens mount `panels/shared/DraftTextInput.tsx`, a labelled `<textarea>`.
It sets the look: mono, 12 rows at least and `field-sizing: content`. Its cap is
70% of the viewport height. It forwards a ref, so a path press can set the
selection. It keeps the id the caller passes, such as `JSON_SURFACE_INPUT_ID`.

A browser with no `field-sizing` keeps 12 rows and scrolls. While issues stand
the input carries `aria-invalid="true"` and `aria-describedby` naming the list.

The repair screen moves its count sentence from under the controls into the
list's head. Its own list markup goes.

### Decision 5: the design brief, from `/impeccable shape`

1. **Job and audience.** A process author on the JSON surface, or on the repair
   screen after a broken draft. They pressed Apply, and nothing happened that
   they could see. They need to learn what is wrong and where. The mode is
   Operate.
2. **Outcome.** The author sees the refusal without scrolling. They read it in
   their own words and reach each place with one press.
3. **Direction.** The incumbent studio world. The list reuses the warning
   callout: refusal text beside a 3px advisory rule. The path stays a machine
   value in mono. No new token, no new stamp tone and no motion.
4. **Layout, top to bottom.** On the JSON surface: any Fix note, the issue list,
   the input, the Apply row. On the repair screen: the heading,
   the banner, the issue list, the input, the controls. At 375 by 667 the count
   and the first row stand in the first viewport.
5. **States.** No issue: no list. A refused Apply: the list with its count. An
   edit after it: the stale line. A passing Apply: the list goes. Focus stays on
   Apply after a refusal.
6. **Constraints.** Catalog strings in English only. A path wraps anywhere at
   320px. Every path button keeps the 2px focus ring.

## Risks / Trade-offs

- **The scanner can miss in heavily edited text.** It falls back to the
  deepest part found. The author sees where the selection lands.
- **The parser's text differs between browsers.** Only some name a line and a
  column. Without one, the `json` row has no path button.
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
