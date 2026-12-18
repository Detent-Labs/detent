## Context

The studio keeps a draft as a deep partial of `AuthoredProcessBody`. The store's
`replace` takes any object and validates nothing. One shape check,
`checkDraftShape` in `packages/web/src/areas/studio/draft/load-guard.ts`, stops
a broken container before it reaches the store. Only the JSON surface's Apply
calls it, through `parseDraftText`.

Three load paths hand a body to the store with no check:

- the first load in `EditScreen` (`getDraft`, then `DraftProvider initial`);
- `adoptDraft` in `useDraftToolbarActions` (`panels/DraftToolbar.tsx`), which
  serves the conflict reload and the save point restore;
- `runRestore` in `EditScreen`, which restores a kept copy from
  `sessionStorage`.

Two more screens read a stored body: the Versions screen's `describeChanges`
and the Tools screen's catalog. Both read it through `unknown`-typed guards. A
malformed body draws there without the check, so this change leaves both alone.

The server's `saveDraft` checks the envelope and stores the body unparsed. The
`process-drafts` capability states that rule.

The check reads containers only. An object in a `contract.outcomes` element
reaches `<span>{o}</span>` in `ContractPanel` and `<option>{o}</option>` in
`StepPage`, and React throws. A `LocalizedText` entry that holds an object
comes back from `resolveDraftLocalizedText` and crashes four call sites.

The owner ruled on 2026-12-18:

- The server refuses a malformed body on save, and the studio checks on every
  load path.
- A stored body that fails the check opens a repair screen. That screen shows
  the issues and the raw body, with Apply, Discard draft and Back.

## Goals / Non-Goals

**Goals:**

- One shape check, in `src/`, that the server and the studio both call.
- The check reads string leaves and `LocalizedText` values as well as
  containers.
- No new malformed body reaches the `drafts` table through `saveDraft`.
- No load path crashes the studio on a malformed stored body.
- An author can repair a malformed draft inside the studio.

**Non-Goals:**

- No contract change. The check stays looser than `authoredProcessBody` and
  states no business rule.
- Number and boolean leaves stay unchecked. So does every leaf below a union
  whose members are not all objects (Decision 2).
- A save point restore on the server stays unchecked (Decision 4).
- The JSON surface's refusal layout stays as it is. REFUSE-1 keeps its own
  entry, except for the doubled path (Decision 2).

## Decisions

### Decision 1: the check moves to `src/schema/draft-shape.ts`

The module exports `checkDraftShape`, `DRAFT_SHAPE`, `KNOWN_KEYS`, `Shape` and
`DraftShapeIssue`. It imports nothing but types. The root `package.json` adds
the entry `"./schema/draft-shape"`. The studio imports it from
`workflow-engine/schema/draft-shape`. It reaches `canonical-json` the same way.

The file `load-guard.ts` goes. Its one caller, `draftJsonLogic.ts`, imports the
new path. The test file `packages/web/test/studio-load-guard.test.ts` keeps its
place and its schema walk. It imports the new path too. The file `CLAUDE.md`
lists `KNOWN_KEYS` among the studio's hand-kept mirrors, in `load-guard.ts`.
That sentence names the new path.

Alternative: keep the check in `packages/web` and copy it into `src/`. Two
copies drift, and the owner asked for one check.

### Decision 2: the check reads string leaves and `LocalizedText` values

`Shape` gains two row kinds:

- `strings`: a list of keys that hold a string wherever they appear. A `string` row in an
  `arrays` entry now checks that each element is a string.
- `localized`: a list of keys that hold a `LocalizedText` wherever they appear.
  A `LocalizedText` is a plain object whose every value is a string.

A string leaf is a key whose schema is `z.string()`, a string `z.enum` or a
string `z.literal`, after `optional`, `nullable` and `default` wrappers. The
check reads every such leaf that sits outside a union and outside an opaque
record.

A union whose members are all objects reads as the merge of its members' keys.
A key whose kind differs between members stays unchecked. The view entry,
`z.union([viewNote, viewField])`, reads this way. Its `ref`, `group`, `tab`,
`kind` and `validationMode` are string rows. Its `text` is a `localized` row,
and its `validation` is a container row. The note's `text` is a `LocalizedText` the
studio draws, so it needs this rule.

The check reads a record only when its schema is `localizedText`, compared by
identity.
Every other record stays opaque: a plugin `config`, `columnMapping`, an action
`output`, a subprocess `inputMapping` and `outputMapping`, and an option's
`attributes`. A structural test cannot tell `localizedText` from `columnMapping`,
since both are records of strings.

A `null` string leaf fails, as a `null` container already does. No string leaf
of `processBody` admits `null`. The root's own `key` check becomes a `strings`
row.

The schema walk in `studio-load-guard.test.ts` grows one pass. It lists the
schema's string leaves and `localizedText` sites, and compares them with the
table both ways. The helper `zodContainerPaths.ts` learns the object-union
merge. Its assertion that `view.fields[].validation` is no container flips. A new string key in `definition.ts` then fails that test until
the table names it.

An issue's `message` stops repeating its path. Its old form quoted the path, as
in `'workflow.steps' must be an array if present`. The new form drops that
quote. The function `parseDraftText` already prints the path in front. The
unknown top-level key's message reads `is not a top-level field of a process
body`.

The function `parseDraftText` returns `{ draft }` or `{ error, issues }`. The
`issues` array holds each `DraftShapeIssue`. Text that does not parse as JSON
yields one issue with the path `""`. The JSON surface keeps reading `error`, and the repair screen
reads `issues`.

Number and boolean leaves stay unchecked. React prints a number and drops a
boolean, so neither crashes the studio. A `ponytail:` comment on `Shape` names
that ceiling, the leaves below a mixed union and the opaque records.

Alternative: walk the Zod schema at run time. That ties production code to Zod
internals, which only the test helper reads today.

### Decision 3: `saveDraft` runs the check inside `checkEnvelope`

`checkEnvelope` in `src/engine/drafts.ts` calls `checkDraftShape(input.body)`
after the envelope and size checks. An issue raises `RequestShapeError`. The
message reads `draft body has a malformed shape:` and lists each issue as
`<path> <message>`, joined by `; `. It names at most ten, then the count of the
rest. `src/http/errors.ts` already maps `RequestShapeError` to 400 with type
`request-shape`.

`checkJsonEnvelope` stays as it is, since `saveTemplate` shares it.

A draft under construction still saves. The check refuses a broken container or
leaf type, and a top-level key the definition contract does not declare. It
never refuses a broken business rule. The JSON surface's Apply already refuses
such a key. A step with no exit, a dangling path
target and an empty base-locale label all still save.

The studio's own saves pass. Its setters write through `DraftOf<AuthoredProcessBody>`,
so the type checker keeps every string leaf a string. The full e2e run covers
the authoring flows that autosave.

### Decision 4: a save point restore stays unchecked on the server

`restoreSavePoint` copies a stored save point back into the draft. A save point
holds a body some earlier `saveDraft` accepted. Bodies saved after this change
pass the check. A body saved before it can fail, and the studio's repair screen
catches it on the restore's reload (Decision 6). The project is pre-1.0, so no
stored draft from before this change needs to survive.

### Decision 5: the repair screen

`EditScreen`'s load state gains `{ kind: "malformed"; record; issues }`. The
first load runs `checkDraftShape(record.body)`. A failing body sets that state,
and `screens/DraftRepairScreen.tsx` stands in place of the process surface.
The address stays `/studio/processes/:id/edit/:tab`. The pure parts sit in
`screens/draftRepairLogic.ts`. They are the issue lines, the count sentence and
the mapping of an Apply answer to the next state.

The `malformed` state keeps `canPublish` and `canPlanMigration` from the last
`GET`. A state entered from a save point restore carries the values the process
surface held. Apply's answer is a bare draft, so it merges over that record as
`{ ...record, ...answer }`.

The design brief, from `/impeccable shape`:

1. **Job and audience.** An author opens a draft stored with a broken shape.
   An API client or an older build stored it. They need to learn why the
   process surface cannot open, then repair the body or drop the draft. The
   mode is Operate.
2. **Outcome.** A repaired body opens the process surface. Success means the
   author never sees a crash, and never needs a tool outside the studio.
3. **Direction.** The incumbent studio world, with no new token or component
   family. The screen joins three existing parts: the load banner, the JSON
   surface's input and the discard dialog. The issue list is the focal point.
4. **Layout, top to bottom.**
   - The back link: a ghost button, "← Back to processes", as on the
     not-found state.
   - One `<h1>` with the process name, read as the discard dialog reads it.
   - The load banner: the 2px refusal box with its tilted stamp. Its message
     reads "This draft cannot open. Its stored definition has a shape the
     studio cannot read."
   - The issue list: a `<ul>` with an id. One line per issue: the path in mono
     at 12px, then the message in the body face. A path wraps anywhere at 320px. A JSON syntax
     issue reads as one line with no path.
   - The input: the label "Stored definition (JSON)", then a mono `<textarea>`
     of 24 rows. It holds the stored body, pretty-printed. While issues stand,
     it carries `aria-invalid="true"` and `aria-describedby` naming the list.
   - The controls row under the input: Apply as the one primary action, then
     Discard draft, outlined in the accent. A press on Discard draft opens
     `DiscardDraftDialog`. Its focus returns to the repair screen's Discard
     draft control. Its process label reads `label[baseLocale ?? "en"]` only
     when that value is a string, and the untitled fallback otherwise.
5. **States.**
   - An empty text does not save. The list reads one issue: "Enter the
     definition to save."
   - Apply checks the text with `parseDraftText`. A failing text replaces the list
     and leaves the focus on Apply. A live region with `role="alert"` names the
     count, as in "3 issues remain".
   - A passing text saves through `saveDraft` with the stored revision and
     layout. While the request runs, Apply reads "Saving…" and stays disabled.
     The answer merges over the record, and the process surface mounts clean.
   - A 409 prints the conflict sentence under the controls, with Reload. Reload
     runs the first load again.
   - Every server answer that prints a message focuses that message, which
     carries `tabIndex={-1}`. Apply is disabled while saving and has lost focus
     by then. The message has no `role="alert"`, since focus announces it.
   - A 400 prints the server's message under the controls. The shared check
     makes it rare.
   - A 401 ends the session through `useFail`, as every studio request does.
     Any other failure prints `describeCaughtError` under the controls and
     keeps the text.
   - A confirmed discard deletes the kept copy with `clearStash`, then returns
     to the process list, as the `⋮` menu's discard does.
6. **Constraints.** The studio catalog carries every string, in English only.
   No motion, no toast and no new stamp tone. The controls row wraps at 375px.

### Decision 6: a reload or a save point restore routes to the repair screen

`adoptDraft` checks the fetched body before `replace`, and returns whether it
adopted. A failing body does not reach the store. The hook calls `drop()`
first, so the unmount plan reads `"nothing"` and writes no kept copy. It then
calls a new `onMalformedDraft(record, issues)` callback and returns `false`.
`EditScreen` switches to the `malformed` state with that record.

On `false`, `reload` returns before `setFailure`, `onCanPublishChange` and
`clearError`. The save point restore skips `onRestored`, whose selection logic
would read the malformed `steps`.

Both callers discard local work by design. A reload follows a conflict. Its
banner already says that Reload drops unsaved changes. A save point restore has
already stored the restored body on the server. It kept the replaced work as a
save point. Opening the repair screen loses nothing the author still holds.

### Decision 7: a malformed kept copy offers only its discard

`readRestorable` in `draft/draftStash.ts` runs `checkDraftShape` on the copy's
body. Its answer gains a `malformed` flag. A failing body still
opens the restore notice, with another sentence: "This tab kept a copy of
unsaved work. Its shape is broken, so the studio cannot restore it." Only "Discard
them" stands. The studio writes the copy itself, so this case needs a damaged
`sessionStorage` entry or an older build.

## Risks / Trade-offs

- **The server refuses a save the studio produced.** A cast somewhere could
  write a non-string into a string leaf. Mitigation: the type argument in
  Decision 3 and the full e2e run. The refused save shows the existing save
  banner and loses no local work.
- **An older malformed body stays in a save point.** Decision 4 accepts that.
  The repair screen catches it on restore.
- **The table can lag the schema.** The schema walk fails on a missing row in
  either direction.
- **One-way door.** None. The check is a module and a call site, and a later
  stage can widen or narrow it. The `Shape` row kinds are internal.

- **A malformed template fails one step later.** `saveTemplate` keeps the
  envelope check alone, so it can still store a malformed body. "Start from
  template" then meets the 400 from `saveDraft`, and the process list prints its
  message. A check there needs a templates delta of its own.

## Migration Plan

No data migration. A draft stored before this change that fails the check stays
in the table. The studio opens it on the repair screen, and the next save
stores a repaired body. Deployment is one release, server and studio together.
Rollback restores the old behavior, and stored drafts stay readable by both.

## Open Questions

None. The owner settled the server refusal and the repair screen on 2026-12-18.
