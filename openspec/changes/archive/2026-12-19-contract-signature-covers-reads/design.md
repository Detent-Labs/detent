# Design

## Context

See proposal.md for the motivation. These facts of today's code shape the
approach. Studio paths sit under `packages/web/src/areas/studio/`.

- `src/schema/hash.ts::contractHash(contract)` hashes the canonical JSON of
  the `ProcessContract` alone: `inputFields`, `outputFields` and `outcomes`.
  The two field lists hold field ids. It imports `node:crypto`. The package
  exports map does not carry `hash.ts`, so the browser bundle cannot call it.
- `src/engine/definitions.ts::resolveLatestByContract` walks a process's
  versions newest first and returns the first whose contract hashes to
  `contractRef`. It computes each hash on read, with no stored column. Three
  callers use it: the publish check `validateCrossProcess`, the cycle check
  `validateSubprocessCycle`, and the spawn handler in
  `src/engine/subprocess.ts`, wired through `src/engine/host.ts`.
- With no matching version, publish throws `CrossProcessValidationError`:
  "subprocess step '<key>' references child '<processId>' (contractRef
  <ref>) which is not published". The spawn handler throws
  `spawn: child body unresolved for <processId>`. The outbox retries that
  row and dead-letters it after its attempts. The parent stays parked on the
  step. The handler reads the parent's version at delivery, so a retried
  row reads a migrated parent's new body.
- `child.data` holds the child's leaf fields keyed by `key`
  (`buildGuardContext` in the return handler). Publish types it against the
  resolved child's `contract.outputFields` through
  `src/cel/check.ts::contractFieldSchema`, which reads leaf fields only. A
  group's own key is never a `child.data` member.
- `inputMapping` keys are child field ids. A parent reads no input field by
  key.
- `src/engine/definitions.ts::listVersions` answers `GET
  /processes/:processId/versions` with `version`, `definitionHash`, `status`
  and `publishedAt`. It selects no body today.
- The studio resolves a `latest-at-spawn` step to the newest version in the
  process list (`draft/subprocessSpec.ts::childVersionFor`). The step page
  reads that version's input fields (`panels/shared/useChildInputFields.ts`).
  The engine instead takes the newest version whose signature matches.
- `contractRef` is a raw text input in `panels/SubprocessSpecEditor.tsx`,
  captioned "Child contract hash". A switch to `latest-at-spawn` writes `""`,
  which parses and then fails to publish.
- The studio's cross-process check runs only against a child body an author
  loads by hand from a file (`loadedChildren`, `draft/store.tsx`).
- The module `draft/key-readers.ts` finds `data.<key>` reads in the parsed
  CEL tree. Its walk `dataReads` matches a member node on the identifier
  `data`. A read of `child.data.<key>` therefore never matches. The function
  `rewriteFieldRead` moves one key by node range. Unparseable source falls back
  to a text match.
- The module `draft/choice-comparisons.ts` finds the four comparison shapes
  of `data.<key>` with a string literal (`collect`). The check
  `checkChoiceValuesMissing` in `draft/view-flags.ts` reports a value no
  choice stores. Its `LITERAL_RULES` entry in `draft/checkSentence.ts` puts
  the value in the aim's `value` slot.
- The module `draft/chainingFetch.ts` fetches a `process.start` target's body
  once per process for the checks. The provider `DraftProvider` keeps its
  caches in refs. It syncs a state record after each settled read.
- Twenty-four studio test files build a `DraftContextValue` literal by hand.

## Goals / Non-Goals

**Goals:**

- A child that renames a contract field's key, or a choice value, gets a new
  signature. Its `latest-at-spawn` callers keep the older version.
- An author sees which version a call takes, and moves it to the newest
  version with one command. The command carries the step's `child.data` reads
  along by field id.
- A comparison with a value no choice of the called field stores reads as a
  Worth a look check.
- The studio resolves a call to the version the engine spawns.

**Non-Goals:**

- Feeding the bound child into the cross-process check and the condition
  builder's `child` operands. Both still read a hand-loaded child. Task 8.6
  records the gap in `docs/decisions.md`.
- Listing the callers of a child from the child's own field card. That was
  KEYFOLLOW-3's first upgrade entry. With the signature rule a caller no
  longer breaks, so the list has no defect left to prevent.
- Rewriting a caller's comparison literal. The owner ruled that the studio
  guesses no value.
- A publish-time check for a `child.data` comparison literal.
- Checking an `inputMapping` literal against a child input field's choices.
- `child.outcome` comparisons. The signature already covers `outcomes`.
- A stored contract-signature column. The read stays computed, as today.
- Mapping a reference the old function computed onto the new signature.
  Nothing deployed holds one.

## Decisions

### D1. The signature covers what a caller reads

The function hashes one canonical object, the SHA-256 hex digest of its JCS
form (`canonicalize`):

```json
{
  "inputFields": [{ "id": "field_a", "key": "amount", "type": "number", "format": "integer" }],
  "outputFields": [{ "id": "field_b", "key": "status", "type": "string", "choices": ["approved", "rejected"] }],
  "outcomes": ["approved", "cancelled", "rejected"]
}
```

<!-- antislop: allow sentence-length -->
- Each `inputFields` and `outputFields` id becomes one entry. The entry holds
  the resolved field's `id`, `key` and `type`. It holds `format` only when the
  field declares one. It holds `choices`, the `value` of each `options` entry,
  only when `options` holds at least one entry.
- An id that resolves to no field gives `{ "id": "<id>" }` alone. A published
  body cannot hold one, since `compile.ts::checkIdResolution` rejects it.
- An absent `inputFields`, `outputFields` or `outcomes` reads as an empty list.
- A body with no `contract` has no signature.

A renamed key changes the `key` member, and a renamed choice changes
`choices`. A new type or format changes those members. The caller then keeps
the older version, and nothing parks. The owner ruled this on 2026-12-19.

Cost if wrong: a deliberate key rename freezes every `latest-at-spawn`
caller. Each stays put until it adopts the new version (D11).

### D2. Display text, the control and list order stay outside

Labels, descriptions and choice labels are display text. No CEL expression
reads them. The `control` is the widget that collects a value. It is never
the value itself. `validation`, `default`, `technical`, `redactable`, `columnMapping`
and a choice's `attributes` stay out too. None of them changes the value a
caller writes or reads.

Every list counts as a set. Field entries sort by `id`, and `outcomes` and
`choices` sort as strings. Each list drops duplicates. Sorting uses
ascending UTF-16 code-unit order, the default `Array.prototype.sort` on
strings. A reorder of choices, outputs or outcomes therefore keeps the
signature. Nothing reads their order: a guard compares values, and a mapping
names ids.

Alternative considered: choices in authored order. A reorder alone would then
freeze every caller, for a change no caller can observe.

Cost if wrong: an order some future reader depends on would not re-sign. No
reader exists today.

### D3. A plugin-typed field signs its type identity

A field whose `type` is a plugin envelope writes `"type": { "plugin":
"<type>" }`. The envelope's `config` and `description` stay out. The plugin
rule says a breaking plugin change takes a new `type` identity. No registry
resolves a field plugin today, so nothing reads its `config`. The object form
keeps a plugin named `string` apart from the base type `string`.

Cost if wrong: a `config` change that shapes the value differently would not
re-sign. Nothing reads that `config` yet.

### D4. A field signs its own entry wherever it sits

A contract may name a field nested in a group. Its entry holds its own
`key`, since `child.data` is flat by leaf key. The group's key stays out. A
move into or out of a group therefore keeps the signature.

A contract may also name a group field itself. That entry holds the group's
own `id` and `key` and `type: "group"`. It holds none of the group's
children. A child counts only when the contract names it.

Cost if wrong: none at runtime. `child.data` reads no group key.

### D5. An option-less or data-source field has no choices

A field with no `options`, or with an empty list, writes no `choices`. A field
bound to a data source has no `options`, because the schema forbids both. Its
`dataSource` id stays out as well. Its values live outside the definition,
and the signature reads only the definition.

Cost if wrong: a data-source swap that changes the stored values does not
re-sign. The studio check of D13 skips such a field too.

### D6. Input fields count as output fields do

The signature covers input and output fields by one rule, as owner ruling 1
states. An input field's type, format and choices matter: a caller's
`inputMapping` value must fit them. Its key matters less, since a mapping
names the child field by id.

Cost if wrong: an input key rename freezes callers that would not break.
The author adopts the version with D11's command, which then moves no read.

### D7. One function replaces `contractHash`

`src/schema/hash.ts` exports `contractSignature(body: Pick<ProcessBody,
"contract" | "fields">): string | undefined`. It returns `undefined` for a
body with no `contract`. The old `contractHash(contract)` goes. The new name
and parameter make `bun run typecheck` list every caller. The doc comment
states D1 to D6.

`resolveLatestByContract` compares `contractSignature(body) === contractRef`.
The function stays server-only, beside `definitionHash`. The ponytail comment
on the computed-on-read walk stays, with the new function named.

Readers, all through `resolveLatestByContract`: `validateCrossProcess`,
`validateSubprocessCycle` and the spawn handler. The comment at
`definitions.ts` "resolveLatestByContract minus the contractHash check"
names the new function.

### D8. The studio reads signatures from the version list

`VersionSummary` gains an optional `contractSignature: string`.
`listVersions` selects `body` as well and computes it per row with D7's
function. A version with no contract has no such key. The route handler
returns the store's rows as they are, so `GET /processes/:processId/versions`
carries it. `docs/openapi.yaml` adds the optional property to the
`VersionSummary` schema. The web mirror in `packages/web/src/api/types.ts`
gains it too.

<!-- antislop: allow sentence-length -->
The read stays computed, one hash per version, like `resolveLatestByContract`.
It carries a `ponytail:` comment naming the ceiling, a process with many
versions, and the upgrade, a stored column filled at publish.

The read now parses each body, and `parseBody` throws on a body the current
schema rejects. A row whose body fails to parse therefore has no
`contractSignature`, and the list still answers. Pre-1.0 drift has left such
rows before, and the Versions, Tools and admin screens read this list.

The route keeps its gate: any resolved actor. The signature is a digest over
field ids, which carry UUIDs. Nobody can invert it or confirm a guess, so it
discloses nothing about the contract.

The base requirement "Enumerate the versions of one process" lists the
version keys. The `definition-store` delta modifies it in place, so one
statement names all five keys. It splits the base sentences into shorter ones
with the same meaning. The text stays under 500 characters, and the base
scenarios stay word for word.

Alternatives considered:

- A canonical-JSON plus WebCrypto path in the browser. The browser offers
  `crypto.subtle` only in a secure context. A plain-HTTP deployment would lose
  it. The studio would hold a second copy of D1's object, free to drift. It would
  also fetch every version's body to find a match.
- A field on `ProcessSummary` (`GET /processes`). It names the newest version
  alone, and the studio must find an older matching one.

### D9. The studio resolves a call the way the engine does

A new module `draft/callVersions.ts` holds the pure reads:

- `collectCallSites(draft)`: each subprocess step with a `processId`, as
  `{ stepId, processId, spec }`. It walks a raw draft with optional chaining,
  as `collectChainingActionSites` does.
- `boundVersion(spec, versions)`: a pinned binding's `pinnedVersion`, read
  with no list, as today. For `latest-at-spawn`, the highest version whose
  `contractSignature` equals `contractRef`. Otherwise `undefined`.
- `bindingStatus(spec, versions)`, for `latest-at-spawn` only:
  - `{ kind: "newest", version }` when `contractRef` equals the newest
    version's signature;
  - `{ kind: "older", version, newest }` when an older version matches;
  - `{ kind: "none", newest }` when none matches. `newest` is `undefined` for
    an empty list.

A new module `draft/callFetch.ts` mirrors `chainingFetch.ts`. It reads the
version list of every call site's process once per mount, pinned sites
included. D10's switch from pinned reads the pinned version's signature from
that list. It reads each needed body once per `processId@version`. A needed
body is a site's bound version, plus the newest version while the status is
`older` or `none`. A pinned site's body read starts at once and never waits
for the list.

A failed read clears its entry, so the next draft change retries, as the
chaining fetch does. Its ponytail comment names the same missing backoff.

`DraftProvider` exposes the result as one optional context field, `calls`.
It holds `versions`, a record by process id of `{ status: "loading" }`,
`{ status: "failed" }` or `{ status: "ready", versions }`. It also holds
`bodies`, a record by `processId@version` of `{ status: "loading" }`,
`{ status: "failed" }` or `{ status: "ready", body }`. An absent `calls`
reads as nothing loaded. Optional keeps the twenty-four hand-built context
literals in the tests as they are.

The input mapping editor reads the bound body from `calls.bodies`, so the
page reads each body once, in the provider. The hook `useChildInputFields`
goes, with its fetch, `childInputsFor` and `ChildInputResult`. So does
`childVersionFor` in `draft/subprocessSpec.ts`, whose one caller was the
hook's call site. Every reader of a bound version calls `boundVersion`
instead: the selector below and D10's switch. No export stays alive through
tests alone.

A pure selector `childInputsFromCalls(spec, calls)` takes the
hook's place in `panels/shared/useChildInputFields.ts`. It keeps
`childInputRefs` and answers the editor's states:

- no spec, no process, or a pinned binding with no `pinnedVersion`: `idle`,
  as today;
- pinned: the `pinnedVersion` body's state. An absent or loading body reads
  `loading`, a failed read `failed`, a loaded body `ready`;
- `latest-at-spawn`: a loading or absent list reads `loading`, a failed list
  `failed`. A ready list with no matching version reads the new state
  `unmatched`. Otherwise the bound body's state, as for pinned.

The editor's note gains a fifth reason for `unmatched`, under the key
`subprocess.childInputsNoVersion` (D15's table). "+ add" stays disabled
then, and points at the note.

The provider reads the version list once per mount. A child published during the
session shows after a reload, as the process list already does.

### D10. A binding switch keeps the version the step reads

<!-- antislop: allow sentence-length -->
- A switch from pinned to `latest-at-spawn` writes the pinned version's
  `contractSignature` as `contractRef`. It writes `""` when the list is not
  ready or the version declares no contract. That matches today.
- A switch from `latest-at-spawn` to pinned writes the bound version as
  `pinnedVersion`. It writes the newest listed version when the binding
  resolves none. It writes 1 when the list is not ready. That matches today.

The step then keeps reading the fields its author wrote it against. Cost if
wrong: low. The author picks another version in one control.

### D11. "Call the newest version" adopts the newest signature

The command stands on a `latest-at-spawn` step whose status is `older` or
`none`. The newest version must carry a signature. The provider must hold
its body. The status `older` also needs the bound version's body.
Until every needed body arrives, the command shows disabled. The command is
absent for the status `newest`, for a pinned binding and for an uncontracted
newest version.

A new module `draft/adoptContract.ts` plans and applies the move in one
`mutate`. Its input `from` is the body of the bound version. It is
`undefined` for `none`. Its input `to` is the newest version's body.

1. The rename map holds `from`'s key to `to`'s key, for each id in both
   contracts' `outputFields`. Both ids resolve to a non-group field there,
   and the keys differ.
2. The sites are the step's own path guards and `subprocess.outputMapping`
   values. They are the only places `child` is in scope.
3. Each site's source moves every mapped `child.data.<key>` read at once
   (D12), so a swap of two keys stays correct.
4. The same write sets `contractRef` to the newest version's signature.

The plan answers two counts from the draft before the write, as the field
card's rewrite line does. The count `moved` holds the sites whose source
changed. The count `stale` holds the sites whose reads the newest version
does not carry:

- With `from` known, the plan judges each site's source before the move. A
  site counts when it reads a `child.data.<k>` where `k` names a `from`
  output field whose id the newest `outputFields` lacks. It also counts when
  `k` names no `from` output field and no output field of the newest version
  holds `k`. A field that left the contract counts, even when another field
  took its key. A key new in the newest version does not count.
- With `from` undefined, the move changes nothing. A site counts when it
  reads a `child.data` key that no output field of the newest version holds.

A site may count in both. A comparison literal stays as written. Both bodies
are in hand, so the guard costs no read.

An `inputMapping` key the newest version drops shows only as the row's
marked entry. The result region does not count it. Task 8.6 records the
gap.

### D12. The readers reuse yesterday's walks through a root

`draft/key-readers.ts` gains a root parameter, `"data"` or `"child.data"`:

- `dataReads(node, root = "data")` matches a member node whose target's
  `memberPath` equals the root. For `"data"` this is today's match.
- `rewriteReads(src, root, renames)` moves every read in one pass, by node
  range from the end. Unparseable source falls back to one regular
  expression per root, an alternation over the mapped keys built from
  `textReadSource`. It replaces through a callback, so a swap stays correct
  there too. The function
  `rewriteFieldRead(src, from, to)` delegates to it with root `"data"` and
  one entry. Its effect stays the same.
- `childKeyReads(src)` answers the `child.data` keys a source reads, for the
  stale count.

`draft/choice-comparisons.ts` gives `comparisonsIn` and `choiceComparisons` a
root parameter that defaults to `"data"`. The path becomes
`<root>.<key>`. The four shapes and `nodesIn` stay as they are. This plan
copies no walk.

### D13. A stale choice literal is a check, never a guess

A new check `checkCalledChoiceValues(draft, boundChildren)` sits beside
`checkChoiceValuesMissing` in `draft/view-flags.ts`. `boundChildren` maps a
step id to the body of its bound version, from `calls`. For each subprocess
step with a bound child it reads the step's sites (D11 step 2). A target is a
contract output field of the child with a non-empty `options` list and no
`dataSource`. The check raises one finding per step, field and value no
choice stores. It reads the four comparison shapes of `child.data.<key>`, and an
empty literal counts for nothing. Both bindings count, pinned and
`latest-at-spawn`.

<!-- antislop: allow sentence-length -->
- `source: "view"`, so the row reads Worth a look and never blocks.
- `loc`: the first site that compares, in this order: path guards by index,
  then `outputMapping` entries in key order. That is
  `workflow.steps[<i>].paths[<j>].guard` or
  `workflow.steps[<i>].subprocess.outputMapping.<fieldId>`. `pushIssues`
  derives the entity from it.
<!-- antislop: allow passive-voice -->
- message: `The called process's field "<label>" is compared with
  "<value>", which none of its choices stores.`
- The label reads the child's base locale. An unnamed field reads `t("panelsScreen.unnamedField")`.

The function `runValidation` takes `boundChildren` as an optional fifth
parameter, default `{}`. It pushes the check under the same guard as the
view-flag checks. `DraftProvider` derives `boundChildren` from `calls` in a memo.

The type `Aim` in `draft/checkSentence.ts` gains an optional `label`. The
function `settle` fills a new slot `{childField}` from it.

<!-- antislop: allow passive-voice -->
- The `LITERAL_RULES` pattern:
  `/^The called process's field "([\s\S]*?)" is compared with "([\s\S]*)", which none of its choices stores\.$/`

 Its aim takes the section `paths` when
the location's first name is `paths`, else `subprocess`. It carries both
captures. The catalog key `checks.call.choiceValueMissing` reads:

"A condition on “{step}” compares “{childField}” of the called process with
“{value}”, which none of its choices stores. Under {section}, fix the
condition."

The check carries a `ponytail:` comment naming `cut-studio-render-cost`, as
its sibling does.

Alternative considered: rewrite the literal when one old choice maps to one
new choice at the same index. The owner refused a guess, since an index match
proves nothing about meaning.

### D14. The raw signature moves into a Developer view

The `contractRef` text input leaves the binding row. It stands in a new
Developer view, last in the subprocess section's fieldset, closed on open. Its
caption reads "Contract signature", in the mono face. It stays editable,
since the low-code path stays first-class. No other control in the section
prints the signature.

The change list follows the same rule. Each press of the command changes
`contractRef`, so the Publish dialog lists it. Today that row prints two hex
digests in its body, under the name "Contract reference". Three files decide
the row:

- `packages/web/src/i18n/catalogs/studio.ts`: `changeList.prop.contractRef`
  reads "Contract signature", the step page's word. A new key
  `changeList.value.changed` reads "Changed".
- `draft/changeSet.ts`: `valueProperties` gives the key `contractRef` a
  statement property, as "Reordered" is one. It has no `before`, and its
  `after` reads `changeList.value.changed`. The row's visible text therefore
  says the signature changed and prints no digest.
- `panels/ChangeList.tsx` stays as it is. It already draws a statement
  property, and its row Developer view already lists the raw path with both
  digests. The two digests stand there alone, by the glossary's
  machine-values rule.

`PROPERTY_WORDS` keeps its key, so D16 still holds.

### D15. Shape brief

From `/impeccable shape` on the step page's "Which process it calls" section
(2026-12-19). The owner ruled the behaviour, so no discovery round ran. The
assumptions below stand marked.

1. **Job and audience:** the process author on the Steps tab, on a call to
   another process. Mode: Operate. The need is to know which version the call
   takes, and to take the newest one without reading a hash.
2. **Outcome and proof:** one line says the version. One command moves the
   step to the newest version, and one line says what moved. A stale literal
   shows as a Worth a look row with a Fix.
3. **Direction:** the established register. No new component. The binding
   line is one sentence in ink, the command a secondary button, the result a polite
   status region. The `none` state takes the warning callout. The raw value
   sits in a Developer view.
4. **Scope:** the subprocess section and the checks rail. Anti-goals: a
   dialog, a confirm, a chip or a visible key.
5. **States:** reading, failed, newest, older, older with an uncontracted
   newest version, and none. Versions run from 1 to dozens. A process the
   picker does not list shows no line. The command adds two states of its
   own: waiting for a body, and a failed body read.
6. **Layout:** top to bottom inside the fieldset:
   - the process picker and the binding select, as today;
   - the binding note under the select;
   - the binding line, then the command, then the result region;
   - the input and output mapping editors, as today;
   - the Developer view, last.

   A pinned binding keeps the version input and shows no binding line.

   After a press, the focus moves to the binding select, "Which version it
   calls". The command leaves the DOM once the line reads newest. The select
   is a named control every spec'd step renders. The result region
   speaks the outcome. The disabled command points at its waiting or failed
   sentence through `aria-describedby`.
7. **Copy:** one catalog key per sentence. `{process}` is the called process's
   label from the process list, in the content locale. A version number
   prints inside the sentence in the body face, as "Reading version
   {version}…" already does.

| Key | Text |
|---|---|
| `subprocess.bindingNote` (reworded) | If what the called process takes in or gives back changes, this step keeps the last matching version. |
| `subprocess.bindingReading` | Reading the versions of “{process}”. |
| `subprocess.bindingFailed` | The versions of “{process}” could not load. |
| `subprocess.bindingNewest` | Calls version {version}, the newest version of “{process}”. |
| `subprocess.bindingOlder` | Calls version {version} of “{process}”. Version {newest} changed what it takes in or gives back. |
| `subprocess.bindingNone` | No version of “{process}” takes in and gives back what this step expects. |
| `subprocess.bindingNewestUncontracted` | Calls version {version} of “{process}”. Version {newest} takes in and gives back nothing, so this step stays here. |
| `subprocess.callNewest` | Call the newest version |
| `subprocess.callNewestWaiting` | Reading version {version}… |
| `subprocess.callNewestFailed` | Version {version} could not load. A change to the draft tries again. |
| `subprocess.callNewestBare` | This step now calls version {version}. |
| `subprocess.callNewestZero` | This step now calls version {version}. No condition needed a change. |
| `subprocess.callNewestOne` | This step now calls version {version}. Updated 1 condition. |
| `subprocess.callNewestMany` | This step now calls version {version}. Updated {count} conditions. |
| `subprocess.callNewestStaleOne` | 1 condition reads a value version {version} does not give back. |
| `subprocess.callNewestStaleMany` | {count} conditions read a value version {version} does not give back. |
| `subprocess.developerView` | Developer view |
| `subprocess.contractRefCaption` (reworded) | Contract signature |
| `subprocess.childInputsNoVersion` | No version of the called process matches this step, so its input fields stay unknown. |
| `changeList.prop.contractRef` (reworded) | Contract signature |
| `changeList.value.changed` | Changed |

The waiting and failed sentences name the first needed body not yet loaded:
the bound version first, then the newest.

The result region prints the `Bare` sentence after a `none` adoption, since
nothing mapped the keys. Otherwise it prints `Zero`, `One` or `Many` by
`moved`. A stale sentence follows when `stale` is 1 or more. The region stays
in the DOM, so a screen reader hears each result. It clears when another
step opens, because the page remounts per step.

Assumptions: "Call the newest version" does not need a version number. The
line above names it. The word "condition" covers a mapping value too, as the
field card's rewrite line already counts it.

One entry of the binding select keeps its text: "The newest version whose
contract still matches". The capability `studio-guided-vocabulary`
sanctions it. A reword would need a delta of that capability for one entry. The line under it
speaks in "takes in and gives back", so the section reads plainly.

The glossary names the line the *binding line*, apart from the header bar's
state line. Its result region follows the command (task 8.3).

### D16. No hand-kept mirror moves

This change adds and removes no `ProcessBody` or `Step` key. `KNOWN_KEYS`,
`DRAFT_SHAPE`, `PROPERTY_WORDS`, `OWNED_LISTS` and the section arrays stay
as they are.

## Risks / Trade-offs

- [A rename freezes callers until they adopt] → D11's command adopts in one
  press. The line says when a call trails.
- [Every stored `latest-at-spawn` reference stops matching] → The Migration
  Plan below lists each case. Nothing deployed holds one.
- [The version list goes stale during a session] → A reload reads it again.
  `docs/decisions.md` records it (task 8.6).
- [An adoption from no version maps no key] → D11 counts every read the
  newest version does not carry as stale. The region says so.
- [An escaped or raw literal hides from the check] → The same gap as the
  field card's check. The literal stays as written.
- [The cross-process check still needs a hand-loaded child] → Out of scope.
  `docs/decisions.md` records it (task 8.6).
- One-way door: none. Every read computes the signature afresh. A later rule
  change costs one more migration of stored references.

## Migration Plan

Pre-1.0, with nothing deployed to preserve (`CLAUDE.md`, "Stage"). Each
stored `contractRef` computed by `contractHash` stops matching on deploy.

- **A published parent bound `latest-at-spawn`:** its next spawn throws
  `spawn: child body unresolved for <processId>`. The outbox retries the row,
  then dead-letters it, and the parent stays parked. Recovery: open the
  parent's draft, press "Call the newest version", publish, and migrate the
  parked instances. Then retry the dead-letter rows. The spawn reads the
  migrated parent's body, which resolves.
- **A re-publish of such a parent with a changed body:** publish throws
  `CrossProcessValidationError`, naming the stale `contractRef`. An identical
  re-publish stays a no-op, since the hash hit returns before the check.
- **A stored draft:** its line reads the `none` state. The command fixes it.
- **`examples/`:** no example binds `latest-at-spawn`.
  `subprocess-loan-parent.json` binds `pinned`. Nothing to sweep.
- **Tests:** none hard-codes a digest. Four sites call `contractHash`, and
  each moves to `contractSignature(body)`. The studio tests use placeholder
  strings such as `"ref"`, which stay.
- **The demo server:** `scripts/seed.ts` loads the examples, which bind
  `pinned`. A hand-made `latest-at-spawn` parent there follows the first case.
- **`definitionHash`:** no body changes shape. `contractRef` stays a string,
  so every stored hash and instance pin stays valid.

Rollback: deploy the previous build. References adopted under the new rule
then stop matching, by the same mechanism in reverse.

## Open Questions

None for the owner. The rulings of 2026-12-19 cover the product decisions.
D2 to D6, D10 and D11's rename map are rulings this plan made, each with its
cost if wrong.
