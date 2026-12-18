import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RestoreNotice } from "../src/areas/studio/panels/RestoreNotice.js";

/**
 * `RestoreNotice.tsx` (`studio-app`: "A kept copy that fails the shape check offers
 * only its discard"). A static render reads the sentence and the controls.
 */

const render = (malformed?: boolean): string =>
  renderToStaticMarkup(<RestoreNotice onRestore={() => {}} onDiscard={() => {}} malformed={malformed} />);

describe("RestoreNotice", () => {
  it("offers the restore and the discard for a copy that passes the shape check", () => {
    const html = render(false);
    expect(html).toContain("Restore unsaved changes");
    expect(html).toContain("Discard them");
  });

  it("offers only the discard for a malformed copy, and says why", () => {
    const html = render(true);
    expect(html).toContain("This tab kept a copy of unsaved work. Its shape is broken, so the studio cannot restore it.");
    expect(html).toContain("Discard them");
    expect(html).not.toContain("Restore unsaved changes");
    expect(html.match(/<button/g)).toHaveLength(1);
  });
});
