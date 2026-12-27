import en from "./locales/en.json" with { type: "json" };
import type { SupportedLocale } from "./types.js";

export type Catalog = Record<string, string>;

/** English is always here, to fall back on. A page loads the one other language it shows. */
const catalogs: { en: Catalog } & Partial<Record<SupportedLocale, Catalog>> = { en };

export function getCatalog(locale: "en"): Catalog;
export function getCatalog(locale: SupportedLocale): Catalog | undefined;
export function getCatalog(locale: SupportedLocale): Catalog | undefined {
  return catalogs[locale];
}

export function addCatalog(locale: SupportedLocale, catalog: Catalog): void {
  catalogs[locale] = catalog;
}

/** Not the `.json` itself: the dev server cannot serve that to an `import()`. */
const LOADERS: Record<Exclude<SupportedLocale, "en">, () => Promise<{ default: Catalog }>> = {
  tr: () => import("./locales/tr.js"),
  "pt-BR": () => import("./locales/pt-BR.js"),
  vi: () => import("./locales/vi.js"),
  es: () => import("./locales/es.js"),
  fil: () => import("./locales/fil.js"),
};

/** Needed before a translator shows `locale`; until then its texts are English. */
export async function loadCatalog(locale: SupportedLocale): Promise<void> {
  if (locale === "en" || catalogs[locale]) return;
  addCatalog(locale, (await LOADERS[locale]()).default);
}
