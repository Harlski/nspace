/**
 * In the Wilds much is told to one player only. A Room Recording keeps the part others could have
 * seen from the outside, or that shows what the player was busy with: how they stand, what they go
 * for, what they got. What is in their bag, their menus and the pings stay out.
 */
import type { WildsOutMsg } from "../wilds/index.js";

/** Health that comes back bit by bit is written down in steps of this. */
const HP_STEP = 5;
/** A new round of chopping or fishing is told apart from the same one by when it began. */
const ROUND_MS = 250;

type Self = Extract<WildsOutMsg, { type: "wildsSelf" }>["self"];

/** How a player stands in the Wilds, without what is only theirs to know. */
export type WildsStand = Pick<Self, "hp" | "maxHp" | "engage" | "action"> & {
  level: number;
  /** An ability waits to be picked: their camp is lit up. */
  offer?: true;
};

export function standOf({ hp, maxHp, engage, action, run }: Self): WildsStand {
  return { hp, maxHp, engage, action, level: run.level, ...(run.offer ? { offer: true as const } : {}) };
}

export class WildsTold {
  private readonly last = new Map<string, { key: string; hp: number }>();

  /** The line to write for something told to `address`, or null. */
  take(address: string, msg: WildsOutMsg, nowMs: number): ({ type: string; address: string } & Record<string, unknown>) | null {
    switch (msg.type) {
      case "wildsSelf": {
        const self = standOf(msg.self);
        const began = self.action ? Math.round((nowMs - self.action.elapsedMs) / ROUND_MS) : 0;
        const key = JSON.stringify([self.engage, self.action?.verb, began, self.level, self.maxHp, self.offer]);
        const had = this.last.get(address);
        if (had?.key === key && Math.abs(had.hp - self.hp) < HP_STEP) return null;
        this.last.set(address, { key, hp: self.hp });
        return { type: "wildsSelf", address, self };
      }
      case "wildsGain":
        return { ...msg, address };
      case "wildsGates":
        return { type: "wildsGates", address, open: msg.gates.filter((g) => g.unlocked).map((g) => g.id) };
      case "wildsDeath":
        this.last.delete(address);
        return { type: "wildsDeath", address, x: msg.x, z: msg.z, blow: msg.blow };
    }
    return null;
  }
}
