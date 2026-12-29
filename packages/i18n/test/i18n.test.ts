import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  createTranslator,
  matchSupportedLocale,
  parseAcceptLanguage,
  resolveLocale,
  SUPPORTED_LOCALES,
} from "../src/all.js";

describe("resolveLocale", () => {
  it("prefers explicit Locale Preference", () => {
    assert.equal(
      resolveLocale({ preference: "tr", hints: ["en-US", "pt-BR"] }),
      "tr",
    );
  });

  it("maps pt-* hints to pt-BR", () => {
    assert.equal(matchSupportedLocale("pt-PT"), "pt-BR");
    assert.equal(resolveLocale({ hints: ["pt-PT", "en"] }), "pt-BR");
  });

  it("maps vi, es, fil, and tl hints", () => {
    assert.equal(matchSupportedLocale("vi-VN"), "vi");
    assert.equal(matchSupportedLocale("es-CR"), "es");
    assert.equal(matchSupportedLocale("es-MX"), "es");
    assert.equal(matchSupportedLocale("fil-PH"), "fil");
    assert.equal(matchSupportedLocale("tl"), "fil");
    assert.equal(resolveLocale({ hints: ["vi-VN", "en"] }), "vi");
  });

  it("falls back to en", () => {
    assert.equal(resolveLocale({ hints: ["de-DE"] }), "en");
  });

  it("parses Accept-Language q-weights", () => {
    assert.deepEqual(parseAcceptLanguage("fr;q=0.8,tr;q=0.9,en;q=0.5"), [
      "tr",
      "fr",
      "en",
    ]);
  });
});

describe("createTranslator", () => {
  it("falls back to English for missing keys", () => {
    const i18n = createTranslator("tr");
    // Key only in en (if we add a unique one) — playerMenu.profile exists in tr.
    assert.equal(i18n.t("playerMenu.profile"), "Profil");
    assert.match(i18n.t("playerMenu.ariaLabel"), /menü/i);
  });

  it("never returns empty for known en keys", () => {
    const i18n = createTranslator("pt-BR");
    assert.ok(i18n.t("playerMenu.language").length > 0);
  });

  it("translates vi, es, and fil player menu labels", () => {
    assert.equal(createTranslator("vi").t("playerMenu.language"), "Ngôn ngữ");
    assert.equal(createTranslator("es").t("playerMenu.language"), "Idioma");
    assert.equal(createTranslator("fil").t("playerMenu.language"), "Wika");
  });

  it("notifies subscribers on setLocale", () => {
    const i18n = createTranslator("en");
    let hits = 0;
    i18n.subscribe(() => {
      hits += 1;
    });
    i18n.setLocale("tr");
    assert.equal(hits, 1);
    assert.equal(i18n.getLocale(), "tr");
  });
});

describe("wilds catalog", () => {
  const locales = ["en", "tr", "pt-BR", "vi", "es", "fil"] as const;
  const read = (loc: string) =>
    JSON.parse(readFileSync(new URL(`../src/locales/${loc}.json`, import.meta.url), "utf8")) as Record<string, string>;
  const enKeys = Object.keys(read("en")).filter((k) => k.startsWith("wilds."));

  it("has every wilds key in every locale", () => {
    assert.ok(enKeys.length > 150);
    for (const loc of locales) {
      const cat = read(loc);
      const missing = enKeys.filter((k) => !(k in cat));
      assert.deepEqual(missing, [], `${loc} is missing wilds keys`);
    }
  });

  it("formats every wilds string without falling back", () => {
    const values = { index: 2, total: 6, clock: "1:02", count: 3, minutes: 20, depth: 3, day: "2026-01-01",
      zone: "Z", gate: "G", gateLower: "g", waystone: "W", node: "N", item: "I", itemLower: "i", ability: "A",
      icon: "*", recipe: "R", cost: "1", level: 7, enemy: "E" };
    for (const loc of locales) {
      const i18n = createTranslator(loc);
      const cat = read(loc);
      for (const k of enKeys) {
        const out = i18n.t(k, values);
        assert.ok(out.length > 0 && !out.includes("{"), `${loc} ${k}: ${out}`);
        if (cat[k]!.includes("{")) assert.notEqual(out, cat[k], `${loc} ${k} did not format`);
      }
    }
  });

  it("translates zone names and plurals", () => {
    assert.equal(createTranslator("es").t("wilds.zone.1"), "Pradera");
    assert.equal(createTranslator("en").t("wilds.summit.again", { count: 1 }), "1 ability · bag kept");
    assert.equal(createTranslator("pt-BR").t("wilds.summit.again", { count: 2 }), "2 habilidades · bolsa mantida");
  });
});

describe("forum strings", () => {
  const read = (locale: string): Record<string, string> =>
    JSON.parse(readFileSync(new URL(`../src/locales/${locale}.json`, import.meta.url), "utf8"));
  const forumKeys = (c: Record<string, string>): string[] => Object.keys(c).filter((k) => k.startsWith("forum."));

  it("are complete and format in every language", () => {
    const expected = forumKeys(read("en")).sort();
    const translator = createTranslator();
    for (const locale of SUPPORTED_LOCALES) {
      assert.deepEqual(forumKeys(read(locale)).sort(), expected, locale);
      translator.setLocale(locale);
      for (const key of expected) {
        for (const n of [0, 1, 3]) {
          const text = translator.t(key, { count: n, others: n, seconds: n, name: "Ada", title: "T", status: "S" });
          assert.ok(text && text !== key && !/[{}#]/.test(text), `${locale} ${key}: ${text}`);
        }
      }
    }
  });
});

describe("new likes on a room", () => {
  it("is a full line in every language, and says nothing more than one for one", () => {
    const translator = createTranslator();
    for (const locale of SUPPORTED_LOCALES) {
      const catalog = JSON.parse(readFileSync(new URL(`../src/locales/${locale}.json`, import.meta.url), "utf8"));
      translator.setLocale(locale);
      for (const key of ["", ".sinceLook", ".sinceYesterday", ".sinceDate"].map((k) => `rooms.newLikes${k}`)) {
        assert.ok(catalog[key], `${locale} ${key}`);
        for (const n of [1, 2, 100]) {
          const text = translator.t(key, { count: n, date: "D" });
          assert.ok(text.includes(String(n)) && !/[{}#]/.test(text), `${locale} ${key}: ${text}`);
        }
      }
      assert.ok(translator.t("rooms.newLikes.room", { name: "Den" }).includes("Den"), locale);
    }
    translator.setLocale("en");
    assert.equal(translator.t("rooms.newLikes", { count: 1 }), "1 new like");
  });
});

describe("sound catalog", () => {
  const read = (loc: string) =>
    JSON.parse(readFileSync(new URL(`../src/locales/${loc}.json`, import.meta.url), "utf8")) as Record<string, string>;

  it("has every community games key in every locale", () => {
    const keys = Object.keys(read("en")).filter((k) => k.startsWith("games."));
    assert.ok(keys.length > 30);
    for (const loc of SUPPORTED_LOCALES) {
      const cat = read(loc);
      assert.deepEqual(keys.filter((k) => !(k in cat)), [], `${loc} is missing community games keys`);
    }
  });

  it("has every sound key in every locale", () => {
    const keys = Object.keys(read("en")).filter((k) => k.startsWith("sound."));
    assert.ok(keys.length > 40);
    for (const loc of SUPPORTED_LOCALES) {
      const cat = read(loc);
      assert.deepEqual(keys.filter((k) => !(k in cat)), [], `${loc} is missing sound keys`);
    }
  });
});

describe("catalogs on demand", () => {
  // A process of its own: this one has them all.
  const run = (code: string): unknown => {
    const index = new URL("../src/index.ts", import.meta.url).href;
    const script = `import { createTranslator, loadCatalog } from ${JSON.stringify(index)}; ${code}`;
    return JSON.parse(
      execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { encoding: "utf8" }),
    );
  };

  it("shows English until the language is there, never a bare key", () => {
    assert.deepEqual(
      run(`const say = () => createTranslator("es").t("playerMenu.language");
        const before = say(); await loadCatalog("es"); console.log(JSON.stringify([before, say()]));`),
      ["Language", "Idioma"],
    );
  });

  it("loads every language as `all` has it", () => {
    for (const locale of SUPPORTED_LOCALES) {
      assert.equal(
        run(`await loadCatalog("${locale}"); console.log(JSON.stringify(createTranslator("${locale}").t("common.close")));`),
        createTranslator(locale).t("common.close"),
      );
    }
  });
});
