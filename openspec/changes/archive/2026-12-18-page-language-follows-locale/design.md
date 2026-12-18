# Design

## Context

See proposal.md for the why. Four facts shape the approach.

- `App.tsx` owns the interface language as React state, `locale`. It starts from
  `loadLocale`: the stored choice, then `navigator.language`, then `en`. Three
  paths change it, and each calls `setLocale`. They are `changeLocale` from the
  account menu, the profile page's save, and `adoptHydratedLocale` after
  `GET /account/me`. The login screen renders inside `App` too.
- The studio catalog always resolves in English: `areas/studio/catalog.ts` looks
  up every key with the locale `"en"`, overrides included. The studio's area nav
  prints three English literals (`areas/studio/root.tsx`). The other three areas
  translate.
- `Chrome` renders `<div class="shell">`, then the `<header>`, then its
  `children`. The header holds the register tab, the area's nav and the account
  group with its menu.
- One precedent marks a part's language already. The admin UI-strings screen sets
  `lang` on each row's shipped wording and override input
  (`areas/admin/screens/UiStringsScreen.tsx:451`, `:465`). The `admin-app` spec
  requires it.

## Goals / Non-Goals

**Goals:**

- The root element's `lang` equals the interface language on every screen. It
  follows each change of the language without a reload.
- Under a German interface, the studio's English text sits in a region marked
  `lang="en"`. The register tab and the account menu keep the interface language.

**Non-Goals:**

- Authored and template text, everywhere. The studio region marks all of it as
  English, yet authored text there prints in the content locale. The canvas,
  form editor, step page, path and timer panels and form tab strip all show
  it. The participant's Task and Start screens print it under
  the root language, with a base-locale fallback. They are not inert. A
  follow-up starts there.
  - The Templates screen resolves template labels in the interface locale, through
    `templateDisplayName` and `localizedText` (`screens/TemplatesScreen.tsx`).
  - The process list prints each process's base-locale label.
  - The form preview (`panels/FormPreview.tsx`) passes the content locale to
    `FieldForm`. Its own words then read in that locale.
  - The field card's preview (`panels/FieldCatalogPanel.tsx`) does the same.
  - The two previews are `inert`, so a screen reader skips them today.
  - `localizedText` falls back to the first non-empty entry, so the label's
    language is unknown at render time. A fix needs that function to return the
    locale it used. `docs/decisions.md` records the gap.
- The other six UISTR findings stay open. They cover nav overflow, the
  unsaved-changes prompt, Enter to save and focus after save. They also cover
  placeholder contrast and the scrolling column headers.
- The moment before `App` mounts. `index.html` shows no text then, so its static
  `lang="en"` voices nothing.

## Decisions

### D1. One layout effect in `App` writes the root element's `lang`

`App` runs `useLayoutEffect(() => { document.documentElement.lang = locale }, [locale])`.
It stands with the other hooks, above `const here = matchShell(pathname)`, so the
hook order stays fixed through `App`'s early returns. Every path that changes the
language already calls `setLocale`, so one effect covers all three. A layout
effect writes before the browser paints the first screen.

Alternative: write `lang` inside each of the three paths. Rejected: a fourth path
added later would miss it.

Alternative: set it in `main.tsx` before `createRoot`. Rejected: the effect already
runs before the first paint, and `main.tsx` would repeat `loadLocale`.

### D2. `Chrome` takes an optional `contentLang` and marks two existing elements

With `contentLang` given, `Chrome` sets `lang={contentLang}` on its `.shell` div
and `lang={locale}` on its `<header>`. The area's screens then inherit the area's
language, and the header keeps the interface language. Without the prop, `Chrome`
adds neither attribute, and the app, admin and reporting areas stay exactly as
today. The change leaves every element, style and global rule as it stands, so the layout cannot move.

The studio passes `contentLang={STUDIO_LOCALE}`. Its area nav sits inside the
header, so the `<nav>` carries `lang={STUDIO_LOCALE}` of its own.
`areas/studio/catalog.ts` exports `STUDIO_LOCALE = "en"` and its `t` reads it. A
future studio translation then changes the catalog and the markup together.

A dialog keeps the region's language. Each studio `<dialog>` stays a DOM child of
`.shell`, and `lang` inherits through the DOM tree, which the top layer leaves
alone. The account menu stays a DOM child of the header the same way.

Alternative: a wrapper `div` with the area's `lang` around the children. Rejected:
it needs a flex-column style and a new `global.css` rule to keep the slot's
layout. That rule would contradict `web-styling`'s count of four global survivors.

Alternative: `lang="en"` on each studio screen's root element. Rejected: the area
has several roots, the screens plus the missing-role note and the loading
fallback. A new screen would forget it.

### D3. No visual change, so no `/impeccable shape`

The change adds attributes only. It leaves no layout, copy or token decision for
`shape` to make. The browser check still runs `/impeccable critique` and
`/impeccable audit` on the studio and on one translated area.

## Risks / Trade-offs

- [The header's `lang` outranks a nested area nav] → The studio nav carries its
  own `lang`, and the e2e flow reads it. Another area that later states its
  language and keeps a nav in the header needs the same.
- [Mixed language in the header] → Under a German interface the studio's nav reads
  English beside a German account menu. That is today's fact. This change marks it
  correctly and changes nothing else.

## Migration Plan

Front-end only. No data, no API and no stored state change. A rollback reverts the
commit.

## Open Questions

None.
