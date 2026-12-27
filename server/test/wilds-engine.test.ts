import assert from "node:assert/strict";
import test from "node:test";

import {
  ENEMIES,
  ITEMS,
  NODES,
  PLAYER_COMBAT,
  DODGE_RTT_CAP_MS,
  GATHER_XP,
  MAX_LEVEL,
  xpMultiplier,
  xpToNext,
  type Inventory,
  type ItemId,
} from "../src/wilds/defs.js";
import { ENEMY_HEAL_GRACE_MS, type WildsHost, type WildsOutMsg } from "../src/wilds/engine.js";
import {
  WILDS_CAMP_STONE,
  WILDS_CAMPFIRE,
  WILDS_HUB_DOOR,
  WILDS_SPAWN,
  ZONES,
  inRect,
  regionAt,
  wildsStaticBlockedTiles,
  type ZoneDef,
} from "../src/wilds/layout.js";
import { PODIUM_MIN_ENTRANTS, type WildsProgressEvent } from "../src/wilds/progress.js";
import { RANKED_ABANDON_MS, utcDay, type RankedResult } from "../src/wilds/ranked.js";
import { addXp, freshRun, sanitizeProfile, type RunState } from "../src/wilds/run.js";
import { WildsWorld, migrateWildsSnapshot, type WildsSnapshot } from "../src/wilds/world.js";

type Pose = { x: number; z: number; moving: boolean };
type Sent = { to: string | "*"; room: string; msg: WildsOutMsg };

const Z1 = ZONES[0]!;
const Z2 = ZONES[1]!;
const Z3 = ZONES[2]!;
const Z4 = ZONES[3]!;
const Z5 = ZONES[4]!;
const ZL = ZONES[ZONES.length - 1]!;
const k = (x: number, z: number) => `${x},${z}`;

function profile(inv: Inventory = {}, hp = 100, run: Partial<RunState> = {}) {
  return { inv, hp, run: { ...freshRun(), ...run } };
}

function snap(profiles: WildsSnapshot["profiles"], zones: WildsSnapshot["zones"] = {}): WildsSnapshot {
  return { version: 2, profiles, zones };
}

/** A whole Wilds with fake rooms: one pose per player, in whichever zone they stand. */
function makeWorld(snapshot: WildsSnapshot | null = null) {
  let now = 1_000_000;
  let rngSeq: number[] = [];
  const where = new Map<string, string>();
  const poses = new Map<string, Pose>();
  const sent: Sent[] = [];
  const blocks = new Map<string, Map<string, number>>();
  const raised: string[] = [];
  const travels: string[] = [];
  const notified: Array<{ to: string; msg: WildsOutMsg }> = [];
  const progress: Array<{ who: string } & WildsProgressEvent> = [];
  let world!: WildsWorld;

  const hostFor = (zone: ZoneDef): WildsHost => {
    const blocked = new Set(wildsStaticBlockedTiles(zone).map((t) => k(t.x, t.z)));
    const roomBlocks = new Map<string, number>();
    blocks.set(zone.roomId, roomBlocks);
    const b = zone.bounds;
    const walkable = (x: number, z: number) =>
      x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && !blocked.has(k(x, z));
    return {
      now: () => now,
      rng: () => (rngSeq.length ? rngSeq.shift()! : 0.5),
      players: () =>
        [...poses]
          .filter(([a]) => where.get(a) === zone.roomId)
          .map(([address, p]) => ({ address, ...p })),
      isFloorWalkable: walkable,
      hasBlock: (x, z) => roomBlocks.has(`${x},${z},0`),
      topBlockKey: (x, z) => (roomBlocks.has(`${x},${z},0`) ? `${x},${z},0` : null),
      send: (to, msg) => sent.push({ to, room: zone.roomId, msg }),
      broadcast: (msg) => sent.push({ to: "*", room: zone.roomId, msg }),
      // Real pathfinding cannot cross a wall: only walk within the same region.
      walkTo: (address, x, z) => {
        const p = poses.get(address);
        if (!p || !walkable(x, z)) return false;
        if (!zone.open && regionAt(x) !== regionAt(Math.round(p.x))) return false;
        poses.set(address, { x, z, moving: false });
        return true;
      },
      teleportInRoom: (address, x, z) => poses.set(address, { x, z, moving: false }),
      sendToOverspace: (address) => {
        raised.push(address);
        where.delete(address);
        poses.delete(address);
      },
      travelToZone: (address, roomId, x, z) => {
        travels.push(roomId);
        where.set(address, roomId);
        poses.set(address, { x, z, moving: false });
        world.engine(roomId)!.onEnter(address);
      },
      placeBlock: (x, z, color) => {
        const key = `${x},${z},0`;
        if (roomBlocks.has(key)) return null;
        roomBlocks.set(key, color);
        return key;
      },
      removeBlock: (key) => roomBlocks.delete(key),
      persist: () => {},
    };
  };
  world = new WildsWorld(hostFor, snapshot, 0, {
    notify: (to, msg) => notified.push({ to, msg }),
    graveFastTravel: false,
    progress: (who, ev) => progress.push({ who, ...ev }),
  });

  return {
    world,
    poses,
    where,
    sent,
    blocks,
    raised,
    travels,
    notified,
    progress,
    did: (who: string, type: WildsProgressEvent["type"]) =>
      progress.filter((e) => e.who === who && e.type === type),
    eng: (zone: ZoneDef = Z1) => world.engine(zone.roomId)!,
    enter(address: string, x: number, z: number, zone: ZoneDef = Z1) {
      where.set(address, zone.roomId);
      poses.set(address, { x, z, moving: false });
      world.engine(zone.roomId)!.onEnter(address);
    },
    move(address: string, x: number, z: number) {
      poses.set(address, { x, z, moving: false });
    },
    send(address: string, msg: Record<string, unknown>) {
      world.engine(where.get(address)!)!.handleMessage(address, msg);
    },
    advance(ms: number, step = 100) {
      for (let t = 0; t < ms; t += step) {
        now += step;
        for (const e of world.allEngines()) e.tick();
      }
    },
    setRng(seq: number[]) {
      rngSeq = [...seq];
    },
    get now() {
      return now;
    },
  };
}
type W = ReturnType<typeof makeWorld>;

function lastSelf(w: W, addr: string) {
  for (let i = w.sent.length - 1; i >= 0; i--) {
    const m = w.sent[i]!.msg;
    if (w.sent[i]!.to === addr && (m.type === "wildsSelf" || m.type === "wildsWelcome")) return m.self;
  }
  return null;
}

function telegraphs(w: W, zone: ZoneDef = Z1) {
  return w.sent
    .filter((s) => s.room === zone.roomId && s.msg.type === "wildsTelegraph")
    .map((s) => s.msg as Extract<WildsOutMsg, { type: "wildsTelegraph" }>);
}

function waitForTelegraph(w: W, zone: ZoneDef = Z1, after = 0) {
  for (let i = 0; i < 60; i++) {
    w.advance(100);
    const t = telegraphs(w, zone);
    if (t.length > after) return t[after]!;
  }
  throw new Error("enemy never attacked");
}

function playerHits(w: W) {
  return w.sent.filter((s) => s.msg.type === "wildsHit" && s.msg.target === "player");
}

const seedOf = (zone: ZoneDef, id: string) => {
  const s = zone.enemies.find((e) => e.id === id) ?? zone.nodes.find((n) => n.id === id);
  assert.ok(s, `no seed ${id}`);
  return s!;
};

const TREE = seedOf(Z1, "tree:-13,-9");

// ---------------------------------------------------------------------------- layout

for (const zone of ZONES) {
  test(`zone ${zone.index} (${zone.name}): seeds are valid and every step is reachable and payable`, () => {
    const B = zone.bounds;
    const inB = (x: number, z: number) => x >= B.minX && x <= B.maxX && z >= B.minZ && z <= B.maxZ;
    const blocked = new Set(wildsStaticBlockedTiles(zone).map((t) => k(t.x, t.z)));
    const water = new Set(zone.water.map(([x, z]) => k(x, z)));
    const walls = new Set(zone.walls.map((t) => k(t.x, t.z)));
    const taken = new Map<string, string>();
    const claim = (id: string, x: number, z: number) => {
      assert.ok(inB(x, z), `${id} out of bounds`);
      assert.ok(!taken.has(k(x, z)), `${id} overlaps ${taken.get(k(x, z))}`);
      taken.set(k(x, z), id);
    };
    for (const n of zone.nodes) {
      claim(n.id, n.x, n.z);
      assert.ok(!walls.has(k(n.x, n.z)), `${n.id} on a wall`);
      assert.equal(water.has(k(n.x, n.z)), n.kind === "fishingSpot", `${n.id} water placement`);
    }
    for (const g of zone.gates) claim(g.id, g.x, g.z);
    claim(zone.waystone.id, zone.waystone.x, zone.waystone.z);
    for (const e of zone.enemies) {
      claim(e.id, e.x, e.z);
      assert.ok(!blocked.has(k(e.x, e.z)), `${e.id} on a blocked tile`);
      assert.ok(
        Math.max(Math.abs(e.x - WILDS_SPAWN.x), Math.abs(e.z - WILDS_SPAWN.z)) > 2,
        `${e.id} too close to spawn`
      );
      assert.ok(!inRect(zone.safe, e.x, e.z), `${e.id} inside the safe camp`);
    }
    // The camp is the entrance: spawn, the hub door and the campfire are in it.
    assert.ok(inRect(zone.safe, WILDS_SPAWN.x, WILDS_SPAWN.z), "spawn outside camp");
    assert.ok(inRect(zone.safe, WILDS_HUB_DOOR.x, WILDS_HUB_DOOR.z), "hub door outside camp");
    assert.ok(inRect(zone.safe, WILDS_CAMPFIRE.x, WILDS_CAMPFIRE.z), "campfire outside camp");

    const flood = (sx: number, sz: number) => {
      const seen = new Set([k(sx, sz)]);
      const q: Array<[number, number]> = [[sx, sz]];
      while (q.length) {
        const [x, z] = q.shift()!;
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = x + dx;
          const nz = z + dz;
          if (!inB(nx, nz) || blocked.has(k(nx, nz)) || seen.has(k(nx, nz))) continue;
          seen.add(k(nx, nz));
          q.push([nx, nz]);
        }
      }
      return seen;
    };
    // Skeleton zones: one region per wall. Open zones: one region, everything from spawn.
    const regionOf = (x: number) => (zone.open ? 0 : regionAt(x));
    const reach = [flood(WILDS_SPAWN.x, WILDS_SPAWN.z)];
    if (!zone.open) {
      for (const n of [1, 2]) {
        const fwd = zone.gates.find((g) => g.kind === "barrier" && g.toRegion === n)!;
        assert.ok(!blocked.has(k(fwd.toX, fwd.toZ)), `${fwd.id} lands on a blocked tile`);
        reach[n] = flood(fwd.toX, fwd.toZ);
      }
    } else {
      assert.equal(zone.gates.length, 0, "open zones have no barriers");
    }
    const touchable = (x: number, z: number, region: number) => {
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) if (reach[region]!.has(k(x + dx, z + dz))) return true;
      return false;
    };
    for (const n of zone.nodes) assert.ok(touchable(n.x, n.z, regionOf(n.x)), `${n.id} unreachable`);
    for (const g of zone.gates) assert.ok(touchable(g.x, g.z, regionOf(g.x)), `${g.id} unreachable`);
    for (const e of zone.enemies) assert.ok(reach[regionOf(e.x)]!.has(k(e.x, e.z)), `${e.id} walled in`);
    const lastRegion = zone.open ? 0 : 2;
    assert.ok(touchable(zone.waystone.x, zone.waystone.z, lastRegion), "waystone unreachable");
    assert.ok(touchable(WILDS_CAMPFIRE.x, WILDS_CAMPFIRE.z, 0), "campfire unreachable");

    // Each barrier / attunement is payable with what the zone provides, incl. an enemy drop.
    const tolls: Array<{ name: string; cost: Inventory; from: number }> = [
      ...zone.gates
        .filter((g) => g.kind === "barrier")
        .map((g) => ({ name: g.name, cost: g.cost, from: zone.open ? 0 : g.toRegion - 1 })),
      ...(zone.waystone.cost ? [{ name: zone.waystone.name, cost: zone.waystone.cost, from: lastRegion }] : []),
    ];
    if (zone.open) assert.ok(zone.waystone.cost, "open zones attune their waystone");
    for (const t of tolls) {
      const inFrom = (x: number) => (zone.open ? true : regionOf(x) === t.from);
      const have = new Set<ItemId>();
      for (const n of zone.nodes) if (inFrom(n.x)) for (const y of NODES[n.kind].yields) have.add(y.item);
      for (const e of zone.enemies) if (inFrom(e.x)) for (const d of ENEMIES[e.kind].drops) have.add(d.item);
      for (const item of Object.keys(t.cost) as ItemId[]) {
        assert.ok(have.has(item), `${t.name} needs ${ITEMS[item].name}, not found`);
      }
      const fromDrops = (Object.keys(t.cost) as ItemId[]).some((item) =>
        zone.enemies.some((e) => inFrom(e.x) && ENEMIES[e.kind].drops.some((d) => d.item === item))
      );
      assert.ok(fromDrops, `${t.name} should need at least one enemy drop`);
    }
  });
}

test("enemies get stronger zone by zone", () => {
  const avgHp = (zone: ZoneDef) =>
    zone.enemies.reduce((a, e) => a + ENEMIES[e.kind].maxHp, 0) / zone.enemies.length;
  for (let i = 1; i < ZONES.length; i++) {
    assert.ok(avgHp(ZONES[i]!) > avgHp(ZONES[i - 1]!), `zone ${i + 1} not tougher`);
  }
});

// ---------------------------------------------------------------------------- gathering / building

test("gathering a tree yields wood every cycle while standing next to it", () => {
  const w = makeWorld();
  w.enter("A", TREE.x + 1, TREE.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "node", id: TREE.id } });
  w.advance(NODES.tree.cycleMs * 2 + 300);
  assert.equal(lastSelf(w, "A")?.inv.wood, 2);
});

test("engaging a far node walks the player next to it", () => {
  const w = makeWorld();
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "node", id: TREE.id } });
  w.advance(200);
  const p = w.poses.get("A")!;
  assert.ok(Math.max(Math.abs(p.x - TREE.x), Math.abs(p.z - TREE.z)) <= 1);
});

test("a manual walk cancels gathering", () => {
  const w = makeWorld();
  w.enter("A", TREE.x + 1, TREE.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "node", id: TREE.id } });
  w.advance(500);
  w.eng().onManualMove("A");
  w.advance(NODES.tree.cycleMs + 500);
  assert.equal(lastSelf(w, "A")?.inv.wood ?? 0, 0);
});

test("building is off by default: place and remove are ignored", () => {
  const w = makeWorld(snap({ A: profile({ wood: 3 }) }));
  w.enter("A", -14, 4);
  w.advance(100);
  assert.equal(w.eng().buildingEnabled, false);
  w.send("A", { type: "wildsPlace", recipe: "woodBlock", x: -13, z: 4 });
  w.advance(100);
  assert.ok(!w.blocks.get(Z1.roomId)!.has("-13,4,0"));
  assert.equal(lastSelf(w, "A")?.inv.wood, 3);
});

test("placing a block spends resources; removing refunds half; others cannot remove it", () => {
  const w = makeWorld(snap({ A: profile({ wood: 3 }) }));
  w.eng().buildingEnabled = true;
  w.enter("A", -14, 4);
  w.enter("B", -14, 3);
  w.advance(100);
  w.send("A", { type: "wildsPlace", recipe: "woodBlock", x: -13, z: 4 });
  const blocks = w.blocks.get(Z1.roomId)!;
  assert.ok(blocks.has("-13,4,0"));
  assert.equal(lastSelf(w, "A")?.inv.wood ?? 0, 1);
  w.send("A", { type: "wildsPlace", recipe: "woodBlock", x: -12, z: 4 });
  assert.ok(!blocks.has("-12,4,0"), "cannot afford a second block");
  w.send("B", { type: "wildsRemove", x: -13, z: 4 });
  w.advance(100);
  assert.ok(blocks.has("-13,4,0"));
  w.send("A", { type: "wildsRemove", x: -13, z: 4 });
  w.advance(100);
  assert.ok(!blocks.has("-13,4,0"));
  assert.equal(lastSelf(w, "A")?.inv.wood, 2);
});

// ---------------------------------------------------------------------------- cooking / food

test("the campfire turns raw fish into cooked fish, one per cycle", () => {
  const w = makeWorld(snap({ A: profile({ fish: 2 }) }));
  w.enter("A", WILDS_CAMPFIRE.x - 1, WILDS_CAMPFIRE.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "node", id: "campfire" } });
  w.advance(NODES.campfire.cycleMs * 2 + 400);
  const self = lastSelf(w, "A")!;
  assert.equal(self.inv.cookedFish, 2);
  assert.equal(self.inv.fish ?? 0, 0);
  assert.equal(self.engage, null, "stops when out of fish");
});

test("eating cooked fish heals, has a cooldown, and raw fish cannot be eaten", () => {
  const w = makeWorld(snap({ A: profile({ cookedFish: 3, fish: 1 }, 40) }));
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(100);
  w.send("A", { type: "wildsEat" });
  assert.equal(lastSelf(w, "A")!.hp, 70);
  w.send("A", { type: "wildsEat" });
  assert.equal(lastSelf(w, "A")!.hp, 70, "cooldown");
  w.advance(4100);
  w.send("A", { type: "wildsEat" });
  assert.equal(lastSelf(w, "A")!.hp, 100);
  assert.equal(lastSelf(w, "A")!.inv.cookedFish, 1);

  const w2 = makeWorld(snap({ B: profile({ fish: 3 }, 40) }));
  w2.enter("B", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w2.send("B", { type: "wildsEat" });
  assert.equal(w2.world.profile("B").inv.fish, 3);
  assert.ok(w2.sent.some((s) => s.msg.type === "wildsNotice" && /Cook/.test(s.msg.text)));
});

// ---------------------------------------------------------------------------- combat

const SLIME = seedOf(Z1, "slime:-8,-4");

function duel(rttMs: number, run: Partial<RunState> = {}, hp = 100) {
  const w = makeWorld(snap({ A: profile({}, hp, { reached: 1, picked: [1], ...run }) }));
  w.enter("A", SLIME.x + 1, SLIME.z);
  w.eng()._debug().players.get("A")!.rttMs = rttMs;
  return w;
}

test("standing in a telegraph takes damage", () => {
  const w = duel(0);
  waitForTelegraph(w);
  w.advance(ENEMIES.slime.windupMs + 200);
  assert.ok(lastSelf(w, "A")!.hp < PLAYER_COMBAT.maxHp);
});

test("lag compensation: a high-ping dodge after the server wind-up still counts", () => {
  const rtt = 180;
  const w = duel(rtt);
  waitForTelegraph(w);
  w.advance(ENEMIES.slime.windupMs + rtt - 60);
  w.move("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(400);
  assert.equal(playerHits(w).length, 0);
});

test("lag compensation is capped", () => {
  const w = duel(5000);
  waitForTelegraph(w);
  w.advance(ENEMIES.slime.windupMs + DODGE_RTT_CAP_MS + 200);
  w.move("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(200);
  assert.equal(playerHits(w).length, 1);
});

test("killing an enemy drops loot for the top damage dealer, picked up automatically", () => {
  const w = duel(0);
  w.eng()._debug().players.get("A")!.prof.hp = 10_000;
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(15_000);
  assert.equal(w.eng()._debug().enemies.get(SLIME.id)!.alive, false);
  assert.ok((w.world.profile("A").inv.gel ?? 0) >= 1);
});

function swings(w: W) {
  return w.sent.filter((s) => s.msg.type === "wildsSwing").length;
}

test("a sidestep mid-fight keeps the target: no swings while walking, the fight resumes where you stop", () => {
  const w = duel(0);
  w.eng()._debug().players.get("A")!.prof.hp = 10_000;
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(1500);
  const before = swings(w);
  assert.ok(before >= 1);
  // Dodge to the other side of the slime by hand.
  w.eng().onManualMove("A");
  const e = w.eng()._debug().enemies.get(SLIME.id)!;
  w.poses.set("A", { x: e.x - 1, z: e.z, moving: true });
  w.advance(2000);
  assert.equal(swings(w), before, "no swings while walking");
  assert.equal(lastSelf(w, "A")?.engage?.kind, "enemy");
  w.move("A", e.x - 1, e.z);
  w.advance(2000);
  assert.ok(swings(w) > before, "fighting again after stopping");
});

test("a sidestep that ends far away drops the fight", () => {
  const w = duel(0);
  w.eng()._debug().players.get("A")!.prof.hp = 10_000;
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(1500);
  w.eng().onManualMove("A");
  w.move("A", SLIME.x + 6, SLIME.z);
  w.advance(300);
  assert.equal(lastSelf(w, "A")?.engage ?? null, null);
});

test("a hurt enemy keeps its damage for a grace period after you run, then heals", () => {
  const w = duel(0);
  w.eng()._debug().players.get("A")!.prof.hp = 10_000;
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(1500);
  const e = w.eng()._debug().enemies.get(SLIME.id)!;
  assert.ok(e.alive && e.hp < ENEMIES.slime.maxHp);
  const hurt = e.hp;
  w.eng().onManualMove("A");
  w.move("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(ENEMY_HEAL_GRACE_MS - 1500);
  assert.equal(e.hp, hurt, "still hurt a few seconds later");
  w.advance(2500);
  assert.equal(e.hp, ENEMIES.slime.maxHp);
});

test("Mire toads telegraph a straight line toward you", () => {
  const toad = seedOf(Z2, "toad:-8,-3");
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 2, picked: [1, 2] }) }));
  w.enter("A", toad.x, toad.z + 3, Z2);
  const t = waitForTelegraph(w, Z2);
  assert.deepEqual(
    t.tiles.map(([x, z]) => k(x, z)).sort(),
    [k(toad.x, toad.z + 1), k(toad.x, toad.z + 2), k(toad.x, toad.z + 3)].sort()
  );
});

test("Mire wisps burst in a ring: stepping in close dodges it", () => {
  const wisp = seedOf(Z2, "wisp:0,-2");
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 2, picked: [1, 2] }) }));
  w.enter("A", wisp.x + 2, wisp.z, Z2);
  const t = waitForTelegraph(w, Z2);
  const tiles = new Set(t.tiles.map(([x, z]) => k(x, z)));
  assert.ok(tiles.has(k(wisp.x + 2, wisp.z)));
  assert.ok(!tiles.has(k(wisp.x + 1, wisp.z)), "adjacent tile is the safe spot");
  w.move("A", wisp.x + 1, wisp.z);
  w.advance(ENEMIES.wisp.windupMs + 300);
  assert.equal(playerHits(w).length, 0);
});

test("Crystal golems slam a cross, then a second telegraph re-aimed at you", () => {
  const golem = seedOf(Z3, "golem:1,-3");
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 3, picked: [1, 2, 3] }) }));
  w.enter("A", golem.x, golem.z + 2, Z3);
  const first = waitForTelegraph(w, Z3);
  assert.ok(first.tiles.some(([x, z]) => x === golem.x + 3 && z === golem.z), "cross arm");
  w.move("A", golem.x + 1, golem.z + 2); // out of the cross
  w.advance(ENEMIES.golem.windupMs + 100);
  const second = telegraphs(w, Z3)[1];
  assert.ok(second, "follow-up telegraph");
  const tiles = new Set(second!.tiles.map(([x, z]) => k(x, z)));
  assert.ok(tiles.has(k(golem.x + 1, golem.z + 2)), "follow-up lands where you stepped");
});

test("Ember imps attack from range without closing in", () => {
  const imp = seedOf(Z4, "imp:-8,-2");
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 4, picked: [1, 2, 3, 4] }) }));
  w.enter("A", imp.x + 4, imp.z + 1, Z4);
  const t = waitForTelegraph(w, Z4);
  const e = w.eng(Z4)._debug().enemies.get(imp.id)!;
  assert.equal(Math.max(Math.abs(e.x - (imp.x + 4)), Math.abs(e.z - (imp.z + 1))), 4);
  assert.ok(t.tiles.some(([x, z]) => x === imp.x + 4 && z === imp.z + 1));
});

// ---------------------------------------------------------------------------- abilities

test("entering a zone offers three abilities once per run; picking applies it", () => {
  const w = makeWorld();
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(100);
  const offer = lastSelf(w, "A")!.run.offer!;
  assert.equal(offer.length, 3);
  assert.equal(new Set(offer).size, 3);
  w.send("A", { type: "wildsPickAbility", id: offer[0] });
  assert.equal(lastSelf(w, "A")!.run.offer, null);
  assert.equal(lastSelf(w, "A")!.run.abilities[offer[0]!], 1);
  // Re-entering the same zone in the same run: no second pick.
  w.eng().onLeave("A");
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  assert.equal(lastSelf(w, "A")!.run.offer, null);
});

test("an ability that is not on offer is ignored; Hearty raises max HP filled", () => {
  const w = makeWorld(
    snap({ A: profile({}, 100, { reached: 1, offer: { zone: 1, options: ["hearty", "sharp", "quick"] } }) })
  );
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(100);
  w.send("A", { type: "wildsPickAbility", id: "reach" });
  assert.deepEqual(lastSelf(w, "A")!.run.offer, ["hearty", "sharp", "quick"]);
  w.send("A", { type: "wildsPickAbility", id: "hearty" });
  assert.equal(lastSelf(w, "A")!.maxHp, 125);
  assert.equal(lastSelf(w, "A")!.hp, 125);
});

test("Frost Aura stretches enemy wind-ups near you", () => {
  const w = duel(0, { abilities: { frost: 1 } });
  const t = waitForTelegraph(w);
  assert.equal(t.windupMs, Math.round(ENEMIES.slime.windupMs * 1.25));
});

test("Hex Pulse fights from two tiles away", () => {
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 1, picked: [1], abilities: { reach: 1 } }) }));
  w.enter("A", SLIME.x, SLIME.z + 2);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(500);
  assert.ok(w.sent.some((s) => s.msg.type === "wildsSwing"), "swung");
});

// ---------------------------------------------------------------------------- barriers / waystones / runs

const B1 = Z1.gates.find((g) => g.id === "gate:z1:b1:fwd")!;
const B1_BACK = Z1.gates.find((g) => g.id === "gate:z1:b1:back")!;

test("a barrier charges once per run, then lets you through both ways for free", () => {
  const w = makeWorld(snap({ A: profile({ wood: 7, stone: 3, gel: 2 }, 100, { reached: 1, picked: [1] }) }));
  w.enter("A", B1.x - 1, B1.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "gate", id: B1.id } });
  w.advance(100);
  assert.deepEqual(w.poses.get("A"), { x: B1.toX, z: B1.toZ, moving: false });
  assert.deepEqual(w.world.profile("A").inv, { wood: 1 });
  assert.ok(w.world.profile("A").run.unlocked.includes(B1.unlockId));
  w.send("A", { type: "wildsEngage", target: { kind: "gate", id: B1_BACK.id } });
  w.advance(100);
  assert.equal(regionAt(w.poses.get("A")!.x), 0);
  w.send("A", { type: "wildsEngage", target: { kind: "gate", id: B1.id } });
  w.advance(100);
  assert.equal(regionAt(w.poses.get("A")!.x), 1);
  assert.deepEqual(w.world.profile("A").inv, { wood: 1 }, "no second charge");
});

test("a barrier refuses when you cannot pay", () => {
  const w = makeWorld();
  w.enter("A", B1.x - 1, B1.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "gate", id: B1.id } });
  w.advance(100);
  assert.deepEqual(w.poses.get("A"), { x: B1.x - 1, z: B1.z, moving: false });
});

test("the waystone takes you to the next zone, which then accepts you; the room menu cannot skip", () => {
  const ws = Z1.waystone;
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 1, picked: [1] }) }));
  assert.equal(w.world.canEnter("A", Z2.roomId), false);
  w.enter("A", ws.x - 1, ws.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "waystone", id: ws.id } });
  w.advance(100);
  assert.deepEqual(w.travels, [Z2.roomId]);
  assert.equal(w.where.get("A"), Z2.roomId);
  assert.equal(w.world.canEnter("A", Z2.roomId), true);
  assert.equal(w.world.canEnter("A", Z3.roomId), false);
  assert.equal(lastSelf(w, "A")!.run.zone, 2);
  assert.equal(lastSelf(w, "A")!.run.offer!.length, 3, "new zone, new pick");
});

test("the summit waystone clears the Wilds for good; the run carries on and you stay", () => {
  const ws = ZL.waystone;
  const w = makeWorld(
    snap({
      A: profile({ horn: 2, stormFeather: 4, thunderCore: 2 }, 100, {
        reached: ZL.index,
        picked: ZONES.map((z) => z.index),
        abilities: { sharp: 2 },
      }),
    })
  );
  w.enter("A", ws.x - 1, ws.z, ZL);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "waystone", id: ws.id } });
  w.advance(100);
  assert.deepEqual(w.raised, [], "no trip home");
  const cleared = w.sent.find((s) => s.msg.type === "wildsCleared")?.msg;
  assert.deepEqual(cleared, { type: "wildsCleared", abilities: 2, first: true });
  const prof = w.world.profile("A");
  assert.equal(prof.cleared, true);
  assert.deepEqual(prof.run.abilities, { sharp: 2 }, "abilities kept");
  assert.deepEqual(prof.inv, { horn: 2 }, "attunement paid, rest kept");
  assert.equal(lastSelf(w, "A")!.cleared, true);

  // Again: just a reminder, no second celebration.
  w.send("A", { type: "wildsEngage", target: { kind: "waystone", id: ws.id } });
  w.advance(100);
  assert.equal(w.sent.filter((s) => s.msg.type === "wildsCleared").length, 1);
});

test("a knockout drops the bag as a grave, ends the run, and the grave is recoverable", () => {
  const w = duel(0, { abilities: { sharp: 1 }, unlocked: [B1.unlockId] }, 1);
  w.world.profile("A").inv = { wood: 5, fish: 2 };
  waitForTelegraph(w);
  w.advance(ENEMIES.slime.windupMs + 400);
  assert.deepEqual(w.raised, ["A"]);
  assert.ok(w.sent.some((s) => s.msg.type === "wildsDeath"));
  const graves = [...w.eng()._debug().bags.values()].filter((b) => b.kind === "grave");
  assert.equal(graves.length, 1);
  assert.deepEqual(graves[0]!.items, { wood: 5, fish: 2 });
  assert.deepEqual(w.world.profile("A").inv, {});
  assert.deepEqual(w.world.profile("A").run, freshRun(), "abilities and unlocks are gone");
  assert.equal(w.world.snapshot().zones[Z1.roomId]!.graves.length, 1);

  w.enter("A", graves[0]!.x, graves[0]!.z);
  w.advance(100);
  assert.deepEqual(w.world.profile("A").inv, { wood: 5, fish: 2 });
  assert.equal(w.eng()._debug().bags.size, 0);
});

/** What the client replays on the island below the Overspace. */
function lastBlow(w: W) {
  const deaths = w.sent.filter((s) => s.msg.type === "wildsDeath");
  assert.equal(deaths.length, 1);
  const { blow } = deaths[0]!.msg as Extract<WildsOutMsg, { type: "wildsDeath" }>;
  assert.ok(blow, "known who did it");
  return blow!;
}

test("a knockout tells which enemy did it, from where, and the tiles it struck", () => {
  const toad = seedOf(Z2, "toad:-8,-3");
  const w = makeWorld(snap({ A: profile({}, 1, { reached: 2, picked: [1, 2] }) }));
  w.enter("A", toad.x, toad.z + 3, Z2);
  const t = waitForTelegraph(w, Z2);
  w.advance(ENEMIES.toad.windupMs + 400);
  assert.deepEqual(w.raised, ["A"]);
  assert.deepEqual(lastBlow(w), {
    enemyId: toad.id,
    kind: "toad",
    x: toad.x,
    z: toad.z,
    strikes: [{ tiles: t.tiles, windupMs: ENEMIES.toad.windupMs }],
  });
});

test("a knockout by the second half of a combo tells both halves", () => {
  const golem = seedOf(Z3, "golem:1,-3");
  const w = makeWorld(snap({ A: profile({}, 1, { reached: 3, picked: [1, 2, 3] }) }));
  w.enter("A", golem.x, golem.z + 2, Z3);
  waitForTelegraph(w, Z3);
  w.move("A", golem.x + 1, golem.z + 2); // out of the cross, and then not out of what follows
  w.advance(ENEMIES.golem.windupMs + ENEMIES.golem.followUp!.windupMs + 500);
  assert.deepEqual(w.raised, ["A"]);
  const blow = lastBlow(w);
  assert.equal(blow.kind, "golem");
  assert.deepEqual(blow.strikes.map((s) => s.windupMs), [ENEMIES.golem.windupMs, ENEMIES.golem.followUp!.windupMs]);
  assert.deepEqual(blow.strikes[1]!.tiles, telegraphs(w, Z3)[1]!.tiles);
  assert.ok(blow.strikes[1]!.tiles.some(([x, z]) => x === golem.x + 1 && z === golem.z + 2));
});

test("the dev panel's knockout is staged with the attack of the enemy asked for", () => {
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 3, picked: [1, 2, 3] }) }));
  const at = WILDS_SPAWN;
  w.enter("A", at.x, at.z, Z3);
  w.send("A", { type: "wildsDevKnockout", enemy: "golem" });
  const blow = lastBlow(w);
  assert.equal(blow.kind, "golem");
  assert.equal(blow.strikes.length, 2);
  for (const s of blow.strikes) assert.ok(s.tiles.some(([x, z]) => x === at.x && z === at.z), "it hits the player");
});

test("someone else cannot loot your grave", () => {
  const w = makeWorld(
    snap(
      {},
      {
        [Z1.roomId]: {
          graves: [
            { id: "grave:1", kind: "grave", owner: "A", x: -12, z: 0, items: { stone: 3 }, expiresAt: 9e15 },
          ],
          blocks: {},
        },
      }
    )
  );
  w.enter("B", -12, 0);
  w.advance(300);
  assert.equal(w.eng()._debug().bags.size, 1);
  assert.deepEqual(w.world.profile("B").inv, {});
});

test("a grave further on (this zone or a later one) lets you through barriers for free", () => {
  const grave = (owner: string, x: number) => ({
    id: "grave:1",
    kind: "grave" as const,
    owner,
    x,
    z: 0,
    items: { iron: 3 },
    expiresAt: 9e15,
  });
  for (const [room, x] of [
    [Z1.roomId, 9],
    [Z3.roomId, -10],
  ] as const) {
    const w = makeWorld(snap({}, { [room]: { graves: [grave("A", x)], blocks: {} } }));
    w.enter("A", B1.x - 1, B1.z);
    w.advance(100);
    w.send("A", { type: "wildsEngage", target: { kind: "gate", id: B1.id } });
    w.advance(100);
    assert.equal(regionAt(w.poses.get("A")!.x), 1, `grave in ${room}`);
    assert.ok(!w.world.profile("A").run.unlocked.includes(B1.unlockId), "waived, not unlocked");
  }
  const w = makeWorld(snap({}, { [Z2.roomId]: { graves: [grave("B", -10)], blocks: {} } }));
  w.enter("A", B1.x - 1, B1.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "gate", id: B1.id } });
  w.advance(100);
  assert.equal(regionAt(w.poses.get("A")!.x), 0, "someone else's grave does not count");
});

test("v1 single-room saves migrate into zone 1", () => {
  const m = migrateWildsSnapshot({
    version: 1,
    players: { A: { inv: { wood: 4 }, hp: 50 } },
    graves: [{ id: "grave:3", kind: "grave", owner: "A", x: 1, z: 1, items: { stone: 1 }, expiresAt: 9e15 }],
    blocks: { "-13,4,0": { owner: "A", recipe: "woodBlock" } },
  })!;
  assert.equal(m.version, 2);
  assert.deepEqual(m.profiles.A!.inv, { wood: 4 });
  assert.equal(m.profiles.A!.hp, 50);
  assert.equal(m.zones[Z1.roomId]!.graves.length, 1);
  const w = makeWorld(m);
  assert.equal(w.world.profile("A").inv.wood, 4);
  assert.equal(w.eng()._debug().bags.size, 1);
});

// ---------------------------------------------------------------------------- hidden experience

test("hidden levels follow a rising curve and stop at the cap", () => {
  const run = freshRun();
  assert.equal(addXp(run, xpToNext(1) + xpToNext(2)), 2);
  assert.equal(run.level, 3);
  assert.equal(run.pendingPicks, 2);
  assert.ok(xpToNext(5) > xpToNext(4));
  addXp(run, 1e9);
  assert.equal(run.level, MAX_LEVEL);
  assert.equal(run.xp, 0);
  assert.equal(addXp(run, 100), 0);
});

test("hidden experience survives a save", () => {
  const p = sanitizeProfile({ inv: {}, hp: 100, run: { reached: 2, xp: 10, level: 4, pendingPicks: 1 } });
  assert.equal(p.run.level, 4);
  assert.equal(p.run.xp, 10);
  assert.equal(p.run.pendingPicks, 1);
});

test("a kill gives experience; a level-up offers an ability and the HUD gets the level but not the cap", () => {
  const w = duel(0, { xp: xpToNext(1) - 1 });
  const d = w.eng()._debug();
  d.players.get("A")!.prof.hp = 10_000;
  d.enemies.get(SLIME.id)!.hp = 1;
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(1000);
  assert.equal(d.enemies.get(SLIME.id)!.alive, false);
  assert.equal(w.world.profile("A").run.level, 2);
  const self = lastSelf(w, "A")!;
  assert.equal(self.run.offerKind, "level");
  assert.equal(self.run.offer?.length, 3);
  assert.equal(self.run.level, 2);
  assert.equal(self.run.xpNext, xpToNext(2));
  assert.ok(!JSON.stringify(self).includes("MAX"), "the cap is never named");
  assert.ok(w.sent.some((s) => s.to === "A" && s.msg.type === "wildsXp" && s.msg.amount === ENEMIES.slime.xp));
  assert.ok(w.sent.some((s) => s.msg.type === "wildsFx" && s.msg.fx === "levelUp"));
});

test("outgrown zones give less experience; the cap shows as an empty next level", () => {
  assert.equal(xpMultiplier(3, 1), 1);
  assert.equal(xpMultiplier(4, 1), 0.5);
  assert.equal(xpMultiplier(5, 1), 0.25);
  assert.equal(xpMultiplier(9, 1), 0.1);
  assert.equal(xpMultiplier(9, 6), 1);
  const w = duel(0, { level: 6 });
  const d = w.eng()._debug();
  d.players.get("A")!.prof.hp = 10_000;
  d.enemies.get(SLIME.id)!.hp = 1;
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(1000);
  const xp = w.sent.filter((s) => s.to === "A" && s.msg.type === "wildsXp").map((s) => (s.msg as { amount: number }).amount);
  assert.deepEqual(xp, [1], "a slime at level 6 gives the 1 XP floor");
  assert.equal(lastSelf(w, "A")!.run.xpMult, 0.1);
  const capped = duel(0, { level: MAX_LEVEL });
  assert.equal(lastSelf(capped, "A")!.run.xpNext, 0);
});

test("after the summit, leaving keeps your levels and abilities; a knockout resets them", () => {
  const w = makeWorld(snap({ A: { ...profile({}, 100, { reached: 6, level: 9, abilities: { sharp: 2 } }), cleared: true } }));
  w.world.endRun("A", "left", w.now);
  assert.equal(w.world.profile("A").run.level, 9);
  assert.equal(w.world.profile("A").run.abilities.sharp, 2);
  w.world.endRun("A", "knockout", w.now);
  assert.equal(w.world.profile("A").run.level, 1);
  assert.deepEqual(w.world.profile("A").run.abilities, {});
});

test("before the summit, leaving still resets the run", () => {
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 3, level: 5 }) }));
  w.world.endRun("A", "left", w.now);
  assert.equal(w.world.profile("A").run.level, 1);
});

test("a ranked run starts at level 1 and gives the main run back, even after a ranked knockout", () => {
  const w = makeWorld(snap({ A: { ...profile({}, 100, { reached: 6, level: 9, abilities: { sharp: 2 } }), cleared: true } }));
  assert.equal(w.world.startRanked("A", w.now), null);
  assert.equal(w.world.profile("A").run.level, 1);
  w.world.endRun("A", "knockout", w.now);
  assert.equal(w.world.profile("A").run.level, 9);
  assert.equal(w.world.profile("A").run.abilities.sharp, 2);
});

test("gathering trickles hidden experience", () => {
  const w = makeWorld();
  w.enter("A", TREE.x + 1, TREE.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "node", id: TREE.id } });
  w.advance(NODES.tree.cycleMs * 2 + 300);
  assert.equal(w.world.profile("A").run.xp, 2 * GATHER_XP);
});

test("level-up picks queue one at a time, after the zone's own pick", () => {
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 1, picked: [], pendingPicks: 2 }) }));
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(100);
  const kinds: string[] = [];
  for (let i = 0; i < 3; i++) {
    const self = lastSelf(w, "A")!;
    assert.ok(self.run.offer, `offer ${i}`);
    kinds.push(self.run.offerKind);
    w.send("A", { type: "wildsPickAbility", id: self.run.offer![0] });
  }
  assert.deepEqual(kinds, ["zone", "level", "level"]);
  assert.equal(lastSelf(w, "A")!.run.offer, null);
  const total = Object.values(w.world.profile("A").run.abilities).reduce((a, b) => a + (b ?? 0), 0);
  assert.equal(total, 3);
});

test("abilities can only be picked at a safe camp", () => {
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 1, picked: [], pendingPicks: 1 }) }));
  w.enter("A", -6, 6);
  w.advance(100);
  const offer = lastSelf(w, "A")!.run.offer!;
  assert.equal(offer.length, 3);
  w.send("A", { type: "wildsPickAbility", id: offer[0] });
  assert.equal(Object.keys(w.world.profile("A").run.abilities).length, 0);
  assert.equal(w.world.profile("A").run.offer?.options.length, 3);
  // Back at camp the same pick goes through.
  w.eng().onLeave("A");
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(100);
  assert.deepEqual(lastSelf(w, "A")!.run.offer, offer);
  w.send("A", { type: "wildsPickAbility", id: offer[0] });
  assert.equal(w.world.profile("A").run.abilities[offer[0]!], 1);
});

// ---------------------------------------------------------------------------- safe camp

test("safe camp: enemies won't target you there, and telegraphs stop at its edge", () => {
  const imp = seedOf(Z4, "imp:-8,-2");
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 4, picked: [1, 2, 3, 4] }) }));
  w.enter("A", Z4.safe.maxX, imp.z, Z4);
  w.advance(5000);
  assert.equal(telegraphs(w, Z4).length, 0, "attacked into the camp");
  assert.equal(w.eng(Z4)._debug().enemies.get(imp.id)!.target, null);
  // One step out: the imp attacks, but its splash never reaches into the camp.
  w.move("A", Z4.safe.maxX + 1, imp.z);
  const t = waitForTelegraph(w, Z4);
  assert.ok(t.tiles.length > 0);
  assert.ok(t.tiles.every(([x, z]) => !inRect(Z4.safe, x, z)), "telegraph spilled into the camp");
  // Back in before it lands: no damage.
  w.move("A", Z4.safe.maxX, imp.z);
  w.advance(2000);
  assert.equal(playerHits(w).length, 0);
  assert.equal(w.eng(Z4).inCombat("A"), false);
});

test("you can't attack out of the safe camp: engaging walks you out first", () => {
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 1, picked: [1], abilities: { reach: 2 } }) }));
  w.enter("A", Z1.safe.maxX, SLIME.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(600);
  const p = w.poses.get("A")!;
  assert.ok(!inRect(Z1.safe, Math.round(p.x), Math.round(p.z)), "still in camp");
  assert.ok(w.sent.some((s) => s.msg.type === "wildsSwing"), "swung once out");
});

test("resting in the safe camp heals much faster than out in the open", () => {
  const run = { reached: 1, picked: [1] };
  const w = makeWorld(snap({ A: profile({}, 40, run), B: profile({}, 40, run) }));
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.enter("B", -6, 8);
  w.advance(5000);
  const camp = w.world.profile("A").hp - 40;
  const open = w.world.profile("B").hp - 40;
  assert.ok(open > 0 && camp >= 3 * open, `camp +${camp} vs open +${open}`);
});

// ---------------------------------------------------------------------------- auto-attack procs

function enemyHits(w: W, proc: string) {
  return w.sent
    .map((s) => s.msg)
    .filter(
      (m): m is Extract<WildsOutMsg, { type: "wildsHit"; target: "enemy" }> =>
        m.type === "wildsHit" && m.target === "enemy" && m.proc === proc
    );
}

/** Duel the slime with `abilities`, a second slime parked at (dx,dz) from it. */
function procDuel(abilities: RunState["abilities"], dx: number, dz: number) {
  const w = duel(0, { abilities });
  const d = w.eng()._debug();
  d.players.get("A")!.prof.hp = 10_000;
  const other = d.enemies.get("slime:-6,2")!;
  other.x = SLIME.x + dx;
  other.z = SLIME.z + dz;
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  return { w, d, other };
}

test("Storm Call: a swing calls lightning that arcs to a second enemy", () => {
  const { w, other } = procDuel({ storm: 3 }, 0, -1);
  w.advance(500);
  assert.ok(w.sent.some((s) => s.msg.type === "wildsFx" && s.msg.fx === "bolt"));
  assert.ok(enemyHits(w, "storm").some((m) => m.enemyId === SLIME.id), "bolt hit the target");
  assert.ok(enemyHits(w, "storm").some((m) => m.enemyId === other.seed.id), "arc hit the second enemy");
});

test("Cleave splashes enemies next to your target", () => {
  const { w, other } = procDuel({ cleave: 1 }, -1, 0);
  w.advance(500);
  assert.ok(enemyHits(w, "cleave").some((m) => m.enemyId === other.seed.id));
});

test("Ember Edge keeps burning after you stop swinging", () => {
  const { w, d } = procDuel({ burn: 2 }, 6, 6);
  d.enemies.get(SLIME.id)!.hp = 25;
  w.advance(500);
  w.send("A", { type: "wildsEngage", target: null });
  w.advance(4000);
  const burns = enemyHits(w, "burn").filter((m) => m.enemyId === SLIME.id);
  assert.ok(burns.length >= 2, `burn ticks ${burns.length}`);
  assert.ok(burns.every((m) => m.dmg <= 6));
});

test("Bramble Hide reflects damage at the attacker", () => {
  const w = duel(0, { abilities: { thorns: 2 } });
  waitForTelegraph(w);
  w.advance(ENEMIES.slime.windupMs + 200);
  assert.equal(playerHits(w).length, 1);
  assert.ok(enemyHits(w, "thorns").some((m) => m.enemyId === SLIME.id));
});

// ---------------------------------------------------------------------------- open world

test("enemies in the open-world zones are much harder", () => {
  const peak = (zone: ZoneDef) => Math.max(...zone.enemies.map((e) => ENEMIES[e.kind].maxHp));
  assert.ok(peak(Z5) >= 1.5 * peak(Z4));
  assert.ok(Z5.bounds.maxX - Z5.bounds.minX > Z4.bounds.maxX - Z4.bounds.minX);
});

test("open-zone waystones are attuned once per run with the zone's drops", () => {
  const ws = Z5.waystone;
  const w = makeWorld(
    snap({ A: profile({ wolfPelt: 3, frostHeart: 2 }, 100, { reached: 5, picked: [1, 2, 3, 4, 5] }) })
  );
  w.enter("A", ws.x - 1, ws.z, Z5);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "waystone", id: ws.id } });
  w.advance(100);
  assert.deepEqual(w.travels, []);
  assert.ok(w.sent.some((s) => s.msg.type === "wildsGateShort" && s.msg.gateId === ws.id));
  w.world.profile("A").inv.wolfPelt = 4;
  w.send("A", { type: "wildsEngage", target: { kind: "waystone", id: ws.id } });
  w.advance(100);
  assert.deepEqual(w.travels, [ZONES[5]!.roomId]);
  assert.deepEqual(w.world.profile("A").inv, {});
  assert.ok(w.world.profile("A").run.unlocked.includes("z5:waystone"));
});

// ---------------------------------------------------------------------------- camp stone

const STONE = WILDS_CAMP_STONE;
const STAND = { x: STONE.x + 1, z: STONE.z };

function boardOf(w: W, addr: string) {
  for (let i = w.sent.length - 1; i >= 0; i--) {
    const m = w.sent[i]!.msg;
    if (w.sent[i]!.to === addr && m.type === "wildsBoard") return m.board;
  }
  return null;
}

function rankedResults(w: W) {
  return w.notified.filter((n) => n.msg.type === "wildsRanked").map((n) => (n.msg as Extract<WildsOutMsg, { type: "wildsRanked" }>).result);
}

test("every zone has a camp stone inside its safe camp, clear of seeds, with a tile beside it", () => {
  for (const zone of ZONES) {
    assert.ok(inRect(zone.safe, STONE.x, STONE.z), `${zone.name}: stone outside camp`);
    const taken = new Set([
      ...zone.nodes.map((n) => k(n.x, n.z)),
      ...zone.gates.map((g) => k(g.x, g.z)),
      ...zone.water.map(([x, z]) => k(x, z)),
      ...zone.walls.map((wl) => k(wl.x, wl.z)),
      k(zone.waystone.x, zone.waystone.z),
      k(WILDS_SPAWN.x, WILDS_SPAWN.z),
      k(WILDS_HUB_DOOR.x, WILDS_HUB_DOOR.z),
    ]);
    assert.ok(!taken.has(k(STONE.x, STONE.z)), `${zone.name}: stone on a seed`);
    assert.ok(!taken.has(k(STAND.x, STAND.z)) && inRect(zone.safe, STAND.x, STAND.z), `${zone.name}: no tile beside it`);
    assert.ok(wildsStaticBlockedTiles(zone).some((t) => t.x === STONE.x && t.z === STONE.z));
  }
});

test("tapping the camp stone walks you over and opens its panel", () => {
  const w = makeWorld();
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.send("A", { type: "wildsEngage", target: { kind: "campstone", id: STONE.id } });
  w.advance(200);
  const m = w.sent.find((s) => s.to === "A" && s.msg.type === "wildsCampStone")?.msg;
  assert.ok(m && m.type === "wildsCampStone");
  assert.equal(m.zones.length, ZONES.length);
  assert.equal(m.zones[0]!.state, "here");
  assert.ok(m.zones.slice(1).every((z) => z.state === "locked"));
  assert.equal(m.today, null);
  assert.equal(m.yesterday, null);
});

test("the camp stone shows your ranked score today and yesterday", () => {
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 2, picked: [1, 2] }) }));
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  w.world.board.record({ address: "A", day: day(w.now - 86_400_000), depth: 3, cleared: false, timeMs: 90_000, endedAt: w.now, end: "knockout" });
  w.world.board.record({ address: "B", day: day(w.now), depth: 5, cleared: false, timeMs: 1, endedAt: w.now, end: "left" });
  w.world.board.record({ address: "A", day: day(w.now), depth: 4, cleared: false, timeMs: 120_000, endedAt: w.now, end: "knockout" });
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "campstone", id: STONE.id } });
  w.advance(100);
  const m = w.sent.find((s) => s.to === "A" && s.msg.type === "wildsCampStone")?.msg;
  assert.ok(m && m.type === "wildsCampStone");
  assert.deepEqual(m.zones.slice(0, 3).map((z) => z.state), ["here", "open", "locked"]);
  assert.deepEqual(m.today, { depth: 4, zoneName: Z4.name, cleared: false, timeMs: 120_000, rank: 2 });
  assert.equal(m.yesterday!.depth, 3);
  assert.equal(m.yesterday!.rank, 1);
});

test("camp-stone travel goes to zones reached this run, only from inside the camp", () => {
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 3, picked: [1, 2, 3] }) }));
  w.enter("A", STAND.x, STAND.z, Z3);
  w.advance(100);
  assert.deepEqual(lastSelf(w, "A")!.travel.zones.map((z) => z.index), [1, 2]);
  w.send("A", { type: "wildsTravel", zone: 4 });
  assert.equal(w.where.get("A"), Z3.roomId, "zone 4 not reached");
  w.move("A", 0, 0);
  w.advance(100);
  w.send("A", { type: "wildsTravel", zone: 1 });
  assert.equal(w.where.get("A"), Z3.roomId, "outside the camp");
  w.move("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsTravel", zone: 1 });
  assert.equal(w.where.get("A"), Z1.roomId);
  assert.equal(w.world.profile("A").run.reached, 3, "the run keeps its depth");
  assert.deepEqual(lastSelf(w, "A")!.travel.zones.map((z) => z.index), [2, 3]);
  w.move("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsTravel", zone: 3 });
  assert.equal(w.where.get("A"), Z3.roomId, "and back again");
});

test("after clearing, every zone is open from the camp stone and barriers are free", () => {
  const w = makeWorld(snap({ A: { ...profile(), cleared: true } as never }));
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  assert.equal(lastSelf(w, "A")!.travel.zones.length, ZONES.length - 1);
  assert.equal(w.world.canEnter("A", ZL.roomId), true);
  w.send("A", { type: "wildsTravel", zone: 4 });
  assert.equal(w.where.get("A"), Z4.roomId);
  const b1 = Z4.gates.find((g) => g.kind === "barrier")!;
  w.move("A", b1.x - 1, b1.z);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "gate", id: b1.id } });
  w.advance(100);
  assert.equal(w.poses.get("A")!.x, b1.toX, "crossed without paying");
});

test("a knockout keeps the Wilds cleared, but travel is locked until the bag is recovered", () => {
  const w = makeWorld(
    snap({ A: { ...profile(), cleared: true } as never }, {
      [Z3.roomId]: {
        graves: [{ id: "grave:1", kind: "grave", owner: "A", x: 0, z: 0, items: { wood: 3 }, expiresAt: 9e15 }],
        blocks: {},
      },
    })
  );
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  assert.equal(w.world.profile("A").cleared, true);
  const s = lastSelf(w, "A")!;
  assert.equal(s.travel.locked, "grave");
  assert.deepEqual(s.travel.zones, []);
  w.send("A", { type: "wildsTravel", zone: 3 });
  assert.equal(w.where.get("A"), Z1.roomId, "walk back to the bag");

  // The toggle lets you teleport back instead.
  w.world.graveFastTravel = true;
  w.send("A", { type: "wildsTravel", zone: 3 });
  assert.equal(w.where.get("A"), Z3.roomId);
});

// ---------------------------------------------------------------------------- ranked runs

test("a ranked run starts at the Meadow camp stone with an empty bag and a fresh run", () => {
  const w = makeWorld(snap({ A: profile({ wood: 9 }, 100, { reached: 2, picked: [1, 2], abilities: { sharp: 1 } }) }));
  w.enter("A", STAND.x, STAND.z, Z2);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  assert.equal(w.world.profile("A").ranked, null, "only in zone 1");
  w.move("A", STAND.x, STAND.z);
  w.send("A", { type: "wildsTravel", zone: 1 });
  w.move("A", 0, 0);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  assert.equal(w.world.profile("A").ranked, null, "only inside the camp");
  w.move("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  const p = w.world.profile("A");
  assert.ok(p.ranked);
  assert.deepEqual(p.inv, {});
  assert.deepEqual(p.ranked!.stash, { wood: 9 });
  assert.deepEqual(p.run.abilities, {});
  assert.equal(p.run.reached, 1);
  const s = lastSelf(w, "A")!;
  assert.equal(s.ranked.active, true);
  assert.equal(s.ranked.availableToday, false);
  assert.equal(s.run.offer!.length, 3, "the Meadow pick is offered again");
  assert.equal(s.travel.locked, "ranked");
});

test("a ranked knockout records depth and time, keeps the run's bag in the grave and returns the main bag", () => {
  const w = makeWorld(snap({ A: profile({ wood: 9 }) }));
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  w.advance(5000);
  // Walk through zone 1's waystone (cheat the barriers: stand next to it).
  w.world.profile("A").run.unlocked.push(`z1:b1`, `z1:b2`);
  w.move("A", Z1.waystone.x - 1, Z1.waystone.z);
  w.send("A", { type: "wildsEngage", target: { kind: "waystone", id: Z1.waystone.id } });
  w.advance(100);
  assert.equal(w.where.get("A"), Z2.roomId);
  assert.equal(w.world.profile("A").ranked!.reachedAt["2"], 5100);
  w.world.profile("A").inv = { reed: 2 };

  // Knocked out in zone 2.
  const toad = Z2.enemies[0]!;
  w.world.profile("A").hp = 1;
  w.move("A", toad.x + 1, toad.z);
  for (let i = 0; i < 80 && w.raised.length === 0; i++) w.advance(100);
  assert.deepEqual(w.raised, ["A"]);
  const [r] = rankedResults(w);
  assert.equal(r!.depth, 2);
  assert.equal(r!.zoneName, Z2.name);
  assert.equal(r!.timeMs, 5100);
  assert.equal(r!.end, "knockout");
  assert.equal(r!.rankToday, 1);
  const p = w.world.profile("A");
  assert.equal(p.ranked, null);
  assert.deepEqual(p.inv, { wood: 9 }, "main bag back");
  const graves = [...w.eng(Z2)._debug().bags.values()].filter((b) => b.kind === "grave");
  assert.deepEqual(graves[0]!.items, { reed: 2 });
});

test("one ranked run per UTC day", () => {
  const w = makeWorld();
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  w.world.endRun("A", "left", w.now);
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  assert.equal(w.world.profile("A").ranked, null);
  assert.ok(w.sent.some((s) => s.msg.type === "wildsNotice" && s.msg.key === "rankedTomorrow"));
  w.advance(24 * 60 * 60 * 1000, 60 * 60 * 1000);
  w.move("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  assert.ok(w.world.profile("A").ranked, "tomorrow it opens again");
});

test("a cleared player's ranked run walks: no travel, barriers cost again", () => {
  const w = makeWorld(snap({ A: { ...profile(), cleared: true } as never }));
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  assert.equal(w.world.freePassage("A"), false);
  assert.equal(w.world.canEnter("A", Z3.roomId), false);
  w.send("A", { type: "wildsTravel", zone: 3 });
  assert.equal(w.where.get("A"), Z1.roomId);
});

test("clearing the summit on a ranked run records the full time as cleared", () => {
  const w = makeWorld(snap({ A: profile({ wood: 1 }) }));
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  const p = w.world.profile("A");
  p.ranked!.reachedAt[String(ZL.index)] = 1000;
  p.run.reached = ZL.index;
  p.run.picked = ZONES.map((z) => z.index);
  p.run.unlocked.push(`z${ZL.index}:waystone`);
  p.inv = { horn: 1 };
  w.advance(60_000);
  w.enter("A", ZL.waystone.x - 1, ZL.waystone.z, ZL);
  w.send("A", { type: "wildsEngage", target: { kind: "waystone", id: ZL.waystone.id } });
  w.advance(100);
  const [r] = rankedResults(w);
  assert.equal(r!.cleared, true);
  assert.equal(r!.end, "cleared");
  assert.ok(r!.timeMs >= 60_000);
  assert.equal(p.cleared, true);
  assert.deepEqual(p.inv, { wood: 1, horn: 1 }, "run's finds join the main bag");
  assert.equal(p.ranked, null);
});

test("the board ranks cleared first, then deeper, then faster", () => {
  const w = makeWorld();
  const day = new Date(w.now).toISOString().slice(0, 10);
  const add = (address: string, depth: number, timeMs: number, cleared = false) =>
    w.world.board.record({ address, day, depth, cleared, timeMs, endedAt: w.now, end: cleared ? "cleared" : "knockout" });
  add("B", 3, 50_000);
  add("C", 4, 90_000);
  add("D", 4, 80_000);
  add("E", 6, 400_000, true);
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsBoard" });
  const b = boardOf(w, "A")!;
  assert.deepEqual(b.today.map((r) => r.name.slice(0, 1)), ["E", "D", "C", "B"]);
  assert.deepEqual(b.today.map((r) => r.rank), [1, 2, 3, 4]);
  assert.equal(b.myToday, null);
});

test("a ranked run left open by a player who never returns is recorded as abandoned", () => {
  const w = makeWorld();
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  w.eng().onLeave("A");
  w.where.delete("A");
  w.poses.delete("A");
  w.world.sweepRanked(w.now + 60 * 60 * 1000);
  assert.ok(w.world.profile("A").ranked, "an hour away is fine");
  w.world.sweepRanked(w.now + 3 * 60 * 60 * 1000);
  assert.equal(w.world.profile("A").ranked, null);
  assert.equal(rankedResults(w)[0]!.end, "abandoned");
});

test("cleared, ranked runs and the board survive a save", () => {
  const w = makeWorld(snap({ A: { ...profile(), cleared: true } as never }));
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  w.world.board.record({ address: "B", day: "2026-12-01", depth: 2, cleared: false, timeMs: 1, endedAt: w.now, end: "left" });
  const saved = JSON.parse(JSON.stringify(w.world.snapshot()));
  const w2 = makeWorld(saved);
  const p = w2.world.profile("A");
  assert.equal(p.cleared, true);
  assert.ok(p.ranked);
  assert.equal(p.rankedDay, w.world.profile("A").rankedDay);
  assert.equal(w2.world.board.bestOf("B")!.depth, 2);
});

// ---------------------------------------------------------------------------- progress (achievements)

test("arriving reports every zone of the run, the bag, and the summit once cleared", () => {
  const w = makeWorld(
    snap({
      A: profile({ wood: 1, gel: 2 }, 100, { reached: 3 }),
      B: { ...profile(), cleared: true } as never,
    })
  );
  w.enter("A", STAND.x, STAND.z, Z2);
  assert.deepEqual(w.did("A", "zone").map((e) => e.type === "zone" && e.index), [1, 2, 3]);
  assert.deepEqual(w.did("A", "items"), [{ who: "A", type: "items", ids: ["wood", "gel"] }]);
  assert.equal(w.did("A", "summit").length, 0);
  w.enter("B", STAND.x, STAND.z);
  assert.equal(w.did("B", "zone").length, ZONES.length);
  assert.equal(w.did("B", "summit").length, 1);
});

test("a solo kill, a kill during a wind-up and a shared kill are told apart", () => {
  const w = duel(0);
  const d = w.eng()._debug();
  d.players.get("A")!.prof.hp = 10_000;
  waitForTelegraph(w);
  d.enemies.get(SLIME.id)!.hp = 1;
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(PLAYER_COMBAT.firstSwingDelayMs + 200);
  assert.deepEqual(w.did("A", "kill"), [
    { who: "A", type: "kill", enemy: "slime", interrupted: true, shared: false, untouched: false },
  ]);

  const two = duel(0);
  const e = two.eng()._debug().enemies.get(SLIME.id)!;
  two.enter("B", SLIME.x, SLIME.z + 1);
  two.eng()._debug().players.get("A")!.prof.hp = 10_000;
  two.eng()._debug().players.get("B")!.prof.hp = 10_000;
  e.hp = 1;
  e.damageBy.set("B", 5);
  two.advance(100);
  two.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  two.advance(3000);
  for (const who of ["A", "B"]) {
    const [kill] = two.did(who, "kill");
    assert.ok(kill?.type === "kill" && kill.shared, `${who} shares the kill`);
  }
});

test("untouched means the big monster never hit you while you fought it", () => {
  for (const hit of [false, true]) {
    const golem = Z3.enemies.find((e) => e.kind === "golem")!;
    const w = makeWorld(snap({ A: profile({}, 100, { reached: 3 }) }));
    w.enter("A", golem.x + 1, golem.z, Z3);
    const d = w.eng(Z3)._debug();
    d.players.get("A")!.prof.hp = 10_000;
    const e = d.enemies.get(golem.id)!;
    if (hit) {
      waitForTelegraph(w, Z3);
      w.advance(ENEMIES.golem.windupMs + 200);
      assert.ok(e.hurt.has("A"));
    }
    e.hp = 1;
    w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: golem.id } });
    w.advance(4000);
    const kill = w.did("A", "kill").find((k) => k.type === "kill" && k.enemy === "golem");
    assert.ok(kill?.type === "kill", "golem beaten");
    assert.equal(kill.untouched, !hit);
  }
});

test("one swing that fells two monsters counts once", () => {
  const { w, d, other } = procDuel({ cleave: 1 }, -1, 0);
  d.enemies.get(SLIME.id)!.hp = 1;
  other.hp = 1;
  w.advance(1500);
  assert.equal(w.did("A", "kill").length, 2);
  assert.equal(w.did("A", "multiKill").length, 1);
});

test("gathering, cooking, a last-moment meal, a knockout and getting the bag back are reported", () => {
  const w = makeWorld(snap({ A: profile({ fish: 1, cookedFish: 1 }, 15) }));
  w.enter("A", TREE.x + 1, TREE.z);
  w.advance(100);
  w.send("A", { type: "wildsEat" });
  assert.equal(w.did("A", "closeCall").length, 1);
  w.send("A", { type: "wildsEngage", target: { kind: "node", id: TREE.id } });
  w.advance(10_000);
  const gathered = w.did("A", "gather").reduce((n, e) => n + (e.type === "gather" ? e.count : 0), 0);
  assert.equal(gathered, w.world.profile("A").inv.wood);
  w.move("A", WILDS_CAMPFIRE.x + 1, WILDS_CAMPFIRE.z);
  const fire = Z1.nodes.find((n) => n.kind === "campfire")!;
  w.send("A", { type: "wildsEngage", target: { kind: "node", id: fire.id } });
  w.advance(10_000);
  assert.equal(w.did("A", "cook").length, 1);

  w.world.profile("A").hp = 1;
  w.move("A", SLIME.x + 1, SLIME.z);
  for (let i = 0; i < 80 && w.raised.length === 0; i++) w.advance(100);
  assert.equal(w.did("A", "knockout").length, 1);
  assert.equal(w.did("A", "bagRecovered").length, 0);
  const grave = [...w.eng()._debug().bags.values()].find((b) => b.kind === "grave")!;
  w.enter("A", grave.x, grave.z);
  w.advance(100);
  assert.equal(w.did("A", "bagRecovered").length, 1);
});

test("paying for a barrier is reported, walking through it again is not", () => {
  const w = makeWorld(snap({ A: profile({ ...B1.cost }) }));
  w.enter("A", B1.x - 1, B1.z);
  w.advance(100);
  for (let i = 0; i < 2; i++) {
    w.move("A", B1.x - 1, B1.z);
    w.send("A", { type: "wildsEngage", target: { kind: "gate", id: B1.id } });
    w.advance(100);
  }
  assert.equal(w.did("A", "barrier").length, 1);
});

test("podiums are settled once a day is over, only with enough players, and only once", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const at = 20_000 * DAY + DAY / 2;
  const result = (address: string, ago: number, depth: number): RankedResult => ({
    address, day: utcDay(at - ago * DAY), depth, cleared: false, timeMs: 1000, endedAt: at - ago * DAY, end: "left",
  });
  const names = Array.from({ length: PODIUM_MIN_ENTRANTS }, (_, i) => `P${i}`);
  const results = [
    ...names.map((n, i) => result(n, 1, 1 + (i % 6))),
    ...names.slice(1).map((n) => result(n, 2, 2)), // one short
    ...names.map((n, i) => result(n, 0, 1 + (i % 6))), // still running
  ];
  const w = makeWorld({ ...snap({}), ranked: { results, best: {} } });
  assert.equal(w.world.sweepRanked(at), true);
  const podiums = () => w.progress.filter((e) => e.type === "podium");
  assert.deepEqual(podiums().map((e) => e.who), ["P4", "P3", "P2"]);
  assert.equal(w.world.sweepRanked(at + 60_000), false);
  // The next day also waits for runs that were still open at midnight.
  assert.equal(w.world.sweepRanked(at + DAY / 2 + RANKED_ABANDON_MS / 2), false);
  assert.equal(podiums().length, 3);

  const again = makeWorld(w.world.snapshot());
  assert.equal(again.world.sweepRanked(at + DAY / 2 + RANKED_ABANDON_MS), true);
  assert.deepEqual(again.progress.filter((e) => e.type === "podium").map((e) => e.who), ["P4", "P3", "P2"]);
  assert.equal(again.world.sweepRanked(at + DAY), false);
});

test("a finished ranked run is reported, and kept ones again on the first visit only", () => {
  const w = makeWorld();
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  w.world.clearSummit("A", w.now);
  const day = utcDay(w.now);
  assert.deepEqual(w.did("A", "ranked"), [{ who: "A", type: "ranked", day, cleared: true }]);
  const next = makeWorld(w.world.snapshot());
  next.enter("A", STAND.x, STAND.z);
  next.enter("A", STAND.x, STAND.z);
  assert.deepEqual(next.did("A", "ranked"), [{ who: "A", type: "ranked", day, cleared: true }]);
});

test("a failing listener never breaks the game", () => {
  const w = makeWorld();
  const quiet = console.error;
  console.error = () => {};
  try {
    const world = new WildsWorld(() => ({ now: () => 0, rng: () => 0.5 }) as never, null, 0, {
      progress: () => {
        throw new Error("disk full");
      },
    });
    assert.doesNotThrow(() => world.noteZoneReached("A", 1, w.now));
  } finally {
    console.error = quiet;
  }
});

test("levels, a maxed ability and Second Wind are reported when they happen", () => {
  const w = duel(0, { level: MAX_LEVEL - 1, xp: xpToNext(MAX_LEVEL - 1) - 1, abilities: { sharp: 2 } });
  assert.deepEqual(w.did("A", "level").at(-1), { who: "A", type: "level", level: MAX_LEVEL - 1, last: false });
  const d = w.eng()._debug();
  d.players.get("A")!.prof.hp = 10_000;
  d.enemies.get(SLIME.id)!.hp = 1;
  w.send("A", { type: "wildsEngage", target: { kind: "enemy", id: SLIME.id } });
  w.advance(4000);
  assert.deepEqual(w.did("A", "level").at(-1), { who: "A", type: "level", level: MAX_LEVEL, last: true });

  w.move("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
  w.advance(100);
  const run = w.world.profile("A").run;
  for (const [id, times] of [["storm", 0], ["sharp", 1]] as const) {
    run.offer = { zone: 0, options: [id] };
    w.send("A", { type: "wildsPickAbility", id });
    assert.equal(w.did("A", "abilityMaxed").length, times);
  }

  const s = duel(0, { abilities: { secondWind: 1 } }, 1);
  assert.equal(s.did("A", "abilityMaxed").length, 0, "one-pick abilities do not count");
  waitForTelegraph(s);
  s.advance(ENEMIES.slime.windupMs + 200);
  assert.equal(s.did("A", "secondWind").length, 1);
  assert.equal(s.did("A", "knockout").length, 0);
});

test("levels of the main run still count on arrival during a ranked run", () => {
  const w = makeWorld(snap({ A: profile({}, 100, { reached: 1, level: 12, abilities: { quick: 2 } }) }));
  w.enter("A", STAND.x, STAND.z);
  w.advance(100);
  w.send("A", { type: "wildsRankedStart" });
  const again = makeWorld(w.world.snapshot());
  again.enter("A", STAND.x, STAND.z);
  assert.deepEqual(again.did("A", "level"), [{ who: "A", type: "level", level: 12, last: false }]);
  assert.equal(again.did("A", "abilityMaxed").length, 1);
});
