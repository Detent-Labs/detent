# Design

## Context

See proposal.md for the motivation. These facts of today's studio code shape
the approach. All paths sit under `packages/web/src/areas/studio/`.

- `draft/key-readers.ts` walks every CEL expression in a draft. It reads
  `data.<key>` from the parsed tree and edits a source by node range
  (`rewriteFieldRead`). The parser is `parseAst`, the engine's own CEL
  library. Each node carries `start` and `end`. A string literal is
  `{op: "value", args: "<text>"}`, and its range includes the quotes.
- The key rewrite refuses two moves (`key-readers.ts::rewritePlan`). It
  moves nothing while another field carries `from`, since the readers may
  be that field's. It moves nothing while another field carries `to`,
  since the move would merge two fields' readers.
- `draft/choiceValue.ts`: `applyChoiceName` and `applyChoiceValue` move a
  choice's stored value and carry the field's own `default` along
  (`rewriteDefaultValue`). Both take only the field. A value a
  published version holds never moves by name (`usePublishedOptionValues`).
- The Developer view's "Stored value" input writes on every keystroke. Its
  `onChange` calls `updateChoiceValue` in `panels/FieldCatalogPanel.tsx`.
  The key input instead holds the typed text and commits on blur or Enter
  (`panels/fieldCatalogLogic.ts::keyInputStep`).
- `panels/FieldCatalogPanel.tsx`: the rewrite line is one polite live region
  under the field's label. It reads "Updated 1 condition." or "Updated
  {count} conditions." (`fieldCatalogLogic.ts::rewriteLineFor`). Its count
  comes from the draft before the write, since a `mutate` recipe returns
  nothing to its caller.
- `panels/fieldCatalogLogic.ts::takenFieldKeys` already steps a derived key
  past every key an expression reads that no field carries. A label or a
  palette mint therefore never inherits orphaned readers. Only a hand key
  commit (`commitKeyInput`) can, since `keyCommitProblem` refuses a key
  another field carries and nothing else. A choice value has no such guard:
  the `taken` set in `applyChoiceName` holds only the sibling values.
- Studio checks are functions `(draft) => EditorIssue[]`. A check with
  `source: "view"` reads as Worth a look (`draft/checksRail.ts::issueSeverity`).
  The function `draft/validation.ts::runValidation` pushes it. The file
  `draft/checkSentence.ts` matches its message against `LITERAL_RULES`. An aim
  may carry a `value` slot. The function `checkUnwrittenTechnicalFields` in
  `draft/view-flags.ts` is the model.
- `draft/view-flags.ts::structuralWriterIds` lists the fields that something
  writes. A writer is an action output, a subprocess output mapping, a column
  mapping or a contract input. The file `panels/askedOnRows.ts` lists the
  steps whose view places a field.
- The engine seeds every unset field from its `default` at instance start
  (`src/runtime/fields.ts::applyFieldDefaults`, called from
  `src/runtime/instances.ts`).

## Goals / Non-Goals

**Goals:**

- A choice value move takes every comparison of that field with the old value
  along, in the same draft write.
- A comparison with a value no choice stores reads as a check. It shows on
  the rail and at the field card's Choices zone.
- A hand key commit that inherits readers says how many. A hand value commit
  that adopts comparisons says how many too.
- The Read by section says when its field stays empty.

**Non-Goals:**

- KEYFOLLOW-3, a published child's key change that leaves callers on the old
  key. It needs a server route over other processes and gets its own change.
- The value twin of KEYFOLLOW-3. A caller's guard such as
  `child.data.status == "open"` keeps the old value after a contracted child
  renames that choice. Task 5.3 records it in `docs/decisions.md`.
- The `where` entries of an own-process `instance.query` data source. An
  entry may compare this field with a literal `value`
  (`src/engine/instance-query-source.ts`). That literal is no CEL. The walk
  never reaches it, so it keeps the old value.
- A publish-time check for a comparison literal. The checks stay in the
  studio, as the owner ruled on 2026-12-19.
- Rewriting a comparison in source that fails to parse. A text match on a
  string literal is the heuristic FIELDS-26 refused.
- A choice field bound to a data source. Its values live outside the draft.
- The form editor and the JSON surface. Neither edits a choice or commits a
  hand key.

## Decisions

### D1. The parsed tree finds a comparison

A comparison of the field with the string `v` has one of four shapes.
Here `F` is the member node `data.<key>` and `"v"` is a string literal node:

1. `F == "v"` or `"v" == F`;
2. `F != "v"` or `"v" != F`;
3. `F in [..., "v", ...]`, a list literal holding `"v"`;
4. `"v" in F`, the membership read on a `list` field.

The walk reuses `memberPath` and `isCelNode` from
`panels/shared/conditionLogic.ts`. It also reuses `nodesIn`, which
`draft/key-readers.ts` then exports. A string read anywhere else, such as a
`matches` pattern or a value inside another call, is no comparison.

The empty string is never a choice value, so `F == ""` counts for nothing in
D2 and D3.

Alternative considered: a text search for the quoted old value. It moves a
string that only looks alike, and FIELDS-26 refused it for that reason.

### D2. A value move rewrites its comparisons in one write

`applyChoiceName` and `applyChoiceValue` take the draft as well, and move the
comparisons with the value. The rewrite edits each literal by its range, the
way `rewriteFieldRead` edits a name. It keeps the literal's own quote
character. It edits a literal only when its text between the quotes equals the
old value.

A literal with an escape stays. The new value takes an escape for a backslash
and for the quote character. A raw, triple-quoted or bytes literal stays, and
D3 then flags it.

A value move rewrites no comparison while another choice of the field stores
`from` or `to`. It rewrites none while another field carries the field's key
either. The readers may belong to that choice or field. This mirrors
`rewriteKeyReaders`. The plan function therefore takes the field id and the
option index. Those tell the moving choice from its siblings.

A field with an empty key moves nothing, since no expression reads it. The
lock stops a name from moving a published value. A hand commit in the Developer
view moves the value whatever the lock, and carries the draft's comparisons
along. The published version keeps its own.

Source that fails to parse stays as written. It still shows as a reader in the
Read by section. If its literal no longer matches a choice, D3 cannot see it
either. The Risks section names that gap.

The card counts the rewrites from the draft before the write, as it does for
a key change. A choice rename runs through `nameChoice` and `updateChoiceValue`
in `panels/FieldCatalogPanel.tsx`, so both feed the rewrite line.

### D3. A Worth a look check names a value no choice stores

A new studio check reads each field that carries a non-empty `options` list
and no `dataSource`. A comparison of that field (D1) counts when its literal
is not empty and no choice stores it. The check raises one issue per field and
value:

<!-- antislop: allow passive-voice -->
- `entityType: "field"`, the field's id, `source: "view"`;
- `loc: fields.<fieldId>.options`, which the card places in its Choices zone
  (`panels/fieldCheckZone.ts`);
- message: `Field "<key>" is compared with "<value>", which none of its
  choices stores.`

Its `LITERAL_RULES` entry captures the value and aims at the field with the
catalog key `checks.field.choiceValueMissing`. The aim carries the value, the
way `onContract` does. The sentence reads: "A condition compares “{field}”
with “{value}”, which none of its choices stores. Fix the condition, or give
a choice that stored value."

The check fires for a removed choice and for a typo in a hand-written guard
alike. It never blocks a publish. One pass parses each expression once and
groups comparisons by key. The check still runs on every draft change, so it
carries a `ponytail:` comment naming `cut-studio-render-cost`, as
`countKeyReaders` does.

Alternative considered: one issue per expression. A value read in five guards
would then fill the rail with five rows saying the same thing.

### D4. A hand key commit names the readers it inherits

When `commitKeyInput` writes a key `next` that expressions already read, those
readers belonged to no field before the write. The card counts them from the
draft before the write, as `countKeyReaders(draft, next)`. The count leaves
out an expression the same commit rewrites. That count stays separate from the
rewrite count. A group's commit names no inherited reader.

The rewrite line's region then holds a second sentence after any rewrite
sentence:

- one: "1 condition already read this key, so it now reads this field."
- more: "{count} conditions already read this key, so they now read this
  field."

The line's state holds both counts and the write number. It also holds which
sentence pair the second count prints: the key pair here, or D7's value pair.
A write that rewrote or inherited at least one expression replaces both
counts, with an absent count printing no sentence. A write with neither leaves
the state. The region rules stay: polite, gone when another field opens. No
dialog and no confirm stand in the way, as the owner ruled.

### D5. The Read by section names a field nothing writes

Six sources count as a writer of a field. A view entry counts on a step
that has a manual path. It counts on the initial step too, since
`startInstance` fills that step's fields from the start payload. It must place
a field that is not `technical`, and place it editable, with neither `visible: false` nor `readonly: true`. An action output, a
subprocess output mapping, a column mapping and a contract input count, as
`structuralWriterIds` holds them. A field's `default` counts as a writer too,
since the engine seeds it at instance start (`applyFieldDefaults`).

Any `default` counts, a literal or an expression. The publish check
`compile.ts::isLiteralDefault` counts a literal alone, because an expression
default can raise. This warning, though, claims certainty ("stays empty"). A
missed warning costs less than a false one, so any `default` silences it.

Suppose the Read by section lists at least one row. Suppose the field has no
writer. Then one sentence stands above the rows:

<!-- antislop: allow run-ons -->
<!-- The quoted catalog sentence stays verbatim, as the owner worded it. -->
"No step lets a person fill in this field, and nothing else fills it, so it
stays empty. A condition that waits for its value never opens."

The sentence takes the warning callout (`design-language.md`: refusal text
beside a 3px rule in the advisory role). It is no check and joins no count. A
field with no reader shows the existing empty line and no warning.

A new helper beside `structuralWriterIds` answers the writer question for one
field. It keeps the rule in one place for the card and its test. It leaves
`structuralWriterIds` as it is, so `assignmentConfig.ts` and the technical
check keep their behaviour.

### D6. The Stored value input commits on blur or Enter

The Developer view's "Stored value" input takes the key input's pattern
(`keyInputStep`). It holds the typed text while the author types and commits
on blur or Enter, in one write. Escape drops the typed text. A commit of the
value the choice already stores writes nothing.

Comparisons then move once, from the old value to the committed one. A
cleared input no longer passes through `""` on the way to a retyped value. A
deliberate commit of `""` still moves no comparison (D1), and D3 then flags
the stale literal.

### D7. A derived value steps past an orphaned value

`applyChoiceName` adds to its `taken` set every value a comparison of this
field reads that no choice stores. A derived value then steps past it, as
`takenFieldKeys` steps a derived key past an orphaned read key. Typing a name
through `held` therefore lands on `held_2`. The orphaned comparison stays
orphaned, and D3 keeps reporting it.

A hand commit of such a value in the Stored value input adopts those
comparisons on purpose. The rewrite line then adds a sentence in the D4
style:

- one: "1 condition already compared with this value, so it now compares
  with the choice “{choice}”."
- more: "{count} conditions already compared with this value, so they now
  compare with the choice “{choice}”."

The line stands under the field's label, away from the Choices zone, so the
sentence names the choice. The slot holds that choice's name in the content
locale.

The card counts them from the draft before the write. The count leaves out an
expression the same commit rewrites. It stays 0 while another field carries
the field's key, since the comparisons may be that field's.

Alternative considered: keep the rebind on a derived value and announce it.
The owner ruled for the key behaviour on 2026-12-19: no silent capture.

### D8. Shape brief

From `/impeccable shape` on the field card (2026-12-19). The prompt was
precise and the owner had ruled the behaviour, so no discovery round ran. The
assumptions below stand marked.

1. **Job and audience:** the process author on the Catalog view, working on a
   field mid-build. Mode: Operate. The need is to see at once what a change
   did to the conditions, without leaving the card.
2. **Outcome and proof:** a rename that moved a comparison shows the count. A
   guard left on a value no choice stores shows as a Worth a look check.
   Proof has four parts. The first is the existing rewrite count. Then come
   the inherit or adopt sentence and the warning in Read by. The last is a
   Worth a look row on the rail.
3. **Direction:** inside the established register. No new component, no new
   tone, no new placement. Each message reuses a part the card already has:
   the rewrite line, the warning callout and the check zone.
4. **Scope:** the field card and the checks rail only. The form editor, the
   canvas and the JSON surface stay untouched. Anti-goal: a modal or a confirm
   on a choice rename or a key commit.
5. **States and ranges:** 0 to dozens of comparisons per value. Values are
   either slugs the studio derives or strings an author types. A draft may hold unparseable source.
6. **Interaction and layout:** the rewrite line stays one live region under
   the label, holding one or two sentences. The warning sits first inside Read
   by, above the rows. The check prints at its Choices zone and on the rail,
   with Fix landing on the field card. The Stored value input commits the way
   the key input does.
7. **Constraints:** English-only studio catalog, one key per sentence (no
   fragments). Assumption: "fills" matches the technical check's verb.
   Assumption: the inherit sentence does not need an Open command, since Read by
   already lists the readers.

## Risks / Trade-offs

- [Unparseable source hides a literal from D3] → The checks rail already
  reports a source that fails to parse. The author fixes the source first.
  Both features then see it.
- [A guard compares on purpose with a value a migration still carries] → D3 is Worth a look and never blocks. The author
  reads it and moves on.
- [An escaped, raw, triple-quoted or bytes literal keeps the old value] → D2
  skips it on purpose. D3 then flags it.
- [A list literal mixes the old value with others] → D2 edits the one member
  by range and leaves the rest.
- [A deliberate commit of an empty stored value leaves its comparisons on the
  old value] → D3 flags each one.
- [An expression default can raise, and the field then stays empty] → D5
  shows no warning for it. The author still sees the readers in Read by.
- One-way door: none. A publish-time check or a cross-process rewrite can
  build on D1's walk later.

## Migration Plan

Studio-only. Nothing persists beyond the draft the author already saves. A
draft that holds a stale comparison today shows the D3 check on its next
open. Rollback: deploy the previous build.

## Open Questions

None. The owner ruled the scope and each behaviour on 2026-12-19.
