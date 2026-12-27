import { createIntl, createIntlCache, type IntlShape } from "@formatjs/intl";
import { getCatalog, type Catalog } from "./catalogs.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "./types.js";

export type MessageValues = Record<
  string,
  string | number | boolean | Date | null | undefined
>;

const intlCache = createIntlCache();

function mergeMessages(locale: SupportedLocale): Catalog {
  const merged: Catalog = { ...getCatalog("en") };
  for (const [key, value] of Object.entries(getCatalog(locale) ?? {})) {
    if (typeof value === "string" && value.length > 0) {
      merged[key] = value;
    }
  }
  return merged;
}

function buildIntl(locale: SupportedLocale): IntlShape {
  return createIntl(
    {
      locale,
      defaultLocale: DEFAULT_LOCALE,
      messages: mergeMessages(locale),
      onError(err) {
        // Missing messages should already be filled from en; ignore FORMAT_ERROR noise in prod.
        if (err.code === "MISSING_TRANSLATION") return;
      },
    },
    intlCache,
  );
}

export type Translator = {
  t: (id: string, values?: MessageValues) => string;
  getLocale: () => SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  subscribe: (listener: () => void) => () => void;
  /** English source string for a key (for tests / admin). */
  en: (id: string) => string | undefined;
};

export function createTranslator(
  initialLocale: SupportedLocale = DEFAULT_LOCALE,
): Translator {
  let locale = initialLocale;
  let intl = buildIntl(locale);
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function t(id: string, values?: MessageValues): string {
    const defaultMessage = getCatalog("en")[id] ?? id;
    try {
      return intl.formatMessage({ id, defaultMessage }, values as Record<string, string | number | boolean | Date>);
    } catch {
      return defaultMessage;
    }
  }

  return {
    t,
    getLocale: () => locale,
    setLocale(next: SupportedLocale) {
      if (next === locale) return;
      locale = next;
      intl = buildIntl(locale);
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    en(id) {
      return getCatalog("en")[id];
    },
  };
}

/** Shared process-wide translator for simple call sites (client bootstraps once). */
let shared: Translator | null = null;

export function getSharedTranslator(): Translator {
  if (!shared) shared = createTranslator(DEFAULT_LOCALE);
  return shared;
}

export function setSharedTranslator(translator: Translator): void {
  shared = translator;
}

export function t(id: string, values?: MessageValues): string {
  return getSharedTranslator().t(id, values);
}
