import assert from "node:assert/strict";
import test from "node:test";
import type { HallGame } from "../src/hall/game.js";
import { RUNNERS, makePlaces, overboard, runsMs } from "../src/hall/overboard.js";
import { seeded } from "../src/hall/random.js";
import { Track, WAYS, keyOf, unpackHops, type Dir, type Tile } from "../src/hall/shared/hops.js";
import { AWAY_MS, DRY_POINTS, SHOVE_MS, SHOVE_POINTS, STEP_MS, canBeShoved, fateOf, isPlace, onBeach, overAt, placesOf, reachesAt, shovedTo, type Beach, type Wave } from "../src/hall/shared/tide.js";

type View = Record<string, any> & { beach: Beach; waves: Wave[]; done: number; lives: Array<{ a: string; left: number }>; crabs: Array<{ a: string; h: number[] }>; who: Array<{ a: string; h: number[]; out: number | null; down: number }> };
const NAMES = ["ADA", "BEN", "CY", "DOT", "ELI", "FAY", "GUS", "HAL"];
const far = (a: Tile, b: Tile): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

class Run {
  now = 1_000_000;
  readonly game: HallGame;
  constructor(readonly n = 1, seed = "s", daily = false) {
    this.game = overboard.create({ seed, together: n > 1, players: NAMES.slice(0, n), daily, best: null, host: { paint() {}, put() {}, tile: () => null, seat: (t) => t } });
    this.game.go(this.now);
  }
  get t(): number {
    return this.now - 1_000_000;
  }
  view(a: string | null = "ADA"): View {
    return this.game.view(a, this.now) as unknown as View;
  }
  at(a = "ADA"): Tile & { lands: number } {
    const v = this.view();
    const h = unpackHops([...v.who, ...v.crabs].find((w) => w.a === a)!.h).at(-1)!;
    return { x: h.x, z: h.z, lands: h.at + h.ms };
  }
  get wave(): Wave {
    return [...this.view().waves].reverse().find((w) => w.from <= this.t)!;
  }
  hop(d: Dir, a = "ADA", at = this.t): void {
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
  lives(a = "ADA"): number {
    return this.view().lives.find((l) => l.a === a)!.left;
  }
}
const to = (from: Tile, goal: Tile): Dir => ([0, 1, 2, 3] as Dir[]).reduce((p, d) => (far({ x: from.x + WAYS[d]!.x, z: from.z + WAYS[d]!.z }, goal) < far({ x: from.x + WAYS[p]!.x, z: from.z + WAYS[p]!.z }, goal) ? d : p));
/** To a place of their own, and there they stay. */
const boards = (a = "ADA", take = 0) => (run: Run): void => {
  const w = run.wave;
  const me = run.at(a);
  if (!w || run.t < me.lands + 20 || run.t >= w.at) return;
  const goal = placesOf(w)[take];
  if (goal && far(me, goal)) run.hop(to(me, goal), a);
};

test("the places are on the beach, apart from each other, and nobody is too far away for one", () => {
  for (const b of [{ w: 7, d: 11 }, { w: 9, d: 13 }]) for (let k = 0; k < 60; k++) {
    const n = 1 + (k % 7);
    const places = placesOf({ places: makePlaces(seeded(`p${k}`), b, n) });
    assert.equal(places.length, n);
    assert.equal(new Set(places.map((p) => keyOf(p.x, p.z))).size, n);
    for (const p of places) assert.ok(onBeach(b, p.x, p.z) && p.z > 0 && p.z < b.d - 1);
  }
  // From the other end of the beach there is time for one of them, also late in a run.
  for (const together of [false, true]) assert.ok(runsMs(99, together) >= 11 * STEP_MS);
  assert.ok(runsMs(0, false) > runsMs(5, false));
});

/** Until this wave has been decided. */
const until = (run: Run, n: number, bot: (r: Run) => void = () => {}): Run => {
  while (run.view().done < n && !run.game.over) run.play(25, bot);
  return run;
};

test("alone: dry on a raft is worth 50 points, and without one it costs a life", () => {
  const dry = until(new Run(1, "dry"), 0, boards());
  assert.deepEqual([dry.points(), dry.lives()], [DRY_POINTS, 3]);
  const wet = until(new Run(1, "dry"), 0);
  assert.ok(!isPlace(wet.view().waves[0], wet.at().x, wet.at().z));
  assert.deepEqual([wet.points(), wet.lives()], [0, 2]);
});

test("in the first wave there is a place for everybody, later there is none for some", () => {
  for (const n of [1, 2, 5, 8]) {
    const run = new Run(n, "few");
    const few: number[] = [];
    let seen = -1;
    run.play(60_000, (r) => {
      const w = r.wave;
      if (w && w.n > seen) {
        seen = w.n;
        const v = r.view();
        const all = v.who.filter((k) => k.out === null).length + v.crabs.length;
        if (n > 1) assert.ok(all >= Math.min(RUNNERS, n + 5), `${all} on the beach`);
        few.push(all - placesOf(w).length);
      }
      for (const [i, a] of NAMES.slice(0, n).entries()) boards(a, i)(r);
    });
    assert.equal(few[0], 0, `${n}`);
    assert.ok(few.slice(1).every((k) => k >= 1), `${n}: ${few}`);
  }
});

test("whoever lands on a place where somebody stands shoves them off it, and has the points when the sea gets them", () => {
  let shoved = 0;
  for (let k = 0; k < 30 && shoved < 5; k++) {
    const run = new Run(1, `shove ${k}`);
    let before = 0;
    run.play(60_000, (r) => {
      const w = r.wave;
      const me = r.at();
      if (!w || r.t < me.lands + 20 || r.t >= w.at) return;
      // Waits beside a raft until a crab is on it, and then it is gone.
      const crab = r.view().crabs.map((c) => unpackHops(c.h).at(-1)!).find((h) => isPlace(w, h.x, h.z) && r.t > h.at + h.ms + 50);
      if (crab && far(me, crab) === 1 && w.at - r.t < 700) {
        before = r.points();
        r.hop(to(me, crab));
      } else if (crab && far(me, crab) > 1) r.hop(to(me, crab));
    });
    if (run.points() > before && run.points() % DRY_POINTS === SHOVE_POINTS) shoved++;
    const { rafts } = run.game.over ? (run.view() as unknown as { end: { rafts: Array<{ planks: number; crabs: number }> } }).end : { rafts: [] };
    for (const r of rafts) assert.equal(r.planks * DRY_POINTS + r.crabs * SHOVE_POINTS, run.points());
  }
  assert.ok(shoved > 0);
});

test("nobody is shoved who was on their way already, and nobody off the beach", () => {
  const track = new Track({ x: 3, z: 3 }, 0);
  assert.ok(canBeShoved(track, { x: 3, z: 3 }, 1000));
  assert.ok(!canBeShoved(track, { x: 3, z: 4 }, 1000));
  track.add({ x: 4, z: 3 }, 1000 + AWAY_MS, STEP_MS);
  assert.ok(!canBeShoved(track, { x: 3, z: 3 }, 1000), "they went by themselves a moment later");
  assert.ok(canBeShoved(track, { x: 3, z: 3 }, 990));
  const b = { w: 7, d: 11 };
  for (let x = 0; x < b.w; x++) for (let z = 0; z < b.d; z++) for (const d of [0, 1, 2, 3] as Dir[]) {
    const go = shovedTo(b, { x, z }, d);
    assert.ok(onBeach(b, go.x, go.z) && far(go, { x, z }) === 1);
  }
});

test("where somebody stands when the sea gets to their row decides, also in the middle of a hop", () => {
  const w: Wave = { n: 1, from: 0, at: 5000, places: [2, 2] };
  const stand = (x: number, z: number): Track => new Track({ x, z }, 0);
  assert.equal(fateOf(stand(2, 2), w, 4999), null);
  assert.equal(fateOf(stand(2, 2), w, reachesAt(w, 2) - 1), null);
  assert.deepEqual(fateOf(stand(2, 2), w, reachesAt(w, 2)), { at: reachesAt(w, 2), dry: true });
  assert.deepEqual(fateOf(stand(1, 2), w, 9000), { at: reachesAt(w, 2), dry: false });
  // Nobody runs ahead of it: they are on the place in time, or they are not.
  const late = stand(1, 2);
  late.add({ x: 2, z: 2 }, reachesAt(w, 2) - STEP_MS / 2 - 5, STEP_MS);
  assert.equal(fateOf(late, w, 9000)!.dry, true);
  const later = stand(1, 2);
  later.add({ x: 2, z: 2 }, reachesAt(w, 2) - STEP_MS / 2 + 20, STEP_MS);
  assert.equal(fateOf(later, w, 9000)!.dry, false);
  // Shoved off it just before.
  const off = stand(2, 2);
  off.add({ x: 3, z: 2 }, reachesAt(w, 2) - 250, SHOVE_MS);
  assert.equal(fateOf(off, w, 9000)!.dry, false);
});

test("of the day: the same places and the same crabs for everybody, however they play", () => {
  const seen = (bot: (r: Run) => void): string[] => {
    const run = new Run(1, "day", true);
    const out: string[] = [];
    run.play(300_000, (r) => {
      const v = r.view();
      for (const w of v.waves) out[w.n] ??= `${w.places}/${v.crabs.length}`;
      bot(r);
    });
    assert.ok(run.game.over);
    return out;
  };
  const [lazy, busy] = [seen(() => {}), seen(boards())];
  assert.ok(lazy.length >= 3);
  assert.deepEqual(busy.slice(0, lazy.length).map((s) => s.split("/")[0]), lazy.map((s) => s.split("/")[0]));
});

test("with others: whoever is left wins, and when the last ones go together they go on", () => {
  // Nobody moves: they all go overboard in the same waves.
  const run = new Run(3, "still");
  let most = 0;
  run.play(300_000, (r) => void (most = Math.max(most, r.view().done)));
  assert.ok(run.game.over && !run.game.over.dropped);
  assert.ok(most >= 3, `the last ones are spared, ${most}`);
  for (const n of [2, 4, 8]) for (const seed of ["x", "y"]) {
    const all = new Run(n, seed);
    all.play(600_000, (r) => NAMES.slice(0, n).forEach((a, i) => void (r.view().who[i]!.out === null && boards(a, i)(r))));
    const { over } = all.game;
    assert.ok(over, `${n} ${seed}: it ends`);
    assert.ok(over!.results.filter((x) => x.place === 1).length >= 1);
    assert.ok(all.t < 4 * 60_000, `${all.t}`);
  }
});

test("whoever went overboard comes back with the next wave, and cannot do anything until then", () => {
  const run = until(new Run(1, "back"), 0);
  const v = run.view();
  const over = overAt(v.waves[0]!, v.beach);
  assert.equal(v.who[0]!.down, over);
  while (run.t < over - 100) run.play(25, (r) => r.hop(0));
  const on = run.at();
  assert.equal(on.lands, over, "they land as the next places come up");
  run.play(300).hop(on.z > 5 ? 0 : 2);
  run.play(600);
  assert.equal(far(run.at(), on), 1);
});

test("alone it is over when the last life is gone", () => {
  const run = new Run(1, "end").play(300_000);
  assert.ok(run.game.over && !run.game.over.dropped);
  assert.equal(run.lives(), 0);
  // Three times overboard, so it was the third wave at least, and that is what the results say: `steps` from 0.
  assert.equal(run.game.over!.results[0]!.steps, run.view().done);
  assert.ok(run.view().done >= 2);
  assert.ok(run.t < 60_000, `${run.t}`);
});
