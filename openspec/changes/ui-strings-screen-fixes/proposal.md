# Proposal

## Why

The browser check of `remove-unused-i18n-keys` ran a critique and an audit of the admin UI-strings screen, `/admin/ui-strings`. Both found faults that predate that change.

The worst fault loses work. A switch of area or locale drops every unsaved override without a word (`UiStringsScreen.tsx:142-152`, `:203-207`). The studio slice lists 1223 keys with no way to find one.

The save action sits under the whole table. At a 390px window the table runs 578px wide inside a 390px column. An operator changes interface wording on this screen and nowhere else. So each fault lands on the one person who maintains a deployment's wording.

## What Changes

- **Guard unsaved input on a switch.** With unsaved overrides, a change of area or locale asks first. The question names the number of changes the switch drops. A cancel keeps the selection and the input as they were.
- **Find a key.** A search field filters the rows. It matches the key, the shipped wording, the stored override and the unsaved input. A checkbox narrows the list to keys with an override or typed input. A count reads how many keys of the slice show. A filter with no match says so in words.
- **Keep the save action in view.** A footer at the window's bottom holds the save button and the unsaved count. The footer stays there while the table scrolls.
- **Open on the operator's language.** The screen opens on the locale of the interface, when the area ships it.
- **Fit a narrow window.** Below 40rem each row stacks into one column. The screen's content stays inside its column at 390px. The admin area nav overflows a 390px window on its own, at 906px. That belongs to the shell and stays out of this change.
- **Mark the language of the wording.** The shipped wording and the override input carry the `lang` of the locale on screen.
- **Follow the design language.** The field labels take the Label style, 11px at 0.1em. A key prints in the mono face, as a machine value does. The explanatory note moves above the table.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-app`: the UI-strings screen gains six behaviors. They are a switch guard, a row filter, a save footer, a default locale, a narrow layout and `lang` marks.

## Impact

- Code: `packages/web/src/areas/admin/screens/UiStringsScreen.tsx` and `uiStringsLogic.ts`.
- Catalog: five new keys in `packages/web/src/i18n/catalogs/admin.ts`, in `en` and `de`.
- Tests: `packages/web/test/admin-uiStringsLogic.test.ts` gains cases. `e2e/admin-edits.e2e.ts` gains two flows.
- Docs: `docs/browser-checks.md` gains one entry for what only a person can judge. `docs/decisions.md` records two follow-ups. They are the nav overflow and a guard for leaving an editor.
- No engine code, HTTP route, definition contract or dependency changes. The stored override rows stay as they are.
