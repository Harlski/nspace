/**
 * Paint Rush: what a step does to the floor. Whoever walks off their own ground draws a line behind them. When it
 * comes back to that ground, or meets itself, the line and everything inside it become ground. The server and the
 * client have the same file (`hallShared.test.ts`).
 */
export const NOBODY = -1;
export type Floor = {
  side: number;
  /** Whose ground each tile is, or nobody's. A hole is -2. */
  ground: Int8Array;
  /** Whose line lies on it. */
  line: Int8Array;
};
export const HOLE = -2;
/** So long can a line be before the pot is empty. */
export const POT = 26;
/** Alone, this much of a floor is enough, and the last corners fill by themselves. */
const FULL = 0.92;
export const FLOOR_POINTS = 100;
/** From a full floor to the next one, and how much of that they are in the air. */
export const CHANGE_MS = 1500;
export const LEAP_MS = 1000;
/** A large loop is worth more than two small ones. */
export const loopPoints = (tiles: number): number => Math.round(tiles * (1 + tiles / 12));

export const newFloor = (side: number): Floor => ({ side, ground: new Int8Array(side * side).fill(NOBODY), line: new Int8Array(side * side).fill(NOBODY) });

/** Columns that stand in the way, floor by floor. */
const HOLES: ReadonlyArray<readonly [number, number][]> = [[], [[4, 4]], [[2, 2], [6, 6]], [[2, 6], [6, 2], [4, 4]], [[2, 2], [6, 2], [2, 6], [6, 6]]];
/** Alone: the floors that come one after the other, and the tile where they begin. */
export function floorAlone(n: number, side: number): Floor {
  const f = newFloor(side);
  for (const [x, z] of HOLES[Math.min(n, HOLES.length - 1)]!) f.ground[z * side + x] = HOLE;
  settle(f, 0, side >> 1, side - 2);
  return f;
}
/** Ground to start from, around this tile. */
export function settle({ side, ground }: Floor, who: number, atX: number, atZ: number): void {
  for (let x = Math.max(0, atX - 1); x <= Math.min(side - 1, atX + 1); x++) {
    for (let z = Math.max(0, atZ - 1); z <= Math.min(side - 1, atZ + 1); z++) if (ground[z * side + x] === NOBODY) ground[z * side + x] = who;
  }
}
/** How much of it is painted, and how much has to be. */
export function painted({ ground }: Floor, who: number): { done: number; of: number } {
  let [done, all] = [0, 0];
  for (const g of ground) {
    if (g !== HOLE) all++;
    if (g === who) done++;
  }
  return { done, of: Math.ceil(all * FULL) };
}
/** All of it, up to the last corner. */
export function fill({ ground }: Floor, who: number): void {
  for (let i = 0; i < ground.length; i++) if (ground[i] === NOBODY) ground[i] = who;
}

/** `closed`: tiles that became ground with this step. `cut`: whose lines were cut. `dry`: the pot was empty, and the own line is gone. */
export type Trod = { closed: number[]; cut: number[]; dry: boolean };

export function lineOf(f: Floor, who: number): number {
  let n = 0;
  for (const l of f.line) if (l === who) n++;
  return n;
}
export function wipeLine(f: Floor, who: number): void {
  for (let i = 0; i < f.line.length; i++) if (f.line[i] === who) f.line[i] = NOBODY;
}

/** What would become ground if they closed their line now. Nothing in `f` changes. */
export function inside(f: Floor, who: number): number[] {
  const { side } = f;
  const mine = (i: number): boolean => f.ground[i] === who || f.line[i] === who;
  const out = new Uint8Array(side * side);
  const queue: number[] = [];
  const from = (i: number): void => {
    if (out[i] || mine(i)) return;
    out[i] = 1;
    queue.push(i);
  };
  for (let k = 0; k < side; k++) for (const i of [k, k * side, (k + 1) * side - 1, (side - 1) * side + k]) from(i);
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!;
    const x = i % side;
    if (x > 0) from(i - 1);
    if (x < side - 1) from(i + 1);
    if (i >= side) from(i - side);
    if (i < side * (side - 1)) from(i + side);
  }
  const got: number[] = [];
  for (let i = 0; i < out.length; i++) if (!out[i] && f.ground[i] !== who && f.ground[i] !== HOLE) got.push(i);
  return got;
}

export function tread(f: Floor, who: number, i: number): Trod {
  const cut: number[] = [];
  const other = f.line[i]!;
  if (other >= 0 && other !== who) {
    cut.push(other);
    wipeLine(f, other);
  }
  const drawn = lineOf(f, who);
  if (f.ground[i] !== who && f.line[i] !== who) {
    if (drawn >= POT) {
      wipeLine(f, who);
      return { closed: [], cut, dry: true };
    }
    f.line[i] = who;
    return { closed: [], cut, dry: false };
  }
  if (!drawn) return { closed: [], cut, dry: false };
  const closed = inside(f, who);
  for (const k of closed) {
    f.ground[k] = who;
    // What others had begun in there is gone as well.
    if (f.line[k]! >= 0) {
      const w = f.line[k]!;
      if (w !== who && !cut.includes(w)) cut.push(w);
    }
  }
  for (const w of cut) wipeLine(f, w);
  wipeLine(f, who);
  return { closed, cut, dry: false };
}

/** One sign for each tile, for a message. */
const SIGNS = "#.01234567";
export const packFloor = (tiles: Int8Array): string => Array.from(tiles, (v) => SIGNS[v + 2]).join("");
export const unpackFloor = (text: string): Int8Array => Int8Array.from(text, (c) => SIGNS.indexOf(c) - 2);
