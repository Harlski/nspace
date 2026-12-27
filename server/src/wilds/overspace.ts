/**
 * The Overspace: where a knocked-out player comes to, above the zone they fell in. A round island
 * to walk around on for as long as they like. The way out is a portal, and it is a slow one: stand
 * under it, ask to leave, get stuck, and only then shoot up into the sky and come down at the start
 * of zone 1.
 *
 * This file holds the island and who is on it. Moving players between rooms is the host's job.
 */

/** Must not look like a zone id (`dev-wilds-<number>`): nothing of the Wilds HUD belongs here. */
export const OVERSPACE_ROOM_ID = "dev-wilds-overspace";

type Tile = { x: number; z: number };

/** Radius² of the island. Mirrored in `client/src/wilds/overspace/layout.ts`. */
const ISLAND_R2 = 25;
/** The rectangle inside the island; the tiles around it are laid as extra floor. */
export const OVERSPACE_BOUNDS = { minX: -3, maxX: 3, minZ: -4, maxZ: 4 };
/** Where the portal stands. */
export const OVERSPACE_PORTAL: Tile = { x: 4, z: 1 };
/** Players come to at the back, with the portal in view but a walk away. */
export const OVERSPACE_SPAWNS: readonly Tile[] = [
  { x: -2, z: -2 },
  { x: -1, z: -3 },
  { x: -3, z: -1 },
  { x: -3, z: -3 },
  { x: 0, z: -3 },
];
/** Tiles taken by scenery. */
export const OVERSPACE_SCENERY: readonly Tile[] = [
  { x: 0, z: -5 },
  { x: 4, z: -3 },
  { x: 1, z: 4 },
  { x: -4, z: 3 },
  { x: 0, z: 1 },
];

/** From "let me out" to being gone. The client plays the whole way out inside this time. */
export const OVERSPACE_LAUNCH_MS = 7000;
/** A player who lost the connection here may come back this long. */
const KEEP_PLACE_MS = 10 * 60 * 1000;

function onIsland(x: number, z: number): boolean {
  return x * x + z * z <= ISLAND_R2;
}

/** Floor around the base rectangle that makes the island round. */
export function overspaceExtraFloor(): Tile[] {
  const out: Tile[] = [];
  const b = OVERSPACE_BOUNDS;
  const r = Math.floor(Math.sqrt(ISLAND_R2));
  for (let x = -r; x <= r; x++) {
    for (let z = -r; z <= r; z++) {
      const inBase = x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
      if (onIsland(x, z) && !inBase) out.push({ x, z });
    }
  }
  return out;
}

export type OverspaceHost = {
  now(): number;
  /** Hold the player on the portal's tile and tell the room how long the launch takes. */
  beginLaunch(address: string, ms: number): void;
  /** The launch is over: on to the start of zone 1. */
  leave(address: string): void;
};

type Guest = {
  /** Set while they are being launched. */
  leavesAt: number | null;
  /** Set while their connection is gone. */
  awaySince: number | null;
};

export class Overspace {
  private readonly guests = new Map<string, Guest>();

  constructor(private readonly host: OverspaceHost) {}

  /** Knocked out: from now on they belong here. */
  admit(address: string): void {
    this.guests.set(address, { leavesAt: null, awaySince: null });
  }

  /** Only a knockout gets you in, and a lost connection gets you back in. */
  mayEnter(address: string): boolean {
    const g = this.guests.get(address);
    return !!g && (g.awaySince === null || this.host.now() - g.awaySince <= KEEP_PLACE_MS);
  }

  onConnect(address: string): void {
    const g = this.guests.get(address);
    if (g) g.awaySince = null;
  }

  /** The connection dropped. A launch under way is called off: they come back on their feet. */
  onDisconnect(address: string): void {
    const g = this.guests.get(address);
    if (!g) return;
    g.awaySince = this.host.now();
    g.leavesAt = null;
  }

  /** They went to another room, by the portal or any other way. */
  onLeave(address: string): void {
    this.guests.delete(address);
  }

  isLaunching(address: string): boolean {
    return this.guests.get(address)?.leavesAt != null;
  }

  /** Asked to leave from `at`. False when that is not under the portal, or they are on their way. */
  launch(address: string, at: Tile): boolean {
    const g = this.guests.get(address);
    if (!g || g.leavesAt !== null) return false;
    if (at.x !== OVERSPACE_PORTAL.x || at.z !== OVERSPACE_PORTAL.z) return false;
    g.leavesAt = this.host.now() + OVERSPACE_LAUNCH_MS;
    this.host.beginLaunch(address, OVERSPACE_LAUNCH_MS);
    return true;
  }

  tick(): void {
    const now = this.host.now();
    for (const [address, g] of [...this.guests]) {
      if (g.leavesAt !== null && now >= g.leavesAt) {
        this.guests.delete(address);
        this.host.leave(address);
      } else if (g.awaySince !== null && now - g.awaySince > KEEP_PLACE_MS) {
        this.guests.delete(address);
      }
    }
  }
}
