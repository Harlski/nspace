import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import {
  blockKey,
  floorWalkableTerrain,
  floorWalkableTerrainForMover,
  isWalkableTile,
  level1SurfaceOpen,
  pathfindTerrain,
  terrainObstacleHeight,
  tileKey,
  type ExtraWalkableRef,
  type PathfindMoverContext,
  type TerrainProps,
} from "../src/grid.js";
import { recordUnlockPadGrant } from "../src/unlockPad/index.js";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-pathfind-"));
process.env.UNLOCK_PAD_GRANT_STORE_FILE = path.join(tmpDir, "grants.json");
after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

const ROOM = "pathfind-test";
const MOVER: PathfindMoverContext = { address: "MOVER", nowMs: 1_000 };
type Placed = Map<string, TerrainProps>;

function block(props: Partial<TerrainProps> = {}): TerrainProps {
  return {
    passable: false,
    half: false,
    quarter: false,
    hex: false,
    pyramid: false,
    sphere: false,
    ramp: false,
    rampDir: 0,
    colorRgb: 0,
    ...props,
  };
}

function seeded(seed: number): (min: number, max: number) => number {
  let s = seed;
  return (min, max) => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return min + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (max - min + 1));
  };
}

/** A random patch of floor far from the base floor, with every kind of terrain on it. */
function randomMap(rnd: (min: number, max: number) => number, half: number) {
  const cx = 100;
  const floor = new Set<string>();
  const noWalk = new Set<string>();
  const placed: Placed = new Map();
  const density = rnd(0, 60);
  // A pad looks its grant up on disk for every tile check, so only some maps have them.
  const padShare = rnd(0, 39) === 0 ? 6 : 0;
  const rampShare = rnd(5, 50);
  const heights = rnd(1, 3);
  for (let x = cx - half; x <= cx + half; x++) {
    for (let z = cx - half; z <= cx + half; z++) {
      if (rnd(0, 99) >= 4) floor.add(tileKey(x, z));
      if (rnd(0, 99) < 4) noWalk.add(tileKey(x, z));
      if (rnd(0, 99) >= density) continue;
      let p: TerrainProps;
      const kind = rnd(0, 99);
      if (kind < rampShare) {
        p = block({ ramp: true, rampDir: rnd(0, 3) });
      } else if (kind < rampShare + 3) {
        p = block({ passable: true });
      } else if (kind < rampShare + 7) {
        p = block({
          gate: { adminAddress: "MOVER", authorizedAddresses: ["MOVER"], exitX: x + 1, exitZ: z },
        });
        if (rnd(0, 3) > 0) {
          p.gateOpen = { openedBy: rnd(0, 2) ? "MOVER" : "OTHER", untilMs: rnd(0, 3) ? 9_000 : 500 };
        }
      } else if (kind < rampShare + 7 + padShare) {
        p = block({
          unlockPad: {
            amountLuna: "1",
            recipient: "OTHER",
            buttonLabel: "Unlock",
            proofMode: "optimistic",
            instanceId: rnd(0, 1) ? "granted" : "not-granted",
          },
        });
      } else {
        const h = rnd(1, heights);
        p = block({ half: h === 2, quarter: h === 3 });
      }
      placed.set(rnd(0, 3) ? blockKey(x, z, 0) : tileKey(x, z), p);
      if (rnd(0, 5) === 0) placed.set(blockKey(x, z, 1), block());
    }
  }
  // Plateaus with a flight of one to three ramps up to them, so routes over tops exist.
  for (let n = rnd(0, 3); n > 0; n--) {
    const x0 = rnd(cx - half, cx + half);
    const z0 = rnd(cx - half, cx + half);
    const h = rnd(1, heights);
    for (let x = x0; x < x0 + rnd(1, 6); x++) {
      for (let z = z0; z < z0 + 3; z++) {
        placed.delete(tileKey(x, z));
        placed.set(blockKey(x, z, 0), block({ half: h === 2, quarter: h === 3 }));
        if (rnd(0, 7)) placed.delete(blockKey(x, z, 1));
      }
    }
    for (let i = rnd(1, 3); i > 0; i--) {
      placed.delete(tileKey(x0 - i, z0 + 1));
      placed.set(blockKey(x0 - i, z0 + 1, 0), block({ ramp: true, rampDir: 0 }));
    }
  }
  return { floor, noWalk, placed, lo: cx - half, hi: cx + half };
}

test("matches the reference search on random maps", () => {
  recordUnlockPadGrant({ wallet: MOVER.address, roomId: ROOM, instanceId: "granted" });
  const rnd = seeded(10);
  let found = 0;
  let missing = 0;
  let onTops = 0;
  let onRamps = 0;
  for (let m = 0; m < 3_000; m++) {
    // Mostly small maps (many shapes); some large enough for pockets of 1,000+ tiles.
    const map = randomMap(rnd, m % 200 === 0 ? 32 : rnd(3, 11));
    const { floor, noWalk, placed, lo, hi } = map;
    const mover = rnd(0, 3) ? MOVER : null;
    const layerAt = (x: number, z: number): 0 | 1 =>
      level1SurfaceOpen(placed, x, z) ? 1 : 0;
    for (let i = 0; i < 6; i++) {
      const [sx, sz, tx, tz] = [rnd(lo, hi), rnd(lo, hi), rnd(lo, hi), rnd(lo, hi)];
      const args = [
        sx, sz, layerAt(sx, sz), tx, tz, layerAt(tx, tz),
        placed, floor, ROOM, null, mover, noWalk,
      ] as const;
      const where = `map ${m} search ${i}`;
      const got = pathfindTerrain(...args);
      // The plain A* is the ground truth for both the route and whether one exists.
      assert.deepEqual(got, referencePathfind(false, ...args), where);
      // The earlier goal-side probe could miss a route over one-way steps, never invent one.
      const earlier = referencePathfind(true, ...args);
      if (earlier) assert.deepEqual(got, earlier, where);
      if (!got) missing++;
      else {
        found++;
        if (got.some((n) => n.layer === 1)) onTops++;
        if (got.some((n) => placed.get(blockKey(n.x, n.z, 0))?.ramp)) onRamps++;
      }
    }
  }
  assert.ok(found > 4_000 && missing > 4_000, `found ${found}, missing ${missing}`);
  assert.ok(onTops > 400 && onRamps > 400, `tops ${onTops}, ramps ${onRamps}`);
});

/** Square of floor away from the base floor. */
function floorSquare(lo: number, hi: number): Set<string> {
  const floor = new Set<string>();
  for (let x = lo; x <= hi; x++) for (let z = lo; z <= hi; z++) floor.add(tileKey(x, z));
  return floor;
}

test("one-way ramp chain: reachable going up, not coming down", () => {
  const floor = floorSquare(100, 140);
  const placed: Placed = new Map([
    [blockKey(130, 120, 0), block({ ramp: true, rampDir: 0 })],
    [blockKey(131, 120, 0), block({ ramp: true, rampDir: 0 })],
  ]);
  const up = pathfindTerrain(105, 120, 0, 131, 120, 0, placed, floor, ROOM);
  assert.equal(up?.length, 27);
  assert.equal(pathfindTerrain(131, 120, 0, 105, 120, 0, placed, floor, ROOM), null);
});

test("block tops over unwalkable floor can be left but not stepped onto", () => {
  const floor = floorSquare(100, 140);
  const placed: Placed = new Map();
  for (let x = 110; x <= 130; x++) placed.set(blockKey(x, 120, 0), block());
  const noWalk = new Set([tileKey(110, 120)]);
  const go = (a: number, b: number) =>
    pathfindTerrain(a, 120, 1, b, 120, 1, placed, floor, ROOM, null, null, noWalk);
  assert.equal(go(110, 130)?.length, 21);
  assert.equal(go(130, 110), null);
});

test("a goal with no route costs no more than its own side of the map", () => {
  // A 45x45 closed yard (well over 1,024 tiles) inside a 200x200 floor.
  const floor = floorSquare(20, 219);
  const placed: Placed = new Map();
  for (let i = 100; i <= 146; i++) {
    for (const k of [[i, 100], [i, 146], [100, i], [146, i]] as const) {
      placed.set(blockKey(k[0], k[1], 0), block());
    }
  }
  let reads = 0;
  const has = floor.has.bind(floor);
  floor.has = (k) => (reads++, has(k));
  assert.equal(pathfindTerrain(30, 30, 0, 123, 123, 0, placed, floor, ROOM), null);
  assert.ok(reads < 45 * 45 * 4, `read ${reads} floor tiles`);
  reads = 0;
  assert.equal(pathfindTerrain(123, 123, 0, 30, 30, 0, placed, floor, ROOM), null);
  assert.ok(reads < 45 * 45 * 4, `read ${reads} floor tiles`);
});

test("two large halves: no route through a full wall, the reference route through a gap", () => {
  const floor = floorSquare(20, 219);
  const placed: Placed = new Map();
  for (let z = 20; z <= 219; z++) placed.set(blockKey(120, z, 0), block());
  const args = [40, 40, 0, 200, 50, 0, placed, floor, ROOM] as const;
  assert.equal(pathfindTerrain(...args), null);
  placed.delete(blockKey(120, 215, 0));
  const got = pathfindTerrain(...args);
  assert.ok(got);
  assert.deepEqual(got, referencePathfind(false, ...args));
});

// ---------------------------------------------------------------------------------------
// Reference: the search as it was before its goal-side probe followed one-way steps and
// lost its size cap, kept to compare against. `goalProbe: false` leaves only the A*.
// ---------------------------------------------------------------------------------------

const DIRS4: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const PATHFIND_MAX_STEPS = 500_000;
const PATHFIND_GOAL_PROBE_MAX = 1024;

function isSolidTerrain(p: TerrainProps | undefined): p is TerrainProps {
  return p != null && !p.passable && !p.ramp;
}

function floorLevelTerrain(
  placed: ReadonlyMap<string, TerrainProps>,
  x: number,
  z: number
): TerrainProps | undefined {
  return placed.get(tileKey(x, z)) ?? placed.get(blockKey(x, z, 0));
}

const RAMP_NEIGHBOR: readonly [number, number][] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** Ramp tile at (rx,rz) slopes toward the neighboring solid at (sx,sz). */
function rampFacesSolid(
  p: TerrainProps | undefined,
  rx: number,
  rz: number,
  solidX: number,
  solidZ: number
): boolean {
  if (!p?.ramp) return false;
  const dir = RAMP_NEIGHBOR[p.rampDir & 3]!;
  return rx + dir[0] === solidX && rz + dir[1] === solidZ;
}

/**
 * Floor layer may only step onto a ramp tile from the low-side neighbor (opposite `rampDir`),
 * walking in the same direction the ramp faces (toward the solid). Entering from the sides or
 * from behind the solid is not allowed.
 */
function canEnterRampFrom(
  curX: number,
  curZ: number,
  rampX: number,
  rampZ: number,
  ramp: TerrainProps
): boolean {
  if (!ramp.ramp) return true;
  const [rdx, rdz] = RAMP_NEIGHBOR[ramp.rampDir & 3]!;
  return curX === rampX - rdx && curZ === rampZ - rdz;
}

/**
 * From a ramp cell (layer 0), only step to the **low-side** floor neighbor, or onto an
 * adjacent ramp (same entry rules as {@link canEnterRampFrom}). Sideways / high-side
 * floor steps were graph-legal but collide with the solid the ramp faces - e.g. reversing
 * mid-descent could route into the block behind the slope and soft-lock movement.
 */
function canLeaveRampToFloorNeighbor(
  rampX: number,
  rampZ: number,
  ramp: TerrainProps,
  nx: number,
  nz: number,
  pNeighbor: TerrainProps | undefined
): boolean {
  if (!ramp.ramp) return true;
  const [rdx, rdz] = RAMP_NEIGHBOR[ramp.rampDir & 3]!;
  const lowX = rampX - rdx;
  const lowZ = rampZ - rdz;
  if (nx === lowX && nz === lowZ) return true;
  if (pNeighbor?.ramp) {
    return canEnterRampFrom(rampX, rampZ, nx, nz, pNeighbor);
  }
  return false;
}

/** Numeric A* node id (x, z within ±1024 tiles; layer 0|1). */
function terrainNodeId(x: number, z: number, layer: 0 | 1): number {
  return ((x + 1024) * 2048 + (z + 1024)) * 2 + layer;
}

function terrainNodeFromId(id: number): { x: number; z: number; layer: 0 | 1 } {
  const layer = (id % 2) as 0 | 1;
  const xz = (id - layer) / 2;
  const zz = xz % 2048;
  return { x: (xz - zz) / 2048 - 1024, z: zz - 1024, layer };
}

type TerrainOpenNode = { x: number; z: number; layer: 0 | 1; g: number; f: number };

/** Binary min-heap on f (ties: deeper g first) for {@link pathfindTerrain}. */
class TerrainOpenHeap {
  private readonly items: TerrainOpenNode[] = [];
  get size(): number {
    return this.items.length;
  }
  private less(a: TerrainOpenNode, b: TerrainOpenNode): boolean {
    return a.f < b.f || (a.f === b.f && a.g > b.g);
  }
  push(n: TerrainOpenNode): void {
    const it = this.items;
    it.push(n);
    let i = it.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(it[i]!, it[parent]!)) break;
      const tmp = it[i]!;
      it[i] = it[parent]!;
      it[parent] = tmp;
      i = parent;
    }
  }
  pop(): TerrainOpenNode | undefined {
    const it = this.items;
    if (it.length === 0) return undefined;
    const top = it[0]!;
    const last = it.pop()!;
    if (it.length > 0) {
      it[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < it.length && this.less(it[l]!, it[m]!)) m = l;
        if (r < it.length && this.less(it[r]!, it[m]!)) m = r;
        if (m === i) break;
        const tmp = it[i]!;
        it[i] = it[m]!;
        it[m] = tmp;
        i = m;
      }
    }
    return top;
  }
}

/**
 * Pathfind with floor (layer 0) and block tops (layer 1). Ramps connect floor to a
 * neighboring solid block's top. On floor, you may only **enter** a ramp tile from the
 * low-side neighbor (opposite `rampDir`), walking toward the solid. Descent from a block
 * top to the floor is only allowed onto an adjacent ramp that faces that solid.
 *
 * Floor steps use **cardinal neighbors only** (no diagonal BFS edges): diagonal graph moves
 * still produced straight-line motion between tile centers that could pass through
 * corner-blocking geometry; cardinals keep each segment axis-aligned in XZ.
 */
function referencePathfind(
  goalProbe: boolean,
  sx: number,
  sz: number,
  startLayer: 0 | 1,
  tx: number,
  tz: number,
  goalLayer: 0 | 1,
  placed: ReadonlyMap<string, TerrainProps>,
  extraWalkable: ExtraWalkableRef,
  roomId: string,
  baseRemoved?: ReadonlySet<string> | null,
  moverCtx?: PathfindMoverContext | null,
  noWalkFloor?: ReadonlySet<string> | null
): { x: number; z: number; layer: 0 | 1 }[] | null {
  const fw = (x: number, z: number): boolean =>
    moverCtx
      ? floorWalkableTerrainForMover(
          x,
          z,
          placed,
          extraWalkable,
          roomId,
          baseRemoved ?? null,
          moverCtx.address,
          moverCtx.nowMs,
          noWalkFloor
        )
      : floorWalkableTerrain(
          x,
          z,
          placed,
          extraWalkable,
          roomId,
          baseRemoved,
          noWalkFloor
        );

  const isValidTerrainGoalLocal = (
    gx: number,
    gz: number,
    gl: 0 | 1
  ): boolean => {
    if (gl === 0) return fw(gx, gz);
    return level1SurfaceOpen(placed, gx, gz);
  };

  if (!isValidTerrainGoalLocal(tx, tz, goalLayer)) {
    return null;
  }
  if (startLayer === 0) {
    if (!fw(sx, sz)) return null;
  } else {
    if (!level1SurfaceOpen(placed, sx, sz)) return null;
  }

  const startKey = terrainNodeId(sx, sz, startLayer);
  const goalKey = terrainNodeId(tx, tz, goalLayer);

  // A* (unit step cost, Manhattan heuristic): every move is one cardinal tile step, so the
  // heuristic is consistent and the result is still a shortest route, while far goals in big
  // rooms explore a fraction of the tiles a plain BFS would.
  const heuristic = (x: number, z: number): number =>
    Math.abs(x - tx) + Math.abs(z - tz);
  const open = new TerrainOpenHeap();
  const gScore = new Map<number, number>();
  const closed = new Set<number>();
  const cameFrom = new Map<number, number | null>();
  cameFrom.set(startKey, null);
  gScore.set(startKey, 0);
  open.push({ x: sx, z: sz, layer: startLayer, g: 0, f: heuristic(sx, sz) });
  const relax = (
    nk: number,
    nx: number,
    nz: number,
    layer: 0 | 1,
    fromKey: number,
    g: number
  ): void => {
    if (closed.has(nk)) return;
    const prev = gScore.get(nk);
    if (prev !== undefined && prev <= g) return;
    gScore.set(nk, g);
    cameFrom.set(nk, fromKey);
    open.push({ x: nx, z: nz, layer, g, f: g + heuristic(nx, nz) });
  };
  /** Emit every node one step from (cx, cz, clayer); `skip` prunes before the costly checks. */
  const expand = (
    cx: number,
    cz: number,
    clayer: 0 | 1,
    visit: (nk: number, nx: number, nz: number, layer: 0 | 1) => void,
    skip: (nk: number) => boolean
  ): void => {
    if (clayer === 0) {
      const pCurFloor = floorLevelTerrain(placed, cx, cz);
      for (const [dx, dz] of DIRS4) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!isWalkableTile(nx, nz, extraWalkable, roomId, baseRemoved, noWalkFloor)) continue;
        const n0 = terrainNodeId(nx, nz, 0);
        if (skip(n0)) continue;
        if (!fw(nx, nz)) continue;
        const pTarget = floorLevelTerrain(placed, nx, nz);
        if (
          pCurFloor?.ramp &&
          !canLeaveRampToFloorNeighbor(
            cx,
            cz,
            pCurFloor,
            nx,
            nz,
            pTarget
          )
        ) {
          continue;
        }
        if (
          pTarget?.ramp &&
          !canEnterRampFrom(cx, cz, nx, nz, pTarget)
        ) {
          continue;
        }
        visit(n0, nx, nz, 0);
      }

      const pr = pCurFloor;
      if (pr?.ramp) {
        const dir = RAMP_NEIGHBOR[pr.rampDir & 3]!;
        const nx = cx + dir[0]!;
        const nz = cz + dir[1]!;
        const np = floorLevelTerrain(placed, nx, nz);
        if (isSolidTerrain(np) && level1SurfaceOpen(placed, nx, nz)) {
          const topKey = terrainNodeId(nx, nz, 1);
          visit(topKey, nx, nz, 1);
        }
      }
    } else {
      const pHere = floorLevelTerrain(placed, cx, cz);
      if (!isSolidTerrain(pHere)) return;
      const h0 = terrainObstacleHeight(pHere);

      for (const [dx, dz] of RAMP_NEIGHBOR) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!isWalkableTile(nx, nz, extraWalkable, roomId, baseRemoved, noWalkFloor)) continue;
        const pN = floorLevelTerrain(placed, nx, nz);
        if (fw(nx, nz) && rampFacesSolid(pN, nx, nz, cx, cz)) {
          const fk = terrainNodeId(nx, nz, 0);
          visit(fk, nx, nz, 0);
        }
        if (isSolidTerrain(pN) && level1SurfaceOpen(placed, nx, nz)) {
          if (terrainObstacleHeight(pN) === h0) {
            const tk = terrainNodeId(nx, nz, 1);
            visit(tk, nx, nz, 1);
          }
        }
      }
    }
  };

  // Goal-side probe, stepped alongside the A*: a flood out from the goal with the same
  // moves. If it runs dry without meeting the start, the goal sits in a closed pocket (a
  // block top with no ramp, a walled-off patch) and we stop at once, instead of the A*
  // draining every tile reachable from the start (~140 ms in the Commons) on each click.
  // Moves are symmetric (floor steps, ramps up/down, level-1 steps), so the pocket the
  // goal can reach is exactly the set of tiles that can reach the goal.
  let probeActive = goalProbe && startKey !== goalKey;
  const probeSeen = new Set<number>([goalKey]);
  const probeQueue: { x: number; z: number; layer: 0 | 1 }[] = [
    { x: tx, z: tz, layer: goalLayer },
  ];
  let probeHead = 0;
  const probeVisit = (nk: number, nx: number, nz: number, layer: 0 | 1): void => {
    if (probeSeen.has(nk)) return;
    probeSeen.add(nk);
    if (nk === startKey) {
      probeActive = false;
      return;
    }
    probeQueue.push({ x: nx, z: nz, layer });
  };
  const probeSkip = (nk: number): boolean => probeSeen.has(nk);

  let steps = 0;

  while (open.size > 0) {
    if (++steps > PATHFIND_MAX_STEPS) return null;
    const cur = open.pop()!;
    const ck = terrainNodeId(cur.x, cur.z, cur.layer);
    if (closed.has(ck) || gScore.get(ck) !== cur.g) continue;
    closed.add(ck);
    if (ck === goalKey) {
      const out: { x: number; z: number; layer: 0 | 1 }[] = [];
      let k: number | null = ck;
      while (k !== null) {
        out.push(terrainNodeFromId(k));
        k = cameFrom.get(k) ?? null;
      }
      out.reverse();
      return out;
    }

    if (probeActive) {
      if (probeHead >= probeQueue.length) return null;
      const pn = probeQueue[probeHead++]!;
      expand(pn.x, pn.z, pn.layer, probeVisit, probeSkip);
      if (probeSeen.size > PATHFIND_GOAL_PROBE_MAX) probeActive = false;
    }
    expand(
      cur.x,
      cur.z,
      cur.layer,
      (nk, nx, nz, layer) => relax(nk, nx, nz, layer, ck, cur.g + 1),
      (nk) => closed.has(nk)
    );
  }
  return null;
}
