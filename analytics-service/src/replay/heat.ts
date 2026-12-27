/** Per-room tile counts: where players walk, wait, click and get stuck. */
import type { Stand, Walk } from "./motion.js";

export const HEAT_METRICS = ["walk", "dwell", "click", "blocked", "mine", "mine_miss", "build"] as const;
export type HeatMetric = (typeof HEAT_METRICS)[number];

/** One stop counts for at most this long, so a player who left the tab open is not the hottest tile. */
export const DWELL_CAP_MS = 60_000;

/** Tiles as `[x, z, amount, players, …]`. `players` is distinct players per day-file, summed over days. */
export type HeatCells = Int32Array;

export type RoomHeat = {
  walks: number;
  /** Walks from older logs: only their ends are counted. */
  guessedWalks: number;
  cells: Partial<Record<HeatMetric, HeatCells>>;
};

type Cell = { n: number; players: Set<string> };

const COORD_OFFSET = 32_768;

function tileKey(x: number, z: number): number {
  return (x + COORD_OFFSET) * 65_536 + (z + COORD_OFFSET);
}

class RoomAcc {
  walks = 0;
  guessedWalks = 0;
  readonly metrics = new Map<HeatMetric, Map<number, Cell>>();

  add(metric: HeatMetric, xf: number, zf: number, amount: number, player: string): void {
    const x = Math.round(xf);
    const z = Math.round(zf);
    if (Math.abs(x) >= COORD_OFFSET || Math.abs(z) >= COORD_OFFSET) return;
    let cells = this.metrics.get(metric);
    if (!cells) this.metrics.set(metric, (cells = new Map()));
    const key = tileKey(x, z);
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = { n: 0, players: new Set() }));
    cell.n += amount;
    cell.players.add(player);
  }

  compact(): RoomHeat {
    const out: RoomHeat = { walks: this.walks, guessedWalks: this.guessedWalks, cells: {} };
    for (const [metric, cells] of this.metrics) {
      const arr = new Int32Array(cells.size * 4);
      let i = 0;
      for (const [key, cell] of cells) {
        // Time is kept in milliseconds while adding up and stored in seconds.
        const n = metric === "dwell" ? Math.round(cell.n / 1000) : cell.n;
        if (n < 1) continue;
        arr[i++] = Math.floor(key / 65_536) - COORD_OFFSET;
        arr[i++] = (key % 65_536) - COORD_OFFSET;
        arr[i++] = n;
        arr[i++] = cell.players.size;
      }
      if (i > 0) out.cells[metric] = i === arr.length ? arr : arr.slice(0, i);
    }
    return out;
  }
}

/** Every tile entered along a path, not counting the one it starts on. */
export function tilesEntered(pts: readonly number[], visit: (x: number, z: number) => void): void {
  let atX = Math.round(pts[0]!);
  let atZ = Math.round(pts[1]!);
  for (let i = 3; i + 2 < pts.length; i += 3) {
    const ax = pts[i - 3]!;
    const az = pts[i - 2]!;
    const dx = pts[i]! - ax;
    const dz = pts[i + 1]! - az;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) * 4));
    for (let s = 1; s <= steps; s++) {
      const x = Math.round(ax + (dx * s) / steps);
      const z = Math.round(az + (dz * s) / steps);
      if (x === atX && z === atZ) continue;
      atX = x;
      atZ = z;
      visit(x, z);
    }
  }
}

export class HeatMap {
  private readonly rooms = new Map<string, RoomAcc>();

  private room(roomId: string): RoomAcc {
    let r = this.rooms.get(roomId);
    if (!r) this.rooms.set(roomId, (r = new RoomAcc()));
    return r;
  }

  walk(w: Walk, player: string): void {
    const room = this.room(w.roomId);
    room.walks += 1;
    if (w.source === "guess") {
      room.guessedWalks += 1;
      room.add("walk", w.pts[w.pts.length - 3]!, w.pts[w.pts.length - 2]!, 1, player);
      return;
    }
    tilesEntered(w.pts, (x, z) => room.add("walk", x, z, 1, player));
  }

  stand(s: Stand, player: string): void {
    this.room(s.roomId).add("dwell", s.x, s.z, Math.min(DWELL_CAP_MS, s.t1 - s.t0), player);
  }

  point(roomId: string, metric: HeatMetric, x: number, z: number, player: string, amount = 1): void {
    this.room(roomId).add(metric, x, z, amount, player);
  }

  roomIds(): string[] {
    return [...this.rooms.keys()];
  }

  roomHeat(roomId: string): RoomHeat | null {
    return this.rooms.get(roomId)?.compact() ?? null;
  }

  compactAll(): Map<string, RoomHeat> {
    return new Map([...this.rooms].map(([id, r]) => [id, r.compact()]));
  }
}

/** Adds up the same room over several days. */
export function mergeRoomHeat(days: readonly RoomHeat[]): RoomHeat {
  const out: RoomHeat = { walks: 0, guessedWalks: 0, cells: {} };
  const sums = new Map<HeatMetric, Map<number, [number, number]>>();
  for (const day of days) {
    out.walks += day.walks;
    out.guessedWalks += day.guessedWalks;
    for (const metric of HEAT_METRICS) {
      const cells = day.cells[metric];
      if (!cells) continue;
      let sum = sums.get(metric);
      if (!sum) sums.set(metric, (sum = new Map()));
      for (let i = 0; i < cells.length; i += 4) {
        const key = tileKey(cells[i]!, cells[i + 1]!);
        const at = sum.get(key);
        if (at) {
          at[0] += cells[i + 2]!;
          at[1] += cells[i + 3]!;
        } else sum.set(key, [cells[i + 2]!, cells[i + 3]!]);
      }
    }
  }
  for (const [metric, sum] of sums) {
    const arr = new Int32Array(sum.size * 4);
    let i = 0;
    for (const [key, [n, players]] of sum) {
      arr[i++] = Math.floor(key / 65_536) - COORD_OFFSET;
      arr[i++] = (key % 65_536) - COORD_OFFSET;
      arr[i++] = n;
      arr[i++] = players;
    }
    out.cells[metric] = arr;
  }
  return out;
}
