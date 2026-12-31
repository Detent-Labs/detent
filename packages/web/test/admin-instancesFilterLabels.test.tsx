import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { InstancesScreen } from "../src/areas/admin/screens/InstancesScreen.js";
import { BUILTIN_CATALOGS } from "../src/i18n/catalogs/index.js";
import type { UiLocale } from "../src/i18n/locale.js";

function renderInstances(locale: UiLocale): string {
  return renderToStaticMarkup(
    <InstancesScreen token="test-token" locale={locale} navigate={() => {}} onUnauthorized={() => {}} />,
  );
}

const FILTER_KEYS = [
  "instances.filterProcessId",
  "instances.filterStepId",
  "instances.filterStartedBy",
  "instances.filterClaimedBy",
] as const;

describe("InstancesScreen filter labels", () => {
  for (const locale of ["en", "de"] as const) {
    it(`wraps all four text filters in visible labels matching the ${locale} catalog without placeholders`, () => {
      const html = renderInstances(locale);
      const expectedLabels = FILTER_KEYS.map((key) => BUILTIN_CATALOGS.admin![locale]![key]);
      const labelMatches = [...html.matchAll(/<label\b[^>]*><span\b[^>]*>([^<]+)<\/span><input\b([^>]*)><\/label>/g)];

      expect(labelMatches).toHaveLength(4);
      expect(labelMatches.map((m) => m[1])).toEqual(expectedLabels);
      for (const match of labelMatches) {
        expect(match[2]).not.toContain("placeholder=");
      }
      expect(html).not.toContain("placeholder=");
    });
  }

  it("keeps the status select, kind select, and Refresh button in the controls bar", () => {
    const html = renderInstances("en");
    expect([...html.matchAll(/<select\b/g)]).toHaveLength(2);
    expect(html).toContain(">All statuses<");
    expect(html).toContain(">All kinds<");
    expect(html).toContain(">Refresh<");
  });
});
