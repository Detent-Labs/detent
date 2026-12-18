# Tasks

## 1. The page states the interface language

- [ ] 1.1 In `packages/web/src/shell/App.tsx`, add the layout effect of design.md D1. Verify with task 3.1.
- [ ] 1.2 Keep the static `lang="en"` in `packages/web/index.html`. Add a comment there: `App` replaces it before the first paint.

## 2. The studio's own text reads as English

- [ ] 2.1 Give `Chrome` (`packages/web/src/shell/Chrome.tsx`) the optional `contentLang` prop of design.md D2.
  - With the prop, one wrapper `div` with that `lang` and a compiled flex-column style holds the children.
  - Without it, the markup stays as today.
  - Test both cases with `renderToStaticMarkup` in `packages/web/test/shell-contentLang.test.tsx`. The test also asserts that the header sits outside the wrapper.
- [ ] 2.2 Add `.shell > [lang] > * { width: 100%; }` to `packages/web/src/shell/global.css`, beside the `.shell > *` rule. A comment names the reason. Task 3.2 checks the layout.
- [ ] 2.3 In `packages/web/src/areas/studio/root.tsx`, pass `contentLang="en"` to `Chrome`. Set `lang="en"` on the area nav's `<nav>`. Assert the nav's `lang` with `renderToStaticMarkup` in the test of 2.1.

## 3. Coverage in a real browser

- [ ] 3.1 Add `e2e/page-language.e2e.ts` with three checks.
  - A sign-in under a German interface reads `document.documentElement.lang` as `de`.
  - A switch to English in the account menu reads `en` with no reload.
  - On a studio screen under German, the screen's nearest `[lang]` reads `en`, and the account menu's reads `de`.
  - Run the e2e suite in the devcontainer and name the passing tests.
- [ ] 3.2 Add a `docs/browser-checks.md` entry for the manual part.
  - The Map tab's process surface reaches the window's bottom edge.
  - The process list keeps its width.
  - A studio dialog's nearest `[lang]` reads `en`.
  - A screen reader voices a German admin screen in German.

## 4. Decisions record

- [ ] 4.1 Move UISTR-4 into `docs/decisions-archive.md` word for word, with a closing note naming this change.
- [ ] 4.2 Add an entry to `docs/decisions.md` for the authored-text gap of design.md's Non-Goals.

## 5. Verification

- [ ] 5.1 Run `bun run typecheck`, `bun run build` and `bun run lint` in the devcontainer. Each exits 0.
- [ ] 5.2 Run the full `bun test` suite with DATABASE_URL set through `scripts/test-gated.sh`. Read the counts.
- [ ] 5.3 Run the e2e suite in the devcontainer. Read its pass count.
- [ ] 5.4 Run the prose and whitespace gates over the branch range on the host. Each exits 0.
- [ ] 5.5 Run the browser check of 3.2 on a production build.
- [ ] 5.6 Run `/impeccable critique` and `/impeccable audit` on one studio route and one admin route.
