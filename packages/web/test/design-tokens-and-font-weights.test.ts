/**
 * Pins the three design-system token and font-weight alignments from
 * `align-design-tokens-and-font-weights`:
 *
 * 1. Five dormant stamp screens read `colors.dormant` instead of literal
 *    `#726e6e` with a hand-written dark media query, and `.impeccable/config.json`
 *    no longer ignores `#726e6e`.
 * 2. `packages/form-ui/src/FieldForm.tsx`'s `tabIssueStamp` reads semantic
 *    roles (`colors.refusal` and `colors.surface`) instead of primitives
 *    (`colors.refusal700` and `colors.paper50`).
 * 3. Ten written-face style declarations across reporting and studio use
 *    `DESIGN.md`'s two written-face weights (`800` and `400`), leaving
 *    `fonts.mono` stamps and counts at `600`.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "bun:test";

const REPO_ROOT = new URL("../../../", import.meta.url).pathname;

function readRepoFile(relPath: string): string {
  return readFileSync(`${REPO_ROOT}${relPath}`, "utf8");
}

/** Extracts the body of a named style block inside `stylex.create({ ... })`. */
function styleBlock(source: string, name: string): string {
  const startPattern = new RegExp(`\\b${name}:\\s*\\{`);
  const match = startPattern.exec(source);
  if (!match) throw new Error(`Style block "${name}" not found`);
  let depth = 1;
  let i = match.index + match[0].length;
  const bodyStart = i;
  while (i < source.length && depth > 0) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") depth--;
    i++;
  }
  if (depth !== 0) throw new Error(`Unclosed style block "${name}"`);
  return source.slice(bodyStart, i - 1);
}

const DORMANT_SCREENS = [
  { path: "packages/web/src/areas/app/screens/StartedScreen.tsx", block: "stampDormant" },
  { path: "packages/web/src/areas/app/screens/InvolvedScreen.tsx", block: "stampDormant" },
  { path: "packages/web/src/areas/admin/screens/OutboxScreen.tsx", block: "badgeDormant" },
  { path: "packages/web/src/areas/admin/screens/InstancesScreen.tsx", block: "badgeDormant" },
  { path: "packages/web/src/areas/admin/screens/InstanceScreen.tsx", block: "badgeDormant" },
] as const;

const WRITTEN_FACE_WEIGHTS = [
  { path: "packages/web/src/areas/reporting/screens/BottleneckScreen.tsx", block: "thCol", expected: 800 },
  { path: "packages/web/src/areas/reporting/screens/BottleneckScreen.tsx", block: "thRow", expected: 400 },
  { path: "packages/web/src/areas/reporting/screens/CycleTimeScreen.tsx", block: "thCol", expected: 800 },
  { path: "packages/web/src/areas/reporting/screens/CycleTimeScreen.tsx", block: "thRow", expected: 400 },
  { path: "packages/web/src/areas/reporting/screens/SlaScreen.tsx", block: "thCol", expected: 800 },
  { path: "packages/web/src/areas/reporting/screens/SlaScreen.tsx", block: "thRow", expected: 400 },
  { path: "packages/web/src/areas/reporting/screens/ReportTable.tsx", block: "thCol", expected: 800 },
  { path: "packages/web/src/areas/reporting/screens/ProcessPickerScreen.tsx", block: "pickerLabel", expected: 800 },
  { path: "packages/web/src/areas/reporting/screens/ReportsListScreen.tsx", block: "pickerLabel", expected: 800 },
  { path: "packages/web/src/areas/studio/screens/MigrationPlanScreen.tsx", block: "surfaceToggleTabSelected", expected: 800 },
] as const;

const MONO_WEIGHT_SITES = [
  { path: "packages/web/src/areas/reporting/screens/BottleneckScreen.tsx", block: "wipCount" },
  { path: "packages/web/src/areas/reporting/screens/ReportTable.tsx", block: "stamp" },
  { path: "packages/web/src/areas/studio/screens/MigrationPlanScreen.tsx", block: "errorBannerStamp" },
] as const;

describe("design tokens and written-face font weights", () => {
  it("routes all five dormant stamp screens through colors.dormant with no #726e6e literal", () => {
    for (const { path, block } of DORMANT_SCREENS) {
      const source = readRepoFile(path);
      expect(source).not.toContain("#726e6e");
      const body = styleBlock(source, block);
      expect(body).toMatch(/\bcolor:\s*colors\.dormant\b/);
    }
  });

  it("removes the #726e6e ignore entry from .impeccable/config.json", () => {
    const raw = readRepoFile(".impeccable/config.json");
    expect(raw).not.toContain("#726e6e");
    const parsed = JSON.parse(raw) as { detector?: { ignoreValues?: Array<{ value?: string }> } };
    const values = (parsed.detector?.ignoreValues ?? []).map((entry) => entry.value);
    expect(values).not.toContain("#726e6e");
  });

  it("reads semantic roles in FieldForm tabIssueStamp instead of primitive tokens", () => {
    const source = readRepoFile("packages/form-ui/src/FieldForm.tsx");
    const body = styleBlock(source, "tabIssueStamp");
    expect(body).toMatch(/\bbackgroundColor:\s*colors\.refusal\b/);
    expect(body).toMatch(/\bcolor:\s*colors\.surface\b/);
    expect(body).not.toContain("colors.refusal700");
    expect(body).not.toContain("colors.paper50");
  });

  it("aligns all ten written-face styles to 800 or 400 with no 500 or 600", () => {
    for (const { path, block, expected } of WRITTEN_FACE_WEIGHTS) {
      const body = styleBlock(readRepoFile(path), block);
      expect(body).not.toMatch(/\bfontWeight:\s*(?:500|600)\b/);
      expect(body).toMatch(new RegExp(`\\bfontWeight:\\s*${expected}\\b`));
    }
  });

  it("keeps mono stamps and tabular counts at weight 600", () => {
    for (const { path, block } of MONO_WEIGHT_SITES) {
      const body = styleBlock(readRepoFile(path), block);
      expect(body).toMatch(/\bfontFamily:\s*fonts\.mono\b/);
      expect(body).toMatch(/\bfontWeight:\s*600\b/);
    }
  });
});
