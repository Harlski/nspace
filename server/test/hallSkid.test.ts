import assert from "node:assert/strict";
import test from "node:test";
import type { HallGame } from "../src/hall/game.js";
import { seeded } from "../src/hall/random.js";
import { keyOf, unpackHops, type Dir, type Tile } from "../src/hall/shared/hops.js";
import { BEST_POINTS, FULL_MS, NO_WAY, STANDS_MS, STAR_POINTS, bringsMs, isIce, passes, pushesFrom, skate, skateMs, type Rink, type Star } from "../src/hall/shared/rink.js";
import { DAY_MS, NEXT_MS, makeRink, skid } from "../src/hall/skid.js";

type View = Record<string, any> & { t: number; rink: Rink; star: Star; ends: number; taken: Array<Tile & { n: number; a: string; at: number; best: boolean; ms: number }> };
const NAMES = ["ADA", "BEN", "CY", "DOT"];

class Run {
  now = 1_000_000;
  readonly game: HallGame;
  constructor(readonly n = 1, seed = "s", daily = false) {
    this.game = skid.create({ seed, together: n > 1, players: NAMES.slice(0, n), daily, best: null, host: { paint() {}, put() {}, tile: () => null, seat: (t) => t } });
    this.game.go(this.now);
  }
  get t(): number {
    return this.now - 1_000_000;
  }
  view(a: string | null = "ADA"): View {
    return this.game.view(a, this.now) as unknown as View;
  }
  at(a = "ADA"): Tile & { lands: number } {
    const h = unpackHops(this.view().who.find((w: { a: string }) => w.a === a).h).at(-1)!;
    return { x: h.x, z: h.z, lands: h.at + h.ms };
  }
  push(d: Dir, a = "ADA", at = this.t): void {
    this.game.act!(a, { a: "hop", d, at }, this.now);
  }
  play(ms: number, bot: (run: Run) => void = () => {}): this {
    for (const end = this.now + ms; this.now < end && !this.game.over; ) {
      this.now += 25;
      this.game.tick(this.now);
      if (!this.game.over) bot(this);
    }
    return this;
  }
  points(a = "ADA"): number {
    return this.game.standing().find((s) => s.address === a)!.points;
  }
}

/** The first push of the shortest way, or of one that is a detour. */
function first(r: Rink, from: Tile, star: Tile, others: Tile[] = []): Dir | null {
  const seen = new Set([keyOf(from.x, from.z)]);
  const queue: Array<Tile & { first: Dir | null }> = [{ ...from, first: null }];
  for (const at of queue) for (const d of [0, 1, 2, 3] as Dir[]) {
    const to = skate(r, at, d, others);
    if (!to.tiles) continue;
    if (passes(at, { ...to, at: 0, ms: 1 }, star) !== null) return at.first ?? d;
    if (seen.has(keyOf(to.x, to.z))) continue;
    seen.add(keyOf(to.x, to.z));
    queue.push({ x: to.x, z: to.z, first: at.first ?? d });
  }
  return null;
}
const goes = (a = "ADA", waits = 200) => (run: Run): void => {
  const v = run.view();
  const me = run.at(a);
  if (run.t < v.star.from + waits || run.t < me.lands + 60) return;
  const d = first(v.rink, me, v.star);
  if (d !== null) run.push(d, a);
};

test("on every rink each star can be reached from everywhere, and it is never the first push from most places", () => {
  for (const of of [1, 2, 4, 8]) for (let k = 0; k < 25; k++) {
    const { rink, good, starts, ways } = makeRink(seeded(`rink ${k}`), of);
    assert.ok(good.length >= 20, `${good.length} places for stars`);
    assert.equal(new Set(starts.map((s) => keyOf(s.x, s.z))).size, of, "everybody has a start of their own");
    for (const s of starts) assert.ok(isIce(rink, s.x, s.z));
    for (const over of ways.values()) for (const i of good) assert.ok(over[i]! < NO_WAY);
    // Wherever somebody can come to rest is counted, so nobody is ever stuck.
    for (const key of ways.keys()) for (const n of pushesFrom(rink, { x: key % rink.w, z: Math.floor(key / rink.w) }).rests) assert.ok(ways.has(n));
  }
});

test("alone: whoever does nothing is done when the clock is, with nothing", () => {
  const run = new Run().play(60_000);
  assert.ok(run.game.over);
  assert.ok(Math.abs(run.t - FULL_MS) < 400, `${run.t}`);
  assert.equal(run.points(), 0);
});

test("alone: a star winds the clock up, less each time and never to more than full, and every run ends", () => {
  const run = new Run(1, "clock");
  let ends = run.play(50).view().ends;
  let n = 1;
  run.play(15 * 60_000, (r) => {
    const v = r.view();
    if (v.star.n > n) {
      n = v.star.n;
      assert.ok(v.ends <= r.t + FULL_MS + 50 && v.ends >= ends, "never more than full");
      assert.ok(v.ends - ends <= bringsMs(n - 1) + 1);
      ends = v.ends;
    }
    goes()(r);
  });
  assert.ok(run.game.over && n > 15, `${n} stars in ${run.t} ms`);
  assert.ok(run.t < 4 * 60_000);
  assert.ok(bringsMs(1) > bringsMs(10) && bringsMs(500) === 900);
});

test("the shortest way is worth more, and a detour is worth a star all the same", () => {
  const run = new Run(1, "way");
  run.play(8_000, (r) => void (r.points() || goes()(r)));
  assert.equal(run.points(), BEST_POINTS);
  const lost = new Run(1, "way");
  let wrong = 0;
  lost.play(15_000, (r) => {
    if (r.points()) return;
    const v = r.view();
    const me = r.at();
    if (r.t < v.star.from + 200 || r.t < me.lands + 60) return;
    const right = first(v.rink, me, v.star);
    // One push somewhere else before.
    const other = ([0, 1, 2, 3] as Dir[]).find((d) => d !== right && skate(v.rink, me, d).tiles > 0 && passes(me, { ...skate(v.rink, me, d), at: 0, ms: 1 }, v.star) === null);
    r.push(!wrong++ && other !== undefined ? other : right!);
  });
  assert.equal(lost.points(), STAR_POINTS);
});

test("of the day there are 90 seconds, and the same stars for everybody, however they play", () => {
  const stars = (waits: number): string[] => {
    const run = new Run(1, "day", true);
    const seen = new Map<number, string>();
    run.play(200_000, (r) => {
      const { star } = r.view();
      seen.set(star.n, keyOf(star.x, star.z));
      goes("ADA", waits)(r);
    });
    assert.ok(run.game.over && Math.abs(run.t - DAY_MS) < 1800, `${run.t}`);
    return [...seen.values()];
  };
  const [fast, slow] = [stars(60), stars(700)];
  assert.ok(fast.length > slow.length && slow.length > 10, `${fast.length} and ${slow.length}`);
  assert.deepEqual(slow, fast.slice(0, slow.length));
});

test("with others: whoever slides over the star first has it, also when that is heard later", () => {
  // BEN was there 100 ms before ADA, and the server hears of it 150 ms later than of ADA.
  let done = false;
  const late = new Run(2, "late");
  late.play(20_000, (r) => {
    const v = r.view();
    if (done || v.star.n > 1 || r.t < v.star.from) return;
    const ways = NAMES.slice(0, 2).map((a) => ({ a, me: r.at(a), d: first(v.rink, r.at(a), v.star) }));
    if (ways.some((w) => r.t < w.me.lands + STANDS_MS + 20)) return;
    const when = ways.map(({ me, d }) => {
      const to = skate(v.rink, me, d!);
      return passes(me, { ...to, at: 0, ms: skateMs(to.tiles) }, v.star);
    });
    if (when.some((w) => w === null)) {
      // Not both are one push away yet.
      ways.forEach(({ a, d }, i) => void (when[i] === null && r.push(d!, a)));
      return;
    }
    done = true;
    const at = r.t;
    r.push(ways[0]!.d!, "ADA", at);
    r.now += 150;
    r.push(ways[1]!.d!, "BEN", Math.round(at + when[0]! - when[1]! - 100));
  });
  assert.ok(done);
  assert.deepEqual([late.points("ADA"), late.points("BEN")], [0, 1], "the time on the ice counts, and not the time of the message");
});

test("whoever stands still is something to stop against, and only then", () => {
  const r: Rink = { w: 7, d: 10, rocks: [] };
  assert.equal(skate(r, { x: 0, z: 5 }, 1).x, 6);
  assert.equal(skate(r, { x: 0, z: 5 }, 1, [{ x: 4, z: 5 }]).x, 3);
  assert.equal(skate(r, { x: 3, z: 5 }, 1, [{ x: 4, z: 5 }]).tiles, 0);
});

test("with others: whoever has the most stars wins, and the next one is not further from whoever is behind", () => {
  let [ahead, behind, n] = [0, 0, 0];
  for (const seed of ["a", "b", "c", "d"]) {
    const run = new Run(2, seed);
    let seen = 1;
    run.play(200_000, (r) => {
      const v = r.view();
      if (v.star.n > seen) {
        seen = v.star.n;
        const far = (a: string): number => pushesFrom(v.rink, r.at(a)).over[v.star.z * v.rink.w + v.star.x]!;
        // ADA gets nearly all of them.
        if (r.points() > r.points("BEN") + 2) [ahead, behind, n] = [ahead + far("ADA"), behind + far("BEN"), n + 1];
      }
      goes("ADA", 250)(r);
      goes("BEN", 1500)(r);
    });
    const { over } = run.game;
    assert.ok(over && !over.dropped);
    const [first] = over!.results.filter((x) => x.place === 1);
    assert.equal(first!.points, Math.max(...over!.results.map((x) => x.points)));
    assert.equal(over!.results.filter((x) => x.place === 1).length, 1);
  }
  assert.ok(n > 20 && behind < ahead, `${ahead / n} pushes for the first, ${behind / n} for the other`);
});

test("the next star is told to everybody at once, and only the next one", () => {
  const run = new Run(3, "told");
  let n = 1;
  run.play(30_000, (r) => {
    goes("ADA")(r);
    goes("BEN", 600)(r);
    const [a, b, none] = ["ADA", "BEN", null].map((x) => r.view(x));
    assert.deepEqual(a!.star, b!.star);
    assert.deepEqual(a!.star, none!.star);
    if (a!.star.n > n) assert.ok(a!.star.from <= r.t + NEXT_MS, "half a second before it is there, and not earlier");
    n = a!.star.n;
  });
  assert.ok(n > 5);
});
