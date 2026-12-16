# Design

## Context

See `proposal.md` for the twelve dead keys and why they matter. The delta spec under `specs/ui-string-overrides/` states the new rule.

The browser UI keeps five builtin catalogs under `packages/web/src/i18n/catalogs/`. The file `index.ts` collects them as `BUILTIN_CATALOGS`, keyed by area. Four catalogs ship `en` and `de`. The studio catalog ships `en` alone. The test `i18n-catalog-parity.test.ts` already proves that `de` declares the same keys as `en`.

A screen reads a key through its area's `t()`. Most calls pass a string literal. Some screens build the key from a template literal, for example `` `fieldKind.${kind}.name` `` or `` `condition.group.${group}` ``. The test `studio-panels-literal-text.test.ts` already parses source files with `parseSync` from `vite`, so the parser is in the dependency tree today.

A prototype of the rule below ran against the tree at commit 09b0a3ad. It parsed 275 production files and checked 1711 keys. It first pooled the readers of all areas and reported the five keys the refactors left behind. It then scoped the readers per area as D2 states. That run also reported the seven app keys. No other key appeared.

## Goals / Non-Goals

**Goals:**

- Remove the twelve dead keys and keep every test green.
- Add one guard test that fails on a dead key and names its area and key.

**Non-Goals:**

- A key-reader rule for `packages/form-ui`. That package has no catalog of this shape.
- A check in the other direction, a key a screen reads but no catalog declares. The catalog lookup types its key parameter, so `bun run typecheck` already rejects that case.
- An exemption list. No key needs one today. A future screen may build a key in a way the rule cannot see. That change then adds the list with its first entry.

## Decisions

### D1. Parse the source; do not grep it

The guard parses each file with `parseSync` and walks the syntax tree. A grep over raw text failed two ways during the investigation. It counted a key named only in a comment as read. Its template-literal pattern also swallowed the quotes inside `${...}`, so it missed `"tasks.waitingMinutesSuffix"` inside a template expression. A parser has neither failure mode.

The alternative was a new dependency such as `knip`. It finds unused exports and ignores unused strings.

### D2. The reader corpus

The guard reads every `.ts` and `.tsx` file under `packages/web/src/`. It skips three kinds of file:

- the catalog files under `src/i18n/catalogs/`, which declare keys and read none;
- declaration files ending in `.d.ts`;
- everything outside `src/`, which covers `packages/web/test/` and the repository's `e2e/`.

The guard then scopes the readers per area. A shell key may have its reader anywhere in that corpus. A key of the `app`, `admin`, `reporting` or `studio` area needs its reader under `src/areas/<area>/`. Each area reads its keys through its own `catalog.ts`. The admin UI-strings screen reads `BUILTIN_CATALOGS` as a whole, and it has no key literal. So no area reads another area's keys.

A pooled corpus hides a key that an area copied from another catalog. The seven app keys are that case: the shell reads `login.title`, and no app screen does.

The detection function takes the area as its first argument: `findUnreadKeys(area, keys, sources)`. Each source carries its path relative to `src/`. The function keeps the sources in scope for that area and ignores the rest. The inline cases from group 1 pass the area `shell`, so their result does not change.

### D3. What counts as a reader

Three syntax shapes count:

1. A string literal whose value equals the key.
2. A template literal with no expression whose text equals the key.
3. A template literal with at least one expression, read as a pattern. Each expression matches one or more characters. The template counts only when all three of these hold:
   - its first fixed part is not empty;
   - every fixed part holds only letters, digits, `_`, `-` and `.`;
   - some fixed part holds a dot next to a word character.

The spec states the first-part rule. The character and dot conditions narrow the rule further. Today they change no verdict.

The first-part rule excludes templates such as `` `${path}.fields` ``. Those build JSON paths, and they would match keys such as `condition.group.fields` by accident. The prototype found 24 of them. Dropping them changed no verdict, so they only hide dead keys.

A literal inside a TypeScript type does not count. The walk does not descend into the properties that hold only a type: `typeAnnotation`, `typeArguments`, `typeParameters`, `returnType`, `superTypeArguments` and `implements`. It also skips `TSInterfaceDeclaration` and `TSTypeAliasDeclaration`. It skips a `TSModuleDeclaration` only when it carries the `declare` flag.

So `type K = "stepsRail.addStep"`, `interface I { "a.b": string }` and `x as { "a.b": string }` read no key. The value in `"e.f" as string` or `"e.f" satisfies string` still counts. So does an enum initializer, and so does a value inside a `namespace` block. Skipping these changes no verdict today.

A `+` concatenation such as `"fieldKind." + kind` does not count. The tree holds none today. A future one fails the guard, and its author writes a template instead.

### D4. Check the `en` keys only

The guard reads `Object.keys(catalog.en)` per area. The parity test already proves that `de` declares the same keys.

### D5. Positive controls

The test file exports two functions: the detection function and the corpus function. The corpus function returns the list of files the guard reads. The test runs the detection function over inline sources, one per case. The scan of the real tree stays a separate case. The inline cases are:

- the function reports a catalog key with no literal anywhere;
- the function passes a key that `` `fieldKind.${kind}.name` `` matches;
- the function passes a key that `` `fieldKind.text.name` `` names with no expression;
- the function reports a key that only `` `${path}.fields` `` could match;
- the function reports a key named only in a comment;
- the function reports a key named only in a TypeScript type;
- the function reports a key named only as a quoted property name in an interface;
- the function reports a key named only in the type of an `as` expression;
- the function passes the key that the value of that same `as` expression holds;
- the function reports an app key that only a file outside `src/areas/app/` reads;
- the function passes a shell key that the same outside file reads.

One more case checks the corpus function. Its list holds more than 200 files. No entry sits under `test/` or `src/i18n/catalogs/`, and none ends in `.d.ts`. That case keeps the spec scenario for a key that only a test names. It also guards the catalog skip.

Every catalog key is a string literal in its own catalog file. A corpus that read the catalogs would count every key as read, and the guard would never fail.

### D6. The two test edits

- `i18n-overrides.test.ts` uses `app.title` as its studio override example. It switches to `stepSections.paths`, a live studio key whose builtin value is "Ways out".
- `studio-vocabulary.test.ts` asserts the text of `stepSections.pathsEmptyTerminal`. That row goes. The live key `stepSections.terminalNoPathsOrTimers` keeps its own row.

### D7. No layout decision

The change removes strings that no screen renders. No screen gains or loses a control. No layout moves either. So `/impeccable shape` has nothing to decide. The UI-strings screen lists twelve fewer keys. The browser check confirms that on the screen itself.

## Risks / Trade-offs

- [A screen builds a key from a shape the rule cannot read] → The guard fails and names the key. A lookup table of key fragments is one such shape. The author then writes the key as a literal. The other way out is the exemption list from Non-Goals, with a reason.
- [A D3 pattern matches a dead key by accident] → The guard then stays green. The first-part rule removes the widest patterns. A false green costs one dead key and breaks no screen.
- [An operator stored an override for one of the twelve keys] → The row stays in the database. The UI-strings screen lists only catalog keys, so it no longer shows the row. An operator cannot clear it there. It still ships in the public read and counts toward the row bound of 2000. A PUT to `/admin/ui-strings` with a null value clears it. The change deletes no stored row.
- [An area file reads a copied key through the shell's lookup] → The literal then sits in the area's folder. The area's own copy then counts as read. The guard stays green for that copy. The copy costs one catalog entry and breaks no screen.
- [A shared file outside an area's folder starts to read that area's keys] → The guard fails and names the key. Today no such file exists. The reader then moves into the area's folder, or the scope rule in D2 gains that file.

## Migration Plan

None. The change deletes no stored data and touches no engine code. A rollback is a revert of the commit.

## Open Questions

- Should the UI-strings screen list a stored override whose key no catalog declares, so an operator can clear it? This change leaves such a row unlisted, as Risks describes. The question reaches beyond these twelve keys, so a later change answers it.
