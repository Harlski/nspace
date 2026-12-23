/**
 * The Wilds as a whole: one engine per zone room plus the player profiles they share (bag, HP,
 * run). Also owns the run rules that span zones: who may enter which zone, run resets, camp-
 * stone travel, the cleared (summit) state and today's ranked run.
 */
import { WILDS_GRAVE_FAST_TRAVEL } from "./config.js";
import { ABILITY_IDS, ITEM_IDS, MAX_LEVEL, PLAYER_COMBAT, addItems, inventoryCount } from "./defs.js";
import {
  WildsEngine,
  type RankedOutcomeWire,
  type WildsHost,
  type WildsOutMsg,
  type WildsWorldLink,
  type WildsZoneSnapshot,
} from "./engine.js";
import { ZONES, zoneByIndex, zoneByRoomId, type ZoneDef } from "./layout.js";
import { PODIUM_MIN_ENTRANTS, PODIUM_SIZE, type WildsProgressEvent } from "./progress.js";
import {
  RANKED_ABANDON_MS,
  RankedBoard,
  utcDay,
  type RankedBoardSnapshot,
  type RankedEnd,
} from "./ranked.js";
import { freshProfile, freshRun, isMaxedStack, maxHpOf, sanitizeProfile, type WildsProfile } from "./run.js";

export type WildsSnapshot = {
  version: 2;
  profiles: Record<string, WildsProfile>;
  zones: Record<string, WildsZoneSnapshot>;
  ranked?: RankedBoardSnapshot;
};

export type WildsWorldOptions = {
  /** Reaches a player wherever they are (a ranked result lands after they left the zone). */
  notify?: (address: string, msg: WildsOutMsg) => void;
  /** Defaults to WILDS_GRAVE_FAST_TRAVEL. */
  graveFastTravel?: boolean;
  /** Hears what players achieve. A throw here never reaches the game. */
  progress?: (address: string, ev: WildsProgressEvent) => void;
};

/** Why camp-stone travel is closed right now (null when open). */
export type TravelLock = "ranked" | "grave" | null;

/** v1 (single room): players{inv,hp} + graves + blocks of `dev-wilds`. */
type WildsSnapshotV1 = {
  version: 1;
  players?: Record<string, { inv: unknown; hp: unknown }>;
  graves?: WildsZoneSnapshot["graves"];
  blocks?: WildsZoneSnapshot["blocks"];
};

export function migrateWildsSnapshot(raw: unknown): WildsSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const v = (raw as { version?: unknown }).version;
  if (v === 2) return raw as WildsSnapshot;
  if (v !== 1) return null;
  const old = raw as WildsSnapshotV1;
  const profiles: WildsSnapshot["profiles"] = {};
  for (const [addr, row] of Object.entries(old.players ?? {})) {
    profiles[addr] = sanitizeProfile({ inv: row?.inv, hp: row?.hp });
  }
  return {
    version: 2,
    profiles,
    zones: { [ZONES[0]!.roomId]: { graves: old.graves ?? [], blocks: old.blocks ?? {} } },
  };
}

export class WildsWorld implements WildsWorldLink {
  private readonly profiles = new Map<string, WildsProfile>();
  private readonly engines = new Map<string, WildsEngine>();
  readonly board: RankedBoard;
  /** Camp-stone travel allowed while you own a grave (see WILDS_GRAVE_FAST_TRAVEL). */
  graveFastTravel: boolean;
  private readonly notify: (address: string, msg: WildsOutMsg) => void;
  private readonly onProgress: WildsWorldOptions["progress"];
  /** Players whose recent ranked runs were already reported since the server started. */
  private readonly rankedReported = new Set<string>();
  private lastSweepAt = 0;

  constructor(
    hostFor: (zone: ZoneDef) => WildsHost,
    snapshot: WildsSnapshot | null,
    nimScale = 0,
    opts: WildsWorldOptions = {}
  ) {
    this.board = new RankedBoard(snapshot?.ranked ?? null);
    this.graveFastTravel = opts.graveFastTravel ?? WILDS_GRAVE_FAST_TRAVEL;
    this.notify = opts.notify ?? (() => {});
    this.onProgress = opts.progress;
    for (const [addr, row] of Object.entries(snapshot?.profiles ?? {})) {
      this.profiles.set(addr, sanitizeProfile(row));
    }
    for (const zone of ZONES) {
      const zs = snapshot?.zones?.[zone.roomId] ?? null;
      this.engines.set(zone.roomId, new WildsEngine(hostFor(zone), zone, this, zs, nimScale));
    }
  }

  engine(roomId: string): WildsEngine | null {
    return this.engines.get(roomId) ?? null;
  }

  allEngines(): Iterable<WildsEngine> {
    return this.engines.values();
  }

  progress(address: string, ev: WildsProgressEvent): void {
    if (!this.onProgress) return;
    try {
      this.onProgress(address, ev);
    } catch (err) {
      console.error("[wilds] could not record progress", err);
    }
  }

  profile(address: string): WildsProfile {
    let p = this.profiles.get(address);
    if (!p) {
      p = freshProfile();
      this.profiles.set(address, p);
    }
    return p;
  }

  /**
   * Knockout or leaving the Wilds. A knockout always resets the run (back to level 1, no
   * abilities). Leaving resets it too, until you have cleared the summit: from then on your
   * levels and abilities stay with you as a lasting buff, and only a knockout takes them.
   * A ranked run in progress is recorded and the main run it set aside comes back (a ranked
   * knockout costs the ranked run only). Returns the ranked result, if there was one.
   */
  endRun(address: string, why: "knockout" | "left", now: number): RankedOutcomeWire | null {
    const p = this.profiles.get(address);
    if (!p) return null;
    const wasRanked = !!p.ranked;
    const outcome = this.finishRanked(address, p, why, now);
    const keep = wasRanked ? why === "knockout" || p.cleared : why === "left" && p.cleared;
    if (!keep) p.run = freshRun();
    p.hp = Math.min(p.hp, maxHpOf(p));
    return outcome;
  }

  /** A run is in progress (entered the Wilds and hasn't left / been knocked out since). */
  hasActiveRun(address: string): boolean {
    return (this.profiles.get(address)?.run.reached ?? 0) > 0;
  }

  /**
   * Zone 1 is open to everyone. Later zones only through their waystone (which records the
   * furthest zone of the current run) or, once you have cleared the summit, the camp stone -
   * so the room menu or a stale link cannot skip ahead.
   */
  canEnter(address: string, roomId: string): boolean {
    const zone = zoneByRoomId(roomId);
    if (!zone) return false;
    if (zone.index === 1) return true;
    const p = this.profiles.get(address);
    if (!p) return false;
    if (p.run.reached >= zone.index) return true;
    return this.freePassage(address);
  }

  /** Cleared the summit and not on a ranked run: barriers and attunements are free. */
  freePassage(address: string): boolean {
    const p = this.profiles.get(address);
    return !!p && p.cleared && !p.ranked;
  }

  // ------------------------------------------------------------------ camp-stone travel

  hasAnyGrave(address: string): boolean {
    for (const e of this.engines.values()) if (e.hasGrave(address)) return true;
    return false;
  }

  travelLock(address: string): TravelLock {
    const p = this.profiles.get(address);
    if (p?.ranked) return "ranked";
    if (!this.graveFastTravel && this.hasAnyGrave(address)) return "grave";
    return null;
  }

  /** Zones the camp stone can take you to from `fromZone` (empty while travel is locked). */
  travelZones(address: string, fromZone: number): number[] {
    if (this.travelLock(address)) return [];
    const p = this.profile(address);
    const top = p.cleared ? ZONES.length : Math.max(1, p.run.reached);
    const out: number[] = [];
    for (const z of ZONES) if (z.index <= top && z.index !== fromZone) out.push(z.index);
    return out;
  }

  // ------------------------------------------------------------------ summit

  /**
   * Reached the summit: the Wilds stay cleared for good and the run carries on (free play).
   * A ranked run in progress is recorded as cleared. Returns that result, if any.
   */
  clearSummit(address: string, now: number): RankedOutcomeWire | null {
    const p = this.profile(address);
    p.cleared = true;
    this.progress(address, { type: "summit" });
    return this.finishRanked(address, p, "cleared", now);
  }

  // ------------------------------------------------------------------ ranked runs

  rankedAvailable(address: string, now: number): boolean {
    const p = this.profiles.get(address);
    return !p || (!p.ranked && p.rankedDay !== utcDay(now));
  }

  /**
   * Start today's ranked run: a fresh run from zone 1 with an empty bag (the main bag is set
   * aside and comes back when the run ends). Returns a reason when it can't start.
   */
  startRanked(address: string, now: number): "rankedAlreadyOn" | "rankedTomorrow" | null {
    const p = this.profile(address);
    if (p.ranked) return "rankedAlreadyOn";
    const day = utcDay(now);
    if (p.rankedDay === day) return "rankedTomorrow";
    p.ranked = { day, startedAt: now, reachedAt: { "1": 0 }, stash: { ...p.inv }, runStash: p.run };
    p.rankedDay = day;
    p.inv = {};
    p.run = freshRun();
    p.run.reached = 1;
    p.hp = PLAYER_COMBAT.maxHp;
    return null;
  }

  /** Arrived in a zone: a ranked run records the first time it got there. */
  noteZoneReached(address: string, zoneIndex: number, now: number): void {
    this.reportStanding(address, zoneIndex);
    const r = this.profiles.get(address)?.ranked;
    if (!r) return;
    const key = String(zoneIndex);
    if (r.reachedAt[key] === undefined) r.reachedAt[key] = Math.max(0, now - r.startedAt);
  }

  /**
   * Reports where a player already stands on every arrival, so what they did before anyone kept
   * count (zones, summit, levels, items, recent ranked runs) is not lost.
   */
  private reportStanding(address: string, zoneIndex: number): void {
    if (!this.onProgress) return;
    const p = this.profiles.get(address);
    const top = p?.cleared ? ZONES.length : Math.max(zoneIndex, p?.run.reached ?? 0);
    for (const z of ZONES) if (z.index <= top) this.progress(address, { type: "zone", index: z.index });
    if (p?.cleared) this.progress(address, { type: "summit" });
    // During a ranked run the main run is set aside; what was reached there still counts.
    for (const run of [p?.run, p?.ranked?.runStash]) {
      if (!run) continue;
      if (run.level > 1) this.progress(address, { type: "level", level: run.level, last: run.level >= MAX_LEVEL });
      if (ABILITY_IDS.some((id) => isMaxedStack(run, id))) this.progress(address, { type: "abilityMaxed" });
      if (run.secondWindUsed) this.progress(address, { type: "secondWind" });
    }
    const ids = ITEM_IDS.filter((id) => (p?.inv[id] ?? 0) > 0 || (p?.ranked?.stash[id] ?? 0) > 0);
    if (ids.length > 0) this.progress(address, { type: "items", ids });
    if (this.rankedReported.has(address)) return;
    this.rankedReported.add(address);
    for (const r of this.board.resultsOf(address)) {
      this.progress(address, { type: "ranked", day: r.day, cleared: r.cleared });
    }
  }

  /**
   * Days whose ranked board can no longer change get their podium. The board remembers how far
   * this has come, so each day is settled once.
   */
  private settlePodiums(now: number): boolean {
    let open = utcDay(now - RANKED_ABANDON_MS);
    for (const p of this.profiles.values()) if (p.ranked && p.ranked.day < open) open = p.ranked.day;
    const done = this.board.settledBefore;
    if (done !== null && done >= open) return false;
    for (const day of this.board.days()) {
      if (day >= open || (done !== null && day < done)) continue;
      const rows = this.board.day(day, Number.MAX_SAFE_INTEGER);
      if (rows.length < PODIUM_MIN_ENTRANTS) continue;
      for (const r of rows.slice(0, PODIUM_SIZE)) this.progress(r.address, { type: "podium", day });
    }
    this.board.settledBefore = open;
    return true;
  }

  private finishRanked(
    address: string,
    p: WildsProfile,
    end: RankedEnd,
    now: number
  ): RankedOutcomeWire | null {
    const r = p.ranked;
    if (!r) return null;
    p.ranked = null;
    // The main run (levels, abilities) set aside for the ranked run comes back.
    p.run = r.runStash ?? freshRun();
    p.hp = Math.min(p.hp, maxHpOf(p));
    // What the run gathered joins the main bag again (after a knockout it lies in the grave).
    const bag = { ...r.stash };
    addItems(bag, p.inv);
    p.inv = bag;
    let depth = 1;
    for (const k of Object.keys(r.reachedAt)) depth = Math.max(depth, Number(k) || 1);
    const cleared = end === "cleared";
    const timeMs = cleared ? Math.max(0, now - r.startedAt) : (r.reachedAt[String(depth)] ?? 0);
    const result = { address, day: r.day, depth, cleared, timeMs, endedAt: now, end };
    const { rankToday, personalBest } = this.board.record(result);
    this.progress(address, { type: "ranked", day: r.day, cleared });
    const outcome: RankedOutcomeWire = {
      depth,
      zoneName: zoneByIndex(depth)?.name ?? `Zone ${depth}`,
      cleared,
      timeMs,
      end,
      rankToday,
      personalBest,
    };
    this.notify(address, { type: "wildsRanked", result: outcome });
    return outcome;
  }

  /**
   * Record ranked runs left open by players who never came back, and settle the podiums of
   * days that are over (checked every 30 s).
   * Returns true when anything changed.
   */
  sweepRanked(now: number): boolean {
    if (now - this.lastSweepAt < 30_000) return false;
    this.lastSweepAt = now;
    let changed = false;
    for (const [address, p] of this.profiles) {
      if (!p.ranked || now - p.ranked.startedAt < RANKED_ABANDON_MS) continue;
      if ([...this.engines.values()].some((e) => e.isPresent(address))) continue;
      this.finishRanked(address, p, "abandoned", now);
      if (!p.cleared) p.run = freshRun();
      changed = true;
    }
    return this.settlePodiums(now) || changed;
  }

  hasGraveInLaterZone(address: string, zoneIndex: number): boolean {
    for (const zone of ZONES) {
      if (zone.index <= zoneIndex) continue;
      if (this.engines.get(zone.roomId)?.hasGrave(address)) return true;
    }
    return false;
  }

  snapshot(): WildsSnapshot {
    const profiles: WildsSnapshot["profiles"] = {};
    for (const [addr, p] of this.profiles) {
      const idle =
        inventoryCount(p.inv) === 0 &&
        p.hp >= maxHpOf(p) &&
        p.run.reached === 0 &&
        !p.cleared &&
        !p.rankedDay &&
        !p.ranked;
      if (idle) continue;
      profiles[addr] = {
        inv: { ...p.inv },
        hp: Math.round(p.hp),
        run: JSON.parse(JSON.stringify(p.run)),
        cleared: p.cleared,
        rankedDay: p.rankedDay,
        ranked: p.ranked ? JSON.parse(JSON.stringify(p.ranked)) : null,
      };
    }
    const zones: WildsSnapshot["zones"] = {};
    for (const [roomId, e] of this.engines) zones[roomId] = e.snapshot();
    return { version: 2, profiles, zones, ranked: this.board.snapshot() };
  }
}
