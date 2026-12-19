# Proposal

## Why

Four open findings in `docs/decisions.md` describe one defect class. A
condition keeps reading a field after the author changed what it compares
with, and nothing says so. The guard then never matches, and the path parks
in a running process.

- FIELDS-26 and FIELDCARD-1: a choice's stored value follows its name until
  the first publish. A comparison such as `data.status == "open"` keeps the
  old string.
- FIELDS-18: a removed field leaves its readers in place. A field that later
  takes the same key by hand inherits them with no message.
- KEYFOLLOW-10: the Read by section lists a condition on a field that no
  step asks for and nothing writes. It never says the field stays empty.

## What Changes

- **A rename rewrites literals.** When a choice's value moves, each
  comparison with the old value moves too.
  That covers `==`, `!=`, a list literal after `in`, and a literal before
  `in` on a list field. The studio finds them in the parsed CEL tree, so a
  string elsewhere in the source stays. The rewrite line counts them.
- **A stale comparison is a check.** A new Worth a look check names each
  such value. A condition compares a choice field with it. None of the field's
  choices stores it. A removed choice raises it, and so
  does a typo in a hand-written guard. It never blocks a publish.
- **A hand key that inherits readers says so.** An author may commit a key.
  Existing conditions may already read it while no field holds it. The field
  card then says how many conditions now read this field.
- **The Read by section names a field nothing writes.** Suppose no step asks
  for the field. Suppose no action, mapping or contract writes it either. Then
  one sentence above the rows says the field stays empty.

KEYFOLLOW-3, a child's key change that leaves its callers on the old key,
stays open. It needs a server route that finds the calling processes, so it
gets its own change. The owner ruled this on 2026-12-19.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `studio-app`: a choice's value move carries comparison literals along.
  The rewrite line counts choice rewrites. A key commit names the readers it
  inherits. The Read by section names a field nothing writes.
- `studio-condition-builder`: a choice rename rewrites CEL comparison
  literals through the parsed tree.
- `studio-checks-rail`: the rail reports a comparison with a value no choice
  stores.

## Impact

- Studio code under `packages/web/src/areas/studio/`:
  - `draft/key-readers.ts` or a sibling module: the literal walk and rewrite.
  - `draft/choiceValue.ts`: the choice writers take the draft and carry the
    literals along.
  - `panels/FieldCatalogPanel.tsx` and `panels/fieldCatalogLogic.ts`: the
    rewrite line counts choice rewrites and inherited readers.
  - `draft/view-flags.ts` (or a sibling), `draft/validation.ts`,
    `draft/checkSentence.ts`: the new check and its sentence.
  - `panels/readByRows.ts` and the Read by section: the writerless sentence.
  - `packages/web/src/i18n/catalogs/studio.ts`: new sentences.
- Tests under `packages/web/test/` for each piece.
- Docs: `docs/decisions.md` (FIELDS-18, FIELDS-26, FIELDCARD-1 and
  KEYFOLLOW-10 move to `docs/decisions-archive.md`), `docs/browser-checks.md`.
- No engine, API or definition contract change. The published body and its
  hash stay as they are.
