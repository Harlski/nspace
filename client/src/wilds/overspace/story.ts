/** What there is to tell about a knockout, in the player's language. */
import { depthLabel, formatClock, ZONE_TINT } from "../hud.js";
import { itemIconNode } from "../itemIcons.js";
import { localizeDefs, wt, zoneName } from "../i18n.js";
import type { Inventory, RankedOutcomeWire, WildsDefs } from "../types.js";
import type { FallSpot } from "./spot.js";

export type Knockout = {
  /** Kind of the enemy that landed the last blow. */
  enemy: string | null;
  zoneIndex: number;
  /** Server name of the zone, for languages without their own. */
  zone: string;
  level: number;
  lost: Inventory;
  /** As the server sent them; names are put in the player's language here. */
  defs: WildsDefs | null;
  ranked: RankedOutcomeWire | null;
  spot: FallSpot | null;
};

export function el(tag: string, cls = "", text = ""): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** Where the sheet and the card go: with the game's bars, so that a dialog still opens over them. */
export function layer(): HTMLElement {
  return document.querySelector<HTMLElement>(".hud") ?? document.body;
}

export type Story = {
  /** "Taken down by …", or just that it happened. */
  headline: string;
  where: string;
  tint: string;
  /** What you lost and how the ranked run went. */
  details(): HTMLElement[];
};

export function hasLost(k: Knockout | null): boolean {
  return !!k && Object.values(k.lost).some((n) => (n ?? 0) > 0);
}

export function story(k: Knockout): Story {
  const defs = k.defs ? localizeDefs(k.defs) : null;
  const foe = k.enemy ? (defs?.enemies[k.enemy]?.name ?? null) : null;
  return {
    headline: foe ? wt("ko.by", { enemy: foe }) : wt("ko.title"),
    where: `${zoneName(k.zoneIndex, k.zone)} · ${wt("hud.level", { level: k.level })}`,
    tint: ZONE_TINT[k.zoneIndex]?.[0] ?? "",
    details() {
      const out: HTMLElement[] = [];
      if (hasLost(k)) {
        const row = el("div", "items");
        for (const [id, n] of Object.entries(k.lost)) {
          if ((n ?? 0) <= 0) continue;
          const chip = el("span");
          chip.append(defs?.items[id] ? itemIconNode(id, defs) : "?", String(n));
          chip.title = defs?.items[id]?.name ?? id;
          row.append(chip);
        }
        out.push(row, el("p", "stays", wt("ko.bagStays", { minutes: 20 })));
      }
      if (k.ranked) {
        const r = k.ranked;
        const best = r.personalBest ? ` · ✨ ${wt("ranked.personalBest")}` : "";
        const line = el("p");
        line.append(el("b", "", `#${r.rankToday}`), ` ${wt("ranked.today")} · ${depthLabel(r)} · ${formatClock(r.timeMs)}${best}`);
        out.push(line);
      }
      return out;
    },
  };
}
