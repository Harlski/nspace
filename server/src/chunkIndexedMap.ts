import { tileChunkKey } from "./interestChunks.js";

const EMPTY: ReadonlySet<string> = new Set();

let lastVersion = 0;

/** `x` and `z` from a tile key (`x,z`) or block key (`x,z,y`). */
export function parseKeyXZ(k: string): { x: number; z: number } | null {
  const a = k.indexOf(",");
  if (a < 0) return null;
  const b = k.indexOf(",", a + 1);
  const x = Number(k.slice(0, a));
  const z = Number(b < 0 ? k.slice(a + 1) : k.slice(a + 1, b));
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return { x, z };
}

/**
 * A `Map` keyed by tile (`x,z`) or block (`x,z,y`) keys that also keeps the
 * keys of each 32×32 interest chunk, updated on every set / delete / clear.
 * Chunk loads read only the chunks they send instead of scanning the room.
 */
export class ChunkIndexedMap<V> extends Map<string, V> {
  private readonly keysByChunk = new Map<string, Set<string>>();
  /**
   * Bumped whenever a key is added or removed (not on value-only updates), so data derived
   * from which keys exist - e.g. a room's walk bounds - can be cached until the next edit.
   */
  keyVersion = 0;
  /**
   * Bumped on every write, value-only updates included. No two maps ever share a version, so
   * data derived from the contents can be cached by this number alone, even if a room's map is
   * replaced by another one. Values must not be changed in place: `set` a new value instead.
   */
  version = ++lastVersion;

  constructor(entries?: Iterable<readonly [string, V]> | null) {
    super();
    if (entries) for (const [k, v] of entries) this.set(k, v);
  }

  override set(k: string, v: V): this {
    this.version = ++lastVersion;
    if (!super.has(k)) {
      this.keyVersion++;
      const p = parseKeyXZ(k);
      if (p) {
        const ck = tileChunkKey(p.x, p.z);
        let keys = this.keysByChunk.get(ck);
        if (!keys) {
          keys = new Set();
          this.keysByChunk.set(ck, keys);
        }
        keys.add(k);
      }
    }
    return super.set(k, v);
  }

  override delete(k: string): boolean {
    if (!super.has(k)) return false;
    this.version = ++lastVersion;
    this.keyVersion++;
    const p = parseKeyXZ(k);
    if (p) {
      const ck = tileChunkKey(p.x, p.z);
      const keys = this.keysByChunk.get(ck);
      if (keys) {
        keys.delete(k);
        if (keys.size === 0) this.keysByChunk.delete(ck);
      }
    }
    return super.delete(k);
  }

  override clear(): void {
    this.version = ++lastVersion;
    if (this.size > 0) this.keyVersion++;
    super.clear();
    this.keysByChunk.clear();
  }

  keysInChunk(ck: string): ReadonlySet<string> {
    return this.keysByChunk.get(ck) ?? EMPTY;
  }
}

/**
 * Keys of `source` whose tile lies in `chunks`. Uses the chunk index when
 * `source` is a {@link ChunkIndexedMap}; otherwise filters on the key alone
 * (no per-entry object building) as a fallback.
 */
export function* keysInChunks(
  source: ReadonlyMap<string, unknown> | ReadonlySet<string>,
  chunks: ReadonlySet<string>
): IterableIterator<string> {
  if (source instanceof ChunkIndexedMap) {
    for (const ck of chunks) yield* source.keysInChunk(ck);
    return;
  }
  for (const k of source.keys()) {
    const p = parseKeyXZ(k);
    if (p && chunks.has(tileChunkKey(p.x, p.z))) yield k;
  }
}
