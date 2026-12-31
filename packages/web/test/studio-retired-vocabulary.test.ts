import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "bun:test";

const REPO_ROOT = resolve(import.meta.dir, "../../..");

const TARGET_DOCS = [
  "openspec/specs/studio-app/spec.md",
  "openspec/specs/studio-canvas/spec.md",
  "docs/browser-checks.md",
] as const;

const RETIRED_UI_TERMS: readonly RegExp[] = [
  /\bedit rail\b/i,
  /\bedit-rail\b/i,
  /\bpanels screen\b/i,
  /\bribbon bar\b/i,
  /\bsteps register\b/i,
  /\bconfiguration pane\b/i,
  /\bdefinition half\b/i,
  /\beffect half\b/i,
  /\bCanvas tab\b/,
  /\bPaths tab\b/,
  /\bField matrix tab\b/,
  /\bPath to section\b/,
  /canvas\/EditRail\.tsx/,
];

describe("retired studio UI vocabulary sweep", () => {
  for (const relPath of TARGET_DOCS) {
    it(`${relPath} contains no retired UI terms`, () => {
      const text = readFileSync(resolve(REPO_ROOT, relPath), "utf8");
      const matches: string[] = [];

      for (const pattern of RETIRED_UI_TERMS) {
        const hit = text.match(pattern);
        if (hit) matches.push(hit[0]);
      }

      expect(matches).toEqual([]);
    });
  }

  it("packages/web/src/areas/studio/draft/createStep.ts does not call canvas add controls the palette", () => {
    const text = readFileSync(
      resolve(REPO_ROOT, "packages/web/src/areas/studio/draft/createStep.ts"),
      "utf8",
    );

    expect(text).not.toMatch(/\bthe palette\b/i);
    expect(text).not.toMatch(/\bcanvas palette\b/i);
  });
});
