import { readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Chrome, focusMainContent, type MainFocusTarget } from "../src/shell/Chrome.js";
import { BUILTIN_CATALOGS } from "../src/i18n/catalogs/index.js";

// `__APP_VERSION__` is a Vite `define` global, real only in the built bundle.
// The account menu footer reads it, so a render under `bun test` needs a stand-in.
(globalThis as unknown as { __APP_VERSION__: string }).__APP_VERSION__ = "test";

/**
 * No test on `main` asserts on `.shell-header`/`.shell-tab` (D9), so this is
 * the guard the StyleX migration leaves behind: role `banner` is the native
 * `<header>` landmark, and the area name is the register tab's own text —
 * neither depends on a class name the compiler may hash.
 */
function renderChrome(contentLang?: string, locale: "en" | "de" = "en"): string {
  return renderToStaticMarkup(
    <Chrome
      area="app"
      roles={["system:author"]}
      session={{ displayName: "Ada Lovelace", actorId: "user_1" }}
      locale={locale}
      contentLang={contentLang}
      onLocaleChange={() => {}}
      onLogout={() => {}}
      onGoToArea={() => {}}
      onGoToProfile={() => {}}
    >
      <div>content</div>
    </Chrome>,
  );
}

describe("Chrome's header", () => {
  it("renders a native <header> landmark, role banner", () => {
    expect(renderChrome()).toContain("<header");
  });

  it("carries the open area's name inside the header", () => {
    const html = renderChrome();
    const headerHtml = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    expect(headerHtml).toContain("Tasks");
  });

  it("puts the name's tooltip on an inner span that holds the actor's name alone", () => {
    const html = renderChrome();
    const headerHtml = html.slice(html.indexOf("<header"), html.indexOf("</header>"));

    // The identity span grows into the line's free room, so a `title` on it
    // would raise the tooltip anywhere in that room. The inner span measures
    // the name alone.
    expect(headerHtml).toMatch(/<span\b[^>]*><span\b[^>]*\btitle="Ada Lovelace"[^>]*>Ada Lovelace<\/span><\/span>/);
    expect(headerHtml.match(/\btitle="/g)?.length ?? 0).toBe(1);
  });

  it("marks the shell with contentLang and the header with the interface language", () => {
    const html = renderChrome("en", "de");
    expect(html).toMatch(/^<div class="shell" lang="en">/);
    expect(html).toMatch(/<header lang="de"/);
  });

  it("adds no lang attribute to the shell or the header without contentLang", () => {
    const html = renderChrome();
    expect(html.slice(0, html.indexOf("</header>"))).not.toContain("lang=");
  });
});

describe("Chrome's skip link", () => {
  it("declares shell.skipToContent in English and German", () => {
    expect(BUILTIN_CATALOGS.shell!.en!["shell.skipToContent"]).toBe("Skip to content");
    expect(BUILTIN_CATALOGS.shell!.de!["shell.skipToContent"]).toBe("Zum Inhalt springen");
  });

  it("renders as the first child of .shell before <header> in English and German", () => {
    const enHtml = renderChrome(undefined, "en");
    expect(enHtml).toMatch(/^<div class="shell"><a href="#main-content"[^>]*>Skip to content<\/a><header\b/);

    const deHtml = renderChrome(undefined, "de");
    expect(deHtml).toMatch(/^<div class="shell"><a href="#main-content"[^>]*>Zum Inhalt springen<\/a><header\b/);
  });

  it("keeps the skip link in the interface language when contentLang differs", () => {
    const html = renderChrome("en", "de");
    expect(html).toMatch(/^<div class="shell" lang="en"><a href="#main-content" lang="de"[^>]*>Zum Inhalt springen<\/a><header lang="de"/);
  });

  it("focuses <main>, assigning fallback id and tabIndex when absent", () => {
    let focused = 0;
    const attrs = new Set<string>();
    const main: MainFocusTarget = {
      id: "",
      tabIndex: 0,
      hasAttribute: (name) => attrs.has(name),
      focus: () => {
        focused += 1;
      },
    };
    const ok = focusMainContent({ querySelector: (selector) => (selector === "main" ? main : null) });
    expect(ok).toBe(true);
    expect(main.id).toBe("main-content");
    expect(main.tabIndex).toBe(-1);
    expect(focused).toBe(1);
  });

  it("preserves an existing id and tabindex on <main> and returns false when absent", () => {
    let focused = 0;
    const main: MainFocusTarget = {
      id: "custom-main",
      tabIndex: 0,
      hasAttribute: (name) => name === "tabindex",
      focus: () => {
        focused += 1;
      },
    };
    expect(focusMainContent({ querySelector: () => main })).toBe(true);
    expect(main.id).toBe("custom-main");
    expect(main.tabIndex).toBe(0);
    expect(focused).toBe(1);

    expect(focusMainContent({ querySelector: () => null })).toBe(false);
    expect(focusMainContent(null)).toBe(false);
  });

  it("wires the skip link onClick to preventDefault and focusMainContent(shellRef.current)", () => {
    const source = readFileSync(new URL("../src/shell/Chrome.tsx", import.meta.url), "utf8");
    expect(source).toContain("e.preventDefault();");
    expect(source).toContain("focusMainContent(shellRef.current);");
  });
});
