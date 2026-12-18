import { studioCatalog, type CatalogKey } from "../../i18n/catalogs/studio.js";
import { resolveOverride } from "../../i18n/overrides.js";

export type { CatalogKey };

/** The language of every studio string: the catalog carries English only. */
export const STUDIO_LOCALE = "en" as const;

/** Fixed English catalog lookup — no locale state, so the override lookup passes `STUDIO_LOCALE`. */
export function t(key: CatalogKey): string {
  return resolveOverride("studio", STUDIO_LOCALE, key) ?? studioCatalog[STUDIO_LOCALE][key];
}
