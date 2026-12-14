import assert from "node:assert/strict";
import test from "node:test";

import {
  ENEMIES,
  ITEMS,
  NODES,
  PLAYER_COMBAT,
  DODGE_RTT_CAP_MS,
  type Inventory,
  type ItemId,
} from "../src/wilds/defs.js";
import type { WildsHost, WildsOutMsg } from "../src/wilds/engine.js";
import {
  WILDS_BOUNDS,
  WILDS_CAMPFIRE,
  WILDS_SPAWN,
  ZONES,
  regionAt,
  wildsStaticBlockedTiles,
  type ZoneDef,
} from "../src/wilds/layout.js";
import { freshRun, type RunState } from "../src/wilds/run.js";
import { WildsWorld, migrateWildsSnapshot, type WildsSnapshot } from "../src/wilds/world.js";

type Pose = { x: number; z: number; moving: boolean };
type Sent = { to: string | "*"; room: string; msg: WildsOutMsg };

const Z1 = ZONES[0]!;
const Z2 = ZONES[1]!;
const Z3 = ZONES[2]!;
const Z4 = ZONES[3]!;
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
  const hubbed: string[] = [];
  const travels: string[] = [];
  let world!: WildsWorld;

  const hostFor = (zone: ZoneDef): WildsHost => {
    const blocked = new Set(wildsStaticBlockedTiles(zone).map((t) => k(t.x, t.z)));
    const roomBlocks = new Map<string, number>();
    blocks.set(zone.roomId, roomBlocks);
    const walkable = (x: number, z: number) =>
      x >= WILDS_BOUNDS.minX &&
      x <= WILDS_BOUNDS.maxX &&
      z >= WILDS_BOUNDS.minZ &&
      z <= WILDS_BOUNDS.maxZ &&
      !blocked.has(k(x, z));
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
        if (!p || !walkable(x, z) || regionAt(x) !== regionAt(Math.round(p.x))) return false;
        poses.set(address, { x, z, moving: false });
        return true;
      },
      teleportInRoom: (address, x, z) => poses.set(address, { x, z, moving: false }),
      sendToHub: (address) => {
        hubbed.push(address);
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
  world = new WildsWorld(hostFor, snapshot);

  return {
    world,
    poses,
    where,
    sent,
    blocks,
    hubbed,
    travels,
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
    const blocked = new Set(wildsStaticBlockedTiles(zone).map((t) => k(t.x, t.z)));
    const water = new Set(zone.water.map(([x, z]) => k(x, z)));
    const walls = new Set(zone.walls.map((t) => k(t.x, t.z)));
    const taken = new Map<string, string>();
    const claim = (id: string, x: number, z: number) => {
      assert.ok(
        x >= WILDS_BOUNDS.minX && x <= WILDS_BOUNDS.maxX && z >= WILDS_BOUNDS.minZ && z <= WILDS_BOUNDS.maxZ,
        `${id} out of bounds`
      );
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
    }

    // Flood each region from where you arrive in it.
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
          if (nx < WILDS_BOUNDS.minX || nx > WILDS_BOUNDS.maxX || nz < WILDS_BOUNDS.minZ || nz > WILDS_BOUNDS.maxZ) {
            continue;
          }
          if (blocked.has(k(nx, nz)) || seen.has(k(nx, nz))) continue;
          seen.add(k(nx, nz));
          q.push([nx, nz]);
        }
      }
      return seen;
    };
    const reach = [flood(WILDS_SPAWN.x, WILDS_SPAWN.z)];
    for (const n of [1, 2]) {
      const fwd = zone.gates.find((g) => g.kind === "barrier" && g.toRegion === n)!;
      assert.ok(!blocked.has(k(fwd.toX, fwd.toZ)), `${fwd.id} lands on a blocked tile`);
      reach[n] = flood(fwd.toX, fwd.toZ);
    }
    const touchable = (x: number, z: number, region: number) => {
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) if (reach[region]!.has(k(x + dx, z + dz))) return true;
      return false;
    };
    for (const n of zone.nodes) assert.ok(touchable(n.x, n.z, regionAt(n.x)), `${n.id} unreachable`);
    for (const g of zone.gates) assert.ok(touchable(g.x, g.z, regionAt(g.x)), `${g.id} unreachable`);
    for (const e of zone.enemies) assert.ok(reach[regionAt(e.x)]!.has(k(e.x, e.z)), `${e.id} walled in`);
    assert.ok(touchable(zone.waystone.x, zone.waystone.z, 2), "waystone unreachable");
    assert.ok(touchable(WILDS_CAMPFIRE.x, WILDS_CAMPFIRE.z, 0), "campfire unreachable");

    // Each barrier is payable with what the region before it provides, incl. an enemy drop.
    for (const g of zone.gates.filter((g) => g.kind === "barrier")) {
      const from = g.toRegion - 1;
      const have = new Set<ItemId>();
      for (const n of zone.nodes) {
        if (regionAt(n.x) === from) for (const y of NODES[n.kind].yields) have.add(y.item);
      }
      for (const e of zone.enemies) {
        if (regionAt(e.x) === from) for (const d of ENEMIES[e.kind].drops) have.add(d.item);
      }
      for (const item of Object.keys(g.cost) as ItemId[]) {
        assert.ok(have.has(item), `${g.name} needs ${ITEMS[item].name}, not found in region ${from}`);
      }
      const fromDrops = (Object.keys(g.cost) as ItemId[]).some((item) =>
        zone.enemies.some(
          (e) => regionAt(e.x) === from && ENEMIES[e.kind].drops.some((d) => d.item === item)
        )
      );
      assert.ok(fromDrops, `${g.name} should need at least one enemy drop`);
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
  w.enter("A", imp.x - 4, imp.z + 1, Z4);
  const t = waitForTelegraph(w, Z4);
  const e = w.eng(Z4)._debug().enemies.get(imp.id)!;
  assert.equal(Math.max(Math.abs(e.x - (imp.x - 4)), Math.abs(e.z - (imp.z + 1))), 4);
  assert.ok(t.tiles.some(([x, z]) => x === imp.x - 4 && z === imp.z + 1));
});

// ---------------------------------------------------------------------------- abilities

test("entering a zone offers three abilities once per run; picking applies it", () => {
  const w = makeWorld();
  w.enter("A", WILDS_SPAWN.x, WILDS_SPAWN.z);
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

test("Long Reach fights from two tiles away", () => {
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

test("the summit waystone clears the run and sends you home with your bag", () => {
  const ws = Z4.waystone;
  const w = makeWorld(
    snap({ A: profile({ horn: 2 }, 100, { reached: 4, picked: [1, 2, 3, 4], abilities: { sharp: 2 } }) })
  );
  w.enter("A", ws.x - 1, ws.z, Z4);
  w.advance(100);
  w.send("A", { type: "wildsEngage", target: { kind: "waystone", id: ws.id } });
  w.advance(100);
  assert.deepEqual(w.hubbed, ["A"]);
  assert.ok(w.sent.some((s) => s.msg.type === "wildsCleared"));
  assert.deepEqual(w.world.profile("A").run, freshRun());
  assert.deepEqual(w.world.profile("A").inv, { horn: 2 });
});

test("a knockout drops the bag as a grave, ends the run, and the grave is recoverable", () => {
  const w = duel(0, { abilities: { sharp: 1 }, unlocked: [B1.unlockId] }, 1);
  w.world.profile("A").inv = { wood: 5, fish: 2 };
  waitForTelegraph(w);
  w.advance(ENEMIES.slime.windupMs + 400);
  assert.deepEqual(w.hubbed, ["A"]);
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
