# Design

## Context

See proposal.md for the why. Three facts shape the approach.

- `App.tsx` owns the interface language as React state, `locale`. It starts from
  `loadLocale`: the stored choice, then `navigator.language`, then `en`. Three
  paths change it. They are `changeLocale` from the account menu, the profile
  page's save, and `adoptHydratedLocale` after `GET /account/me`. The login screen
  renders inside `App` too.
- The studio catalog always resolves in English: `areas/studio/catalog.ts` looks
  up every key with the locale `"en"`, overrides included. The studio's area nav
  prints three English literals (`areas/studio/root.tsx`). The other three areas
  translate.
- `Chrome` renders `<div class="shell">`, the header, then its `children` as direct
  children of `.shell`. `global.css` gives every direct child `width: 100%`. A flex
  item with auto margins does not stretch without it. A screen that wants the
  remaining height sets its own `flex`, as the process surface does. That follows
  `unified-shell`'s "The shell's screen slot can fill the window's remaining
  height".

## Goals / Non-Goals

**Goals:**

- The root element's `lang` equals the interface language on every screen. It
  follows each change of the language without a reload.
- Under a German interface, the studio's English text sits in a region marked
  `lang="en"`. The register tab and the account menu keep the interface language.

**Non-Goals:**

- Authored text. A process label in the content locale has no `lang` of its own.
  Neither has a participant form's label that falls back to the base locale. That
  belongs to `authored-content-localization` and needs its own change.
  `docs/decisions.md` records it.
- The other UISTR findings: nav overflow, the unsaved-changes prompt, Enter to
  save, focus after save and placeholder contrast. Each stays open.
- The moment before `App` mounts. `index.html` shows no text then, so its static
  `lang="en"` voices nothing.

## Decisions

### D1. One layout effect in `App` writes the root element's `lang`

`App` runs `useLayoutEffect(() => { document.documentElement.lang = locale }, [locale])`.
Every path that changes the language already calls `setLocale`, so one effect
covers all three. A layout effect writes before the browser paints the first
screen. A screen reader therefore never meets the stale value.

Alternative: write `lang` inside each of the three paths. Rejected: a fourth path
added later would miss it.

Alternative: set it in `main.tsx` before `createRoot`. Rejected: the effect already
runs before the first paint, and `main.tsx` would repeat `loadLocale`.

### D2. `Chrome` takes an optional `contentLang`, and the studio passes `"en"`

With `contentLang` given, `Chrome` wraps its `children` in one `div` carrying
`lang={contentLang}`. Without it, the children stay direct children of `.shell`.
The app, admin and reporting areas then look exactly as today.

The wrapper keeps the slot's layout. A compiled style in `Chrome.tsx` makes it a
flex column. That style also lets it take the remaining height, through
`flex: 1 1 auto`. `global.css` extends its existing rule to the
wrapper's children: `.shell > [lang] > * { width: 100% }`. The selector reads the
wrapper's own `lang` attribute, so no new literal class appears. A screen that
asks for growth grows inside the wrapper as it grew inside `.shell`. A screen that
asks for none keeps its content height.

The studio's area nav carries `lang="en"` on its own `<nav>`, since `Chrome`
places the nav inside the header.

Alternative: put `lang="en"` on each studio screen's root element. Rejected: there
are nine roots today, seven screens plus the missing-role note and the loading
fallback. A new screen would forget it.

Alternative: a `display: contents` wrapper. Rejected: some browsers drop such an
element from the accessibility tree, and its `lang` goes with it.

### D3. No visual change, so no `/impeccable shape`

The change adds an attribute and a wrapper that draws nothing. It leaves no
layout, copy or token decision for `shape` to make. The browser check still runs
`/impeccable audit` on the studio and on one translated area. It also confirms the
studio layout scenario by hand.

## Risks / Trade-offs

- [The wrapper changes the studio's layout] → The compiled style mirrors
  `.shell`'s flex column, and the global rule mirrors `.shell > *`. The e2e flows
  that open the Map tab and drag on the canvas cover the height. The browser check
  measures the process surface's bottom edge and the process list's width.
- [A top-layer dialog loses the region's language] → The dialog stays inside the
  wrapper in the DOM. The `lang` value inherits through the DOM tree, and the top
  layer leaves that tree alone. The browser check reads a studio dialog's nearest
  `[lang]`.
- [Mixed language in the header] → Under a German interface the studio's nav reads
  English beside a German account menu. That is today's fact. This change marks it
  correctly and changes nothing else.

## Migration Plan

Front-end only. No data, no API and no stored state change. A rollback reverts the
commit.

## Open Questions

None.
