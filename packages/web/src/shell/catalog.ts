import { shellCatalog, type CatalogKey } from "../i18n/catalogs/shell.js";
import type { Translate } from "./passwordSentences.js";
import type { UiLocale } from "../i18n/locale.js";
import { makeCatalog } from "../i18n/makeCatalog.js";

export type { CatalogKey };

export const t = makeCatalog("shell", shellCatalog);

/** A shell sentence with its `{name}` placeholders filled in; an unfilled placeholder stays in the text. */
export function tFill(locale: UiLocale, key: CatalogKey, values: Record<string, string | number>): string {
  let text = t(locale, key);
  for (const [name, value] of Object.entries(values)) text = text.replaceAll(`{${name}}`, String(value));
  return text;
}

/** The shell catalog as the shared password-sentence builders read it. */
export const shellTranslate =
  (locale: UiLocale): Translate =>
  (key, vars) =>
    vars ? tFill(locale, key, vars) : t(locale, key);
