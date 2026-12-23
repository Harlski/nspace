import type { EnemyKind, ItemId } from "./defs.js";

/**
 * Things a player did in the Wilds that something outside may want to keep count of
 * (achievements). Reported by the engines through {@link WildsWorldOptions.progress}.
 */
export type WildsProgressEvent =
  /** Arrived in a zone. Repeats on every visit, with the earlier zones of the run. */
  | { type: "zone"; index: number }
  /** Reached the summit. Also repeats on every visit once cleared. */
  | { type: "summit" }
  /** Level of the current run. `last`: no level comes after it. Repeats on arrival. */
  | { type: "level"; level: number; last: boolean }
  /** An ability that takes several picks got its last one. Repeats on arrival. */
  | { type: "abilityMaxed" }
  /** Second Wind took a knockout blow. Repeats on arrival for the rest of the run. */
  | { type: "secondWind" }
  /** Paid for a barrier. */
  | { type: "barrier" }
  /** Helped to defeat a monster; everyone who hurt it and is still in the zone gets one. */
  | {
      type: "kill";
      enemy: EnemyKind;
      /** This player landed the last blow while the monster was winding up an attack. */
      interrupted: boolean;
      /** Another player helped. */
      shared: boolean;
      /** Beaten alone, and it never landed a hit on this player during the fight. */
      untouched: boolean;
    }
  /** Two or more monsters fell to one swing. */
  | { type: "multiKill" }
  /** Materials taken from trees, rocks, fishing spots and so on (not monster drops). */
  | { type: "gather"; count: number }
  | { type: "cook" }
  /** Kinds of item that went into (or already are in) the bag. */
  | { type: "items"; ids: ItemId[] }
  | { type: "closeCall" }
  | { type: "knockout" }
  | { type: "bagRecovered" }
  /** A ranked run was recorded. Recent ones repeat on the first visit after a server start. */
  | { type: "ranked"; day: string; cleared: boolean }
  /** Ended a day in the ranked top {@link PODIUM_SIZE} with enough players on the board. */
  | { type: "podium"; day: string };

/** Eating at this much HP or less is a close call. */
export const CLOSE_CALL_HP = 20;
export const PODIUM_SIZE = 3;
export const PODIUM_MIN_ENTRANTS = 5;
/** The big monsters: only these count for beating one without being hit. */
export const ELITE_ENEMIES: ReadonlySet<EnemyKind> = new Set(["golem", "brute", "yeti", "titan"]);
