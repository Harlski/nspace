/**
 * Land geometry rules (pure). Mirrored in `client/src/land/rules.ts` so a buyer sees the exact
 * tiles and price before asking; the server is the authority and `server/test/landRules.test.ts`
 * fails if the two drift.
 *
 * The map starts as void around a public plaza. A zone is any set of tiles. Everything within
 * LAND_GAP tiles of a zone or the plaza that nobody owns is public path. A buyer points a rectangle at the
 * map and gets whatever part of it is free, so gaps between zones can be bought too. What keeps
 * every zone reachable by a route two tiles wide:
 *
 *   1. No tile within LAND_GAP of somebody else's zone is for sale (corners included), so a
 *      zone's surrounding path is never taken by others, and new land never removes a path.
 *   2. New land must join the existing paths.
 *   3. A zone that grows moves its own path outwards. Only then can a zone close a loop round
 *      someone else, so growth is checked over the whole map and a way through is left unsold.
 *
 * Two zones of one owner start out like any others, with a path between them. Growing one of them
 * may buy that path, as long as the purchase reaches the other zone: then the two become one.
 */

export type LandRect = { minX: number; minZ: number; maxX: number; maxZ: number };
export type LandTile = { x: number; z: number };

/** Width of the public path around every zone, in tiles. */
export const LAND_GAP = 2;
/** Sides of one purchase. The upper one matches the largest player room, so any room fits. */
export const LAND_MIN_SIDE = 5;
export const LAND_MAX_SIDE = 30;
/** The whole map: 500 x 500 tiles. */
export const LAND_MIN = -250;
export const LAND_MAX = 249;
/** Public spawn area of the first Land map. In other rooms that sell land it is the room itself. Never sold. */
export const LAND_PLAZA: LandRect = { minX: -7, minZ: -7, maxX: 7, maxZ: 7 };

/** `only_way`: everything free there is somebody's only way in or out. */
export type LandProblem = "bad_size" | "no_land" | "not_connected" | "not_touching" | "only_way";
/** `joins`: other zones of the buyer that would become part of the one being extended. */
export type LandQuote = { tiles: LandTile[]; problem: LandProblem | null; joins: number[] };

export function rectFrom(minX: number, minZ: number, w: number, h: number): LandRect {
  return { minX, minZ, maxX: minX + w - 1, maxZ: minZ + h - 1 };
}

export function rectWidth(r: LandRect): number {
  return r.maxX - r.minX + 1;
}

export function rectDepth(r: LandRect): number {
  return r.maxZ - r.minZ + 1;
}

export function rectHas(r: LandRect, x: number, z: number): boolean {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}

export function rectTiles(rect: LandRect): LandTile[] {
  const out: LandTile[] = [];
  for (let z = rect.minZ; z <= rect.maxZ; z++) {
    for (let x = rect.minX; x <= rect.maxX; x++) out.push({ x, z });
  }
  return out;
}

export function partsTiles(parts: readonly LandRect[]): LandTile[] {
  return parts.flatMap(rectTiles);
}

export function boundsOf(parts: readonly LandRect[]): LandRect {
  return {
    minX: Math.min(...parts.map((p) => p.minX)),
    minZ: Math.min(...parts.map((p) => p.minZ)),
    maxX: Math.max(...parts.map((p) => p.maxX)),
    maxZ: Math.max(...parts.map((p) => p.maxZ)),
  };
}

/** The same tiles as a short list of rectangles that do not overlap. */
export function tilesToParts(tiles: readonly LandTile[]): LandRect[] {
  const rows = new Map<number, number[]>();
  for (const t of tiles) {
    const row = rows.get(t.z);
    if (row) row.push(t.x);
    else rows.set(t.z, [t.x]);
  }
  const out: LandRect[] = [];
  let open: LandRect[] = [];
  for (const z of [...rows.keys()].sort((a, b) => a - b)) {
    const xs = rows.get(z)!.sort((a, b) => a - b);
    const next: LandRect[] = [];
    for (let i = 0; i < xs.length; ) {
      let j = i;
      while (xs[j + 1] === xs[j]! + 1) j++;
      const above = open.find((r) => r.maxZ === z - 1 && r.minX === xs[i] && r.maxX === xs[j]);
      if (above) above.maxZ = z;
      else out.push({ minX: xs[i]!, maxX: xs[j]!, minZ: z, maxZ: z });
      next.push(above ?? out[out.length - 1]!);
      i = j + 1;
    }
    open = next;
  }
  return out;
}

/** What is left of these tiles outside `taken`. */
export function partsWithout(parts: readonly LandRect[], taken: readonly LandRect[]): LandRect[] {
  if (taken.length === 0) return [...parts];
  return tilesToParts(partsTiles(parts).filter((t) => !taken.some((r) => rectHas(r, t.x, t.z))));
}

/** Where a `w` x `h` room fits completely on these tiles, as central as possible. */
export function fitRoom(parts: readonly LandRect[], w: number, h: number): LandTile | null {
  if (parts.length === 0) return null;
  const b = boundsOf(parts);
  const cols = rectWidth(b);
  const rows = rectDepth(b);
  if (w > cols || h > rows) return null;
  // sum[z][x] = tiles owned above and left of (x, z).
  const sum = new Int32Array((cols + 1) * (rows + 1));
  for (const t of partsTiles(parts)) sum[(t.z - b.minZ + 1) * (cols + 1) + (t.x - b.minX + 1)] = 1;
  for (let z = 1; z <= rows; z++) {
    for (let x = 1; x <= cols; x++) {
      const i = z * (cols + 1) + x;
      sum[i] = sum[i]! + sum[i - 1]! + sum[i - cols - 1]! - sum[i - cols - 2]!;
    }
  }
  const midX = Math.floor((cols - w) / 2);
  const midZ = Math.floor((rows - h) / 2);
  let best: LandTile | null = null;
  let bestD = Infinity;
  for (let z = 0; z + h <= rows; z++) {
    for (let x = 0; x + w <= cols; x++) {
      const at = (cx: number, cz: number): number => sum[cz * (cols + 1) + cx]!;
      if (at(x + w, z + h) - at(x, z + h) - at(x + w, z) + at(x, z) !== w * h) continue;
      const d = (x - midX) ** 2 + (z - midZ) ** 2;
      if (d < bestD) [best, bestD] = [{ x: b.minX + x, z: b.minZ + z }, d];
    }
  }
  return best;
}

const N = LAND_MAX - LAND_MIN + 1;
const PLAZA = -1;
/** Set aside while somebody pays for it. */
const HELD = -2;
const index = (x: number, z: number): number => (z - LAND_MIN) * N + (x - LAND_MIN);
const tileOf = (i: number): LandTile => ({ x: (i % N) + LAND_MIN, z: Math.floor(i / N) + LAND_MIN });
const onMap = (x: number, z: number): boolean => x >= LAND_MIN && x <= LAND_MAX && z >= LAND_MIN && z <= LAND_MAX;
/** Land for sale stops here, which leaves room for its path at the edge of the map. */
const SALE: LandRect = {
  minX: LAND_MIN + LAND_GAP,
  minZ: LAND_MIN + LAND_GAP,
  maxX: LAND_MAX - LAND_GAP,
  maxZ: LAND_MAX - LAND_GAP,
};
const SIDES = [1, -1, N, -N] as const;

/** Every tile of the map: who owns it, what is path, and what a purchase would get. */
export class LandGrid {
  /** 0 nobody, PLAZA, HELD, or a zone id. */
  private readonly who = new Int32Array(N * N);
  /** Zone and plaza tiles within LAND_GAP. Above 0 on an unowned tile means public path. */
  private readonly near = new Uint8Array(N * N);
  /** The same, counting held tiles too. Above 0 means a newcomer cannot buy. */
  private readonly taken = new Uint8Array(N * N);
  /** Bounds of everything in use. */
  private used: LandRect;
  /** Public tiles a two-wide walker reaches from the plaza. Rebuilt when needed. */
  private reached: Uint8Array | null = null;

  constructor(readonly plaza: LandRect = LAND_PLAZA) {
    this.used = rectFrom(
      plaza.minX - LAND_GAP,
      plaza.minZ - LAND_GAP,
      rectWidth(plaza) + 2 * LAND_GAP,
      rectDepth(plaza) + 2 * LAND_GAP
    );
    for (const t of rectTiles(plaza)) this.set(index(t.x, t.z), PLAZA);
  }

  private set(i: number, who: number): void {
    const old = this.who[i]!;
    if (old === who) return;
    this.who[i] = who;
    this.reached = null;
    const solid = (w: number): number => Number(w !== 0 && w !== HELD);
    const near = solid(who) - solid(old);
    const taken = Number(who !== 0) - Number(old !== 0);
    if (near === 0 && taken === 0) return;
    for (let dz = -LAND_GAP; dz <= LAND_GAP; dz++) {
      for (let j = i + dz * N - LAND_GAP; j <= i + dz * N + LAND_GAP; j++) {
        this.near[j] = this.near[j]! + near;
        this.taken[j] = this.taken[j]! + taken;
      }
    }
  }

  own(tiles: readonly LandTile[], zoneId: number): void {
    for (const t of tiles) {
      this.set(index(t.x, t.z), zoneId);
      const u = this.used;
      this.used = {
        minX: Math.min(u.minX, t.x - LAND_GAP),
        minZ: Math.min(u.minZ, t.z - LAND_GAP),
        maxX: Math.max(u.maxX, t.x + LAND_GAP),
        maxZ: Math.max(u.maxZ, t.z + LAND_GAP),
      };
    }
  }

  hold(tiles: readonly LandTile[]): void {
    for (const t of tiles) if (this.who[index(t.x, t.z)] === 0) this.set(index(t.x, t.z), HELD);
  }

  release(tiles: readonly LandTile[]): void {
    for (const t of tiles) if (this.who[index(t.x, t.z)] === HELD) this.set(index(t.x, t.z), 0);
  }

  /** Id of the zone here, or 0. */
  zoneAt(x: number, z: number): number {
    return onMap(x, z) ? Math.max(0, this.who[index(x, z)]!) : 0;
  }

  /** A public path tile (the plaza is not one). Held land stays path until it is paid for. */
  isPath(x: number, z: number): boolean {
    if (!onMap(x, z)) return false;
    const i = index(x, z);
    return (this.who[i] === 0 || this.who[i] === HELD) && this.near[i]! > 0;
  }

  /**
   * What someone gets when they buy `area`: its free tiles, less any that would leave a zone
   * without a way in. When extending, pass that zone as `growId` and all of the buyer's as `mine`.
   */
  quote(area: LandRect, growId = 0, mine: readonly number[] = []): LandQuote {
    const none = (problem: LandProblem): LandQuote => ({ tiles: [], problem, joins: [] });
    const w = rectWidth(area);
    const d = rectDepth(area);
    if (![area.minX, area.minZ, w, d].every(Number.isInteger)) return none("bad_size");
    if (Math.min(w, d) < LAND_MIN_SIDE || Math.max(w, d) > LAND_MAX_SIDE) return none("bad_size");
    const wanted: number[] = [];
    for (let z = Math.max(area.minZ, SALE.minZ); z <= Math.min(area.maxZ, SALE.maxZ); z++) {
      for (let x = Math.max(area.minX, SALE.minX); x <= Math.min(area.maxX, SALE.maxX); x++) wanted.push(index(x, z));
    }
    if (growId) return this.quoteGrowth(wanted, growId, mine);
    const free = new Set(wanted.filter((i) => this.forSale(i)));
    if (free.size === 0) return none("no_land");
    const kept = this.joinPaths(free, area);
    return kept.size > 0 ? { tiles: [...kept].map(tileOf), problem: null, joins: [] } : none("not_connected");
  }

  /** Whether exactly these tiles may still be bought (they were not held for the buyer). */
  accepts(tiles: readonly LandTile[], growId = 0, mine: readonly number[] = []): boolean {
    if (tiles.length === 0) return false;
    const wanted = tiles.map((t) => index(t.x, t.z));
    if (growId) return this.quoteGrowth(wanted, growId, mine).tiles.length === tiles.length;
    const area = boundsOf(tiles.map((t) => rectFrom(t.x, t.z, 1, 1)));
    return wanted.every((i) => this.forSale(i)) && this.joinPaths(new Set(wanted), area).size === tiles.length;
  }

  /** The buyer's other zones that growing `growId` by these tiles makes part of it. */
  joins(tiles: readonly LandTile[], growId: number, mine: readonly number[]): number[] {
    const joined = this.connected(new Set(tiles.map((t) => index(t.x, t.z))), growId, new Set(mine));
    return [...joined].filter((id) => id !== growId);
  }

  private quoteGrowth(wanted: readonly number[], growId: number, mine: readonly number[]): LandQuote {
    const none = (problem: LandProblem): LandQuote => ({ tiles: [], problem, joins: [] });
    // Land close to another own zone is for sale only if this purchase reaches it. So start with
    // all of them, and leave out the ones it does not reach until that no longer changes anything.
    let group: ReadonlySet<number> = new Set([growId, ...mine]);
    for (;;) {
      const free = new Set(wanted.filter((i) => this.forSale(i, group)));
      if (free.size === 0) return none("no_land");
      let joined = this.connected(free, growId, group);
      if (joined.size === group.size) {
        const touching = (tiles: ReadonlySet<number>): boolean => this.pieces(tiles).some((p) => this.touches(p, growId));
        if (!touching(free)) return none("not_touching");
        const kept = this.keepWaysOpen(free, growId);
        if (kept.size === 0) return none("only_way");
        if (!touching(kept)) return none("not_touching");
        joined = this.connected(kept, growId, group);
        if (joined.size === group.size) {
          return { tiles: [...kept].map(tileOf), problem: null, joins: [...group].filter((id) => id !== growId) };
        }
      }
      group = joined;
    }
  }

  /** Which zones of `group` hang together with `growId` once these tiles are added. */
  private connected(tiles: ReadonlySet<number>, growId: number, group: ReadonlySet<number>): Set<number> {
    const links = this.pieces(tiles).map((p) => new Set(p.flatMap((i) => SIDES.map((s) => this.who[i + s]!)).filter((id) => group.has(id))));
    const out = new Set([growId]);
    for (let size = 0; size !== out.size; ) {
      size = out.size;
      for (const ids of links) if ([...ids].some((id) => out.has(id))) for (const id of ids) out.add(id);
    }
    return out;
  }

  /** `group`: zones the buyer may come close to. */
  private forSale(i: number, group?: ReadonlySet<number>): boolean {
    if (this.who[i] !== 0) return false;
    if (this.taken[i] === 0) return true;
    if (!group) return false;
    for (let dz = -LAND_GAP; dz <= LAND_GAP; dz++) {
      for (let j = i + dz * N - LAND_GAP; j <= i + dz * N + LAND_GAP; j++) {
        if (this.who[j] !== 0 && !group.has(this.who[j]!)) return false;
      }
    }
    return true;
  }

  private open(i: number): boolean {
    const who = this.who[i]!;
    return who === PLAZA || ((who === 0 || who === HELD) && this.near[i]! > 0);
  }

  /** Whether the 2x2 square with its low corner at `i` stands on `ok` tiles only. */
  private square(i: number, ok: (i: number) => boolean): boolean {
    return i % N < N - 1 && i < N * (N - 1) && ok(i) && ok(i + 1) && ok(i + N) && ok(i + N + 1);
  }

  private pieces(tiles: ReadonlySet<number>): number[][] {
    const seen = new Set<number>();
    const out: number[][] = [];
    for (const start of tiles) {
      if (seen.has(start)) continue;
      seen.add(start);
      const piece = [start];
      for (let n = 0; n < piece.length; n++) {
        for (const s of SIDES) {
          const j = piece[n]! + s;
          if (tiles.has(j) && !seen.has(j)) {
            seen.add(j);
            piece.push(j);
          }
        }
      }
      out.push(piece);
    }
    return out;
  }

  private touches(piece: readonly number[], zoneId: number): boolean {
    return piece.some((i) => SIDES.some((s) => this.who[i + s] === zoneId));
  }

  /** New land takes no path away, so it is enough to look around it. */
  private joinPaths(free: Set<number>, area: LandRect): Set<number> {
    const kept = new Set<number>();
    for (const piece of this.pieces(free)) {
      const mine = new Set(piece);
      const beside = (i: number): boolean => {
        for (let dz = -LAND_GAP; dz <= LAND_GAP; dz++) {
          for (let dx = -LAND_GAP; dx <= LAND_GAP; dx++) if (mine.has(i + dz * N + dx)) return true;
        }
        return false;
      };
      const walk = (i: number): boolean => this.open(i) || (!mine.has(i) && this.who[i] === 0 && beside(i));
      const queue: number[] = [];
      const seen = new Set<number>();
      const reach = LAND_GAP + 2;
      const x0 = Math.max(LAND_MIN, area.minX - reach);
      const x1 = Math.min(LAND_MAX, area.maxX + reach);
      const z0 = Math.max(LAND_MIN, area.minZ - reach);
      const z1 = Math.min(LAND_MAX, area.maxZ + reach);
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const i = index(x, z);
          if (this.open(i) && this.square(i, (j) => this.open(j))) {
            seen.add(i);
            queue.push(i);
          }
        }
      }
      let joined = false;
      for (let n = 0; n < queue.length && !joined; n++) {
        const i = queue[n]!;
        joined = [i, i + 1, i + N, i + N + 1].some((c) => SIDES.some((s) => mine.has(c + s)));
        for (const s of SIDES) {
          const j = i + s;
          const t = tileOf(j);
          if (seen.has(j) || t.x < x0 || t.x > x1 || t.z < z0 || t.z > z1 || !this.square(j, walk)) continue;
          seen.add(j);
          queue.push(j);
        }
      }
      if (joined) for (const i of piece) kept.add(i);
    }
    return kept;
  }

  /**
   * Growth, tried out on the map. Drops pieces nobody could walk to, and where the zone would
   * close off a path, leaves the shortest two-wide way through unsold.
   */
  private keepWaysOpen(free: Set<number>, zoneId: number): Set<number> {
    const kept = new Set(free);
    const used = this.used;
    const put = (who: number): void => {
      if (who) this.own([...kept].map(tileOf), who);
      else for (const i of kept) this.set(i, 0);
    };
    try {
      for (let round = 0; round < 16 && kept.size > 0; round++) {
        put(zoneId);
        const seen = this.flood();
        const cells = this.reachedCells(seen);
        const cutOff = this.pieces(kept).filter((p) => !p.some((i) => SIDES.some((s) => cells[i + s])));
        const way = cutOff.length > 0 ? null : this.wayThrough(seen, kept);
        put(0);
        if (cutOff.length === 0 && !way) return kept;
        const drop = way ?? cutOff.flat();
        if (!drop.some((i) => kept.has(i))) break;
        for (const i of drop) kept.delete(i);
      }
      return new Set();
    } finally {
      this.used = used;
    }
  }

  /** Low corners of every 2x2 square of public tiles reachable from the plaza. */
  private flood(): Uint8Array {
    const seen = new Uint8Array(N * N);
    const open = (i: number): boolean => this.open(i);
    const start = index(this.plaza.minX, this.plaza.minZ);
    const queue = [start];
    seen[start] = 1;
    for (let n = 0; n < queue.length; n++) {
      for (const s of SIDES) {
        const j = queue[n]! + s;
        if (j < 0 || seen[j] || !this.square(j, open)) continue;
        seen[j] = 1;
        queue.push(j);
      }
    }
    return seen;
  }

  private reachedCells(seen: Uint8Array): Uint8Array {
    const cells = new Uint8Array(N * N);
    for (let i = 0; i < seen.length; i++) {
      if (seen[i]) cells[i] = cells[i + 1] = cells[i + N] = cells[i + N + 1] = 1;
    }
    return cells;
  }

  /** Tiles to give up so that a cut-off stretch of path joins the rest, or null if none is. */
  private wayThrough(seen: Uint8Array, mine: ReadonlySet<number>): number[] | null {
    const open = (i: number): boolean => this.open(i);
    let start = -1;
    for (let z = this.used.minZ; z < this.used.maxZ && start < 0; z++) {
      for (let x = this.used.minX; x < this.used.maxX; x++) {
        const i = index(x, z);
        if (!seen[i] && this.square(i, open)) {
          start = i;
          break;
        }
      }
    }
    if (start < 0) return null;
    const from = new Map<number, number>([[start, start]]);
    const queue = [start];
    const passable = (i: number): boolean => this.open(i) || mine.has(i);
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n]!;
      if (seen[i]) {
        const drop: number[] = [];
        for (let at = i; ; at = from.get(at)!) {
          for (const c of [at, at + 1, at + N, at + N + 1]) if (mine.has(c)) drop.push(c);
          if (at === start) return drop;
        }
      }
      for (const s of SIDES) {
        const j = i + s;
        if (j < 0 || from.has(j) || !this.square(j, passable)) continue;
        from.set(j, i);
        queue.push(j);
      }
    }
    return [];
  }

  /** The public tile closest to a spot that can be walked to from the plaza. */
  nearestPublic(at: LandTile): LandTile {
    this.reached ??= this.reachedCells(this.flood());
    for (let r = 0; r < N; r++) {
      let best: LandTile | null = null;
      let bestD = Infinity;
      for (let d = -r; d <= r; d++) {
        for (const [dx, dz] of [[d, r], [d, -r], [r, d], [-r, d]] as const) {
          const x = at.x + dx;
          const z = at.z + dz;
          if (!onMap(x, z) || !this.reached[index(x, z)] || dx * dx + dz * dz >= bestD) continue;
          best = { x, z };
          bestD = dx * dx + dz * dz;
        }
      }
      if (best) return best;
    }
    return { x: 0, z: 0 };
  }
}

/** Hue (0-359) that stands for an owner: their zone's outline, tag and starting floor. */
export function landOwnerHue(owner: string): number {
  let h = 2166136261;
  for (const ch of owner.replace(/\s+/g, "").toUpperCase()) {
    h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  }
  return (h >>> 0) % 360;
}
