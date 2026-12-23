import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  LAND_GAP,
  LAND_MAX,
  LAND_MIN,
  LAND_PLAZA,
  LandGrid,
  fitRoom,
  partsTiles,
  rectFrom,
  rectHas,
  rectTiles,
  tilesToParts,
  type LandRect,
  type LandTile,
} from "../src/land/rules.js";

const k = (t: LandTile): string => `${t.x},${t.z}`;
/** First column that is two tiles off the plaza. */
const EAST = LAND_PLAZA.maxX + 1 + LAND_GAP;

function buy(grid: LandGrid, area: LandRect, id: number, growId = 0): LandTile[] {
  const q = grid.quote(area, growId);
  assert.equal(q.problem, null);
  grid.own(q.tiles, id);
  return q.tiles;
}

test("client and server share the same land rules", () => {
  const read = (p: string): string => fs.readFileSync(new URL(p, import.meta.url), "utf8");
  assert.equal(read("../src/land/rules.ts"), read("../../client/src/land/rules.ts"));
});

test("the map is 500 by 500", () => {
  assert.equal((LAND_MAX - LAND_MIN + 1) ** 2, 250_000);
});

test("a purchase is whatever part of the selection is free", () => {
  const grid = new LandGrid();
  // Open ground: all of it.
  assert.equal(grid.quote(rectFrom(EAST, 0, 25, 25)).tiles.length, 625);
  // Reaching over the plaza: only what lies past its two-tile path.
  const q = grid.quote(rectFrom(EAST - 5, 0, 10, 5));
  assert.equal(q.tiles.length, 25);
  assert.ok(q.tiles.every((t) => t.x >= EAST));

  // Two zones with a seven-tile gap: the middle three columns are for sale.
  buy(grid, rectFrom(EAST, 0, 10, 10), 1);
  const right = grid.quote(rectFrom(EAST + 17, 0, 10, 10));
  assert.equal(right.problem, "not_connected");
  buy(grid, rectFrom(EAST, 12, 27, 5), 2);
  buy(grid, rectFrom(EAST + 17, 0, 10, 10), 3);
  const gap = grid.quote(rectFrom(EAST + 1, -8, 25, 25));
  assert.equal(gap.problem, null);
  const middle = gap.tiles.filter((t) => t.z >= 0 && t.z <= 9);
  assert.equal(middle.length, 3 * 10);
  assert.ok(middle.every((t) => t.x >= EAST + 12 && t.x <= EAST + 14));
});

test("nothing is sold where nothing is free, out of reach, or off the map", () => {
  const grid = new LandGrid();
  assert.equal(grid.quote(rectFrom(-5, -5, 10, 10)).problem, "no_land");
  assert.equal(grid.quote(rectFrom(100, 100, 10, 10)).problem, "not_connected");
  assert.equal(grid.quote(rectFrom(EAST + 3, 0, 10, 10)).problem, "not_connected");
  assert.equal(grid.quote(rectFrom(240, 0, 30, 10)).problem, "not_connected");
  assert.equal(grid.quote(rectFrom(9000, 0, 30, 10)).problem, "no_land");
  assert.equal(grid.quote(rectFrom(EAST, 0, 4, 10)).problem, "bad_size");
  assert.equal(grid.quote(rectFrom(EAST, 0, 31, 10)).problem, "bad_size");
  assert.equal(grid.quote(rectFrom(NaN, 0, 10, 10)).problem, "bad_size");
  assert.equal(grid.quote(rectFrom(EAST + 0.5, 0, 10, 10)).problem, "bad_size");
});

test("growing buys only the new tiles and has to touch the zone", () => {
  const grid = new LandGrid();
  buy(grid, rectFrom(EAST, 0, 10, 10), 1);
  assert.equal(grid.quote(rectFrom(EAST + 5, 0, 10, 10), 1).tiles.length, 50);
  assert.equal(grid.quote(rectFrom(EAST, 0, 10, 10), 1).problem, "no_land");
  assert.equal(grid.quote(rectFrom(EAST + 11, 0, 10, 10), 1).problem, "not_touching");
  // For anyone else the same spot keeps its distance.
  assert.equal(grid.quote(rectFrom(EAST + 5, 0, 10, 10)).tiles.length, 30);
});

test("held land is closed to others until it is released", () => {
  const grid = new LandGrid();
  const area = rectFrom(EAST, 0, 10, 10);
  const { tiles } = grid.quote(area);
  grid.hold(tiles);
  assert.equal(grid.quote(area).problem, "no_land");
  assert.ok(!grid.isPath(EAST + 11, 5));
  grid.release(tiles);
  assert.ok(grid.accepts(tiles));
  assert.equal(grid.quote(area).tiles.length, 100);
});

test("a zone cannot grow into a ring round its neighbour", () => {
  const grid = new LandGrid();
  buy(grid, rectFrom(EAST, 0, 30, 5), 1);
  buy(grid, rectFrom(EAST + 10, 7, 5, 5), 2);
  // Wrap round zone 2 from below; every tile round it is free, but one way in must stay.
  buy(grid, rectFrom(EAST, 5, 8, 20), 1, 1);
  buy(grid, rectFrom(EAST + 17, 5, 13, 20), 1, 1);
  const last = grid.quote(rectFrom(EAST + 8, 14, 9, 8), 1);
  assert.equal(last.problem, null);
  assert.equal(last.tiles.length, 9 * 8 - 2 * 8);
  grid.own(last.tiles, 1);
  const out = grid.nearestPublic({ x: EAST + 12, z: 9 });
  assert.ok(Math.abs(out.x - EAST - 12) <= 3 && Math.abs(out.z - 9) <= 3);
});

test("two zones of one owner stay apart until the path between them is bought", () => {
  const grid = new LandGrid();
  // One owner: 1 and 2 side by side. Somebody else: 3, right behind both.
  buy(grid, rectFrom(EAST, 0, 10, 10), 1);
  buy(grid, rectFrom(EAST, 12, 22, 5), 3);
  const beside = rectFrom(EAST + 8, 0, 14, 10);
  // Buying anew keeps the path, whoever asks.
  assert.equal(grid.quote(beside).tiles.length, 100);
  buy(grid, beside, 2);
  assert.ok(grid.isPath(EAST + 10, 5) && grid.isPath(EAST + 11, 5));

  const strip = rectFrom(EAST + 8, 0, 6, 10);
  assert.equal(grid.quote(strip).problem, "no_land");
  // Without saying whose zone 2 is, it counts as a stranger's.
  assert.equal(grid.quote(strip, 1).problem, "no_land");
  for (const [from, other] of [[1, 2], [2, 1]] as const) {
    const q = grid.quote(strip, from, [1, 2]);
    assert.equal(q.tiles.length, 2 * 10);
    assert.deepEqual(q.joins, [other]);
    assert.deepEqual(grid.joins(q.tiles, from, [1, 2]), [other]);
    assert.ok(grid.accepts(q.tiles, from, [1, 2]) && !grid.accepts(q.tiles, from));
  }
  // The path beside zone 3 is not theirs to take, and a part of the gap will do.
  assert.ok(grid.quote(rectFrom(EAST + 8, 4, 6, 10), 1, [1, 2]).tiles.every((t) => t.z <= 9));
  assert.equal(grid.quote(rectFrom(EAST + 8, 0, 6, 5), 1, [1, 2]).tiles.length, 10);
});

test("growing towards an own zone without reaching it keeps the path", () => {
  const grid = new LandGrid();
  buy(grid, rectFrom(EAST, 0, 10, 10), 1);
  buy(grid, rectFrom(EAST, -16, 10, 6), 2);
  // Rows -10 to -1 lie between them. This takes -6 to -2: up to four rows off zone 2.
  const near = grid.quote(rectFrom(EAST, -6, 10, 6), 1, [1, 2]);
  assert.deepEqual([near.tiles.length, near.joins], [60, []]);
  const nearer = grid.quote(rectFrom(EAST, -9, 10, 9), 1, [1, 2]);
  assert.deepEqual([nearer.tiles.length, nearer.joins], [80, []]);
  assert.deepEqual(grid.quote(rectFrom(EAST, -10, 10, 10), 1, [1, 2]).joins, [2]);
});

test("joining two zones cannot shut a neighbour in", () => {
  const grid = new LandGrid();
  // Zone 9 has one owner's zones above, left (both 1) and right (2) of it.
  buy(grid, rectFrom(EAST, 0, 30, 5), 1);
  buy(grid, rectFrom(EAST + 10, 7, 5, 5), 9);
  buy(grid, rectFrom(EAST, 5, 8, 12), 1, 1);
  buy(grid, rectFrom(EAST + 17, 7, 13, 12), 2);
  // Joining them below leaves zone 9 the path between 1 and 2, on the right.
  const below = grid.quote(rectFrom(EAST + 8, 14, 9, 5), 1, [1, 2]);
  assert.deepEqual([below.tiles.length, below.joins], [45, [2]]);
  grid.own([...below.tiles, ...rectTiles(rectFrom(EAST + 17, 7, 13, 12))], 1);
  // That one is not for sale any more.
  assert.equal(grid.quote(rectFrom(EAST + 17, 3, 13, 6), 1, [1]).problem, "only_way");
  const out = grid.nearestPublic({ x: EAST + 12, z: 9 });
  assert.ok(Math.abs(out.x - EAST - 12) <= 3 && Math.abs(out.z - 9) <= 3);
});

test("tiles survive being stored as rectangles, and rooms fit only where they really fit", () => {
  const tiles = [...rectTiles(rectFrom(0, 0, 12, 4)), ...rectTiles(rectFrom(3, 4, 5, 9)), { x: 40, z: 2 }];
  const parts = tilesToParts(tiles);
  assert.ok(parts.length <= 5);
  assert.deepEqual(partsTiles(parts).map(k).sort(), tiles.map(k).sort());
  assert.deepEqual(fitRoom(parts, 5, 13), { x: 3, z: 0 });
  assert.equal(fitRoom(parts, 6, 6), null);
  assert.deepEqual(fitRoom([rectFrom(10, 0, 14, 14)], 10, 10, { x: 40, z: 1 }), { x: 14, z: 1 });
  assert.deepEqual(fitRoom([rectFrom(10, 0, 14, 14)], 10, 10), { x: 12, z: 2 });
});

/** Small seeded generator, so a failure can be replayed. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Checked from scratch, without the grid: every separate stretch of owned land touches a public
 * tile that a two-wide walker reaches from the plaza, and no public path is cut off.
 */
function assertAllReachable(zones: Map<number, LandTile[]>, label: string): void {
  const owner = new Map<string, number>();
  for (const [id, tiles] of zones) {
    for (const t of tiles) {
      assert.ok(!owner.has(k(t)), `${label}: tile sold twice`);
      owner.set(k(t), id);
    }
  }
  const p = LAND_PLAZA;
  const plaza = rectFrom(p.minX - LAND_GAP, p.minZ - LAND_GAP, p.maxX - p.minX + 1 + 2 * LAND_GAP, p.maxZ - p.minZ + 1 + 2 * LAND_GAP);
  const open = new Set(rectTiles(plaza).map(k));
  for (const [id, tiles] of zones) {
    for (const t of tiles) {
      for (let dx = -LAND_GAP; dx <= LAND_GAP; dx++) {
        for (let dz = -LAND_GAP; dz <= LAND_GAP; dz++) {
          const n = { x: t.x + dx, z: t.z + dz };
          const other = owner.get(k(n));
          assert.ok(other === undefined || other === id, `${label}: zones closer than a path`);
          assert.ok(!rectHas(LAND_PLAZA, n.x, n.z) || other === undefined, `${label}: plaza sold`);
          if (other === undefined) open.add(k(n));
        }
      }
    }
  }
  const square = (x: number, z: number): boolean =>
    open.has(`${x},${z}`) && open.has(`${x + 1},${z}`) && open.has(`${x},${z + 1}`) && open.has(`${x + 1},${z + 1}`);
  const seen = new Set(["0,0"]);
  const cells = new Set<string>();
  const queue: Array<[number, number]> = [[0, 0]];
  while (queue.length) {
    const [x, z] = queue.pop()!;
    for (const c of [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]]) cells.add(c.join());
    for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]] as Array<[number, number]>) {
      if (seen.has(`${nx},${nz}`) || !square(nx, nz)) continue;
      seen.add(`${nx},${nz}`);
      queue.push([nx, nz]);
    }
  }
  for (const c of open) {
    const [x, z] = c.split(",").map(Number) as [number, number];
    assert.ok(!square(x, z) || seen.has(c), `${label}: path at ${c} is cut off`);
  }
  const done = new Set<string>();
  for (const [id, tiles] of zones) {
    for (const start of tiles) {
      if (done.has(k(start))) continue;
      done.add(k(start));
      const piece = [start];
      let reached = false;
      for (let n = 0; n < piece.length; n++) {
        const t = piece[n]!;
        for (const s of [{ x: t.x + 1, z: t.z }, { x: t.x - 1, z: t.z }, { x: t.x, z: t.z + 1 }, { x: t.x, z: t.z - 1 }]) {
          reached ||= cells.has(k(s));
          if (owner.get(k(s)) !== id || done.has(k(s))) continue;
          done.add(k(s));
          piece.push(s);
        }
      }
      assert.ok(reached, `${label}: part of zone ${id} cannot be reached`);
    }
  }
}

test("no order of buying, growing, holding and letting go can cut anyone off", () => {
  let odd = 0;
  let trimmed = 0;
  let merged = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const rand = rng(seed);
    const int = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
    const grid = new LandGrid();
    const zones = new Map<number, LandTile[]>();
    const orders: Array<{ id: number; tiles: LandTile[]; late: boolean }> = [];
    let nextId = 1;
    // A few owners with several zones each, which they can join.
    const ownerOf = new Map<number, number>();
    const mine = (id: number): number[] => [...zones.keys()].filter((z) => ownerOf.get(z) === ownerOf.get(id));
    const handOver = (o: { id: number; tiles: LandTile[] }): void => {
      const joined = zones.has(o.id) ? grid.joins(o.tiles, o.id, mine(o.id)) : [];
      const all = [o.id, ...joined].flatMap((id) => zones.get(id) ?? []).concat(o.tiles);
      for (const id of joined) {
        merged++;
        zones.delete(id);
        for (const other of orders) if (other.id === id) other.id = o.id;
      }
      zones.set(o.id, all);
      grid.own(all, o.id);
    };
    const spread = seed % 3 === 0 ? 25 : 55;
    for (let i = 0; i < 500; i++) {
      const roll = rand();
      if (roll < 0.35 && orders.length > 0) {
        const [o] = orders.splice(int(0, orders.length - 1), 1);
        if (o!.late) continue;
        // Paid in time: the land is theirs without another look.
        grid.release(o!.tiles);
        if (rand() < 0.25) {
          // Never mind. Sometimes the money turns up after all.
          if (rand() < 0.5) orders.push({ ...o!, late: true });
          continue;
        }
        handOver(o!);
      } else if (roll < 0.45) {
        const n = orders.findIndex((o) => o.late);
        const o = n >= 0 ? orders.splice(n, 1)[0]! : null;
        if (o && grid.accepts(o.tiles, zones.has(o.id) ? o.id : 0, mine(o.id))) handOver(o);
      } else {
        const busy = new Set(orders.filter((o) => !o.late).map((o) => ownerOf.get(o.id)));
        const ready = [...zones.keys()].filter((id) => !busy.has(ownerOf.get(id)));
        const grow = ready.length > 0 && rand() < 0.5 ? ready[int(0, Math.min(3, ready.length - 1))]! : 0;
        const about = grow ? zones.get(grow)![int(0, zones.get(grow)!.length - 1)]! : { x: int(-spread, spread), z: int(-spread, spread) };
        const area = rectFrom(about.x - int(0, 20), about.z - int(0, 20), int(5, 30), int(5, 30));
        const q = grid.quote(area, grow, grow ? mine(grow) : []);
        if (q.problem) continue;
        if (!grow) ownerOf.set(nextId, int(1, 5));
        const size = (area.maxX - area.minX + 1) * (area.maxZ - area.minZ + 1);
        if (q.tiles.length < size) trimmed++;
        if (tilesToParts(q.tiles).length > 1) odd++;
        assert.ok(q.tiles.every((t) => rectHas(area, t.x, t.z)));
        grid.hold(q.tiles);
        orders.push({ id: grow || nextId++, tiles: q.tiles, late: false });
      }
      if (i % 50 === 49) assertAllReachable(zones, `seed ${seed} step ${i}`);
    }
    assert.ok(zones.size >= 5, `seed ${seed} sold only ${zones.size}`);
  }
  assert.ok(odd > 500 && trimmed > 500 && merged > 100, `too few odd shapes to mean much: ${odd}, ${trimmed}, ${merged}`);
});
