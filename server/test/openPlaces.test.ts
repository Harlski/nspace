/** Games in a world of their own: the rules of the cloth, who meets whom, rooms that begin on the clock, and what stays from day to day. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CommunityGames, GAMES_LIMITS, type GamesHost, type GamesMsg } from "../src/communityGames/engine.js";
import { GAME_KINDS } from "../src/communityGames/kinds/index.js";
import { BouncePlace } from "../src/communityGames/kinds/bounce.js";
import { flight, flown } from "../src/communityGames/kinds/bounceEndless.js";
import * as cloth from "../src/communityGames/kinds/bounceRules.js";
import { airMs, angleAt, BOUNCE, land, lightAt, peak, spinOf } from "../src/communityGames/kinds/bounceRules.js";
import { manifestProblems, type Addon } from "../src/communityGames/manifest.js";
import type { HallMsg, PlaceMode, PlaceRoom } from "../src/communityGames/places.js";
import { PlaceBook } from "../src/communityGames/placeBook.js";
import { gameWorldRoomId, isGameWorldRoomId } from "../src/gameWorlds.js";
// @ts-expect-error The page of the game is plain JavaScript.
import * as page from "../../addons/big-bounce/frontend/rules.js";

const RULES = { cloth: { width: 48, lights: 30 } };

function dice(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** When to let go, to land upright after so many turns. */
const holdFor = (v: number, from: number, turns: number): number[] => [100, 100 + Math.round(((turns * 360 - from) / spinOf(v)) * 1000)];
/** As many turns as fit into it. */
const fits = (v: number): number => Math.max(1, Math.floor((((airMs(v) - 250) / 1000) * spinOf(v)) / 360));

// ---- the cloth -----------------------------------------------------------------------------------

test("the page works out the same as the server", () => {
  const r = dice(3);
  for (const [k, v] of Object.entries(page.B)) assert.equal(v, (BOUNCE as Record<string, number>)[k], k);
  for (let i = 0; i < 400; i++) {
    const v = 11 + r() * 60;
    const from = (r() - 0.5) * 60;
    const held = Array.from({ length: Math.floor(r() * 6) }, () => r() * airMs(v)).sort((a, b) => a - b);
    const jump = { v, from, glow: Math.floor(r() * 36) };
    const [extra, rides] = [Math.floor(r() * 6), r() > 0.5];
    assert.deepEqual(page.land(jump, held, extra, rides), land(jump, held, extra, rides));
    assert.equal(page.airMs(v), airMs(v));
    assert.equal(page.peak(v), peak(v));
    assert.equal(page.forgives(v), cloth.forgives(v));
    const [at, ms] = [r() * airMs(v), r() * 4e6];
    assert.equal(page.angleAt(v, from, held, at), angleAt(v, from, held, at));
    assert.deepEqual(page.lightAt(i % 30, 30, 1234, 48, ms), lightAt(i % 30, 30, 1234, 48, ms));
    assert.equal(page.swellAt(ms, 48), cloth.swellAt(ms, 48));
  }
});

test("who lands on their feet goes higher, who does not starts again, and nobody grows for ever", () => {
  const from = { v: BOUNCE.v0, from: 0, glow: 0 };
  const one = land(from, holdFor(from.v, 0, 1), 0, false);
  assert.deepEqual([one.how, one.turns], ["perfect", 1]);
  assert.ok(one.next.v > from.v);
  assert.equal(land(from, [], 0, false).next.v < one.next.v, true, "doing nothing does not lift");
  const high = { v: 32, from: 0, glow: 12 };
  const lying = land(high, [100, 100 + 500 / spinOf(32) * 180 * 2], 0, false);
  assert.equal(lying.how, "crash");
  assert.deepEqual(lying.next, { v: BOUNCE.v0, from: 0, glow: 0 });
  // The same mistake low down is forgiven.
  assert.notEqual(land(from, [100, 100 + (300 / spinOf(from.v)) * 1000], 0, false).how, "crash");
  let j = from;
  const heights: number[] = [];
  for (let i = 0; i < 200; i++) {
    j = land(j, holdFor(j.v, j.from, fits(j.v)), 0, false).next;
    heights.push(peak(j.v));
  }
  assert.ok(heights[4]! > 12, `after five: ${heights[4]}`);
  assert.ok(heights.at(-1)! < 400, `after two hundred: ${heights.at(-1)}`);
});

function openCloth(seed = 7) {
  let now = 50_000;
  const place = new BouncePlace(RULES, { now, random: dice(seed) });
  const me = { n: 0, v: BOUNCE.v0 as number, from: 0, x: 0, at: 0, glow: 0 };
  const hear = (): Record<string, unknown>[] => {
    const what = (place.news()?.what ?? []) as Record<string, unknown>[];
    for (const w of what) if (w.k === "up" && w.ref === "p1") Object.assign(me, w);
    return what;
  };
  const wait = (ms: number): void => {
    now += ms;
    place.tick(now);
  };
  place.enter("p1", now);
  const start = (): void => {
    assert.equal(place.move("p1", "bounce.rest", { on: 0 }, now), null);
    hear();
  };
  /** One whole jump. */
  const jump = (over: Record<string, unknown> = {}, wrong = 0): string | null => {
    wait(50_000 + me.at + airMs(me.v) - now);
    const held = holdFor(me.v, me.from, fits(me.v));
    held[1]! += wrong;
    const why = place.move("p1", "bounce.land", { n: me.n, held, x: me.x, lights: [], wave: 0, ...over }, now);
    return why;
  };
  return { place, me, hear, wait, start, jump, now: () => now };
}

test("a landing counts as the server works it out, and only when it can be true", () => {
  const w = openCloth();
  assert.equal(w.jump(), "not-now", "at rest");
  w.start();
  assert.equal(w.me.n, 1);
  assert.equal(w.jump(), null);
  const up = w.hear().find((x) => x.k === "up")!;
  assert.deepEqual([up.n, up.how, up.turns], [2, "perfect", 1]);
  for (const bad of [{ held: [500, 100] }, { held: [1, 2, 99_999] }, { held: "x" }, { held: Array(40).fill(1) }, { x: 40 }, { x: w.me.x + 30 }, { x: Number.NaN }, { lights: [1.5] }, { lights: Array(20).fill(1) }, { wave: 2 }]) assert.equal(w.jump(bad), "not-allowed", JSON.stringify(bad));
  assert.equal(w.jump({ n: 1 }), "not-now", "that one is over");
  assert.equal(w.jump(), null);
  w.hear();
  // Before the jump can be over.
  assert.equal(w.place.move("p1", "bounce.land", { n: w.me.n, held: [], x: w.me.x, lights: [], wave: 0 }, w.now() + 100), "not-allowed");
  // Long after it.
  w.wait(airMs(w.me.v) + 4000);
  assert.equal(w.place.move("p1", "bounce.land", { n: w.me.n, held: [], x: w.me.x, lights: [], wave: 0 }, w.now()), "not-now");
  assert.ok(w.hear().some((x) => x.k === "rest"), "their page stood still, so they wait at the bottom");
  w.start();
  assert.equal(w.me.v, BOUNCE.v0);
});

test("a run is kept with its jumps, and falling over ends it", () => {
  const w = openCloth();
  w.start();
  for (let i = 0; i < 6; i++) {
    assert.equal(w.jump(), null);
    w.hear();
  }
  const best = Math.round(peak(w.me.v) * 10);
  const growing = w.place.runs();
  assert.ok(growing.length > 2 && growing.every((r) => r.run === null), "points at once");
  assert.equal(w.jump({ held: [100, 100 + ((fits(w.me.v) * 360 + 180) / spinOf(w.me.v)) * 1000] }), null);
  assert.equal(w.hear().find((x) => x.k === "up")!.how, "crash");
  const over = w.place.runs().find((r) => r.run)!;
  assert.equal(over.points, best);
  assert.equal((over.run as { jumps: unknown[] }).jumps.length, 7);
  assert.equal(w.me.v, BOUNCE.v0);
  assert.equal(w.me.best, best, "what they reached stays");
});

test("a light counts once, and only for who can have flown through it", () => {
  let found = 0;
  for (let n = 1; n <= 80; n++) {
    const w = openCloth(n);
    const seed = w.place.view(w.now()).seed as number;
    w.start();
    for (let i = 0; i < 4; i++) {
      w.jump();
      w.hear();
    }
    const lights = Array.from({ length: 30 }, (_, i) => lightAt(i, 30, seed, 48, w.me.at + airMs(w.me.v)));
    const near = lights.find((l) => l.ageMs > 9000 && l.ageMs < 20_000 && l.y < peak(w.me.v) - 1 && Math.abs(l.x - w.me.x) < 4);
    const far = lights.filter((l) => Math.abs(l.x - w.me.x) > 35 || l.y > peak(w.me.v) + 10).map((l) => l.id);
    if (!near) continue;
    found++;
    const had = w.me.glow;
    assert.equal(w.jump({ lights: [near.id, near.id, ...far.slice(0, 3), 1e9] }), null);
    w.hear();
    assert.equal(w.me.glow, had + 2 + near.worth);
    w.jump({ lights: [near.id] });
    w.hear();
    assert.equal(w.me.glow, had + 4 + near.worth, "taken is taken");
  }
  assert.ok(found > 5, `${found} within reach`);
});

test("a wave lifts who comes down on it", () => {
  const run = (wave: 0 | 1, x: number): number => {
    const w = openCloth();
    w.place.enter("p2", w.now());
    const other = (w.place.view(w.now()).people as { ref: string; x: number }[])[1]!;
    w.start();
    assert.equal(w.place.move("p2", "bounce.rest", { on: 0 }, w.now()), null);
    w.wait(airMs(BOUNCE.v0));
    assert.equal(w.place.move("p2", "bounce.land", { n: 1, held: [], x: other.x, lights: [], wave: 0 }, w.now()), null);
    // Its ring reaches the first one a moment later. They fly a little longer because they came later.
    assert.equal(w.place.move("p1", "bounce.land", { n: 1, held: [], x, lights: [], wave }, w.now()), null);
    w.hear();
    return w.me.v;
  };
  assert.ok(run(1, 2) > run(0, 2));
  assert.equal(run(1, -4), run(0, -4), "there is none that far away");
});

test("what is said about a place is checked", () => {
  const manifest = (rules: unknown) => ({ id: "test", version: "1.0.0", apiVersion: "1", icon: "🎲", frontend: "frontend/index.html", kind: "bounce", capabilities: ["session", "game.bounce"], calls: [...GAME_KINDS.bounce!.calls], rules, storage: "none", budgets: { callsPerSecond: 12, bundleKB: 60, memoryMB: 50 }, banner: { fps: 6, floor: 0.8 }, strings: { en: { title: "Test" } }, dependencies: {} });
  const good = { lobby: { mode: "open", most: 24 }, cloth: { width: 48, lights: 30 } };
  assert.deepEqual(manifestProblems(manifest(good), "test"), []);
  for (const banner of [undefined, {}, { fps: 0 }, { fps: 6, floor: 2 }, { fps: 6, url: "x" }]) assert.match(manifestProblems({ ...manifest(good), banner }, "test").join(), /banner/, JSON.stringify(banner));
  for (const bad of [{ ...good, lobby: { mode: "party", most: 4 } }, { ...good, lobby: { mode: "open", most: 99 } }, { ...good, cloth: { width: 48, lights: 31 } }, { ...good, cloth: { width: 5, lights: 30 } }, { ...good, more: 1 }]) assert.notDeepEqual(manifestProblems(manifest(bad), "test"), [], JSON.stringify(bad));
});

// ---- who meets whom ------------------------------------------------------------------------------

const caves = (most = 4): Addon => ({ id: "cave", version: "1.0.0", icon: "🦇", frontend: "frontend/index.html", strings: { en: { title: "Test" } }, kind: "dark", calls: [...GAME_KINDS.dark!.calls], rules: { lobby: { mode: "rooms", most }, cave: { size: 13, hunters: 1, fire: 30 } }, game: GAME_KINDS.dark! });
const place = (most = 24): Addon => ({ id: "cloth", version: "1.0.0", icon: "🤸", frontend: "frontend/index.html", strings: { en: { title: "Test" } }, kind: "bounce", calls: [...GAME_KINDS.bounce!.calls], rules: { lobby: { mode: "open", most }, ...RULES }, game: GAME_KINDS.bounce! });

/** How to play each mode without a mistake. `held`: they land upright. */
const STANDARD = { air: airMs, meters: peak, held: (v: number, from: number): number[] => holdFor(v, from, fits(v)) };
const INFINITE: typeof STANDARD = {
  air: (v) => flight(v).air,
  meters: (v) => v,
  held(v, from) {
    const { air } = flight(v);
    const angle = (ms: number): number => flown(v, from, [0], ms).angle;
    const whole = Math.floor(angle(air) / 360) * 360;
    let [low, high] = [0, air];
    while (high - low > 1) angle((low + high) / 2) < whole ? (low = (low + high) / 2) : (high = (low + high) / 2);
    return [0, Math.round(high)];
  },
};

/** `banners`: by id, the room of each. All of them can be reached, except those that are `far`. */
function setup(where: Record<string, string>, most = 24, book = new PlaceBook(), banners: Record<string, string> = {}) {
  let now = 1_700_000_000_000;
  const rooms = new Map(Object.entries(where));
  const stood = new Map<string, { x: number; z: number }>();
  const [busy, off, blocks, closed] = [new Set<string>(), new Set<string>(), new Set<string>(), [] as string[]];
  const inbox: { to: string; msg: GamesMsg }[] = [];
  const logs: Record<string, unknown>[] = [];
  /** Who jumped into the banner of a game of the Experience Hall, which game, and which banner. */
  const inHall: string[][] = [];
  const behind = (banner: string): string => (banner.startsWith("hall") ? "hall:color-call" : "cloth");
  const recorded: { room: string; msg: HallMsg }[] = [];
  const move = (a: string, to: string): void => {
    games.depart(a, to);
    rooms.set(a, to);
    games.arrive(a, to);
    games.resume(a);
  };
  const host: GamesHost = {
    now: () => now,
    random: dice(),
    playerName: (room, a) => (rooms.get(a) === room ? `name-${a}` : null),
    findPlayer: () => null,
    busyElsewhere: (_r, a) => busy.has(a),
    send: (to, msg) => void (rooms.has(to) && inbox.push({ to, msg: structuredClone(msg) })),
    broadcast: (room, msg) => {
      for (const [a, r] of rooms) if (r === room) inbox.push({ to: a, msg: structuredClone(msg) });
    },
    blocked: (by, who) => blocks.has(`${by}>${who}`),
    allowed: (id, room) => !off.has(id) && !isGameWorldRoomId(room),
    toWorld: (world, from, a) => {
      if (rooms.get(a) !== from) return;
      stood.set(a, { x: 3, z: 4 });
      move(a, world);
    },
    fromWorld: (world, from, a) => void (rooms.get(a) === world && move(a, from)),
    closeWorld: (world) => void closed.push(world),
    stood: (a) => stood.get(a) ?? null,
    bannerGame: (room, _a, id) => (banners[id] === room && id !== "far" ? behind(id) : null),
    bannersIn: (room) => Object.entries(banners).flatMap(([id, r]) => (r === room ? [behind(id)] : [])),
    bannerRooms: (game) => [...new Set(Object.entries(banners).flatMap(([id, r]) => (behind(id) === game ? [r] : [])))].filter((r) => [...rooms.values()].includes(r)),
    hall: {
      enter: (a, id, banner) => (busy.has(a) ? "busy" : (inHall.push([a, id, banner]), null)),
      board: (id) => ({ addonId: id, people: inHall.map(([a]) => ({ address: a, name: `name-${a}` })), best: [{ address: "BEST", name: "name-BEST", points: 12, ever: true }] }),
      open: (viewer) => !off.has("hall") && viewer !== "GUEST",
    },
    nameOf: (a) => `name-${a}`,
    liveRooms: () => new Set([...rooms.values()].filter((r) => !isGameWorldRoomId(r))),
    log: (e) => void logs.push(e),
    record: (room, msg) => void recorded.push({ room, msg: structuredClone(msg) as HallMsg }),
  };
  const games: CommunityGames = new CommunityGames(host, new Map([["cloth", place(most)], ["cave", caves(Math.min(4, most))]]), book);
  const all = <T extends GamesMsg["type"]>(who: string, type: T) => inbox.filter((m) => m.to === who && m.msg.type === type).map((m) => m.msg as Extract<GamesMsg, { type: T }>);
  /** What the page of `who` knows by now. */
  const seen = (who: string) => {
    let s = { people: [] as string[], rooms: null as PlaceRoom[] | null, modes: null as PlaceMode[] | null, over: false, game: {} as Record<string, unknown> };
    for (const { to, msg } of inbox) {
      if (to !== who || (msg.type !== "addonPlace" && msg.type !== "addonNews")) continue;
      if (msg.type === "addonPlace") s = { people: [], rooms: null, modes: null, over: false, game: {} };
      if (msg.people) s.people = msg.people.map((p) => p.name.slice(5));
      if (msg.rooms !== undefined) s.rooms = msg.rooms;
      if (msg.modes) s.modes = msg.modes;
      if (msg.over) s.over = true;
      Object.assign(s.game, msg.game);
    }
    return s;
  };
  let seq = 0;
  const call = (who: string, fn: string, args?: unknown): string => {
    now += 120;
    games.call(who, rooms.get(who)!, { seq: ++seq, fn, args, gameId: all(who, "addonPlace").at(-1)?.gameId });
    const r = all(who, "addonResult").at(-1)!;
    assert.equal(r.seq, seq, "every call is answered");
    return r.ok ? "ok" : r.reason!;
  };
  const pass = (ms: number): void => {
    for (const end = now + ms; now < end; ) {
      now = Math.min(end, now + 50);
      games.tick();
    }
  };
  const mode = (who: string, id: unknown): string => call(who, "place.mode", { mode: id });
  /** `way`: which mode they choose as soon as they are there. Null: they are still looking at them. */
  const enter = (who: string, addonId = "cloth", way: string | null = addonId === "cloth" ? "standard" : null): string => {
    assert.equal(call(who, "place.enter", { addonId }), "ok");
    pass(GAMES_LIMITS.curtainMs + 150);
    if (way !== null) assert.equal(mode(who, way), "ok");
    return all(who, "addonPlace").at(-1)!.gameId;
  };
  /** Jumps for so long, with nearly as many turns as fit. */
  const bounce = (who: string, times: number, how = STANDARD): number => {
    const me = all(who, "addonPlace").at(-1)!.me;
    const mine = () => all(who, "addonNews").flatMap((m) => (m.game?.what ?? []) as Record<string, any>[]).filter((w) => w.k === "up" && w.ref === me).at(-1)!;
    if (call(who, "bounce.rest", { on: 0 }) !== "ok") throw new Error("not up");
    pass(200);
    let top = 0;
    for (let i = 0; i < times; i++) {
      const u = mine();
      const opened = now - (all(who, "addonNews").filter((m) => m.game).at(-1)!.game!.now as number);
      pass(Math.max(0, u.at + how.air(u.v) - (now - opened)));
      top = Math.max(top, Math.round(how.meters(u.v) * 10));
      assert.equal(call(who, "bounce.land", { n: u.n, held: how.held(u.v, u.from), x: u.x, lights: [], wave: 0 }), "ok");
      pass(150);
    }
    return top;
  };
  return { games, book, call, pass, mode, enter, bounce, all, rooms, banners, busy, off, blocks, closed, inHall, logs, recorded, seen, move, skip: (ms: number) => void (now += ms), now: () => now };
}

test("one tap and they are in, alone, without anybody to wait for", () => {
  const w = setup({ A: "hub", B: "hub" });
  assert.deepEqual(w.games.list("hub").map((a) => [a.id, a.most, a.tenths]), [["cloth", 24, true], ["cave", 4, undefined]]);
  assert.equal(w.call("A", "invite.open", { addonId: "cloth" }), "off", "nobody is invited to it");
  assert.equal(w.call("A", "place.enter", { addonId: "nothing" }), "off");
  const id = w.enter("A");
  const s = w.all("A", "addonPlace").at(-1)!;
  assert.equal(w.rooms.get("A"), gameWorldRoomId(id));
  assert.deepEqual(s.people.map((p) => [p.ref, p.name, p.points]), [["p1", "name-A", 0]]);
  assert.equal(s.visitors, 1);
  assert.ok(w.bounce("A", 5) > 100);
  assert.equal(w.call("A", "place.enter", { addonId: "cloth" }), "off", "from in there");
  assert.equal(w.call("A", "game.leave"), "ok");
  assert.equal(w.rooms.get("A"), "hub");
  assert.deepEqual(w.closed, [gameWorldRoomId(id)], "nobody is left");
  assert.deepEqual(w.logs.map((l) => [l.event, l.why, l.roomId]), [["start", undefined, gameWorldRoomId(id)], ["end", "left", gameWorldRoomId(id)]]);
  assert.ok((w.logs[1]!.points as number) > 10, "in meters");
});

test("people of all rooms meet in the same place, and each goes back to their own", () => {
  const w = setup({ A: "hub", B: "chamber", C: "hub" });
  const id = w.enter("A");
  assert.equal(w.enter("B"), id);
  const [me] = w.all("A", "addonNews").filter((m) => m.people).slice(-1);
  assert.deepEqual(me!.people!.map((p) => p.name), ["name-A", "name-B"]);
  w.bounce("B", 3);
  assert.ok(w.all("A", "addonNews").some((m) => ((m.game?.what ?? []) as { k: string; ref: string }[]).some((x) => x.k === "up" && x.ref === "p2")), "one sees the other jump");
  w.call("B", "game.leave");
  assert.equal(w.rooms.get("B"), "chamber");
  assert.equal(w.rooms.get("A"), gameWorldRoomId(id));
  assert.deepEqual(w.closed, []);
});

test("the room they came from sees them jump where they stood, and other rooms only how many there are", () => {
  const w = setup({ A: "hub", B: "hub", C: "chamber" });
  w.enter("A");
  const away = (who: string) => w.all(who, "addonAway").at(-1)!;
  assert.deepEqual(away("B").people, [{ address: "A", name: "name-A", addonId: "cloth", x: 3, z: 4 }]);
  assert.deepEqual(away("C"), { type: "addonAway", roomId: "chamber", people: [], playing: { cloth: 1 } });
  assert.deepEqual(w.games.arrive("B", "hub").away, away("B"), "also for somebody who comes in later");
  w.bounce("A", 3);
  const hops = w.all("B", "addonHop");
  assert.ok(hops.length >= 3 && hops.every((h) => h.address === "A" && h.height > 0 && h.height <= 1));
  assert.ok(hops.at(-1)!.height > hops[0]!.height);
  assert.equal(w.all("C", "addonHop").length, 0);
  assert.equal(JSON.stringify([w.all("B", "addonAway"), hops]).includes("game-world-"), false, "nobody hears which room it is");
  w.call("A", "game.leave");
  assert.deepEqual([away("B").people, away("B").playing, away("C").playing], [[], {}, {}]);
});

test("somebody who plays something else, or is already in there, is not taken", () => {
  const w = setup({ A: "hub", B: "hub" });
  w.busy.add("A");
  assert.equal(w.call("A", "place.enter", { addonId: "cloth" }), "busy");
  w.busy.clear();
  assert.equal(w.call("A", "place.enter", { addonId: "cloth" }), "ok");
  assert.equal(w.games.isPlaying("A"), true, "soccer waits, too");
  assert.equal(w.call("A", "place.enter", { addonId: "cloth" }), "busy");
  // They go elsewhere before the picture has closed.
  w.move("A", "chamber");
  assert.equal(w.games.isPlaying("A"), false);
  w.pass(2000);
  assert.equal(w.rooms.get("A"), "chamber");
});

test("a full hall opens another one, and the next one joins the most people", () => {
  const w = setup({ A: "hub", B: "hub", C: "hub", D: "hub" }, 2);
  for (const p of ["A", "B", "C"]) w.enter(p);
  w.pass(200);
  assert.deepEqual([w.seen("A").people, w.seen("B").people, w.seen("C").people], [["A", "B"], ["A", "B"], ["C"]]);
  assert.deepEqual(w.all("D", "addonAway").at(-1)!.playing, { cloth: 3 });
  w.call("A", "game.leave");
  w.call("B", "game.leave");
  assert.deepEqual(w.closed, [], "somebody is still in the other one");
  w.enter("D");
  w.pass(200);
  assert.deepEqual(w.seen("D").people, ["C", "D"], "where somebody is");
});

// ---- rooms that begin on the clock ---------------------------------------------------------------

const MINUTE = 60_000;
const start = (r: PlaceRoom): number => r.startsAt;

test("one minute between them: three rooms wait, and people choose with whom they go", () => {
  const w = setup({ A: "hub", B: "hub", C: "chamber", D: "hub", E: "hub", F: "hub" });
  w.enter("A", "cave");
  const { rooms } = w.seen("A");
  assert.equal(rooms!.length, 3);
  assert.deepEqual(rooms!.map((r) => start(r) - start(rooms![0]!)), [0, MINUTE, 2 * MINUTE]);
  assert.ok(rooms!.every((r) => start(r) % MINUTE === 0 && r.inMs > 0));
  assert.ok(start(rooms![0]!) - w.now() <= MINUTE, "nobody waits for longer than a minute");
  assert.deepEqual(rooms!.map((r) => r.people.length), [1, 0, 0]);
  w.enter("B", "cave");
  w.enter("C", "cave");
  w.pass(200);
  assert.deepEqual(w.seen("A").people, ["A", "B", "C"], "who comes is put in with who waits");
  assert.equal(w.call("B", "place.room", { startsAt: start(rooms![2]!) }), "ok");
  w.pass(200);
  assert.deepEqual([w.seen("A").people, w.seen("B").people], [["A", "C"], ["B"]]);
  assert.deepEqual(w.seen("A").rooms!.map((r) => [r.people.map((p) => p.name), r.mine]), [[["name-A", "name-C"], true], [[], false], [["name-B"], false]]);
  assert.equal(w.rooms.get("A"), w.rooms.get("B"), "without a way from room to room");
  for (const bad of [start(rooms![2]!) + 1, start(rooms![0]!) - MINUTE, start(rooms![2]!) + MINUTE * 5, "x", null]) assert.equal(w.call("A", "place.room", { startsAt: bad }), "not-now", String(bad));
  assert.equal(w.call("A", "place.room", { startsAt: start(rooms![0]!) }), "already");
  // Four of them at most. The fifth has a room of the same time for themselves.
  for (const p of ["D", "E", "F"]) w.enter(p, "cave");
  w.pass(200);
  assert.deepEqual([w.seen("A").people, w.seen("F").people], [["A", "C", "D", "E"], ["F"]]);
  assert.equal(start(w.seen("F").rooms!.find((r) => r.mine)!), start(rooms![0]!));
});

test("it begins on time, and then nobody comes or goes to another room until it is over", () => {
  const w = setup({ A: "hub", B: "hub" });
  w.enter("A", "cave");
  const first = start(w.seen("A").rooms![0]!);
  w.pass(first - w.now() - 200);
  assert.equal(w.seen("A").rooms!.length, 3, "their own is still there for who waits in it");
  assert.equal(start(w.seen("A").rooms![0]!), first);
  assert.equal(w.call("B", "place.enter", { addonId: "cave" }), "ok");
  assert.equal(start(w.seen("B").rooms!.find((r) => r.mine)!), first + MINUTE, "too late for the others");
  w.pass(400);
  assert.equal(w.seen("A").rooms, null);
  assert.equal(w.call("A", "place.room", { startsAt: first + MINUTE }), "not-now");
  // Nobody brings anything, so the fire is out after half a minute.
  w.pass(32_000);
  const over = w.seen("A");
  assert.equal(over.over, true);
  assert.equal(over.rooms!.length, 3, "and on they go");
  assert.equal(start(over.rooms![0]!), first + MINUTE);
  assert.deepEqual(over.rooms![0]!.people.map((p) => p.name), ["name-B"]);
  assert.equal(w.call("A", "place.room", { startsAt: first + MINUTE }), "ok");
  w.pass(200);
  assert.deepEqual([w.seen("A").people, w.seen("A").over], [["B", "A"], false]);
  assert.deepEqual(w.logs.filter((l) => l.address === "A").map((l) => [l.event, l.why]), [["start", undefined], ["end", "over"], ["start", undefined]]);
});

test("in rooms people who blocked each other do not meet", () => {
  const w = setup({ A: "hub", B: "hub", C: "hub" });
  w.blocks.add("B>A");
  w.enter("A", "cave");
  w.enter("B", "cave");
  w.enter("C", "cave");
  w.pass(200);
  assert.deepEqual([w.seen("A").people, w.seen("B").people], [["A", "C"], ["B"]]);
  const mine = w.seen("B").rooms!;
  assert.deepEqual(mine.map((r) => r.people.map((p) => p.name)), [["name-B"], [], []], "and hear nothing of each other");
  assert.equal(w.call("A", "place.room", { startsAt: start(mine[1]!) }), "ok");
  assert.equal(w.call("B", "place.room", { startsAt: start(mine[1]!) }), "ok");
  w.pass(200);
  assert.deepEqual([w.seen("A").people, w.seen("B").people], [["A"], ["B"]]);
});

test("a lost line in a room: they are back in the same one, and the last one to go closes it", () => {
  const w = setup({ A: "hub", B: "hub" });
  w.enter("A", "cave");
  w.enter("B", "cave");
  w.games.disconnect("B");
  w.pass(2000);
  w.games.resume("B");
  assert.deepEqual(w.seen("B").people, ["A", "B"]);
  w.call("A", "game.leave");
  assert.deepEqual(w.closed, []);
  w.call("B", "game.leave");
  assert.equal(w.closed.length, 1);
  assert.equal(w.games.running().length, 0);
});

test("a recording has all of a hall now and then, and what changed in between, for a replay", () => {
  const w = setup({ A: "hub", B: "hub" });
  w.enter("A", "cave");
  const first = start(w.seen("A").rooms![0]!);
  w.enter("B", "cave");
  w.pass(first + 25_000 - w.now());
  const world = w.rooms.get("A")!;
  assert.ok(w.recorded.every((r) => r.room === world));
  const lines = w.recorded.map((r) => r.msg);
  const whole = lines.filter((m) => m.type === "addonHall");
  assert.ok(whole.length >= Math.floor((w.now() - first) / 10_000), "one can begin to watch anywhere");
  assert.deepEqual(whole.at(-1)!.people!.map((p) => [p.displayName, p.address]), [["name-A", "A"], ["name-B", "B"]]);
  assert.equal(JSON.stringify(lines).includes('"name"'), false, "names are where they are taken out of old recordings");
  // Told one after the other they are how it was in the end.
  const now: Record<string, unknown> = {};
  for (const m of lines) Object.assign(now, m.game ?? {});
  const seen = w.seen("A").game;
  for (const k of ["depth", "map", "people", "crystals", "fuel"]) assert.deepEqual(now[k], seen[k], k);
  // A recording that begins in the middle has it all as well.
  const [again] = w.games.recording(world);
  assert.equal(again!.type, "addonHall");
  assert.equal((again as { startsAt: number }).startsAt, first);
});

// ---- more than one way to play it ----------------------------------------------------------------

/** Who plays what, as `who` sees it, and which one is theirs. */
const told = (modes: PlaceMode[] | null | undefined) => modes!.map((m) => [m.id, m.people.map((p) => p.name.slice(5)).join(""), m.mine]);
const never = [["standard", "", true], ["infinite", "", false]];

test("who comes chooses first how to play: until then they are with nobody, and nothing has begun", () => {
  const w = setup({ A: "hub", B: "hub" });
  const id = w.enter("A", "cloth", null);
  const first = w.all("A", "addonPlace").at(-1)!;
  assert.equal(first.choose, true);
  assert.deepEqual([told(first.modes), first.modes!.map((m) => m.best), first.game.mode], [never, [null, null], "standard"]);
  assert.deepEqual([w.logs, w.games.counts.get("cloth")?.started ?? 0], [[], 0]);
  w.enter("B", "cloth", null);
  w.pass(200);
  assert.deepEqual([told(w.seen("A").modes), told(w.seen("B").modes)], [never, never]);
  // The one that they are in already.
  assert.equal(w.mode("A", "standard"), "ok");
  const now = w.all("A", "addonPlace").at(-1)!;
  assert.deepEqual([now.choose, now.me, now.gameId, told(now.modes)], [undefined, first.me, id, [["standard", "A", true], ["infinite", "", false]]]);
  w.pass(200);
  assert.deepEqual(told(w.seen("B").modes), [["standard", "A", true], ["infinite", "", false]], "who still looks hears of it");
  const states = w.all("A", "addonPlace").length;
  assert.equal(w.mode("A", "standard"), "ok");
  assert.deepEqual([w.all("A", "addonPlace").length, w.logs.map((l) => [l.address, l.event, l.mode])], [states, [["A", "start", "standard"]]], "a second time nothing happens");
  // Gone without a choice: they never played.
  w.call("B", "game.leave");
  assert.deepEqual([w.logs.length, w.games.counts.get("cloth")], [1, { started: 1, finished: 0, refused: 0 }]);
});

test("into the other way to play it, and back: other people, in the same world", () => {
  const w = setup({ A: "hub", B: "hub", C: "hub" });
  for (const p of ["A", "B"]) w.enter(p);
  w.enter("C", "cloth", "infinite");
  w.pass(200);
  assert.deepEqual([w.seen("A").people, w.seen("C").people], [["A", "B"], ["C"]]);
  assert.deepEqual([w.seen("A").game.mode, w.seen("C").game.mode], ["standard", "infinite"]);
  assert.deepEqual(told(w.seen("C").modes), [["standard", "AB", false], ["infinite", "C", true]]);
  assert.ok(w.bounce("B", 3) > 0);
  const heard = w.all("A", "addonNews").length;
  assert.equal(w.mode("B", "infinite"), "ok");
  w.pass(200);
  assert.deepEqual([w.seen("A").people, w.seen("B").people, w.seen("C").people], [["A"], ["C", "B"], ["C", "B"]]);
  assert.deepEqual(told(w.all("A", "addonNews").slice(heard).find((m) => m.modes)!.modes), [["standard", "A", true], ["infinite", "CB", false]], "who stays hears of it");
  assert.equal(w.rooms.get("B"), w.rooms.get("A"), "without a way from room to room");
  assert.deepEqual(w.all("B", "addonGone"), []);
  assert.ok(w.bounce("B", 4, INFINITE) > 0);
  assert.equal(w.mode("B", "standard"), "ok");
  w.pass(200);
  assert.deepEqual([w.seen("B").people, w.seen("C").people], [["A", "B"], ["C"]]);
  w.call("B", "game.leave");
  assert.deepEqual(w.logs.filter((l) => l.address === "B").map((l) => [l.event, l.mode, l.why]), [
    ["start", "standard", undefined], ["end", "standard", "left"],
    ["start", "infinite", undefined], ["end", "infinite", "left"],
    ["start", "standard", undefined], ["end", "standard", "left"],
  ]);
  const [one, other, again] = w.logs.filter((l) => l.address === "B" && l.event === "end");
  assert.ok((one!.points as number) > 0 && (other!.points as number) > 0 && again!.points === 0, "each with its own points");
});

test("a way to play that there is not is refused", () => {
  const w = setup({ A: "hub", B: "hub" });
  w.enter("A", "cloth", null);
  const states = w.all("A", "addonPlace").length;
  for (const bad of ["fast", "", "__proto__", 1, null, undefined, ["infinite"], {}]) assert.equal(w.mode("A", bad), "not-allowed", JSON.stringify(bad));
  assert.deepEqual([w.all("A", "addonPlace").length, w.logs.length], [states, 0]);
  w.enter("B", "cave");
  assert.equal(w.mode("B", "standard"), "not-allowed", "nor where there is only one");
});

test("nobody goes to and fro all the time, and the marks are put in order once for everybody", () => {
  const book = new PlaceBook();
  let asked = 0;
  const marks = book.marks.bind(book);
  book.marks = (id, now) => (asked++, marks(id, now));
  const people = [..."ABCDEFGHIJ"];
  const w = setup(Object.fromEntries(people.map((p) => [p, "hub"])), 24, book);
  for (const p of people) w.enter(p);
  w.pass(1500);
  const [logs, told] = [w.logs.length, asked];
  const got = Array.from({ length: 12 }, (_, i) => w.mode("A", i % 2 ? "standard" : "infinite"));
  assert.deepEqual([got[0], got[1]], ["ok", "not-now"]);
  // An end and a start for each time.
  assert.ok(w.logs.length - logs <= 6, `${w.logs.length - logs} lines`);
  w.pass(500);
  assert.ok(asked - told <= 6, `${asked - told} times`);
});

test("each way to play has marks of its own, and those from before belong to the first one", () => {
  const book = new PlaceBook();
  book.points("cloth", "OLD", 9000, 1_700_000_000_000);
  const w = setup({ A: "hub", B: "hub", C: "hub" }, 24, book);
  w.enter("A", "cloth", null);
  const best = (who: string) => w.all(who, "addonPlace").at(-1)!.modes!.map((m) => m.best?.address ?? null);
  assert.deepEqual(best("A"), ["OLD", null]);
  w.mode("A", "infinite");
  assert.deepEqual(w.all("A", "addonPlace").at(-1)!.marks, []);
  const far = w.bounce("A", 6, INFINITE);
  w.enter("B");
  const near = w.bounce("B", 4);
  w.pass(3200);
  assert.deepEqual(w.book.marks("cloth", w.now()).map((m) => [m.address, m.points]), [["OLD", 9000], ["B", near]]);
  assert.deepEqual(w.book.marks("cloth~infinite", w.now()).map((m) => [m.address, m.points]), [["A", far]]);
  assert.deepEqual(w.all("B", "addonNews").filter((m) => m.marks).at(-1)!.marks!.map((m) => m.address), ["OLD", "B"]);
  assert.deepEqual(w.all("A", "addonNews").filter((m) => m.marks).at(-1)!.marks!.map((m) => m.address), ["A"]);
  // Their best goes with the way to play, too.
  assert.equal(w.mode("A", "standard"), "ok");
  assert.deepEqual(w.all("A", "addonPlace").at(-1)!.best, { ever: 0, today: 0 });
  w.pass(500);
  assert.equal(w.mode("A", "infinite"), "ok");
  assert.deepEqual(w.all("A", "addonPlace").at(-1)!.best, { ever: far, today: far });
  w.enter("C", "cloth", null);
  assert.deepEqual([best("C"), w.all("C", "addonPlace").at(-1)!.visitors], [["OLD", "A"], 4], "everybody of today, whatever they played");
  assert.equal(w.mode("C", "standard"), "ok");
  w.pass(500);
  assert.equal(w.mode("C", "infinite"), "ok");
  w.call("A", "game.leave");
  assert.deepEqual(w.all("C", "addonPlace").at(-1)!.earlier, [], "without an end nobody is shown again");
});

test("who blocked each other does not see each other in the ways to play it, nor how far they got", () => {
  const w = setup({ A: "hub", B: "hub", C: "hub" });
  w.blocks.add("A>B");
  w.enter("A", "cloth", "infinite");
  w.bounce("A", 5, INFINITE);
  w.enter("B");
  w.bounce("B", 4);
  w.enter("C", "cloth", null);
  w.pass(200);
  assert.deepEqual([told(w.seen("A").modes), told(w.seen("B").modes)], [[["standard", "", false], ["infinite", "A", true]], [["standard", "B", true], ["infinite", "", false]]]);
  assert.deepEqual(told(w.seen("C").modes), [["standard", "B", true], ["infinite", "A", false]], "somebody else sees both");
  const best = (who: string) => w.seen(who).modes!.map((m) => m.best?.address ?? null);
  assert.deepEqual([best("A"), best("B"), best("C")], [[null, "A"], ["B", null], ["B", "A"]]);
});

test("the banner has one best for each way to play it", () => {
  const w = setup({ A: "hub", B: "hub", C: "hub", D: "hub" }, 24, new PlaceBook(), { one: "hub" });
  w.enter("A");
  w.enter("B", "cloth", "infinite");
  const near = w.bounce("A", 4);
  const far = w.bounce("B", 7, INFINITE);
  w.pass(3200);
  const board = w.all("C", "addonAway").at(-1)!;
  assert.deepEqual(board.boards, [{ addonId: "cloth", people: ["A", "B"].map((a) => ({ address: a, name: `name-${a}` })), best: [{ address: "A", name: "name-A", points: near, ever: true }, { address: "B", name: "name-B", points: far, ever: true }] }]);
  w.blocks.add("D>A");
  assert.deepEqual(w.games.awayFor("D", board).boards![0]!.best.map((m) => m.address), ["B"]);
});

test("a page that is loaded again after the choice is not asked again, and before it is", () => {
  const w = setup({ A: "hub", B: "hub" });
  w.enter("A", "cloth", "infinite");
  w.enter("B", "cloth", null);
  for (const p of ["A", "B"]) w.games.disconnect(p);
  w.pass(1000);
  assert.deepEqual(told(w.all("B", "addonPlace").at(-1)!.modes)[1], ["infinite", "A", false]);
  w.games.resume("B");
  const b = w.all("B", "addonPlace").at(-1)!;
  assert.deepEqual([b.choose, b.modes![1]!.people], [true, []], "who has lost the line plays nothing");
  w.games.resume("A");
  const a = w.all("A", "addonPlace").at(-1)!;
  assert.deepEqual([a.choose, a.game.mode, told(a.modes)], [undefined, "infinite", [["standard", "", false], ["infinite", "A", true]]]);
  w.pass(200);
  assert.deepEqual(told(w.seen("B").modes), [["standard", "", true], ["infinite", "A", false]]);
  assert.equal(w.logs.length, 1);
});

test("a game with only one way to play it does not speak of any", () => {
  const w = setup({ A: "hub", B: "hub" });
  for (const p of ["A", "B"]) w.enter(p, "cave");
  w.pass(500);
  const all = [...w.all("A", "addonPlace"), ...w.all("A", "addonNews")];
  assert.ok(all.length > 2);
  assert.ok(all.every((m) => !("modes" in m) && !("choose" in m)));
  assert.deepEqual(w.logs.map((l) => [l.event, "mode" in l]), [["start", false], ["start", false]]);
});

// ---- lost lines, switches, banners --------------------------------------------------------------

test("a lost line: they are kept for a while, at the bottom, and then let go", () => {
  const w = setup({ A: "hub", B: "hub" });
  const id = w.enter("A");
  w.enter("B");
  const top = w.bounce("B", 4);
  w.games.disconnect("B");
  w.pass(1000);
  const seen = w.all("A", "addonNews").filter((m) => m.people).at(-1)!.people!;
  assert.deepEqual(seen.map((p) => p.here), [true, false]);
  w.games.resume("B");
  const s = w.all("B", "addonPlace").at(-1)!;
  assert.equal(s.gameId, id);
  assert.equal(s.people[1]!.points, top, "their best is still there");
  assert.deepEqual(s.best, { ever: top, today: top });
  assert.equal((s.game.people as { rests: boolean }[])[1]!.rests, true);
  w.games.disconnect("B");
  w.pass(GAMES_LIMITS.awayMs + 200);
  assert.equal(w.games.worldOf("B"), null);
  assert.equal(w.games.worldOf("A"), gameWorldRoomId(id));
});

test("the switch: everybody is taken home", () => {
  const w = setup({ A: "hub", B: "chamber" });
  w.enter("A");
  w.enter("B");
  w.off.add("cloth");
  w.games.switched(["hub", "chamber"]);
  assert.deepEqual([w.rooms.get("A"), w.rooms.get("B")], ["hub", "chamber"]);
  assert.equal(w.all("A", "addonGone").at(-1)!.why, "stopped");
  assert.deepEqual(w.games.list("hub").map((a) => a.id), ["cave"]);
  assert.equal(w.call("A", "place.enter", { addonId: "cloth" }), "off");
});

test("a page that sends too much or nonsense does not disturb the others", () => {
  const w = setup({ A: "hub", B: "hub" });
  w.enter("A");
  w.enter("B");
  assert.equal(w.call("B", "sling.launch", {}), "undeclared");
  assert.equal(w.call("B", "bounce.land", null), "not-allowed");
  assert.equal(w.call("B", "bounce.rest", { on: 7 }), "not-allowed");
  w.pass(500);
  assert.ok(w.bounce("A", 2) > 0);
});

test("through a banner: the room sees them jump in and out, and the banner shows them meanwhile", () => {
  const w = setup({ A: "hub", B: "hub", C: "chamber", D: "chamber", E: "park" }, 24, new PlaceBook(), { one: "hub", two: "chamber", far: "hub" });
  for (const bad of ["far", "two", "nothing", 7, undefined]) assert.equal(w.call("A", "banner.enter", { banner: bad }), "not-here", String(bad));
  assert.equal(w.call("A", "banner.enter", { banner: "one" }), "ok");
  assert.deepEqual(w.all("B", "addonLeap"), [{ type: "addonLeap", roomId: "hub", address: "A", banner: "one", out: false }]);
  assert.equal(w.rooms.get("A"), "hub", "they are in the air");
  assert.equal(w.call("A", "banner.enter", { banner: "one" }), "busy", "once is enough");
  w.pass(GAMES_LIMITS.leapMs + 150);
  assert.ok(isGameWorldRoomId(w.rooms.get("A")!));
  assert.equal(w.mode("A", "standard"), "ok");
  const board = (who: string) => w.all(who, "addonAway").at(-1)!;
  assert.deepEqual(board("B").people, [], "in the banner, not where they stood");
  assert.deepEqual(board("B").boards, [{ addonId: "cloth", people: [{ address: "A", name: "name-A" }], best: [] }, { addonId: "cloth", people: [{ address: "A", name: "name-A" }], best: [] }]);
  assert.deepEqual(board("C").boards!.map((b) => b.people.length), [1], "banners in other rooms, too");
  assert.equal(board("E").boards, undefined, "no banner, nothing more to tell");
  w.blocks.add("D>A");
  const top = w.bounce("A", 4);
  assert.ok(w.all("B", "addonHop").length >= 4 && w.all("C", "addonHop").length >= 4);
  assert.equal(w.all("E", "addonHop").length, 0);
  w.pass(3200);
  assert.deepEqual(board("C").boards![0]!.best, [{ address: "A", name: "name-A", points: top, ever: true }]);
  assert.deepEqual(w.games.awayFor("D", board("C")).boards, [{ addonId: "cloth", people: [], best: [] }], "nothing of somebody they blocked");
  assert.equal(JSON.stringify([w.all("B", "addonAway"), w.all("B", "addonHop"), w.all("B", "addonLeap")]).includes("game-world-"), false);
  w.call("A", "game.leave");
  assert.equal(w.rooms.get("A"), "hub");
  assert.deepEqual(w.all("B", "addonLeap").at(-1), { type: "addonLeap", roomId: "hub", address: "A", banner: "one", out: true });
  assert.ok(w.all("A", "addonLeap").at(-1)!.out, "also to themselves: after a reload the page has forgotten");
  assert.deepEqual(board("B").boards![0]!.people, []);
  // The banner is taken away: the room hears of it.
  delete w.banners.one;
  delete w.banners.far;
  w.games.bannersChanged("hub");
  assert.equal(board("B").boards, undefined);
});

test("a game of the Experience Hall behind a banner: the room sees them jump, and who is in it", () => {
  const w = setup({ A: "hub", B: "hub", GUEST: "hub", D: "park" }, 24, new PlaceBook(), { one: "hub", hall1: "hub", hall2: "park" });
  const boards = (who: string) => (w.games.awayFor(who, w.all(who, "addonAway").at(-1)!).boards ?? []).map((b) => [b.addonId, b.people.map((p) => p.address).join(), b.best.map((m) => m.points).join()]);
  w.games.bannersChanged("hub");
  assert.deepEqual([boards("B"), boards("GUEST")], [[["cloth", "", ""], ["hall:color-call", "", "12"]], [["cloth", "", ""]]], "not for somebody it is closed to");
  // Only what stands in the room, and only from close by.
  assert.equal(w.call("A", "banner.enter", { banner: "hall2" }), "not-here");
  w.call("A", "invite.open", { addonId: "cloth" });
  assert.equal(w.call("A", "banner.enter", { banner: "hall1" }), "ok");
  assert.deepEqual(w.inHall, [["A", "hall:color-call", "hall1"]]);
  assert.deepEqual(w.all("B", "addonLeap").at(-1), { type: "addonLeap", roomId: "hub", address: "A", banner: "hall1", out: false });
  assert.equal(w.games.isPlaying("A"), false, "it is not one of these games");
  w.busy.add("B");
  assert.equal(w.call("B", "banner.enter", { banner: "hall1" }), "busy");
  assert.equal(w.all("A", "addonLeap").length, 1, "nobody jumps for nothing");
  w.games.boardChanged("hall:color-call");
  assert.deepEqual([boards("B")[1], boards("D")[0]], [["hall:color-call", "A", "12"], ["hall:color-call", "A", "12"]], "in every room with such a banner");
  w.games.hopOnBanners("hall:color-call", "A", { height: 0.3, ms: 600, turns: 1 });
  assert.deepEqual([w.all("B", "addonHop").at(-1)!.address, w.all("D", "addonHop").length], ["A", 1]);
  assert.deepEqual([w.games.behindBanner("hall:color-call"), w.games.behindBanner("hall:nothing"), w.games.behindBanner("cloth")], [true, false, true]);
});

test("a banner of a game that is switched off leads nowhere", () => {
  const w = setup({ A: "hub" }, 24, new PlaceBook(), { one: "hub" });
  w.off.add("cloth");
  assert.equal(w.call("A", "banner.enter", { banner: "one" }), "off");
  assert.equal(w.all("A", "addonLeap").length, 0);
});

// ---- what stays ----------------------------------------------------------------------------------

test("the next one finds the marks and the runs of who was there before", () => {
  const w = setup({ A: "hub", B: "hub", C: "hub", D: "hub" });
  w.enter("A");
  const top = w.bounce("A", 6);
  w.call("A", "game.leave");
  w.blocks.add("C>A");
  w.enter("B");
  const s = w.all("B", "addonPlace").at(-1)!;
  assert.deepEqual(s.marks, [{ address: "A", name: "name-A", points: top, ever: true }]);
  assert.equal(s.visitors, 2);
  assert.deepEqual(s.earlier.map((r) => [r.address, r.points, r.days]), [["A", top, 0]]);
  assert.ok((s.earlier[0]!.run as { jumps: unknown[] }).jumps.length >= 6, "how they really did it");
  w.enter("C");
  const c = w.all("C", "addonPlace").at(-1)!;
  assert.deepEqual([c.marks, c.earlier], [[], []], "blocked: neither their mark nor their run");
  w.enter("A");
  const a = w.all("A", "addonPlace").at(-1)!;
  assert.deepEqual(a.best, { ever: top, today: top });
  assert.deepEqual(a.earlier.map((r) => r.address), ["A"], "your own best run jumps beside you");
  w.enter("D");
  assert.deepEqual(w.all("D", "addonPlace").at(-1)!.earlier, [], "who is there jumps for real");
});

test("guests without a wallet play like everybody, and nothing is kept of them", () => {
  const w = setup({ "guest:1": "hub", B: "hub" });
  w.enter("guest:1");
  w.enter("B");
  const top = w.bounce("guest:1", 4);
  assert.equal(w.all("B", "addonNews").filter((m) => m.people).at(-1)!.people![0]!.points, top);
  w.call("guest:1", "game.leave");
  assert.deepEqual(w.book.marks("cloth", w.now()), []);
});

test("the book: today, ever, and only so much of it", () => {
  const DAY = 86_400_000;
  const book = new PlaceBook();
  const t = 20_000 * DAY + 1000;
  assert.equal(book.points("x", "A", 100, t), true);
  assert.equal(book.points("x", "A", 90, t), false);
  assert.equal(book.points("x", "B", 50, t), true);
  assert.deepEqual(book.marks("x", t).map((m) => [m.address, m.points, m.ever]), [["A", 100, true], ["B", 50, false]]);
  // The next day begins empty; the best there ever was stays.
  assert.equal(book.points("x", "B", 60, t + DAY), true);
  assert.deepEqual(book.marks("x", t + DAY).map((m) => [m.address, m.points, m.ever]), [["B", 60, false], ["A", 100, true]]);
  assert.deepEqual(book.best("x", "A", t + DAY), { ever: 100, today: 0 });
  assert.equal(book.visitors("x", t + DAY), 1);
  book.visit("x", "A", t + DAY);
  assert.equal(book.visitors("x", t + DAY), 2);
  // A better run replaces the old one, a worse one only when it is old.
  book.run("x", "A", 100, "first", t);
  book.run("x", "A", 80, "worse", t + DAY);
  assert.equal(book.earlier("x", 0, t + DAY, () => false)[0]!.run, "first");
  book.run("x", "A", 80, "worse", t + 40 * DAY);
  assert.equal(book.earlier("x", 0, t + 40 * DAY, () => false)[0]!.run, "worse");
  assert.deepEqual(book.earlier("x", 0, t + 80 * DAY, () => false), [], "nothing from long ago");
  for (let i = 0; i < 60; i++) book.run("y", `P${i}`, i * 10, i, t + i);
  const near = book.earlier("y", 305, t + 100, () => false);
  assert.deepEqual(near.map((r) => r.points), [310, 320, 300, 590], "a little better, a little worse, the newest");
  assert.equal(book.earlier("y", 0, t + 100, () => false, 100).length, 40);
});
