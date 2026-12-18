# Tasks

## 1. The page states the interface language

- [x] 1.1 In `packages/web/src/shell/App.tsx`, add the layout effect of design.md D1. Place it with the other hooks, above `const here = matchShell(pathname)`. Task 3.1 verifies it.
- [x] 1.2 Keep the static `lang="en"` in `packages/web/index.html`. Add a comment there: `App` replaces it before the first paint.

## 2. The studio's own text reads as English

- [x] 2.1 Give `Chrome` (`packages/web/src/shell/Chrome.tsx`) the optional `contentLang` prop of design.md D2.
  - With the prop, `.shell` carries `lang={contentLang}` and `<header>` carries `lang={locale}`.
  - Without it, neither element carries a `lang`.
  - Add both cases to `packages/web/test/chrome-header.test.tsx`, with `renderToStaticMarkup`.
- [x] 2.2 Export `STUDIO_LOCALE = "en"` from `packages/web/src/areas/studio/catalog.ts`. Its `t` reads the constant instead of the literal.
- [x] 2.3 In `packages/web/src/areas/studio/root.tsx`, pass `contentLang={STUDIO_LOCALE}` to `Chrome`. Set `lang={STUDIO_LOCALE}` on the area nav's `<nav>`.
  - Test it in `packages/web/test/studio-pageLanguage.test.tsx`.
  - Render `StudioArea` with `renderToStaticMarkup`, a session with no roles and `localPath="/"`. That takes the missing-role path and still draws the nav.
  - Set the `__APP_VERSION__` stand-in as `chrome-header.test.tsx` does.
  - If a screen import needs the DOM, scan the source of `root.tsx` instead, as `studio-leave-guard.test.ts` does.

## 3. Coverage in a real browser

- [x] 3.1 Add `e2e/page-language.e2e.ts`. Read attributes through locators: `expect(page.locator("html")).toHaveAttribute("lang", …)` and `locator.evaluate((el) => el.closest("[lang]")?.getAttribute("lang"))`. Write no bare `document` in the file.
  - A context with `locale: "de-DE"` and empty storage opens the login screen. The root `lang` reads `de` before sign-in.
  - A sign-in with the stored `app.locale` set to `de` reads `de`. A switch to English in the account menu reads `en` with no reload.
  - A language change saved on the profile page sets the root `lang` to that language.
  - Setup gives an account the stored locale `de` through `PATCH /account/me`. A sign-in from an `en-US` context with empty storage reads `de` once hydration resolves.
  - On a studio screen under German, the screen's nearest `[lang]` reads `en`. The nav reads `en`, and the account menu's nearest `[lang]` reads `de`.
  - A studio dialog opened under German reads `en` as its nearest `[lang]`.
  - Run the e2e suite in the devcontainer and name the passing tests.
- [x] 3.2 Add a `docs/browser-checks.md` entry for the manual part.
  - A studio dialog's nearest `[lang]` reads `en`.
  - A screen reader voices a German admin screen in German, and the studio's screens in English.

## 4. Decisions record

- [x] 4.1 Move UISTR-4 into `docs/decisions-archive.md` word for word, with a closing note naming this change. Change the section intro in `docs/decisions.md` from seven points to six.
- [x] 4.2 Add an entry to `docs/decisions.md` for the authored-text gap. Name all four sites of design.md's Non-Goals and the `localizedText` fallback.

## 5. Verification

- [x] 5.1 Run `bun run typecheck`, `bun run build` and `bun run lint` in the devcontainer. Each exits 0.
- [x] 5.2 Run the full `bun test` suite with DATABASE_URL set through `scripts/test-gated.sh`. Read the counts.
- [x] 5.3 Run the e2e suite in the devcontainer. Read its pass count.
- [x] 5.4 Run the prose and whitespace gates over the branch range on the host. Each exits 0.
- [x] 5.5 Run the browser check of 3.2 on a production build.
- [x] 5.6 Run `/impeccable critique` and `/impeccable audit` on one studio route and one admin route.
