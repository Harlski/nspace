/** Big Bounce without an end: the formulas, on the page and on the server, and the cloth that goes by them. Who meets whom: openPlaces.test.ts. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bounceKind, BouncePlace } from "../src/communityGames/kinds/bounce.js";
import * as server from "../src/communityGames/kinds/bounceEndless.js";
import { ENDLESS, endless, flight, flown, forgives, heightAt, lightIn } from "../src/communityGames/kinds/bounceEndless.js";
import { BOUNCE, cents, lean, type Jump, type Light } from "../src/communityGames/kinds/bounceRules.js";
import { PlaceBook } from "../src/communityGames/placeBook.js";
// @ts-expect-error The page of the game is plain JavaScript.
import * as page from "../../addons/big-bounce/frontend/endless.js";

const CLOTH = { width: 48, lights: 30 };
const FIRST: Jump = { v: ENDLESS.first, from: 0, glow: 0 };

function dice(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** From 3 m to 1e300 m, as many low ones as high ones. */
const heights = Array.from({ length: 1500 }, (_, i) => Math.min(1e300, 3 * 10 ** (i / 5)));

/** Held from `on`, and let go when they are upright for the last time. */
function clean({ v, from }: Pick<Jump, "v" | "from">, on = 0): number[] {
  const { air } = flight(v);
  const angle = (ms: number): number => flown(v, from, [on], ms).angle;
  const whole = Math.floor(angle(air) / 360) * 360;
  let [low, high] = [on, air];
  while (high - low > 1) angle((low + high) / 2) < whole ? (low = (low + high) / 2) : (high = (low + high) / 2);
  return [on, Math.round(high)];
}
const land = (j: Jump, held: number[], extra = 0, rides = false) => endless.land(j, held, extra, rides);
const allFinite = (o: object): boolean => Object.values(o).every((v) => typeof v !== "number" || Number.isFinite(v));

// ---- the formulas --------------------------------------------------------------------------------

test("without an end, too, the page works out the same as the server", () => {
  assert.deepEqual(page.E, { ...ENDLESS });
  const r = dice(5);
  for (let i = 0; i < 3000; i++) {
    const v = i % 3 ? 3 * 10 ** (r() * 299.5) : 3 + r() * 400;
    const { air } = flight(v);
    const from = (r() - 0.5) * 80;
    const held = Array.from({ length: Math.floor(r() * 7) }, () => Math.round(r() * air)).sort((a, b) => a - b);
    const at = r() * air;
    assert.deepEqual(page.flight(v), flight(v), String(v));
    assert.equal(page.airMs(v), endless.airMs(v));
    assert.equal(page.heightAt(v, at), heightAt(v, at));
    assert.deepEqual(page.flown(v, from, held, at), flown(v, from, held, at));
    assert.equal(page.forgives(v), forgives(v));
    const jump = { v, from, glow: Math.floor(r() * 37) };
    const [extra, rides] = [r() > 0.5 ? r() * v : 0, r() > 0.5];
    assert.deepEqual(page.land(jump, held, extra, rides), land(jump, held, extra, rides));
    const [band, ms] = [Math.floor(r() * ENDLESS.bands), Math.floor(r() * 4e8)];
    const light = lightIn(band, i % 6, 1234, 48, ms);
    assert.deepEqual(page.lightIn(band, i % 6, 1234, 48, ms), light);
    assert.equal(page.gives(light), endless.gives(light));
    for (const f of ["doublings", "levelOf", "tierAt"] as const) assert.equal(page[f](v), server[f](v), f);
    assert.equal(page.metersAt(light.y), server.metersAt(light.y));
  }
});

test("there is no end to how high they get, and every number stays one", () => {
  let j = FIRST;
  let jumps = 0;
  for (; j.v < 1e15; jumps++) {
    const next = land(j, clean(j));
    assert.equal(next.how, "perfect", `${j.v} m`);
    assert.ok(next.turns >= 1, `${j.v} m`);
    assert.ok(next.next.v > j.v * 1.3, `from ${j.v} m to ${next.next.v} m`);
    j = next.next;
  }
  assert.ok(jumps > 30 && jumps < 120, `${jumps} jumps, so nobody gets there by accident`);
  for (; j.v < ENDLESS.most && jumps < 3000; jumps++) {
    const next = land(j, clean(j));
    assert.ok(next.next.v > j.v && allFinite(next) && allFinite(next.next), `${j.v} m`);
    j = next.next;
  }
  assert.equal(j.v, ENDLESS.most);
  // There it stays, whatever comes on top of it.
  assert.equal(land(j, clean(j), 1e300, true).next.v, ENDLESS.most);
  for (const v of heights) {
    const f = flight(v);
    assert.ok(allFinite(f) && Object.values(f).every((x) => x >= 0), `${v} m`);
    for (const ms of [-1, 0, 1, f.up, f.fly - 1, f.fly, f.air - 1, f.air, f.air + 1]) assert.ok(Number.isFinite(heightAt(v, ms)) && heightAt(v, ms) >= 0, `${v} m after ${ms}`);
  }
});

test("a jump is never long, and slow for long enough to turn once", () => {
  for (const v of heights) {
    const { air, fly, slow } = flight(v);
    assert.ok(air < 8000 && fly > 900, `${v} m: ${air} ms`);
    if (v >= 10) assert.ok(flown(v, 0, [fly, air], air).angle >= 360, `${v} m: ${slow} ms`);
  }
});

test("up to the top and down again without a leap, and slowly above the cloth", () => {
  for (const v of [3, 8, 40, 41, 5000, 1e9, 1e40, 1e300]) {
    const { up, fly, air, near, top } = flight(v);
    const close = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-6 * top + 1e-9, `${v} m, ${what}: ${a} and ${b}`);
    close(heightAt(v, up), endless.top(v), "the top");
    close(heightAt(v, fly - 1e-7), near, "where time slows down");
    close(heightAt(v, fly), near, "where time slows down");
    assert.ok(heightAt(v, air - 0.01) < 0.01, `${v} m: on the cloth at the end`);
    let last = Infinity;
    for (let ms = up; ms <= air; ms += 10) {
      assert.ok(heightAt(v, ms) <= last, `${v} m: down after ${ms}`);
      last = heightAt(v, ms);
    }
    const [there, back] = endless.when(v, top / 2);
    close(heightAt(v, there), top / 2, "half of it, going up");
    if (top / 2 >= near) close(heightAt(v, back), top / 2, "half of it, coming down");
  }
});

test("who comes down too crooked starts again, and higher up less of it is forgiven", () => {
  let last = Infinity;
  for (const v of heights) {
    const limit = forgives(v);
    assert.ok(limit <= last && limit >= ENDLESS.strict, `${v} m: ${limit}`);
    last = limit;
    // Held to the very end, so that nothing rights them.
    const held = [0, flight(v).air];
    const turned = flown(v, 0, held, held[1]!).angle;
    const how = (off: number) => land({ v, from: lean(off - turned), glow: 9 }, held);
    assert.notEqual(how(limit - 1).how, "crash", `${v} m`);
    const crash = how(limit + 1);
    assert.deepEqual([crash.how, crash.next], ["crash", FIRST], `${v} m`);
  }
  assert.ok(forgives(3) > 100 && forgives(1e300) < 25);
});

test("doing nothing leads down, and turning for half of the time to less than for all of it", () => {
  for (const v of [50, 1e6, 1e60]) {
    const j = { v, from: 0, glow: 0 };
    const idle = land(j, []);
    assert.deepEqual([idle.how, idle.turns], ["perfect", 0]);
    const all = land(j, clean(j)).next.v;
    const half = land(j, clean(j, flight(v).fly / 2));
    assert.equal(half.how, "perfect");
    assert.ok(idle.next.v < v && half.next.v < all && half.next.v > idle.next.v, `${v} m: ${idle.next.v}, ${half.next.v}, ${all}`);
  }
  assert.equal(land(FIRST, []).next.v, ENDLESS.first, "and never below the first jump");
});

test("lights hang at every height, and each is known by its number", () => {
  const seen = new Set<number>();
  for (const ms of [0, 312_345, 3.6e6, 8.64e7])
    for (let band = 0; band < ENDLESS.bands; band++)
      for (let i = 0; i < ENDLESS.inBand; i++) {
        const l = lightIn(band, i, 77, 48, ms);
        assert.ok(l.y > 0 && l.y >= band * ENDLESS.band && l.y < (band + 1) * ENDLESS.band + 1 && Math.abs(l.x) <= 24, JSON.stringify(l));
        assert.ok(Number.isSafeInteger(l.id) && l.id >= 0 && !seen.has(l.id));
        seen.add(l.id);
        assert.deepEqual(endless.light(l.id, 77, CLOTH, ms), l);
        assert.equal(endless.light(l.id, 77, CLOTH, ms + BOUNCE.lightMs), null, "it has moved on");
        assert.ok(Number.isFinite(endless.gives(l)) && endless.gives(l) > 0);
      }
  assert.ok(endless.top(ENDLESS.most) < ENDLESS.bands * ENDLESS.band, "up to the very top");
  for (const id of [-1, -7, 1e15, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER]) assert.equal(endless.light(id, 77, CLOTH, 5000), null);
});

// ---- the cloth -----------------------------------------------------------------------------------

function openCloth(seed = 7, others = 0) {
  const opened = 50_000;
  let now = opened;
  const place = bounceKind.open({ cloth: CLOTH }, { now, random: dice(seed), mode: "infinite" });
  const me = { n: 0, v: 0, from: 0, x: 0, at: 0, glow: 0, best: 0 };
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
  for (let i = 0; i < others; i++) place.enter(`p${i + 2}`, now);
  const start = (): void => {
    assert.equal(place.move("p1", "bounce.rest", { on: 0 }, now), null);
    hear();
  };
  /** One whole jump without a mistake, unless `over` says otherwise. */
  const jump = (over: Record<string, unknown> = {}): string | null => {
    wait(opened + me.at + endless.airMs(me.v || ENDLESS.first) - now);
    return place.move("p1", "bounce.land", { n: me.n, held: clean({ v: me.v || ENDLESS.first, from: me.from }), x: me.x, lights: [], wave: 0, ...over }, now);
  };
  const climb = (jumps: number): void => {
    for (let i = 0; i < jumps; i++) {
      assert.equal(jump(), null, `${me.v} m`);
      hear();
    }
  };
  return { place, me, hear, wait, start, jump, climb, now: () => now };
}

test("on the cloth a landing counts as it is worked out, and only when it can be true", () => {
  const w = openCloth();
  assert.equal(w.place.view(w.now()).mode, "infinite");
  assert.equal(new BouncePlace({ cloth: CLOTH }, { now: 0, random: dice() }).view(0).mode, "standard");
  assert.equal(w.jump(), "not-now", "at rest");
  w.start();
  assert.deepEqual([w.me.n, w.me.v], [1, ENDLESS.first]);
  let spun = 0;
  for (let i = 0; i < 12; i++) {
    const done = land(w.me, clean(w.me));
    spun += done.turns;
    assert.equal(w.jump(), null);
    const up = w.hear().find((x) => x.k === "up")!;
    assert.deepEqual([up.n, up.how, up.turns, up.spun, up.v, up.from, up.glow], [i + 2, "perfect", done.turns, spun, done.next.v, done.next.from, done.next.glow]);
  }
  const { v, n } = w.me;
  const air = endless.airMs(v);
  for (const bad of [{ held: [500, 100] }, { held: [1, 2, air + 1] }, { held: "x" }, { held: Array(40).fill(1) }, { held: [Number.NaN] }, { x: 25 }, { x: Number.POSITIVE_INFINITY }, { lights: [1.5] }, { lights: Array(20).fill(1) }, { wave: 2 }]) assert.equal(w.jump(bad), "not-allowed", JSON.stringify(bad));
  assert.equal(w.jump({ n: n - 1 }), "not-now", "that one is over");
  assert.equal(w.me.v, v);
  assert.equal(w.jump(), null);
  w.hear();
  const next = { n: w.me.n, held: [], x: w.me.x, lights: [], wave: 0 };
  assert.equal(w.place.move("p1", "bounce.land", next, w.now() + 100), "not-allowed", "before the jump can be over");
  w.wait(endless.airMs(w.me.v) + 4000);
  assert.equal(w.place.move("p1", "bounce.land", next, w.now()), "not-now", "long after it");
  assert.ok(w.hear().some((x) => x.k === "rest"));
  w.start();
  assert.equal(w.me.v, ENDLESS.first);
});

test("points grow beyond what can be counted, and nobody is harmed", () => {
  const w = openCloth(7, 1);
  w.start();
  const book = new PlaceBook();
  let last = 0;
  for (let i = 0; i < 1500 && w.me.v < ENDLESS.most; i++) {
    w.climb(1);
    const told = JSON.parse(JSON.stringify([w.me, w.place.view(w.now()).people])) as unknown[];
    assert.ok(!JSON.stringify(told).includes("null"), `${w.me.v} m: a number was lost on the way`);
    for (const { ref, points, run } of w.place.runs()) {
      assert.deepEqual([ref, run], ["p1", null]);
      assert.ok(Number.isFinite(points) && points > last, `${points}`);
      last = points;
      assert.equal(book.points("x", "A", points, 1), true);
    }
    assert.ok(w.place.hops().every((h) => h.height > 0 && h.height <= 1 && h.ms < 8000 && h.turns <= 20));
  }
  assert.ok(last > Number.MAX_SAFE_INTEGER * 1e200, `${last}`);
  assert.equal(w.me.best, last);
  book.points("x", "B", last / 2, 1);
  assert.deepEqual(book.marks("x", 1).map((m) => [m.address, m.points]), [["A", last], ["B", last / 2]]);
});

test("falling over ends it: back to 3 m, the best stays, and the run is not kept to be shown", () => {
  const w = openCloth();
  w.start();
  w.climb(20);
  const best = Math.round(w.me.v * 10);
  w.place.runs();
  // Half a turn less than it takes.
  const [on, off] = clean(w.me);
  assert.equal(w.jump({ held: [on, off! - 180_000 / flight(w.me.v).turn] }), null);
  const up = w.hear().find((x) => x.k === "up")!;
  assert.deepEqual([up.how, up.spun], ["crash", 0]);
  assert.deepEqual([w.me.v, w.me.glow, w.me.best], [ENDLESS.first, 0, best]);
  const runs = w.place.runs();
  assert.ok(runs.some((r) => r.points === best) && runs.every((r) => r.run === null));
});

test("a light without an end counts once too, and only for who can have flown through it", () => {
  let found = 0;
  let high = 0;
  for (let n = 1; n <= 120; n++) {
    const w = openCloth(n);
    const seed = w.place.view(w.now()).seed as number;
    w.start();
    w.climb(4 + (n % 25));
    const { v } = w.me;
    const top = endless.top(v);
    const at = w.me.at + endless.airMs(v);
    const all: (Light & { ageMs: number })[] = [];
    for (let band = 0; band * ENDLESS.band < top + 30; band++) for (let i = 0; i < ENDLESS.inBand; i++) all.push(lightIn(band, i, seed, CLOTH.width, at));
    const near = all.filter((l) => l.ageMs > 9000 && l.y < top - 1 && l.y > top - 20 && Math.abs(l.x - w.me.x) < 3).at(-1);
    // Beyond the top, or so far to the side that they cannot have been there and back.
    const reach = (BOUNCE.drift * endless.airMs(v)) / 1000 + BOUNCE.reach;
    const far = all.filter((l) => l.y > top + 6 || Math.abs(l.x - w.me.x) > reach).map((l) => l.id);
    if (!near) continue;
    found++;
    if (near.y > ENDLESS.linear) high++;
    const without = land(w.me, clean(w.me)).next.v;
    const once = land(w.me, clean(w.me), endless.gives(near)).next.v;
    assert.ok(once > without);
    assert.equal(w.jump({ lights: [near.id, near.id, ...far.slice(-4), 1e9] }), null);
    w.hear();
    assert.equal(w.me.v, once, `${v} m, light at ${near.y}`);
    const again = land(w.me, clean(w.me)).next.v;
    assert.equal(w.jump({ lights: [near.id] }), null);
    w.hear();
    assert.equal(w.me.v, again, "taken is taken");
  }
  assert.ok(found > 10 && high > 3, `${found} within reach, ${high} of them high up`);
});

test("lights that are too far from each other do not count in the same jump", () => {
  let tried = 0;
  for (let n = 1; n <= 200 && tried < 5; n++) {
    const w = openCloth(n);
    const seed = w.place.view(w.now()).seed as number;
    w.start();
    w.climb(30);
    const { v } = w.me;
    const [top, at] = [endless.top(v), w.me.at + endless.airMs(v)];
    const all: (Light & { ageMs: number })[] = [];
    for (let band = 0; band * ENDLESS.band < top; band++) for (let i = 0; i < ENDLESS.inBand; i++) all.push(lightIn(band, i, seed, CLOTH.width, at));
    // Close to the top there is little time between one side and the other.
    const near = all.filter((l) => l.ageMs > 9000 && l.y > top - 9 && l.y < top - 1 && Math.abs(l.x) < 16);
    const [left, right] = [near.find((l) => l.x < -11), near.find((l) => l.x > 11)];
    if (!left || !right) continue;
    const [a, b] = [left, right].map((l) => endless.when(v, l.y - BOUNCE.reach));
    if (right.x - left.x <= (BOUNCE.drift * Math.max(a![1] - b![0], b![1] - a![0])) / 1000 + 2 * BOUNCE.reach) continue;
    const only = land(w.me, clean(w.me), endless.gives(left)).next.v;
    tried++;
    assert.equal(w.jump({ lights: [left.id, right.id] }), null);
    w.hear();
    assert.equal(w.me.v, only);
  }
  assert.ok(tried > 0, "somewhere there are two such lights");
});

test("without an end a wave lifts who comes down on it", () => {
  const run = (wave: 0 | 1): number => {
    const w = openCloth(7, 1);
    const other = (w.place.view(w.now()).people as { ref: string; x: number }[])[1]!;
    w.start();
    assert.equal(w.place.move("p2", "bounce.rest", { on: 0 }, w.now()), null);
    w.wait(endless.airMs(ENDLESS.first));
    const held = clean(FIRST);
    for (const [ref, x] of [["p2", other.x], ["p1", cents(other.x - 0.4)]] as const) assert.equal(w.place.move(ref, "bounce.land", { n: 1, held, x, lights: [], wave: ref === "p1" ? wave : 0 }, w.now()), null, ref);
    w.hear();
    return w.me.v;
  };
  assert.equal(run(0), land(FIRST, clean(FIRST)).next.v);
  assert.equal(run(1), land(FIRST, clean(FIRST), 0, true).next.v, "by as much as the page says, and nothing on top");
  assert.ok(run(1) > run(0));
});
