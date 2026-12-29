/** The caves of Hush: how people walk, what they are told, and what hunts them. Halls and rooms: openPlaces.test.ts. */
import assert from "node:assert/strict";
import { test } from "node:test";
import * as dark from "../src/communityGames/kinds/dark.js";
import { cave, DarkPlace, darkKind, HUSH, type Dir, type Walker } from "../src/communityGames/kinds/dark.js";
import { GAME_KINDS } from "../src/communityGames/kinds/index.js";
import type { GuestRef } from "../src/communityGames/kinds/types.js";
import { manifestProblems } from "../src/communityGames/manifest.js";
// @ts-expect-error The page of the game is plain JavaScript.
import * as page from "../../addons/hush/frontend/rules.js";

const RULES = { cave: { size: 19, hunters: 5, fire: 45 } };
const DX = [0, 0, 1, 0, -1];
const DY = [0, -1, 0, 1, 0];

function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Cave = {
  now: number;
  depth: number;
  size: number;
  map: string;
  fire: { x: number; y: number };
  fuel: { ms: number; at: number; burns: number };
  need: number;
  got: number;
  nextAt: number;
  crystals: { x: number; y: number }[];
  people: (Walker & { ref: GuestRef; carry: number; out: number; bright: number })[];
  hunters: (Walker & { id: number })[];
  waves: { by: GuestRef | null }[];
  over: boolean;
};
type Inside = {
  cave: { n: number; open: boolean[]; fromFire: Int16Array; wayTo(c: number): Int16Array };
  hunters: { id: number; x: number; y: number; dir: Dir; route: number[]; lit: boolean; goneUntil: number }[];
};

const START = 100_000;
/** Down in the first cave, unless `warm`. */
function open(seed = 1, people: GuestRef[] = ["p1"], warm = false) {
  let now = START;
  const place = new DarkPlace(RULES, { now, random: dice(seed), startsAt: START + 10_000 });
  for (const p of people) place.enter(p, now);
  const pass = (ms: number): void => {
    for (const end = now + ms; now < end; ) place.tick((now = Math.min(end, now + 50)));
  };
  const view = (): Cave => place.view(now) as unknown as Cave;
  const say = (ref: GuestRef, fn: string, args: Record<string, unknown> = {}): string | null => place.move(ref, fn, { t: now, ...args }, now);
  if (!warm) pass(10_600);
  return { place, pass, view, say, inside: place as unknown as Inside, now: () => now, me: () => view().people[0]! };
}

/** The next step on the known ways to one of `goals`, or to where nobody has been. */
function stepTo(v: Cave, me: Walker, goals: { x: number; y: number }[], avoid = 0): Dir {
  const at = (p: { x: number; y: number }): number => p.y * v.size + p.x;
  const from = at(me) + DX[me.dir]! + DY[me.dir]! * v.size;
  const near = (c: number): boolean => v.hunters.some((h) => Math.abs(h.x - (c % v.size)) + Math.abs(h.y - Math.floor(c / v.size)) < avoid);
  const first = new Map<number, Dir>([[from, 0]]);
  for (const [c, d] of first) {
    if (goals.length > 0 ? goals.some((g) => at(g) === c) : v.map[c] === "?") return d;
    for (const k of [1, 2, 3, 4] as const) {
      const to = c + DX[k]! + DY[k]! * v.size;
      if (v.map[to] !== "#" && !first.has(to) && !near(to)) first.set(to, d || k);
    }
  }
  return 0;
}
/** Plays: looks for crystals, runs from hunters it sees, and brings `greed` of them at once. */
function play(w: ReturnType<typeof open>, ref: GuestRef, ms: number, greed = 3): void {
  let [called, want] = [0, 0];
  for (const end = w.now() + ms; w.now() < end && !w.view().over; w.pass(100)) {
    const v = w.view();
    const me = v.people.find((p) => p.ref === ref)!;
    if (me.out) continue;
    const home = me.carry >= greed;
    if (v.crystals.length === 0 && !home && w.now() - called > 2500 && w.say(ref, "dark.call") === null) called = w.now();
    const dir = stepTo(v, me, home ? [v.fire] : v.crystals, 4);
    if (dir !== want || me.want !== dir) w.say(ref, "dark.walk", { dir: (want = dir) });
  }
}

test("the page walks the same as the server", () => {
  const r = dice(5);
  for (const [k, v] of Object.entries(page.H)) assert.equal(v, (HUSH as Record<string, number>)[k], k);
  for (let i = 0; i < 9; i++) assert.equal(page.stepOf(i), dark.stepOf(i));
  for (let round = 0; round < 60; round++) {
    const wall = Array.from({ length: 169 }, () => r() < 0.35);
    const free = (x: number, y: number): boolean => x > 0 && y > 0 && x < 12 && y < 12 && !wall[y * 13 + x];
    const ways: string[][] = [[], []];
    const [a, b] = [0, 1].map((): Walker => ({ x: 6, y: 6, dir: 0, want: 0, at: 0, step: 165 + 5 * (round % 5) }));
    for (let t = 0; t < 8000; t += Math.floor(r() * 260)) {
      const want = Math.floor(r() * 5) as Dir;
      dark.walk(a!, t, free, () => ways[0]!.push(`${a!.x},${a!.y}`), () => {});
      page.walk(b!, t, free, () => ways[1]!.push(`${b!.x},${b!.y}`), () => {});
      assert.deepEqual(page.placeOf(b!, t), dark.placeOf(a!, t));
      dark.press(a!, want, t, free);
      page.press(b!, want, t, free);
      assert.deepEqual(b, a);
    }
    assert.deepEqual(ways[1], ways[0]);
  }
});

test("every cave: all of it can be reached, without dead ends, and hunters get everywhere but to the fire", () => {
  for (let seed = 1; seed <= 25; seed++) {
    const { cave: c } = open(seed, ["p1"], seed % 2 === 0).inside;
    const cells = [...c.open.keys()].filter((i) => c.open[i]);
    assert.ok(cells.every((i) => c.fromFire[i]! < 999), `seed ${seed}`);
    const ways = (i: number, of: (j: number) => boolean): number[] => [i - 1, i + 1, i - c.n, i + c.n].filter(of);
    assert.ok(cells.every((i) => ways(i, (j) => c.open[j]!).length >= 2), `seed ${seed}`);
    const theirs = new Set(cells.filter((i) => c.fromFire[i]! > 2));
    const reached = new Set([[...theirs][0]!]);
    for (const i of reached) for (const j of ways(i, (x) => theirs.has(x))) reached.add(j);
    assert.equal(reached.size, theirs.size, `seed ${seed}`);
  }
});

test("before it begins nothing is at stake", () => {
  const w = open(3, ["p1", "p2"], true);
  const start = w.view().fuel.ms;
  play(w, "p1", 9000, 1);
  const v = w.view();
  assert.deepEqual([v.depth, v.fuel.ms, v.over], [0, start, false]);
  assert.deepEqual(w.place.runs(), [], "no points");
  w.pass(1700);
  assert.equal(w.view().depth, 1, "on the clock");
  assert.deepEqual(w.view().people.map((p) => p.carry), [0, 0]);
});

test("nobody is told more than what was seen or heard", () => {
  let hidden = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const w = open(seed);
    const { inside } = w;
    const known = (v: Cave): number => [...v.map].filter((c) => c === ".").length;
    const first = w.view();
    assert.ok(known(first) > 5 && known(first) < 60);
    assert.equal(w.say("p1", "dark.call"), null);
    assert.equal(w.say("p1", "dark.call"), "not-now", "it needs a breath");
    assert.ok(known(w.view()) > known(first));
    for (let i = 0; i < 40; i++) {
      w.pass(150);
      const v = w.view();
      for (let c = 0; c < v.map.length; c++) if (v.map[c] !== "#") assert.ok(inside.cave.open[c]);
      hidden += inside.hunters.length - v.hunters.length;
      for (const h of v.hunters) {
        const far = inside.cave.wayTo(h.y * v.size + h.x)[v.people[0]!.y * v.size + v.people[0]!.x]!;
        assert.ok(far <= HUSH.glow || v.waves.length > 0, "only near somebody, or in the light of a sound");
      }
    }
  }
  assert.ok(hidden > 50, "most of the time they are not seen");
});

test("a turn counts from when it was made, not from when we hear of it", () => {
  const [near, far] = [open(9), open(9)];
  // Without anybody who gets in the way.
  for (const w of [near, far]) for (const h of w.inside.hunters) h.goneUntil = Infinity;
  const go = (w: ReturnType<typeof open>, dir: Dir, late: number): void => {
    const t = w.now();
    w.pass(late);
    assert.equal(w.say("p1", "dark.walk", { dir, t }), null);
  };
  let moved = 0;
  const random = dice(4);
  for (let i = 0; i < 30; i++) {
    const dir = (1 + Math.floor(random() * 4)) as Dir;
    go(near, dir, 0);
    near.pass(300);
    go(far, dir, 300);
    const [a, b] = [near.me(), far.me()];
    assert.deepEqual([b.x, b.y, b.dir, b.at], [a.x, a.y, a.dir, a.at], `step ${i}`);
    if (a.dir) moved++;
    for (const w of [near, far]) w.pass(100);
  }
  assert.ok(moved > 10);
  // Nobody can say so for something long ago, or for later.
  for (const [t, x] of [[-60_000, "back"], [60_000, "ahead"]] as const) {
    const before = near.me();
    near.say("p1", "dark.walk", { dir: 1, t: near.now() + t });
    const after = near.me();
    assert.ok(Math.abs(after.x - before.x) + Math.abs(after.y - before.y) <= 5, x);
  }
});

test("more at once counts for more, and keeps the fire alive", () => {
  let [brought, most] = [0, 0];
  for (let seed = 1; seed <= 8; seed++) {
    const w = open(seed);
    let [had, points, fuel] = [0, 0, w.view().fuel.ms];
    for (let i = 0; i < 500 && !w.view().over; i++) {
      const { depth } = w.view();
      play(w, "p1", 100, 3);
      const v = w.view();
      const me = v.people[0]!;
      const now = w.place.runs().at(-1)?.points ?? points;
      if (had > 0 && me.carry === 0 && !me.out && now > points) {
        assert.equal(now - points, (depth * had * (had + 1)) / 2);
        if (v.depth === depth && !v.nextAt) assert.ok(v.fuel.ms > fuel - 500);
        brought++;
        most = Math.max(most, had);
      }
      [had, points, fuel] = [me.carry, now, v.fuel.ms];
    }
  }
  assert.ok(brought > 10 && most >= 3, `${brought} times, up to ${most}`);
});

test("caught: they drop everything and start again at the fire, which burns down by a piece", () => {
  let caught = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const w = open(seed);
    let had = 0;
    for (let i = 0; i < 600 && !w.view().over; i++) {
      const v = w.view();
      const me = v.people[0]!;
      if (me.out && !v.nextAt && me.out - w.now() > 700) {
        caught++;
        assert.equal(me.carry, 0);
        assert.ok(Math.abs(me.x - v.fire.x) + Math.abs(me.y - v.fire.y) === 1);
        assert.ok(v.crystals.length >= had, "what they had lies where they were");
        assert.equal(w.say("p1", "dark.walk", { dir: 1 }), "not-now");
        w.pass(1000);
        continue;
      }
      had = me.carry;
      // Loud, and never runs away.
      if (i % 15 === 0) w.say("p1", "dark.call");
      w.say("p1", "dark.walk", { dir: stepTo(v, me, v.crystals) });
      w.pass(100);
    }
  }
  assert.ok(caught > 10, `${caught}`);
});

test("beside the fire nobody is caught, however loud they are", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const w = open(seed);
    for (let i = 0; i < 40; i++) {
      w.say("p1", "dark.call");
      w.pass(1000);
      assert.equal(w.me().out, 0);
    }
  }
});

test("once it is dark again a hunter takes another way, and still comes", () => {
  let [seen, same, came] = [0, 0, 0];
  for (let seed = 1; seed <= 40; seed++) {
    const w = open(seed);
    const { inside } = w;
    const was = new Map<number, { lit: boolean; route: number[] }>();
    let called = 0;
    for (let i = 0; i < 700 && !w.view().over; i++) {
      const v = w.view();
      const me = v.people[0]!;
      if (w.now() - called > 3000 && !me.out) {
        called = w.now();
        w.say("p1", "dark.call");
      }
      if (i % 4 === 0) w.say("p1", "dark.walk", { dir: stepTo(v, me, me.carry > 2 ? [v.fire] : v.crystals, 4) });
      const cell = (h: { x: number; y: number; dir: number }): number => (h.y + DY[h.dir]!) * v.size + h.x + DX[h.dir]!;
      for (const h of inside.hunters) was.set(h.id, { lit: h.lit, route: [cell(h), ...h.route] });
      w.place.tick(w.now() + 50);
      w.pass(50);
      if (w.view().depth !== v.depth) was.clear();
      const p = w.me();
      const way = inside.cave.wayTo(p.y * v.size + p.x);
      // At the fire nobody comes for them.
      if (inside.cave.fromFire[p.y * v.size + p.x]! <= 2) continue;
      for (const h of inside.hunters) {
        const before = was.get(h.id);
        if (!before?.lit || h.lit || h.goneUntil || before.route.length < 3 || p.out || way[cell(h)]! > 11) continue;
        const now = [cell(h), ...h.route];
        // The cell it comes to next may have been reached meanwhile.
        const from = before.route.indexOf(now[0]!);
        seen++;
        if (from >= 0 && now[1] === before.route[from + 1] && now[2] === before.route[from + 2]) same++;
        if (way[now.at(-1)!]! < way[now[0]!]! || way[now.at(-1)!]! <= 4) came++;
      }
    }
  }
  assert.ok(seen > 100, `${seen} times`);
  assert.ok(same / seen < 0.55, `${same} of ${seen} went on as expected`);
  assert.ok(came / seen > 0.6, `${came} of ${seen} are on their way to them`);
});

test("it gets harder from cave to cave, and with nobody at work it is over soon", () => {
  const kinds = [1, 2, 3, 4, 5, 6, 7, 8].map((d) => cave(RULES.cave, d, 1));
  for (const [i, k] of kinds.entries()) {
    const next = kinds[i + 1] ?? k;
    assert.ok(next.size >= k.size && next.hunters >= k.hunters && next.need >= k.need && next.huntMs <= k.huntMs && next.burns >= k.burns);
    assert.ok(k.huntMs > dark.stepOf(1), "with little to carry they can run from it");
  }
  assert.ok(cave(RULES.cave, 1, 4).need > cave(RULES.cave, 1, 1).need);
  const w = open(2, ["p1", "p2"]);
  assert.equal(w.place.over(), false);
  w.pass(46_000);
  assert.equal(w.place.over(), true);
  const v = w.view();
  assert.deepEqual([v.over, v.fuel.ms <= 0], [true, true]);
  assert.equal(w.say("p1", "dark.call"), "not-now");
});

test("a page that says nonsense", () => {
  const w = open(1);
  for (const args of [null, "x", { dir: 5 }, { dir: -1 }, { dir: 1.5 }, { dir: "1" }]) assert.equal(w.place.move("p1", "dark.walk", args && typeof args === "object" ? { t: w.now(), ...args } : args, w.now()), "not-allowed", JSON.stringify(args));
  assert.equal(w.place.move("p1", "dark.walk", { dir: 1 }, w.now()), "not-allowed", "without a time");
  assert.equal(w.place.move("p9", "dark.walk", { dir: 1, t: w.now() }, w.now()), "not-now");
});

test("what is said about the caves is checked", () => {
  const manifest = (rules: unknown, over = {}) => ({ id: "test", version: "1.0.0", apiVersion: "1", icon: "🎲", frontend: "frontend/index.html", kind: "dark", capabilities: ["session", darkKind.capability], calls: [...GAME_KINDS.dark!.calls], rules, storage: "none", budgets: { callsPerSecond: 12, bundleKB: 60, memoryMB: 50 }, banner: { fps: 6 }, strings: { en: { title: "Test" } }, dependencies: {}, ...over });
  const lobby = { mode: "rooms", most: 4 };
  assert.deepEqual(manifestProblems(manifest({ lobby, ...RULES }), "test"), []);
  assert.match(manifestProblems(manifest({ lobby: { mode: "open", most: 4 }, ...RULES }), "test").join(), /mode/);
  assert.match(manifestProblems(manifest({ lobby: { mode: "rooms", most: 5 }, ...RULES }), "test").join(), /most must be a whole number from 2 to 4/);
  assert.match(manifestProblems(manifest({ lobby, cave: { ...RULES.cave, size: 20 } }), "test").join(), /size must be odd/);
  assert.match(manifestProblems(manifest({ lobby, ...RULES }, { banner: undefined }), "test").join(), /banner/);
});
