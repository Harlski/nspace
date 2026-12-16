/**
 * Wilds strings in the player's language. Keys live under `wilds.*` in the
 * `@nspace/i18n` catalogs. The server sends English names in its defs and messages; these
 * helpers swap in the localized name by id (items, abilities, nodes, enemies, zones,
 * gates, waystones) and fall back to the English text when a key is missing.
 */
import { getSharedTranslator, t, type MessageValues } from "@nspace/i18n";
import type { WildsDefs } from "./types.js";

/** `wilds.<key>`, or `fallback` (default: the key) when no catalog has it. */
export function wt(key: string, values?: MessageValues, fallback?: string): string {
  const id = `wilds.${key}`;
  const s = t(id, values);
  return s === id ? (fallback ?? key) : s;
}

export function wildsLocale(): string {
  return getSharedTranslator().getLocale();
}

/** Calls `fn` whenever the player switches language. Returns the unsubscribe. */
export function onWildsLocaleChange(fn: () => void): () => void {
  return getSharedTranslator().subscribe(fn);
}

/** Copy of the server defs with names and descriptions localized (verbs stay as ids). */
export function localizeDefs(raw: WildsDefs): WildsDefs {
  const map = <T extends object>(rec: Record<string, T>, f: (id: string, v: T) => T) =>
    Object.fromEntries(Object.entries(rec).map(([id, v]) => [id, f(id, v)])) as Record<string, T>;
  return {
    ...raw,
    items: map(raw.items, (id, v) => ({ ...v, name: wt(`item.${id}`, undefined, v.name) })),
    nodes: map(raw.nodes, (id, v) => ({ ...v, name: wt(`node.${id}`, undefined, v.name) })),
    enemies: map(raw.enemies, (id, v) => ({ ...v, name: wt(`enemy.${id}`, undefined, v.name) })),
    abilities: map(raw.abilities, (id, v) => ({
      ...v,
      name: wt(`ability.${id}.name`, undefined, v.name),
      desc: wt(`ability.${id}.desc`, undefined, v.desc),
    })),
  };
}

/** Zone 1..6 by index; `fallback` is the server's English name. */
export function zoneName(index: number, fallback: string): string {
  return wt(`zone.${index}`, undefined, fallback);
}

/** Barrier gates (`gate:z1:b1:fwd`) and their way back (`gate:z1:b1:back`). */
export function gateName(id: string, fallback: string): string {
  const m = /^gate:z(\d+):b(\d+):(fwd|back)$/.exec(id);
  if (!m) return fallback;
  const base = wt(`gate.z${m[1]}b${m[2]}`, undefined, "");
  if (!base) return fallback;
  if (m[3] === "fwd") return base;
  return wt("gate.back", { gate: base, gateLower: base.toLocaleLowerCase(wildsLocale()) }, fallback);
}

/** Zone waystones (`waystone:z1`). */
export function waystoneName(id: string, fallback: string): string {
  const m = /^waystone:z(\d+)$/.exec(id);
  return m ? wt(`waystone.z${m[1]}`, undefined, fallback) : fallback;
}

/**
 * A server notice in the player's language. Params named after a table carry ids and
 * become localized names; `itemLower` is the item name in lower case (mid-sentence).
 */
export function noticeText(
  msg: { text: string; key?: string; params?: Record<string, string> },
  defs: WildsDefs | null
): string {
  if (!msg.key) return msg.text;
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries(msg.params ?? {})) {
    if (k === "node") values[k] = defs?.nodes[v]?.name ?? v;
    else if (k === "item") values[k] = defs?.items[v]?.name ?? v;
    else if (k === "itemLower") values[k] = (defs?.items[v]?.name ?? v).toLocaleLowerCase(wildsLocale());
    else if (k === "ability") values[k] = defs?.abilities[v]?.name ?? v;
    else if (k === "recipe") values[k] = defs?.recipes[v]?.name ?? v;
    else if (k === "gate") values[k] = gateName(v, v);
    else if (k === "waystone") values[k] = waystoneName(v, v);
    else values[k] = v;
  }
  return wt(`notice.${msg.key}`, values, msg.text);
}
