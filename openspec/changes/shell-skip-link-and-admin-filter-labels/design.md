# Design

## Context

`Chrome.tsx` frames every signed-in screen across all four areas and the profile page. Every screen under `Chrome` renders a `<main>` landmark, and `.shell > *` in `global.css` sets `width: 100%` on direct children so centered area screens keep their width.

`InstancesScreen.tsx` renders two `<select>` filters, four text filter inputs, and a Refresh button inside a flex row. The four text inputs already read their wording from `packages/web/src/i18n/catalogs/admin.ts`, yet they attach those strings to `placeholder` alone.

## Goals / Non-Goals

**Goals:**

- Let keyboard users jump past the shell header to `<main>` on the first Tab stop in English and German.
- Keep visible labels above all four text filters on `/admin/instances` even when filled, in English and German.
- Keep the two `<select>` controls and the Refresh button aligned with the labeled inputs at 1280px and 420px.
- Use semantic design tokens so light and dark color schemes both clear WCAG AA contrast.

**Non-Goals:**

- Resolving `PAGELANG-1` (`localizedText` and `resolveText` locale tagging).
- Adding visible labels to the status or kind `<select>` controls on `/admin/instances`.
- Changing backend endpoints, API types, or the definition contract.

## Shape Brief

Mode: Operate and shell chrome, inside Detent's register language (`DESIGN.md` Navigation and Inputs / Fields).

- **Skip link:** fixed off-screen at rest, then shown at top-left (`8px` inset) on `:focus` and `:focus-visible`. It uses `colors.surface` background, `colors.text` ink, and a `2px` solid `colors.accent` border. It sets `zIndex: 100`, square corners, and `14px` weight-800 body text.
- **Filter fields:** each text filter sits inside a flex-column `<label>` with a `4px` gap (`space.s1`). Its `<span>` caption uses `11px` uppercase body text tracked at `0.1em` in `colors.textMuted`, matching `UiStringsScreen.tsx`.
- **Controls row:** `alignItems: "flex-end"` aligns the `<select>` controls, the four labeled inputs, and the Refresh button along one bottom edge while wrapping cleanly at 420px.

## Decisions

### D1: Query `<main>` from `shellRef` instead of wrapping `{children}`

`Chrome.tsx` attaches `shellRef` to `<div className="shell">` and renders `{children}` directly. Adding an extra wrapper around `{children}` would break `.shell > *` sizing and flex growth for full-height screens such as Studio. On click, `focusMainContent` calls `e.preventDefault()`, queries `shellRef.current?.querySelector<HTMLElement>("main")`, ensures `main.id` defaults to `"main-content"`, sets `main.tabIndex = -1` if absent, and calls `main.focus()`.

### D2: Keep the skip link in the interface language when `contentLang` differs

When an area sets `contentLang` (such as English Studio under a German interface), `.shell` carries `lang={contentLang}` while `<header>` carries `lang={locale}`. Setting `lang={contentLang === undefined ? undefined : locale}` on the skip link keeps German text voiced in German. When `contentLang` is unset, the skip link omits `lang`.

### D3: Reuse existing admin catalog keys for the four filter labels

`packages/web/src/i18n/catalogs/admin.ts` already defines `instances.filterProcessId`, `instances.filterStepId`, `instances.filterStartedBy`, and `instances.filterClaimedBy` in both `en` and `de`. Moving each string from `placeholder` into a visible `<span>` inside a wrapping `<label>` preserves catalog parity and removes duplicate placeholder noise.

### D4: Verification split

`bun:test` pins catalog strings, skip-link DOM order before `<header>`, `lang` tagging, `focusMainContent` behavior, and all four labeled filter inputs in EN and DE. A real headless Chromium pass verifies Tab visibility, AA contrast in light and dark schemes, Enter focus transfer to `<main>`, and filled filter layout at 1280px and 420px.

## Risks / Trade-offs

- **`.shell > * { width: 100%; }` could stretch the skip link.** -> Setting `width: "auto"` on `styles.skipLink` overrides the global rule in StyleX output order and on `:focus` / `:focus-visible`. Browser inspection confirms the focused link hugs its text.
- **Long German filter labels widen the controls row.** -> `flexWrap: "wrap"` and `maxWidth: "100%"` let filter fields wrap cleanly at 420px without horizontal clipping.

## Migration Plan

Web-only UI change with no database migration, API change, or `definitionHash` impact. Rollback restores the previous web bundle.

## Open Questions

None.
