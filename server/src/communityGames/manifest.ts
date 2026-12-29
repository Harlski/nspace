/** Reads and checks `addons/<id>/addon.json`. See docs/addons/making-a-game.md. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GAME_KINDS } from "./kinds/index.js";
import { fieldProblems, isPlaceKind, oneOf, whole, type GameKind } from "./kinds/types.js";

export const API_VERSION = "1";
/** Folders in `addons/` that hold parts of the platform. */
const PLATFORM_FOLDERS = new Set(["sdk", "template"]);

export type AddonManifest = {
  id: string;
  version: string;
  icon: string;
  frontend: string;
  kind: string;
  calls: string[];
  rules: Record<string, unknown>;
  strings: Record<string, Record<string, string>>;
  banner?: Banner;
};

/**
 * What moves on the banner of a game with a world of its own: `banner.webp` holds 16 pictures of 384 by 288
 * pixels, four in a row. `floor`: how far down the picture people stand, from 0 to 1.
 */
export type Banner = { fps: number; floor?: number };

export type Addon = AddonManifest & { game: GameKind };

/** `addons/` of the repository, from `server/src` and `server/dist` alike. */
export const ADDONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../addons");

const text = (max: number, pattern?: RegExp) => (v: unknown): string | null =>
  typeof v === "string" && v.length > 0 && v.length <= max && (!pattern || pattern.test(v)) ? null : "is not valid";

function stringsProblem(v: unknown): string | null {
  if (!v || typeof v !== "object") return "must be an object of languages";
  const all = v as Record<string, Record<string, unknown>>;
  if (!all.en?.title) return "needs en.title";
  const known = Object.keys(all.en);
  for (const [lang, table] of Object.entries(all)) {
    if (!/^[a-z]{2,3}(-[A-Z]{2})?$/.test(lang) || !table || typeof table !== "object") return `has a bad language "${lang}"`;
    for (const [key, value] of Object.entries(table)) {
      if (!known.includes(key)) return `.${lang}.${key} is not in en`;
      if (typeof value !== "string" || value.length === 0 || value.length > 200) return `.${lang}.${key} must be 1 to 200 characters`;
      if (key === "title" && value.length > 24) return `.${lang}.title must be at most 24 characters`;
    }
  }
  return null;
}

export function manifestProblems(value: unknown, folder: string): string[] {
  const out = fieldProblems("addon.json", value, {
    id: (v) => (v === folder && /^[a-z][a-z0-9-]{2,31}$/.test(folder) ? null : "must equal the folder name: 3 to 32 lowercase letters, digits or hyphens"),
    version: text(20, /^\d+\.\d+\.\d+$/),
    apiVersion: oneOf(API_VERSION),
    icon: (v) => (typeof v === "string" && [...new Intl.Segmenter().segment(v)].length === 1 && /\p{Extended_Pictographic}/u.test(v) ? null : "must be one emoji"),
    frontend: text(100, /^frontend\/[\w-]+\.html$/),
    kind: oneOf(...Object.keys(GAME_KINDS)),
    capabilities: () => null,
    calls: () => null,
    rules: (v) => (v && typeof v === "object" ? null : "must be an object"),
    storage: oneOf("none"),
    budgets: (v) =>
      fieldProblems("", v, { callsPerSecond: whole(1, 12), bundleKB: whole(1, 200), memoryMB: whole(1, 50) })[0]?.trim() ?? null,
    strings: stringsProblem,
    dependencies: (v) => (v && typeof v === "object" && !Array.isArray(v) ? null : "must be an object"),
  }, {
    banner: (v) =>
      fieldProblems("", v, { fps: whole(1, 15) }, { floor: (f) => (typeof f === "number" && f >= 0.4 && f <= 1 ? null : "must be a number from 0.4 to 1") })[0]?.trim() ?? null,
  });
  if (out.length > 0) return out;
  const m = value as Record<string, unknown>;
  const kind = GAME_KINDS[m.kind as string]!;
  const same = (a: unknown, b: readonly string[]) => Array.isArray(a) && [...a].sort().join() === [...b].sort().join();
  if (!same(m.capabilities, ["session", kind.capability])) out.push(`addon.json.capabilities must be ["session", "${kind.capability}"] for this kind`);
  if (!same(m.calls, kind.calls)) out.push(`addon.json.calls must be ${JSON.stringify(kind.calls)} for this kind`);
  const { lobby, ...rules } = m.rules as Record<string, unknown>;
  const place = isPlaceKind(kind) ? kind.place : null;
  const mode = (name: string) => (v: unknown) => (v === "hosted" ? '"hosted" is not available yet' : oneOf(name)(v));
  out.push(
    ...(place
      ? fieldProblems("rules.lobby", lobby, { mode: mode(place.rooms ? "rooms" : "open"), most: whole(2, place.most) })
      : fieldProblems("rules.lobby", lobby, { mode: mode("1v1") }))
  );
  const { callsPerSecond } = m.budgets as { callsPerSecond: number };
  if (!place && callsPerSecond > 5) out.push("addon.json.budgets.callsPerSecond must be a whole number from 1 to 5 for this kind");
  for (const k of Object.keys(rules)) if (!kind.parts.includes(k)) out.push(`rules.${k} is not a known setting`);
  out.push(...kind.problems(rules));
  if (m.banner && !place) out.push("addon.json.banner is only for games with a world of their own");
  if (!m.banner && place) out.push("addon.json.banner is missing: players jump into a game with a world of its own through its banner");
  return out;
}

/** All addons that are fine. A broken one is reported and left out; it never stops the server. */
export function loadAddons(dir = ADDONS_DIR, report: (line: string) => void = console.error): Map<string, Addon> {
  const out = new Map<string, Addon>();
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || PLATFORM_FOLDERS.has(e.name)) continue;
    let problems: string[];
    try {
      const m = JSON.parse(fs.readFileSync(path.join(dir, e.name, "addon.json"), "utf8")) as AddonManifest;
      problems = manifestProblems(m, e.name);
      if (problems.length === 0) out.set(m.id, { ...m, game: GAME_KINDS[m.kind]! });
    } catch (err) {
      problems = [err instanceof Error ? err.message : String(err)];
    }
    for (const p of problems) report(`[games] ${e.name} is off: ${p}`);
  }
  return out;
}
