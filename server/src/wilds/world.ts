/**
 * The Wilds as a whole: one engine per zone room plus the player profiles they share (bag, HP,
 * run). Also owns the run rules that span zones: who may enter which zone, and run resets.
 */
import { PLAYER_COMBAT, inventoryCount } from "./defs.js";
import { WildsEngine, type WildsHost, type WildsWorldLink, type WildsZoneSnapshot } from "./engine.js";
import { ZONES, zoneByRoomId, type ZoneDef } from "./layout.js";
import { freshProfile, freshRun, maxHpOf, sanitizeProfile, type WildsProfile } from "./run.js";

export type WildsSnapshot = {
  version: 2;
  profiles: Record<string, WildsProfile>;
  zones: Record<string, WildsZoneSnapshot>;
};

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

  constructor(
    hostFor: (zone: ZoneDef) => WildsHost,
    snapshot: WildsSnapshot | null,
    nimScale = 0
  ) {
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

  profile(address: string): WildsProfile {
    let p = this.profiles.get(address);
    if (!p) {
      p = freshProfile();
      this.profiles.set(address, p);
    }
    return p;
  }

  endRun(address: string): void {
    const p = this.profiles.get(address);
    if (!p) return;
    p.run = freshRun();
    p.hp = Math.min(p.hp, PLAYER_COMBAT.maxHp);
  }

  /**
   * Zone 1 is open to everyone. Later zones only through their waystone (which records the
   * furthest zone of the current run), so the room menu or a stale link cannot skip ahead.
   */
  /** A run is in progress (entered the Wilds and hasn't left / been knocked out since). */
  hasActiveRun(address: string): boolean {
    return (this.profiles.get(address)?.run.reached ?? 0) > 0;
  }

  canEnter(address: string, roomId: string): boolean {
    const zone = zoneByRoomId(roomId);
    if (!zone) return false;
    if (zone.index === 1) return true;
    return (this.profiles.get(address)?.run.reached ?? 0) >= zone.index;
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
        inventoryCount(p.inv) === 0 && p.hp >= maxHpOf(p) && p.run.reached === 0;
      if (idle) continue;
      profiles[addr] = {
        inv: { ...p.inv },
        hp: Math.round(p.hp),
        run: JSON.parse(JSON.stringify(p.run)),
      };
    }
    const zones: WildsSnapshot["zones"] = {};
    for (const [roomId, e] of this.engines) zones[roomId] = e.snapshot();
    return { version: 2, profiles, zones };
  }
}
