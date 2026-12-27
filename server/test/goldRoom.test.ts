import assert from "node:assert/strict";
import test from "node:test";
import type { TerrainProps } from "../src/grid.js";
import { GoldRooms, type GoldHost, type GoldOutMsg, type GoldSpace } from "../src/goldRoom/engine.js";
import { testGoldPayments } from "../src/goldRoom/payments.js";
import { findSpots, type SpotMap } from "../src/goldRoom/spots.js";
import { GoldRoomStore } from "../src/goldRoom/store.js";
import { rectHas, type LandRect } from "../src/land/rules.js";

const block = (extra: Partial<TerrainProps> = {}): TerrainProps =>
  ({ passable: false, half: false, quarter: false, hex: false, pyramid: false, sphere: false, ramp: false, rampDir: 0, colorRgb: 0xff0000, ...extra }) as TerrainProps;
const wallet = (n: number): string => `NQ${String(n).padStart(2, "0")}${"0".repeat(32)}`;
const [DONOR, OWNER, MIA, KAI] = [1, 2, 3, 4].map(wallet) as [string, string, string, string];
const PLAZA: LandRect = { minX: -7, minZ: -7, maxX: 7, maxZ: 7 };
const tick = (): Promise<void> => new Promise((r) => setImmediate(r));

function setup(opts: { store?: GoldRoomStore; blocks?: Map<string, TerrainProps>; limitConnections?: boolean } = {}) {
  const store = opts.store ?? new GoldRoomStore(":memory:");
  const blocks = opts.blocks ?? new Map<string, TerrainProps>();
  const spaces: GoldSpace[] = [
    { roomId: "land", zoneId: 1, owner: OWNER, ownerName: "Owner", name: "Park", parts: [{ minX: 10, minZ: 0, maxX: 21, maxZ: 11 }] },
    { roomId: "land", zoneId: 2, owner: OWNER, ownerName: "Owner", name: "Tiny", parts: [{ minX: 30, minZ: 0, maxX: 34, maxZ: 4 }] },
    { roomId: "land", zoneId: 3, owner: KAI, ownerName: "Kai", name: "", parts: [{ minX: 40, minZ: 0, maxX: 51, maxZ: 11 }] },
  ];
  const sent: Array<{ to: string; msg: GoldOutMsg }> = [];
  const people = new Map<string, { x: number; z: number }>();
  const redrawn: string[][] = [];
  const state = { open: true, rate: 0.0002 as number | null, free: 1_000_000_000_000n };
  const told: string[] = [];
  const map: SpotMap = {
    blocks,
    walkable: (x, z) => {
      const p = blocks.get(`${x},${z}`) ?? blocks.get(`${x},${z},0`);
      return !p || p.passable;
    },
    path: (x, z) => map.walkable(x, z) && !spaces.some((s) => s.parts.some((r) => rectHas(r, x, z))),
    keepClear: () => false,
  };
  const host: GoldHost = {
    open: () => state.open,
    rooms: () => [{ id: "land", name: "Land", plaza: PLAZA }],
    spaces: () => spaces,
    zoneAt: (_r, x, z) => spaces.find((s) => s.parts.some((p) => rectHas(p, x, z)))?.zoneId ?? 0,
    map: () => map,
    playersIn: (_r, parts) => [...people].map(([address, at]) => ({ address, ...at })).filter((p) => parts.some((r) => rectHas(r, p.x, p.z))),
    putExtra: (_r, list) => list.forEach(([k, p]) => blocks.set(k, p)),
    removeExtra: (_r, keys) => keys.forEach((k) => blocks.delete(k)),
    redraw: (_r, keys) => void redrawn.push(keys),
    usdRate: () => state.rate,
    displayName: (a) => `name-${a.slice(0, 4)}`,
    isAdmin: () => false,
    mayEnter: () => true,
    everyone: () => [DONOR, OWNER, MIA, KAI],
    send: (to, msg) => void sent.push({ to, msg }),
    bring: () => {},
    freeLuna: async () => state.free,
    tellAdmins: (text) => void told.push(text),
    limitConnections: opts.limitConnections ?? false,
  };
  const payments = { ...testGoldPayments(0), test: false };
  const gold = new GoldRooms(host, store, payments);
  let now = Date.now() + 10_000;
  const run = async (ms: number): Promise<void> => {
    for (let left = ms; left > 0; left -= 1000) {
      now += Math.min(1000, left);
      gold.tick(now);
      await tick();
    }
  };
  const last = <T extends GoldOutMsg["type"]>(to: string, type: T) =>
    sent.filter((s) => s.to === to && s.msg.type === type).at(-1)?.msg as Extract<GoldOutMsg, { type: T }> | undefined;
  const luna = (minutes: number): number => gold.prices().find((p) => p.minutes === minutes)!.luna;
  const give = async (zoneId = 1, minutes = 10, by = "Ada", who = DONOR): Promise<void> => {
    gold.handleMessage(who, { type: "goldGift", roomId: "land", zoneId, minutes, luna: luna(minutes), by });
    await tick();
    gold.handleMessage(who, { type: "goldPayTest" });
    // Payments are looked for every few seconds.
    await run(5000);
  };
  const lit = (): string[] => [...blocks.keys()].filter((k) => (gold.dress("land", k, { colorRgb: 1 }) as { active?: boolean }).active);
  const mine = (who: string, ip: string | null = null) => {
    const k = lit()[0]!;
    const c = gold.claim("land", k, who, ip);
    if (c.gold && !("no" in c)) gold.take(k, who, ip);
    return c;
  };
  return { gold, store, blocks, spaces, sent, people, state, run, last, give, lit, mine, luna, redrawn, told };
}

test("spots: only blocks players can stand beside, and temporary ones never close anybody in", () => {
  const area = { minX: 0, minZ: 0, maxX: 9, maxZ: 9 };
  const blocks = new Map<string, TerrainProps>();
  // A closed box in the corner with a block in its middle that nobody can reach.
  for (let x = 0; x <= 4; x++) for (let z = 0; z <= 4; z++) if (x === 0 || z === 0 || x === 4 || z === 4) blocks.set(`${x},${z},0`, block());
  blocks.set("2,2,0", block());
  blocks.set("8,8,0", block({ claimable: true } as Partial<TerrainProps>));
  blocks.set("8,1,0", block({ passable: true }));
  const walkable = (x: number, z: number): boolean => !blocks.has(`${x},${z},0`) || blocks.get(`${x},${z},0`)!.passable;
  const { blocks: found, free } = findSpots([area], { blocks, walkable, path: walkable, keepClear: () => false });
  assert.ok(found.includes("4,2,0"));
  assert.ok(!found.includes("2,2,0"));
  assert.ok(!found.includes("8,8,0"), "mines that are there already stay what they are");
  assert.ok(!found.includes("8,1,0"));
  assert.ok(free.length > 0);
  for (const t of free) blocks.set(`${t.x},${t.z},0`, block());
  // Everything that was open is still connected to the outside.
  const seen = new Set<string>();
  const go = (x: number, z: number): void => {
    if (x < -1 || z < -1 || x > 10 || z > 10 || seen.has(`${x},${z}`) || !walkable(x, z)) return;
    seen.add(`${x},${z}`);
    go(x + 1, z), go(x - 1, z), go(x, z + 1), go(x, z - 1);
  };
  go(-1, -1);
  for (let x = 5; x <= 9; x++) for (let z = 5; z <= 9; z++) if (walkable(x, z)) assert.ok(seen.has(`${x},${z}`), `${x},${z}`);
});

test("spots: a walled-in Space only offers the outside of its wall, and none towards a closed-in neighbour", () => {
  const blocks = new Map<string, TerrainProps>();
  for (let x = 0; x <= 7; x++) for (let z = 0; z <= 7; z++) if (x === 0 || z === 0 || x === 7 || z === 7) blocks.set(`${x},${z},0`, block());
  blocks.set("3,3,0", block());
  const walkable = (x: number, z: number): boolean => !blocks.has(`${x},${z},0`);
  // East of it is another Space: open ground, but nobody can be sure to get there.
  const path = (x: number, z: number): boolean => x <= 7 && walkable(x, z);
  const found = findSpots([{ minX: 0, minZ: 0, maxX: 7, maxZ: 7 }], { blocks, walkable, path, keepClear: () => false });
  assert.ok(found.blocks.includes("0,3,0"));
  assert.ok(!found.blocks.includes("3,3,0"), "nothing behind the wall");
  assert.ok(!found.blocks.includes("7,3,0"), "nothing only the neighbour can reach");
  assert.deepEqual([found.free, found.paving], [[], []]);
});

test("spots: a Space paved with floor tiles uses them, and only where people can still get round", () => {
  const blocks = new Map<string, TerrainProps>();
  for (let x = 0; x <= 9; x++) for (let z = 0; z <= 9; z++) blocks.set(`${x},${z},0`, block({ passable: true }));
  const all = (): boolean => true;
  const found = findSpots([{ minX: 0, minZ: 0, maxX: 9, maxZ: 9 }], { blocks, walkable: all, path: all, keepClear: (x, z) => x === 1 && z === 1 });
  assert.deepEqual([found.blocks, found.free], [[], []]);
  assert.ok(found.paving.length >= 10);
  const at = found.paving.map((k) => k.split(",").map(Number) as [number, number]);
  for (const [x, z] of at) for (const [a, b] of at) assert.ok((x === a && z === b) || Math.max(Math.abs(x - a), Math.abs(z - b)) >= 2);
});

test("a gift goes from paid to on the way to gold to done, and leaves the Space as it was", async () => {
  const s = setup();
  for (const x of [12, 14, 16]) s.blocks.set(`${x},5,0`, block());
  const before = JSON.stringify([...s.blocks]);
  await s.give();
  assert.equal(s.last(MIA, "goldRoom")!.now!.phase, "soon");
  assert.equal(s.last(MIA, "goldRoom")!.now!.by, "Ada");
  assert.equal(s.lit().length, 0);
  await s.run(301_000);
  assert.equal(s.last(MIA, "goldRoom")!.now!.phase, "gold");
  assert.equal(s.lit().length, 10);
  assert.ok(s.blocks.size > 3, "temporary blocks fill up a bare Space");
  assert.ok(s.gold.frozen("land", 15, 5));
  assert.ok(!s.gold.frozen("land", 45, 5));
  s.people.set(MIA, { x: 15, z: 6 });
  await s.run(10_000);
  const c = s.mine(MIA);
  assert.ok("payLuna" in c);
  assert.equal(c.payLuna, BigInt(s.luna(10)) / 60n);
  assert.equal(s.lit().length, 9);
  await s.run(601_000);
  assert.equal(s.last(MIA, "goldRoom")!.now, null);
  assert.equal(JSON.stringify([...s.blocks]), before);
  assert.ok(!s.gold.frozen("land", 15, 5));
  const result = s.last(DONOR, "goldGift")!.gift!;
  assert.equal(result.state, "done");
  assert.equal(result.players, 1);
  assert.equal(result.minedLuna, c.payLuna.toString());
});

test("the look of a room changes with every change in how its blocks are shown", async () => {
  const blocks = new Map<string, TerrainProps>();
  for (let x = 12; x <= 19; x++) blocks.set(`${x},5,0`, block());
  const { gold, give, run, lit } = setup({ blocks });
  const shown = (): string => JSON.stringify([...blocks.keys()].map((k) => [k, gold.dress("land", k, { colorRgb: 1, passable: false })]));
  const seen = new Map<string, string>();
  const note = (): void => {
    const look = `${gold.look("land")}|${blocks.size}`;
    assert.equal(seen.get(look) ?? shown(), shown(), `two views for ${look}`);
    seen.set(look, shown());
  };
  note();
  assert.equal(gold.look("land"), "");
  await give();
  for (let i = 0; i < 70; i++) {
    note();
    const k = lit()[0];
    if (k && i % 7 === 3) {
      gold.take(k, wallet(20 + i), null);
      note();
    }
    if (i === 30) {
      gold.moveToPlaza();
      note();
    }
    await run(10_000);
  }
  await run(600_000);
  note();
  assert.equal(gold.look("land"), "");
  assert.equal(gold.look("elsewhere"), "");
  assert.ok(seen.size > 8, `${seen.size} views`);
});

test("one block each per wave, nothing for the donor, one wallet per connection", async () => {
  const s = setup({ limitConnections: true });
  await s.give();
  await s.run(301_000);
  assert.ok("no" in s.mine(DONOR));
  assert.ok("payLuna" in s.mine(MIA, "1.1.1.1"));
  assert.ok("no" in s.mine(MIA, "1.1.1.1"));
  assert.ok("no" in s.mine(KAI, "1.1.1.1"));
  assert.ok("payLuna" in s.mine(KAI, "2.2.2.2"));
  await s.run(101_000);
  assert.equal(s.lit().length, 10, "the next wave is full again");
  assert.ok("payLuna" in s.mine(MIA, "1.1.1.1"));
  assert.deepEqual(s.gold.claim("land", "999,999,0", MIA, null), { gold: false });
});

test("never pays more than was given, whatever the restarts", async () => {
  const s = setup();
  await s.give();
  await s.run(301_000);
  const g = s.store.live()[0]!;
  assert.equal(g.state, "gold");
  g.minedLuna = (BigInt(g.amountLuna) - 1n).toString();
  s.store.save(g);
  const again = setup({ store: s.store, blocks: s.blocks });
  await again.run(1000);
  assert.ok(again.lit().length > 0);
  assert.ok("no" in again.mine(MIA));
});

test("after a restart the same room goes on with the time it had left", async () => {
  const s = setup();
  await s.give();
  await s.run(301_000 + 120_000);
  const extras = s.store.live()[0]!.extra.length;
  assert.ok(extras > 0);
  const again = setup({ store: s.store, blocks: s.blocks });
  assert.equal(s.blocks.size, 0, "temporary blocks are gone after a crash");
  await again.run(1000);
  const now = again.last(MIA, "goldRoom")!.now!;
  assert.equal(now.phase, "gold");
  assert.ok(now.msLeft < 490_000 && now.msLeft > 450_000, String(now.msLeft));
  assert.equal(now.totalMs, 600_000);
});

test("temporary blocks never stay, even if the room was not written after they were taken away", async () => {
  const s = setup();
  await s.give();
  await s.run(301_000);
  const file = new Map(s.blocks);
  assert.ok(file.size > 1);
  await s.run(10 * 60_000 + 5000);
  assert.equal(s.blocks.size, 0);
  // The game stops here, with the room file still from before. Then the owner builds on one of the tiles.
  const [mine] = file.keys();
  const once = new Map(file).set(mine!, block());
  setup({ store: s.store, blocks: once });
  assert.deepEqual([...once.keys()], [mine]);
  // And once more, killed before that was written as well.
  const twice = new Map(file).set(mine!, block());
  setup({ store: s.store, blocks: twice });
  assert.deepEqual([...twice.keys()], [mine]);
});

test("gifts wait their turn, and the same Space is not twice in a row while others wait", async () => {
  const s = setup();
  await s.give(1);
  await s.give(1, 10, "Again", MIA);
  await s.give(3, 10, "Other", OWNER);
  assert.equal(s.gold.adminView().queue.length, 2);
  assert.ok(s.last(MIA, "goldGift")!.gift!.waitMs > 10 * 60_000);
  await s.run(301_000 + 601_000);
  assert.equal(s.last(KAI, "goldRoom")!.now!.by, "Other");
});

test("Spaces that are too small or whose owner says no cannot be picked", async () => {
  const s = setup();
  s.gold.handleMessage(OWNER, { type: "goldAllow", allow: false });
  const spaces = s.last(OWNER, "goldPlaces")!.rooms[0]!.spaces;
  assert.deepEqual(spaces.map((x) => x.no), ["off", "off", undefined]);
  await s.give(1);
  assert.equal(s.last(DONOR, "goldNotice")!.key, "off");
  s.gold.handleMessage(OWNER, { type: "goldAllow", allow: true });
  await s.give(2);
  assert.equal(s.last(DONOR, "goldNotice")!.key, "small");
  assert.equal(s.gold.adminView().current, null);
});

test("names: filtered, no web addresses, and the player's own name when left empty", async () => {
  const s = setup();
  await s.give(1, 10, "visit scam.com");
  assert.equal(s.last(DONOR, "goldNotice")!.key, "badName");
  await s.give(1, 10, "");
  assert.equal(s.last(DONOR, "goldRoom")!.now!.by, "name-NQ01");
});

test("a price nobody was shown is refused, and a shown one stays good when the rate moves", async () => {
  const s = setup();
  s.gold.handleMessage(DONOR, { type: "goldGift", roomId: "land", zoneId: 1, minutes: 10, luna: 1, by: "" });
  assert.equal(s.last(DONOR, "goldNotice")!.key, "priceChanged");
  const shown = s.luna(10);
  s.state.rate = 0.0003;
  s.gold.handleMessage(DONOR, { type: "goldGift", roomId: "land", zoneId: 1, minutes: 10, luna: shown, by: "" });
  await tick();
  assert.equal(s.last(DONOR, "goldGift")!.gift!.amountLuna, String(shown));
});

test("an admin moves the gold to the public middle, and blocking a Space does the same", async () => {
  const s = setup();
  await s.give();
  await s.run(301_000);
  assert.ok("payLuna" in s.mine(MIA));
  s.gold.setBlocked("land", 1, true);
  const now = s.last(MIA, "goldRoom")!.now!;
  assert.equal(now.zoneId, 0);
  assert.equal(now.phase, "gold");
  assert.ok(s.lit().length > 0);
  assert.ok(!s.gold.frozen("land", 15, 5));
  assert.equal(s.gold.moveToPlaza(), false);
  await s.run(601_000);
  assert.equal(s.blocks.size, 0);
  const { leftoverLuna, latest } = s.gold.adminView();
  assert.equal(leftoverLuna, Number(latest[0]!.amountLuna) - Number(latest[0]!.minedLuna));
});

test("gold waits while land is closed", async () => {
  const s = setup();
  await s.give();
  const before = s.store.live()[0]!.msLeft;
  s.state.open = false;
  await s.run(60_000);
  s.state.open = true;
  await s.run(5_000);
  assert.ok(before - s.store.live()[0]!.msLeft < 20_000);
});

test("floor tiles turn solid gold for players, and are only floor again afterwards", async () => {
  const w = setup();
  for (let x = 10; x <= 21; x++) for (let z = 0; z <= 11; z++) w.blocks.set(`${x},${z},0`, block({ passable: true }));
  const before = structuredClone([...w.blocks]);
  await w.give();
  await w.run(301_000);
  assert.equal(w.lit().length, 10);
  assert.deepEqual([...w.blocks], before, "nothing was placed or changed");
  const k = w.lit()[0]!;
  assert.equal(w.gold.dress("land", k, { colorRgb: 1, passable: true }).passable, false);
  await w.run(10 * 60_000 + 5000);
  assert.equal(w.gold.dress("land", k, { colorRgb: 1, passable: true }).passable, true);
});

const SUBS = { on: true, usd: 0.5, dailyUsd: 5 };

test("a Twitch sub turns the public middle gold: ten blocks every 30 seconds for five minutes", async () => {
  const s = setup();
  assert.deepEqual(s.gold.sub("k1", "Viewer"), { ok: false, error: "off" }, "off until an admin turns it on");
  assert.ok(s.gold.setSubSettings(SUBS));
  const r = s.gold.sub("k1", "Viewer");
  assert.ok(r.ok && r.startsInMs === 60_000);
  await s.run(2_000);
  let now = s.last(MIA, "goldRoom")!.now!;
  assert.deepEqual([now.phase, now.by, now.zoneId, now.totalMs], ["soon", "Viewer", 0, 60_000]);
  await s.run(60_000);
  now = s.last(MIA, "goldRoom")!.now!;
  assert.deepEqual([now.phase, now.lit, now.totalMs, now.leftLuna], ["gold", 10, 300_000, 250_000_000]);
  assert.equal(now.perBlockLuna, 2_500_000, "$0.50 over 100 blocks");
  for (let round = 0; round < 10; round++) {
    assert.equal(s.lit().length, 10);
    assert.ok(!("no" in s.mine(MIA)), `round ${round}`);
    assert.ok("no" in s.mine(MIA), "one block each per round");
    await s.run(30_000);
  }
  assert.equal(s.last(MIA, "goldRoom")!.now, null);
  const done = s.store.finished(1)[0]!;
  assert.deepEqual([done.minedBlocks, done.minedLuna], [10, "25000000"]);
  assert.equal(s.store.leftoverLuna(), 0, "nobody paid for the rest, so nothing is owed");
  assert.equal(s.blocks.size, 0);
});

test("the same sub counts once, also after a restart, and the day has a limit", async () => {
  const s = setup();
  s.gold.setSubSettings({ on: true, usd: 0.5, dailyUsd: 1 });
  const a = s.gold.sub("k1", "One");
  const again = s.gold.sub("k1", "One");
  assert.ok(a.ok && again.ok && again.duplicate && again.id === a.id);
  assert.ok(s.gold.sub("k2", "Two").ok);
  assert.deepEqual(s.gold.sub("k3", "Three"), { ok: false, error: "daily_limit" });
  const later = setup({ store: s.store });
  assert.deepEqual(later.gold.subSettings(), { on: true, usd: 0.5, dailyUsd: 1 });
  assert.equal((later.gold.sub("k1", "One") as { duplicate?: boolean }).duplicate, true);
  assert.deepEqual(later.gold.sub("k4", "Four"), { ok: false, error: "daily_limit" });
});

test("the Resident carries the thanks: a new sub for a minute, then the one whose room it is", async () => {
  const s = setup();
  const thanks = () => s.last(MIA, "goldRoom")!.thanks;
  const before = process.env.GOLD_ROOM_EXCLUDED_WALLETS;
  s.gold.setSubSettings({ on: true, usd: 0.5, dailyUsd: 1 });
  try {
    process.env.GOLD_ROOM_EXCLUDED_WALLETS = "";
    s.gold.sub("k0", "Zero");
    assert.equal(thanks(), null, "nobody to carry it");
    process.env.GOLD_ROOM_EXCLUDED_WALLETS = `${KAI}, ${OWNER}`;
    await s.run(2_000);
    assert.deepEqual(thanks(), { wallet: KAI, by: "Zero", room: true });
    s.gold.sub("k1", "One");
    assert.deepEqual(thanks(), { wallet: KAI, by: "One", room: false }, "its gold comes later");
    s.gold.sub("k2", "Two");
    assert.deepEqual(thanks(), { wallet: KAI, by: "Two", room: false }, "also past the daily limit");
    await s.run(75_000);
    assert.deepEqual(thanks(), { wallet: KAI, by: "Zero", room: true });
    await s.run(290_000);
    assert.equal(thanks(), null, "over with its room");
  } finally {
    if (before === undefined) delete process.env.GOLD_ROOM_EXCLUDED_WALLETS;
    else process.env.GOLD_ROOM_EXCLUDED_WALLETS = before;
  }
});

test("a sub goes to the Space the Resident owns, and to the public middle when that cannot be used", async () => {
  const before = process.env.GOLD_ROOM_EXCLUDED_WALLETS;
  process.env.GOLD_ROOM_EXCLUDED_WALLETS = KAI;
  try {
    const s = setup();
    s.gold.setSubSettings(SUBS);
    s.gold.sub("k1", "One");
    await tick();
    let now = s.last(MIA, "goldRoom")!.now!;
    assert.deepEqual([now.zoneId, now.ownerName], [3, "Kai"]);
    await s.run(62_000);
    now = s.last(MIA, "goldRoom")!.now!;
    assert.deepEqual([now.phase, now.lit], ["gold", 10]);
    assert.ok(!("no" in s.mine(MIA)));
    const t = setup();
    t.spaces.push({ roomId: "land", zoneId: 4, owner: KAI, ownerName: "Kai", name: "Stream Room", parts: [{ minX: 60, minZ: 0, maxX: 69, maxZ: 9 }] });
    t.gold.setSubSettings(SUBS);
    t.gold.sub("k1", "One");
    await tick();
    assert.equal(t.last(MIA, "goldRoom")!.now!.zoneId, 4, "the one named Stream Room, though it is smaller");
    const u = setup();
    u.gold.setBlocked("land", 3, true);
    u.gold.setSubSettings(SUBS);
    u.gold.sub("k1", "One");
    await tick();
    assert.equal(u.last(MIA, "goldRoom")!.now!.zoneId, 0);
  } finally {
    if (before === undefined) delete process.env.GOLD_ROOM_EXCLUDED_WALLETS;
    else process.env.GOLD_ROOM_EXCLUDED_WALLETS = before;
  }
});

test("rooms that were paid for go before subs", async () => {
  const s = setup();
  s.gold.setSubSettings(SUBS);
  s.gold.sub("k1", "One");
  await s.run(2_000);
  s.gold.sub("k2", "Two");
  await s.give(1, 10, "Ada");
  await s.run(362_000);
  assert.equal(s.last(MIA, "goldRoom")!.now!.by, "Ada");
});

test("a sub waits for the payout wallet to be topped up, and is skipped when nobody does", async () => {
  const s = setup();
  s.gold.setSubSettings(SUBS);
  s.state.free = 249_999_999n;
  const real = Date.now;
  let at = real();
  Date.now = () => at;
  try {
    s.gold.sub("k1", "One");
    await tick();
    assert.equal(s.last(MIA, "goldRoom")?.now ?? null, null);
    assert.equal(s.told.length, 1);
    assert.equal(s.gold.adminView().queue[0]!.waitsForFunds, true);
    s.state.free = 250_000_000n;
    at += 30_000;
    await s.run(2_000);
    assert.equal(s.last(MIA, "goldRoom")!.now!.by, "One");
    await s.run(362_000);
    s.state.free = 0n;
    s.gold.sub("k2", "Two");
    at += 30_000;
    await s.run(2_000);
    at += 61 * 60_000;
    await s.run(2_000);
    assert.equal(s.gold.adminView().queue.length, 0);
    assert.equal(s.store.byIntent("k2")!.state, "ended");
    assert.equal(s.told.length, 3);
  } finally {
    Date.now = real;
  }
});

test("sub settings that make no sense are refused, and names stay clean", async () => {
  const s = setup();
  for (const bad of [{ on: true, usd: 0, dailyUsd: 5 }, { on: true, usd: 1, dailyUsd: 0.5 }, { on: true, usd: 21, dailyUsd: 50 }, { on: true }]) {
    assert.equal(s.gold.setSubSettings(bad), null);
  }
  s.gold.setSubSettings(SUBS);
  s.gold.sub("k1", "www.example.com");
  await tick();
  await s.run(1_000);
  assert.equal(s.last(MIA, "goldRoom")!.now!.by, "a subscriber");
  s.state.rate = null;
  assert.deepEqual(s.gold.sub("k2", "Two"), { ok: false, error: "no_price" });
});
