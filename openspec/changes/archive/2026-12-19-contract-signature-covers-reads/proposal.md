# Proposal

## Why

A `latest-at-spawn` caller binds a child by its contract signature. Today that
signature hashes the contract's field ids alone. A child may rename an output
field's key or a choice value and keep its signature. The caller then spawns
the new child version. A guard on the old key or the old value reads nothing.
The path then parks in a running process.

The file `docs/decisions.md` records the two cases as KEYFOLLOW-3 and
KEYFOLLOW-12. The owner ruled on 2026-12-19 how to close both.

## What Changes

- **BREAKING: the signature covers what a caller reads.** It also covers each
  contract field's key, type, format and choice values. A renamed key or value
  gives a new signature, so a caller keeps the older child version. Labels,
  descriptions, the control and list order stay outside it. Every stored
  `contractRef` computed by the old function stops matching.
- **The version list carries each version's signature.** The route
  `GET /processes/:processId/versions` adds `contractSignature` to a version
  that declares a contract. The studio reads it there, since the hash needs
  `node:crypto` and runs on the server.
- **The studio resolves a call the way the engine does.** It reads the
  newest version whose signature matches. Today it reads the newest version
  outright. The input mapping editor and the new check read the matching one.
- **The subprocess section says which version a call takes.** A line names the
  newest version, an older one, or none. The command "Call the newest version"
  moves the step to the newest signature. In the same write it moves the step's
  `child.data` reads onto the keys the newest version gives the same field ids.
- **A stale choice literal is a check, never a guess.** The studio guesses no
  value. A Worth a look check names a comparison with a value that no choice
  of the called field stores.
- **The raw signature moves into a Developer view.** The text input stays
  there, captioned "Contract signature". The Publish dialog's change list says
  the signature changed and keeps both digests in its row's Developer view.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subprocess-execution`: the contract signature covers each contract field's
  key, type, format and choice values. It ignores display text, the control
  and list order.
- `definition-store`: the version list carries each version's contract
  signature, and a body that fails to parse leaves the key out.
- `studio-step-page`: the input mapping editor reads the version the binding
  resolves, and its note names a binding that matches no version. The
  subprocess section names that version, offers "Call the newest version", and
  keeps the signature in a Developer view. A binding switch keeps the version
  the step reads.
- `studio-checks-rail`: the rail reports a comparison with a value no choice of
  the called process stores.

## Impact

- Engine, every reader of the old `contractHash`:
  - `src/schema/hash.ts`: `contractSignature(body)` replaces `contractHash`.
  - `src/engine/definitions.ts`: `resolveLatestByContract` compares the new
    signature. It feeds the publish checks `validateCrossProcess` and
    `validateSubprocessCycle`. Through `src/engine/host.ts` it also feeds the
    spawn handler in `src/engine/subprocess.ts`. `listVersions` and
    `VersionSummary` gain `contractSignature`.
  - Tests that compute a reference: `test/subprocess.test.ts`,
    `test/subprocess-cancel-child.test.ts` and `test/cross-process.test.ts`.
    No test hard-codes a hex digest.
- HTTP: `docs/openapi.yaml`'s `VersionSummary` schema. The route handler
  passes the store's rows through.
- Studio, under `packages/web/src/`:
  - `api/types.ts` (`VersionSummary`).
  - `areas/studio/draft/key-readers.ts` and `draft/choice-comparisons.ts`, which
    read a `child.data` root as well as `data`.
  - New modules for the call reads and the adoption plan:
    `draft/callVersions.ts`, `draft/callFetch.ts` and `draft/adoptContract.ts`.
  - `draft/view-flags.ts`: the new check.
  - `draft/store.tsx`, `draft/validation.ts`, `draft/checkSentence.ts`,
    `draft/subprocessSpec.ts`, `draft/changeSet.ts`, `panels/StepPage.tsx`,
    `panels/SubprocessSpecEditor.tsx`, `panels/shared/useChildInputFields.ts`
    and the studio catalog.
- Tests:
  - Engine: `test/contract-signature.test.ts` (new), `test/definitions.test.ts`,
    `test/http.test.ts`, plus the three suites above.
  - Studio, under `packages/web/test/`: `studio-keyReaders.test.ts`,
    `studio-choiceComparisons.test.ts`, `studio-callVersions.test.ts` (new),
    `studio-draftProvider-callFetch.test.ts` (new), `studio-subprocessSpec.test.ts`
    and `studio-adoptContract.test.ts` (new).
  - Also `studio-viewFlags.test.ts`, `studio-checkSentence.test.ts`,
    `studio-draftValidationLogic.test.ts` and `studio-subprocessSpecEditor.test.tsx`.
  - Also `studio-stepPage.test.tsx`, `studio-changeSet.test.ts` and
    `studio-promotionRoundTrip.test.ts`.
- Docs: `.claude/rules/process-contract.md`, `docs/authoring-guide.md`,
  `.claude/rules/ui-glossary.md`, `docs/browser-checks.md`, `docs/decisions.md`
  and `docs/decisions-archive.md`.
- Definition contract: no `ProcessBody` or `Step` key changes, and no body
  changes shape. Every stored `definitionHash` stays as it is. The rule for
  what `contractRef` must equal changes, and `process-contract.md` states it.
- Pre-1.0 migration: a stored `latest-at-spawn` reference stops matching.
  `design.md`'s Migration Plan covers the cases. No example binds
  `latest-at-spawn`, and the seed binds `pinned`.
