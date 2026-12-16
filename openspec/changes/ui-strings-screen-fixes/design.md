# Design

## Context

See `proposal.md` for the findings and their sources. The screen is `packages/web/src/areas/admin/screens/UiStringsScreen.tsx`. Its pure logic lives in `uiStringsLogic.ts` beside it. The test file `packages/web/test/admin-uiStringsLogic.test.ts` covers that logic.

The screen holds four pieces of state that this change touches:

- the area and the locale on screen;
- `drafts`, one typed string per key;
- `copies`, the newest server copy and the copy the drafts started from;
- the `error` string. One banner at the top shows it, for a failed load and for a failed save. Both reach it through one `fail` callback (`UiStringsScreen.tsx:129`).

`pendingWrites(rows, drafts)` turns rows and drafts into the writes a save sends. Its length already drives the disabled save button and the unsaved count.

Two `admin-app` requirements stay in force. One is "A refetch keeps unsaved input in the data-list and UI-strings editors". The other is "The editors name a changed server copy beside unsaved input". Nothing here changes how a refetch or the callout behaves.

A measurement at a 390px window, on 2026-12-16, sets the narrow-layout scope. The document scrolls 918px wide, and so does the header. The admin area nav alone takes 906px: eight buttons in a flex row that does not wrap. The `unified-shell` requirement "The header wraps at every width" allows that. Its sentence reads "An area nav wider than the header therefore still overflows it".

The screen's `main` scrolls 590px wide, and its table takes 578px of that. This change fixes the `main` overflow. The nav stays as it is (owner ruling, 2026-12-16).

### Design brief (`/impeccable shape`, 2026-12-16)

- **Job and audience.** An operator maintains a deployment's interface wording. They arrive with one string in mind, often seen on another screen. They want to find it, change it in one or two locales, and save. Mode: Operate. Scanning and precision outrank expression.
- **Outcome.** The operator finds a key in seconds, among up to 1223 rows. Typed work never disappears without a question. The save action is in view when the operator stops typing.
- **Direction.** The existing register language, unchanged: a filter bar, a ruled table, one primary action. No new component kind. The footer borrows the dialog footer's shape, a sticky row under a 1px hairline.
- **Owner rulings, 2026-12-16.** The owner picked three options, each the recommended one. A switch asks first and keeps no drafts per slice. The filter is a search field plus a checkbox for changed keys. The save action stands in a sticky footer. A fourth ruling scopes the narrow layout to the screen's own `main`.
- **Anti-goals.** No grouping by key prefix, no virtualized list, no save button per row. The override model and the HTTP route stay as they are.

## Goals / Non-Goals

**Goals:**

- The screen fixes every finding the proposal lists. Only the screen, its logic module, the admin catalog, the tests, `docs/browser-checks.md` and `docs/decisions.md` change.
- Every new rule about rows lives in `uiStringsLogic.ts`, where `bun:test` checks it without a browser.

**Non-Goals:**

- A guard for leaving the screen itself, by the area nav, the account menu or a browser Back. The finding named the area and locale switch. Today every admin editor drops drafts on a leave. Task 6.1 records it in `docs/decisions.md`.
- The admin area nav's overflow at a narrow window. It belongs to the shell, and task 6.1 records it in `docs/decisions.md`.
- Keeping drafts per slice. The owner ruled against it.
- A faster first paint of 1223 rows. The filter shortens the list, and the audit found the full list acceptable.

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

`onlyChanged` keeps a row in two cases: `row.stored !== ""`, or `Object.hasOwn(drafts, row.key)`. A row the operator typed into stays listed until the drafts clear. A switch, a save or the callout's button clears them. It stays even when its input returns to the stored text or to empty. The row the operator types in therefore never leaves the list under the cursor, and the focused input stays mounted.

The screen computes `writes` from all rows of the slice, never from the filtered rows. A hidden draft therefore still counts in the footer and still saves (spec scenario "Hidden input still saves").

The query and the checkbox survive a switch and a save. An operator looking for one key across both locales keeps the search text across the switch.

### D3. The filter bar holds the search and the count

The filter bar is the existing `controls` row: Area, Locale, then Search. Search is an `<input type="search">` under its own label, styled `controlsField` as the pickers are. The checkbox follows, with its label beside it. That follows the toolbar exception in `DESIGN.md` § Inputs / Fields, which keeps the row at one control's height. The checkbox drops its border and takes `accent-color`, per the same section.

A count line stands under the bar: `uiStrings.matchCount`, "{shown} of {total} keys". It carries `role="status"`, so a screen reader hears the count after a keystroke.

When the filter lists no row, the empty sentence `uiStrings.noMatch` stands in place of the table. The existing `uiStrings.emptyCatalog` sentence keeps its own case: a slice with no catalog at all.

### D4. The footer is a sticky row inside `main`, and holds a save failure

A `<footer>` element closes `main`. It takes `position: sticky` at `bottom: 0`, on the `colors.surface` ground. A 1px hairline in `colors.border` runs along its top, with 12px of block padding inside. It holds the primary button and the polite status text, as the bottom `controls` row does today.

The footer's row takes the `controls` gap and alignment with no bottom margin. The footer then stands about 64px tall, and 5rem clears it. It shows at all times. With no pending write the button stays disabled, so the layout keeps still when the operator types the first key.

The document is the scroll container: `main` sits in the shell's flex column, and no ancestor sets `overflow`. Sticky positioning therefore pins the footer to the window's bottom edge mid-list and keeps it in the flow. At the end of the list it sits after the last row and covers none of it. The spec scenario "The last row stays readable" asks for that.

A focus scroll stops at the window's edge, which the footer covers. Each override input and the checkbox therefore take `scrollMarginBlockEnd: "5rem"`. That is the footer's height plus the focus ring's reach, rounded up. A Tab to an input below the fold then lands it above the footer, ring included. The spec scenario "A focused input stays above the footer" asks for that.

The screen splits `error` into two strings, `loadError` and `saveError`. Two `useFail` instances replace the one: `failLoad` writes `loadError` and `failSave` writes `saveError`. `load` calls `failLoad`. `save` calls `failSave` for its writes and for `loadUiStringOverrides()`. The reload a save ends with runs through `load`, so a failure there reports as a load failure.

A failed load keeps its banner at the top, where the rows would sit. A failed save shows its `ErrorBanner` inside the footer, above the button, with no retry control. The save button already serves as the retry. Today a failed save prints at the top of a 1223-row page, while the operator's eyes rest at the bottom. The design language puts a failure where its result would sit, and a save's result sits in the footer.

The explanatory note `uiStrings.note` moves from the page's end to the line under the heading. The page's end now belongs to the footer.

### D5. Below 40rem a row stacks, and explicit roles keep the table

Below 40rem the `<table>`, `<tbody>`, `<tr>` and `<td>` elements switch to `display: block`. The `<thead>` row then takes a visually-hidden style. The app area's `TaskScreen.tsx` compiles one at lines 99-109. This screen copies it into its own `stylex.create`, since one area never reads another's styles.

Each property of the copy sits under `@media (max-width: 40rem)`, with the header row's own values as the default. The table takes `position: relative`, so the hidden text lays out inside it. The `spa-accessibility` requirement "Text kept for a screen reader stays inside the region that holds it" asks for that.

Chromium and WebKit drop a table's semantics from the accessibility tree once CSS changes its `display`. Each element therefore states its role: `table`, `rowgroup`, `row`, `columnheader` and `cell`. A screen reader then stays on the table at every width. The spec scenario "A stacked row keeps its table semantics" asks for that.

A stacked row needs visible captions, since the header row is hidden. Two `<span aria-hidden="true">` captions print `uiStrings.colShipped` over the shipped wording and `uiStrings.colDeployment` over the input. They take the Legend style and show only below 40rem. The column headers already name each cell to a screen reader. So the captions stay out of the accessibility tree.

Below 40rem the 1px hairline moves from each `td` to the `tr`, so a stacked row draws one rule. The key cell takes the mono face and `overflow-wrap: anywhere`. Without it a long key holds the column wider than a 390px window. The longest studio key, `assignmentStrategy.org.manager-of-starter.note`, runs 46 characters. The override input takes `width: 100%` and `box-sizing: border-box` in both layouts.

The breakpoint has two precedents. `DESIGN.md` drops an app register row to one column below 40rem. The studio's `ChangeList.tsx` stacks its grid at the same width. No admin table stacks yet.

### D6. The screen opens on the interface locale

`initialLocale(area, uiLocale)` in `uiStringsLogic.ts` returns `uiLocale` when `localesOf(area)` includes it. Otherwise it returns `localesOf(area)[0] ?? "en"`. The screen seeds its `locale` state from `initialLocale(OVERRIDABLE_AREAS[0], uiLocale)`. A later switch of the interface language leaves the edited locale alone. The prop's own comment states that the two stay independent.

### D7. `lang` sits on the shipped wording and the input

A `<span lang={locale}>` wraps the shipped wording inside its cell. The override `<input>` carries `lang={locale}` too. The caption from D5 sits outside that span and keeps the interface language. The input's placeholder repeats the shipped wording, so the input's `lang` covers the placeholder too. The key cell has no `lang`, since a key is a machine value in neither language.

### D8. Two design-language repairs ride along

Today one `<label>` element, styled `field`, holds both the label text and the control. `global.css` sets `font-size: inherit` on `input` and `select`. A smaller `field` would shrink the controls too. The label text therefore moves into its own `<span>`, which takes the Label style in `DESIGN.md`: 11px, uppercase, `0.1em`, slate. The `field` style keeps the column layout and the 4px gap. `controlsField` gains `fontSize: 14`, the control size `DESIGN.md` names.

The key cell moves to `fonts.mono`. Rule 4 of the design language asks for that on a value the engine matches exactly. All these styles sit in this screen's own style object, and no other screen reads it.

### D9. Five catalog keys, in `en` and `de`

| Key | `en` | `de` |
|---|---|---|
| `uiStrings.search` | Search | Suchen |
| `uiStrings.onlyChanged` | Only changed keys | Nur geänderte Schlüssel |
| `uiStrings.matchCount` | {shown} of {total} keys | {shown} von {total} Schlüsseln |
| `uiStrings.noMatch` | No key matches this filter. | Kein Schlüssel passt zu diesem Filter. |
| `uiStrings.switchConfirm` | Switching drops your unsaved changes ({n}). Switch anyway? | Der Wechsel verwirft Ihre ungespeicherten Änderungen ({n}). Trotzdem wechseln? |

"Changed" covers both a stored override and typed input, which is what the checkbox lists. The German column addresses the operator as "Sie", as the rest of the admin catalog does. The catalog has no plural forms. So `switchConfirm` puts the count in parentheses, where it reads right for one change and for many.

The guard test `i18n-catalog-readers.test.ts` fails for a key with no reader. Each task that adds a key therefore adds its reader in the same task.

### D10. Where each browser check lives

`development-toolchain`'s split rule gives each check one of three homes.

- **`bun:test`.** `filterRows` and `initialLocale` are pure. Their cases go into `admin-uiStringsLogic.test.ts`. The `de`-first seed they guard against sits at `UiStringsScreen.tsx:114`.
- **Smoke flow, switch.** The code that drops drafts sits at `UiStringsScreen.tsx:142-152`. Only a page can observe the drop, and no visual judgment enters. Playwright dismisses a dialog by default, so each step registers its own `page.once("dialog")` handler.
  - First the flow picks another locale with no input, and asserts that no `dialog` event fired.
  - It then types into two inputs and picks another locale. The handler records the message and dismisses the dialog. The flow then asserts that the message contains `(2)`, and checks the locale picker and both inputs.
  - Last, with a handler that accepts, the flow picks another area. It asserts that the area picker shows that area and the first row's input is empty. The status text shows no unsaved count.
- **Smoke flow, width.** The table style with no narrow layout sits at `UiStringsScreen.tsx:57-61`. A second flow opens the `studio` slice in a 390px viewport. It asserts that the `scrollWidth` of `page.getByRole("main")` equals its `clientWidth`. The e2e tsconfig has no DOM lib. So the read runs as a string expression, as `focusWindow` does. `main` keeps `overflow: visible`, so its `scrollWidth` still counts an overflowing descendant.
- **Checklist.** `docs/browser-checks.md` gains one entry for what needs a human eye.
  - The footer at the bottom edge mid-list, in both color schemes. Scrolled to the end, the last row shows whole above the footer.
  - A Tab run down the inputs, in Chromium and Firefox: each focused input and its ring show above the footer.
  - Type into one key, then search for text nothing matches. The no-match sentence shows, and the count reads `0 of N keys`. The footer reads 1 unsaved. Save, clear the search, and the key's input holds the typed text.
  - Type `publish` into the search on the `studio` slice. The count reads the listed rows against the slice's total.
  - Tick the checkbox, type into a key with no stored override, and clear it again. The row stays listed, and the input keeps the focus.
  - At 390px, the DevTools Accessibility pane shows a table, rows and column headers, and each stacked row reads one rule.
  - On an English interface editing `de`: the shipped-wording span and the input carry `lang="de"`, and a German screen reader voice reads them.
  - A note for `playwright-cli`: the switch raises a native confirm. Answer it with `dialog-dismiss` or `dialog-accept` before the next read.

### D11. The wide table fixes its columns, and a key breaks at its dots

The design review of 2026-12-16 measured two faults the first layout brought. Between 40rem and 60rem the override input was the narrowest column. It measured about 124px. Keys broke inside a word, as in `access.addPlacehol` over `der`. The owner chose to fix both in this change, with four small repairs beside them.

- **Columns.** At 40rem and wider, the table takes `tableLayout: "fixed"`. Its columns take 28% for the key, 36% for the shipped wording and 36% for the override. The override column then owns its width, and no filter keystroke moves it.
- **Key breaks.** The key prints with a `<wbr>` after each `.`. A long key then breaks at a segment boundary. `overflow-wrap: anywhere` applies only below 40rem. The wide layout falls back to `overflow-wrap: break-word` for one long segment.
- **Filter bar.** The `controls` row aligns its items at the bottom. The checkbox field takes the height of one control, and `controlsField` sets one `blockSize` for the selects and the search.
- **End rule.** The last row draws no bottom hairline, since the footer's hairline closes the list.
- **Stacked inset.** Below 40rem each `td` drops its inline padding, so a stacked row stands flush left with the filter bar.
- **Clear filter.** The no-match sentence gets a ghost button, `uiStrings.clearFilter`. It empties the search and unticks the checkbox. Its texts read "Clear filter" and "Filter leeren".

The review's other findings go to `docs/decisions.md` as UISTR-3 to UISTR-7. They cover Enter to save, the page-level `lang` and the focus after a save. They also cover the placeholder contrast, sticky headers and the slice in the address. UISTR-1 gains the German nav width.

## Risks / Trade-offs

- [A native confirm lacks the dialog form.] → Every other admin confirmation is native too. Consistency inside the area outranks one screen's polish. A move of all admin confirms to a dialog is its own change.
- [Explicit roles repeat the native table roles.] → They match exactly, so a wide window reads the same. The repetition is the known repair for the `display` switch.
- [The count's `role="status"` speaks after each keystroke.] → A polite region waits for the reader to pause, and a count is short.
- [A sticky footer takes about 4rem of the window.] → It holds one control and one line. At 390px the rows keep most of the height.
- [A save failure makes the footer taller than 5rem.] → A save disables its button. The focus falls back to the document. The next Tab into the rows may land under the banner until the failure clears.
- [An engine ignores `scroll-margin` on a focus scroll.] → The checklist's Tab run catches it. The fallback is `scroll-padding-block-end` on `html` in `shell/global.css`. That reaches every screen, so it needs its own change.
- [A row may show only through its draft.] → Typing it away from the search drops the row and its focus. Accepted. The operator found that row through the search, and the footer count still includes it.
- [A save failure could go stale on screen.] → Each new save clears `saveError` at its start. Today `save` clears `error` the same way. A switch of area or locale clears it too.
- [A phone still scrolls the admin header sideways.] → The owner scoped this change to `main`. Task 6.1 records the nav overflow as a follow-up for the shell.

## Migration Plan

Nothing migrates. The change touches the browser bundle alone. Stored override rows, the HTTP route and the public read stay as they are. A rollback reverts the commits.

## Open Questions

None that changes this plan. Task 6.1 moves the two follow-ups into `docs/decisions.md`. One is a guard for leaving any admin editor with unsaved input. The other is the admin area nav's overflow at a narrow window.
