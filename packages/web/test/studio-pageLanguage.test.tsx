import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioArea } from "../src/areas/studio/root.js";
import { STUDIO_LOCALE } from "../src/areas/studio/catalog.js";

// `__APP_VERSION__` is a Vite `define` global, real only in the built bundle.
(globalThis as unknown as { __APP_VERSION__: string }).__APP_VERSION__ = "test";

/** A session with no roles takes the missing-role path and still draws the area nav. */
function renderStudio(): string {
  return renderToStaticMarkup(
    <StudioArea
      session={{ token: "t", actorId: "user_1", displayName: "Ada", roles: [] } as never}
      locale="de"
      localPath="/"
      go={() => {}}
      onUnauthorized={() => {}}
      onLocaleChange={() => {}}
      onLogout={() => {}}
    />,
  );
}

describe("the studio states its own language", () => {
  it("exports English as the studio locale", () => {
    expect(STUDIO_LOCALE).toBe("en");
  });

  it("marks the shell English and the header with the interface language", () => {
    const html = renderStudio();
    expect(html).toMatch(/^<div class="shell" lang="en">/);
    expect(html).toMatch(/<header lang="de"/);
  });

  it("marks the area nav English inside the German header", () => {
    const html = renderStudio();
    expect(html).toMatch(/<nav lang="en"/);
  });
});
