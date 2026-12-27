/**
 * The place where the player fell: a round piece of the zone with the enemy, the player and the
 * tiles of the attack on it. Cut out at the moment of the knockout, while the zone is still there.
 */
import type { EnemyKind, FinalBlow, NodeKind, WallStyle } from "../types.js";
import type { Tile } from "./layout.js";

export type Thing =
  | { kind: "wall"; style: WallStyle; x: number; z: number }
  | { kind: "node"; node: NodeKind; x: number; z: number };

/** Every position counts from the middle of the piece. */
export type FallSpot = {
  radius: number;
  tiles: Array<Tile & { color: number }>;
  things: Thing[];
  victim: Tile;
  foe: (Tile & { kind: EnemyKind; id: string }) | null;
  /** The attack, stage by stage. */
  strikes: Array<{ tiles: Tile[]; windupMs: number }>;
};

const SMALLEST = 2.7;
/** Larger attacks run over the edge: the enemy should stay large enough to see. */
const LARGEST = 3.7;

export type SpotSource = {
  at: Tile;
  blow: FinalBlow | null;
  /** Colour of a floor tile; null where the zone has none. */
  colorAt(x: number, z: number): number | null;
  things: readonly Thing[];
};

/** `thing` stands between the camera and `who`. */
function hides(thing: Tile, who: Tile): boolean {
  const nearer = thing.x + thing.z - who.x - who.z;
  const beside = Math.abs(thing.x - thing.z - (who.x - who.z)) / Math.SQRT2;
  return nearer > 0 && nearer <= 4 && beside < 1.1;
}

export function takeSpot({ at, blow, colorAt, things }: SpotSource): FallSpot {
  const foeAt = blow ?? at;
  const mid = { x: Math.round((at.x + foeAt.x) / 2), z: Math.round((at.z + foeAt.z) / 2) };
  const strikes = blow?.strikes ?? [];
  const far = [at, foeAt, ...strikes.flatMap((s) => s.tiles.map(([x, z]) => ({ x, z })))].map((t) => Math.hypot(t.x - mid.x, t.z - mid.z));
  const radius = Math.min(LARGEST, Math.max(SMALLEST, ...far));

  const tiles: FallSpot["tiles"] = [];
  const ground = new Set<string>();
  const reach = Math.ceil(radius);
  for (let x = -reach; x <= reach; x++) {
    for (let z = -reach; z <= reach; z++) {
      if (Math.hypot(x, z) > radius + 0.2) continue;
      const color = colorAt(mid.x + x, mid.z + z);
      if (color === null) continue;
      tiles.push({ x, z, color });
      ground.add(`${x},${z}`);
    }
  }
  const rel = (t: Tile): Tile => ({ x: t.x - mid.x, z: t.z - mid.z });
  const onGround = (t: Tile): boolean => ground.has(`${t.x},${t.z}`);
  const victim = rel(at);
  const foe = blow ? { ...rel(blow), kind: blow.kind, id: blow.enemyId } : null;
  const same = (a: Tile, b: Tile): boolean => a.x === b.x && a.z === b.z;
  return {
    radius,
    tiles,
    things: things
      .map((t) => ({ ...t, ...rel(t) }))
      .filter((t) => onGround(t) && ![victim, ...(foe ? [foe] : [])].some((who) => same(t, who) || hides(t, who))),
    victim,
    foe,
    strikes: strikes.map((s) => ({ windupMs: s.windupMs, tiles: s.tiles.map(([x, z]) => rel({ x, z })).filter(onGround) })),
  };
}
