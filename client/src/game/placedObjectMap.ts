import { tileChunkKey } from "./interestChunks.js";

/** Fields the index reads from each placed block. */
type IndexedPlacedProps = {
  teleporter?: unknown;
  saleDisplayId?: string;
};

const EMPTY: ReadonlySet<string> = new Set();

function parseBlockKeyXZ(k: string): { x: number; z: number } | null {
  const a = k.indexOf(",");
  if (a < 0) return null;
  const b = k.indexOf(",", a + 1);
  const x = Number(k.slice(0, a));
  const z = Number(b < 0 ? k.slice(a + 1) : k.slice(a + 1, b));
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return { x, z };
}

/**
 * Placed blocks keyed by `x,z,y`, with indexes kept up to date on every
 * set / delete / clear:
 *
 * - block keys per 32×32 chunk, so chunk work never scans the whole room;
 * - teleporter block keys per floor tile, so floor portal glow is one lookup;
 * - sale display block keys, so their foot visibility skips plain blocks.
 *
 * It is a real `Map`, so every existing reader keeps working unchanged.
 */
export class PlacedObjectMap<V extends IndexedPlacedProps> extends Map<string, V> {
  private readonly keysByChunk = new Map<string, Set<string>>();
  private readonly teleporterKeysByTile = new Map<string, Set<string>>();
  private readonly saleDisplayKeySet = new Set<string>();
  private edits = 0;

  /**
   * Changes on every set / delete / clear, so results worked out from the blocks can be
   * kept until a block really changes. Stored block data must be replaced through `set`,
   * never edited in place.
   */
  get revision(): number {
    return this.edits;
  }

  override set(k: string, v: V): this {
    const prev = super.get(k);
    if (prev !== undefined) this.unindex(k, prev);
    this.edits++;
    super.set(k, v);
    this.index(k, v);
    return this;
  }

  override delete(k: string): boolean {
    const prev = super.get(k);
    if (prev === undefined) return super.delete(k);
    this.unindex(k, prev);
    this.edits++;
    return super.delete(k);
  }

  override clear(): void {
    super.clear();
    this.edits++;
    this.keysByChunk.clear();
    this.teleporterKeysByTile.clear();
    this.saleDisplayKeySet.clear();
  }

  /** Block keys whose tile lies in chunk `ck` (`cx,cz`). */
  keysInChunk(ck: string): ReadonlySet<string> {
    return this.keysByChunk.get(ck) ?? EMPTY;
  }

  /** Block keys of teleporter blocks on floor tile `x,z` (any stack level). */
  teleporterKeysAtTile(x: number, z: number): ReadonlySet<string> {
    return this.teleporterKeysByTile.get(`${x},${z}`) ?? EMPTY;
  }

  /** Every block key that carries a teleporter. */
  *teleporterKeys(): IterableIterator<string> {
    for (const keys of this.teleporterKeysByTile.values()) yield* keys;
  }

  /** Every block key that carries a sale display. */
  saleDisplayKeys(): ReadonlySet<string> {
    return this.saleDisplayKeySet;
  }

  private index(k: string, v: V): void {
    const p = parseBlockKeyXZ(k);
    if (!p) return;
    const ck = tileChunkKey(p.x, p.z);
    let inChunk = this.keysByChunk.get(ck);
    if (!inChunk) {
      inChunk = new Set();
      this.keysByChunk.set(ck, inChunk);
    }
    inChunk.add(k);
    if (v.teleporter) {
      const tk = `${p.x},${p.z}`;
      let onTile = this.teleporterKeysByTile.get(tk);
      if (!onTile) {
        onTile = new Set();
        this.teleporterKeysByTile.set(tk, onTile);
      }
      onTile.add(k);
    }
    if (v.saleDisplayId) this.saleDisplayKeySet.add(k);
  }

  private unindex(k: string, v: V): void {
    const p = parseBlockKeyXZ(k);
    if (!p) return;
    const ck = tileChunkKey(p.x, p.z);
    const inChunk = this.keysByChunk.get(ck);
    if (inChunk) {
      inChunk.delete(k);
      if (inChunk.size === 0) this.keysByChunk.delete(ck);
    }
    if (v.teleporter) {
      const tk = `${p.x},${p.z}`;
      const onTile = this.teleporterKeysByTile.get(tk);
      if (onTile) {
        onTile.delete(k);
        if (onTile.size === 0) this.teleporterKeysByTile.delete(tk);
      }
    }
    this.saleDisplayKeySet.delete(k);
  }
}
