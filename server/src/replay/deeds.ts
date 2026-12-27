/**
 * What players did besides walking, building and mining: a goal, a monster beaten, something
 * gathered, a cosmetic bought. The game already tells players about all of it, so this reads it
 * from those messages, and the Event Log knows what went on in every kind of room.
 *
 * Kinds must not start with `place_`, `move_`, `set_` and the like: Analytics 2.0 counts those as
 * building.
 */

import { ENEMIES, ITEMS } from "../wilds/defs.js";

export type Deed = { address: string; kind: string; payload: Record<string, unknown> };

type Msg = Record<string, unknown>;

const text = (v: unknown): string => String(v ?? "").slice(0, 80);

function tile(m: Msg): { x?: number; z?: number } {
  return typeof m.x === "number" && typeof m.z === "number" ? { x: Math.round(m.x), z: Math.round(m.z) } : {};
}

/** Only what was more than nothing, by its English name. */
function some(items: unknown): Record<string, number> {
  const got = Object.entries((items ?? {}) as Record<string, number>).filter(([, n]) => n > 0);
  return Object.fromEntries(got.map(([id, n]) => [ITEMS[id as keyof typeof ITEMS]?.name ?? id, n]));
}

/** `slime` is the Green Slime to players. */
const enemyName = (kind: unknown): string => ENEMIES[kind as keyof typeof ENEMIES]?.name ?? text(kind);

export function wildsKill(address: string, { enemy, shared }: { enemy: string; shared?: boolean }): Deed {
  return { address, kind: "wilds_kill", payload: { enemy: enemyName(enemy), ...(shared ? { shared: true } : {}) } };
}

/** From a message to one player: what `to` did. */
export function deedOf(msg: { type: string }, to: string): Deed | null {
  const m = msg as Msg;
  const did = (kind: string, payload: Record<string, unknown>): Deed => ({ address: to, kind, payload });
  switch (m.type) {
    case "achievementUnlocked":
      return did("achievement", { id: text(m.achievementId), title: text(m.title) });
    case "cosmeticUnlockGranted":
      return did("cosmetic_unlocked", { name: text(m.displayName) });
    case "membershipChanged":
      return m.paid === true ? did("membership_paid", { level: text(m.level) }) : null;
    case "wildsGain": {
      const items = some(m.items);
      return Object.keys(items).length > 0 ? did("wilds_gain", { items, ...tile(m) }) : null;
    }
    case "wildsDeath": {
      const by = (m.blow as { kind?: unknown } | null)?.kind;
      return did("wilds_knockout", { ...(by ? { by: enemyName(by) } : {}), ...tile(m) });
    }
    case "wildsCleared":
      return did("wilds_cleared", { first: m.first === true });
    case "wildsRanked": {
      const r = m.result as Msg;
      return did("wilds_ranked", { depth: r.depth, end: text(r.end), timeMs: r.timeMs });
    }
  }
  return null;
}

/** From a message to a whole room: who did it. */
export function roomDeedsOf(msg: { type: string }): Deed[] {
  const m = msg as Msg;
  switch (m.type) {
    case "goalScored":
      return typeof m.scorerAddress === "string" ? [{ address: m.scorerAddress, kind: "goal", payload: { goalId: text(m.goalId) } }] : [];
    case "matchEnded": {
      const o = m.outcome as { winner?: unknown; reason?: unknown } | null;
      return (["a", "b"] as const).map((side) => ({
        address: String(m[`${side}Address`]),
        kind: "match_over",
        payload: {
          result: !o?.winner ? "draw" : o.winner === side ? "won" : "lost",
          scored: side === "a" ? m.scoreA : m.scoreB,
          against: side === "a" ? m.scoreB : m.scoreA,
          ...(o?.reason ? { why: text(o.reason) } : {}),
        },
      }));
    }
    case "cosmeticDeployed":
      return [{ address: String(m.by), kind: "item_used", payload: { item: text(m.presetId), ...tile(m) } }];
    case "wildsFx":
      return m.fx === "levelUp" && typeof m.address === "string" ? [{ address: m.address, kind: "wilds_level", payload: { level: m.level, ...tile(m) } }] : [];
  }
  return [];
}
