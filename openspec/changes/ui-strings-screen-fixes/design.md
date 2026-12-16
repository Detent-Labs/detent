# Design

## Context

See `proposal.md` for the findings and their sources. The screen is `packages/web/src/areas/admin/screens/UiStringsScreen.tsx`. Its pure logic lives in `uiStringsLogic.ts` beside it. The test file `packages/web/test/admin-uiStringsLogic.test.ts` covers that logic.

The screen holds four pieces of state that this change touches:

- the area and the locale on screen;
- `drafts`, one typed string per key;
- `copies`, the newest server copy and the copy the drafts started from;
- the `error` string. One banner at the top shows it, for a failed load and for a failed save.

`pendingWrites(rows, drafts)` turns rows and drafts into the writes a save sends. Its length already drives the disabled save button and the unsaved count.

Two `admin-app` requirements stay in force. One is "A refetch keeps unsaved input in the data-list and UI-strings editors". The other is "The editors name a changed server copy beside unsaved input". Nothing here changes how a refetch or the callout behaves.

### Design brief (`/impeccable shape`, 2026-12-16)

- **Job and audience.** An operator maintains a deployment's interface wording. They arrive with one string in mind, often seen on another screen. They want to find it, change it in one or two locales, and save. Mode: Operate. Scanning and precision outrank expression.
- **Outcome.** The operator finds a key in seconds, among up to 1223 rows. Typed work never disappears without a question. The save action is in view when the operator stops typing.
- **Direction.** The existing register language, unchanged: a filter bar, a ruled table, one primary action. No new component kind. The footer borrows the dialog footer's shape, a sticky row under a 1px hairline.
- **Owner rulings, 2026-12-16.** The owner picked three options, each the recommended one. A switch asks first and keeps no drafts per slice. The filter is a search field plus an "only overridden" checkbox. The save action stands in a sticky footer.
- **Anti-goals.** No grouping by key prefix, no virtualized list, no save button per row. The override model and the HTTP route stay as they are.

## Goals / Non-Goals

**Goals:**

- The screen fixes every finding the proposal lists. Only the screen, its logic module, the admin catalog and the tests change.
- Every new rule about rows lives in `uiStringsLogic.ts`, where `bun:test` checks it without a browser.

**Non-Goals:**

- A guard for leaving the screen itself, by the area nav, the account menu or a browser Back. The finding named the area and locale switch. Today every admin editor drops drafts on a leave. See Open Questions.
- Keeping drafts per slice. The owner ruled against it.
- A faster render of 1223 rows. The filter shortens the list, and the audit found the full list acceptable.

## Decisions

### D1. The switch guard is a native confirm, counted by pending writes

A pick of another area or locale calls `window.confirm` when `writes.length > 0`. The message is `uiStrings.switchConfirm`, filled with that count. On cancel the handler returns before it sets any state. React controls both `<select>` elements, so it renders the old value again and the visible selection reverts.

The count is `writes.length`, never the `dirty` flag. Say an operator types and then restores the stored text. That operator has no pending write and switches with no question, since the switch drops nothing.

Alternatives:

- **A studio dialog.** `StudioDialog` belongs to the studio area. The design language forbids one area reading another's styles. Every admin confirmation today is a native `window.confirm`: delete, disable, retry, redact and migrate. A second form for one screen would split the admin area's confirmations in two.
- **Drafts per slice.** The owner ruled against it (see the brief).
- **Disabled pickers.** Too rigid. The operator could not look up a second locale without saving or dropping their input first.

### D2. One pure filter in `uiStringsLogic.ts`

`filterRows(rows, drafts, query, onlyChanged)` returns the rows to list. The function trims the query and lowercases it with `toLowerCase()`. A row matches when the query occurs in its key, builtin value, stored value or draft. An empty query matches every row.

`onlyChanged` keeps a row in two cases: `row.stored !== ""`, or `pendingWrite(row, draft)` returns a write. A cleared stored override still lists, since its stored value is non-empty. A typed key with no stored override lists too. The operator can always see what a save will send.

The screen computes `writes` from all rows of the slice, never from the filtered rows. A hidden draft therefore still counts in the footer and still saves (spec scenario "Hidden input still saves").

The query and the checkbox survive a switch and a save. An operator looking for one key across both locales keeps the search text across the switch.

### D3. The filter bar holds the search and the count

The filter bar is the existing `controls` row: Area, Locale, then Search. Search is an `<input type="search">` under its own label. The checkbox follows, with its label beside it, as `DESIGN.md` places a checkbox.

A count line stands under the bar: `uiStrings.matchCount`, "{shown} of {total} keys". It carries `role="status"`, so a screen reader hears the count after a keystroke.

When the filter lists no row, the empty sentence `uiStrings.noMatch` stands in place of the table. The existing `uiStrings.emptyCatalog` sentence keeps its own case: a slice with no catalog at all.

### D4. The footer is a sticky row inside `main`, and holds a save failure

A `<footer>` element closes `main`. It takes `position: sticky` at `bottom: 0`, on the `colors.surface` ground. A 1px hairline in `colors.border` runs along its top, with 12px of block padding inside. It holds the primary button and the polite status text, as the bottom `controls` row does today. It shows at all times. With no pending write the button stays disabled, so the layout keeps still when the operator types the first key.

Sticky positioning keeps the footer in the flow. At the end of the list it sits after the last row and covers none of it. The spec scenario "The last row stays readable" asks for that.

The screen splits `error` into two strings: `loadError` and `saveError`. A failed load keeps its banner at the top, where the rows would sit. A failed save shows its `ErrorBanner` inside the footer, above the button, with no retry control. The save button already serves as the retry.

Today a failed save prints at the top of a 1223-row page. The operator's eyes rest at the bottom at that moment. The design language puts a failure where its result would sit, and a save's result sits in the footer.

The explanatory note `uiStrings.note` moves from the page's end to the line under the heading. The page's end now belongs to the footer.

### D5. Below 40rem a row stacks, and explicit roles keep the table

Below 40rem the `<table>`, `<tbody>`, `<tr>` and `<td>` elements switch to `display: block`. The `<thead>` row takes a visually-hidden style. The app area's `TaskScreen.tsx` compiles one, and this screen copies it into its own `stylex.create`, since one area never reads another's styles. The table takes `position: relative`, so the hidden text lays out inside it. The `spa-accessibility` requirement "Text kept for a screen reader stays inside the region that holds it" asks for that.

Chromium and WebKit drop a table's semantics from the accessibility tree once CSS changes its `display`. Each element therefore states its role: `table`, `rowgroup`, `row`, `columnheader` and `cell`. A screen reader then stays on the table at every width. The spec scenario "A stacked row keeps its table semantics" asks for that.

A stacked row needs a visible caption on its shipped wording, since the header row is hidden. A `<span aria-hidden="true">` prints `uiStrings.colShipped` in the Legend style, only below 40rem. The column header already names the cell to a screen reader. So the caption stays out of the accessibility tree.

The key cell takes the mono face and `overflow-wrap: anywhere`. Without it a key such as `stepSections.pathsEmptyTerminal` holds the column wider than a 390px window. The override input takes `width: 100%` and `box-sizing: border-box` in both layouts.

`ChangeList.tsx` in the studio switches its own layout at the same 40rem, with the same `display` approach. It is the precedent for the breakpoint.

### D6. The screen opens on the interface locale

`initialLocale(area, uiLocale)` in `uiStringsLogic.ts` returns `uiLocale` when `localesOf(area)` includes it. Otherwise it returns `localesOf(area)[0] ?? "en"`. The screen seeds its `locale` state from `initialLocale(OVERRIDABLE_AREAS[0], uiLocale)`. A later switch of the interface language leaves the edited locale alone. The prop's own comment states that the two stay independent.

### D7. `lang` sits on the shipped cell and the input

The shipped-wording `<td>` and the override `<input>` both carry `lang={locale}`, the edited locale. The input's placeholder repeats the shipped wording, so the input's `lang` covers the placeholder too. The key cell has no `lang`, since a key is a machine value in neither language.

### D8. Two design-language repairs ride along

The `field` label style moves from `0.75rem` at `0.06em` to the Label style in `DESIGN.md`: 11px, uppercase, `0.1em`, slate. The key cell moves to `fonts.mono`. Rule 4 of the design language asks for that on a value the engine matches exactly. Both styles sit in this screen's own style object, and no other screen reads it.

### D9. Five catalog keys, in `en` and `de`

| Key | `en` | `de` |
|---|---|---|
| `uiStrings.search` | Search | Suchen |
| `uiStrings.onlyOverridden` | Only overridden keys | Nur Schlüssel mit Ersatztext |
| `uiStrings.matchCount` | {shown} of {total} keys | {shown} von {total} Schlüsseln |
| `uiStrings.noMatch` | No key matches this filter. | Kein Schlüssel passt zu diesem Filter. |
| `uiStrings.switchConfirm` | Switching drops your unsaved changes ({n}). Switch anyway? | Der Wechsel verwirft Ihre ungespeicherten Änderungen ({n}). Trotzdem wechseln? |

The German column reuses "Ersatztext", the word `uiStrings.overrideAria` already uses for an override. It addresses the operator as "Sie", as the rest of the admin catalog does. The catalog has no plural forms. So `switchConfirm` puts the count in parentheses, where it reads right for one change and for many. The guard test `i18n-catalog-readers.test.ts` requires a reader for each key, and the screen reads all five as literals.

### D10. Where each browser check lives

`development-toolchain`'s split rule gives each check one of three homes.

- **`bun:test`.** `filterRows` and `initialLocale` are pure. Their cases go into `admin-uiStringsLogic.test.ts`. The `de`-first seed they guard against sits at `UiStringsScreen.tsx:114`.
- **Smoke flow, switch.** The code that drops drafts sits at `UiStringsScreen.tsx:142-152`. Only a page can observe the drop, and no visual judgment enters. `e2e/admin-edits.e2e.ts` gains a flow. It types, picks another locale and dismisses the confirm. It asserts the selection and the input, then accepts and asserts the switch.
- **Smoke flow, width.** The table style with no narrow layout sits at `UiStringsScreen.tsx:57-61`. A second flow opens the `studio` slice in a 390px viewport. It asserts that the document's `scrollWidth` equals its `clientWidth`.
- **Checklist.** `docs/browser-checks.md` gains one entry for what needs a human eye. It covers the footer at the bottom edge in both color schemes, and a stacked row at 390px. It also covers a German screen reader voice on the `lang="de"` cells.

## Risks / Trade-offs

- [A native confirm lacks the dialog form.] → Every other admin confirmation is native too. Consistency inside the area outranks one screen's polish. A move of all admin confirms to a dialog is its own change.
- [Explicit roles repeat the native table roles.] → They match exactly, so a wide window reads the same. The repetition is the known repair for the `display` switch.
- [The count's `role="status"` speaks after each keystroke.] → A polite region waits for the reader to pause, and a count is short.
- [A sticky footer takes about 4rem of the window.] → It holds one control and one line. At 390px the rows keep most of the height.
- [A save failure could go stale on screen.] → Each new save clears `saveError` at its start. Today `save` clears `error` the same way. A switch of area or locale clears it too.

## Migration Plan

Nothing migrates. The change touches the browser bundle alone. Stored override rows, the HTTP route and the public read stay as they are. A rollback reverts the commits.

## Open Questions

- Should every admin editor ask before the operator leaves it with unsaved input? The ways out are the area nav, the account menu and a browser Back. The data list detail screen shares the gap. A guard across screens belongs in a change of its own. This change neither blocks it nor shapes it.
