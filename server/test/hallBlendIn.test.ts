import assert from "node:assert/strict";
import test from "node:test";
import { ABOUT_WAY, FINE_FROM, NAMED, RIGHT_POINTS, SHOWN_BEATS, blendIn, oddOnes, squareOf } from "../src/hall/blendIn.js";
import { ODD, planSquare, type Odd } from "../src/hall/crowdPlan.js";
import type { HallGame } from "../src/hall/game.js";
import { seeded } from "../src/hall/random.js";
import { BEAT_MS, HAT, STAND, after, isFree, read, strange } from "../src/hall/shared/crowd.js";
import { keyOf, wayTo, type Tile } from "../src/hall/shared/hops.js";

type Walker = [id: number, x: number, z: number, did: string, face: number];
type View = Record<string, any> & { t: number; zero: number; first: number; crowd: Walker[]; level: number; wrong: number };
const NAMES = ["ADA", "BEN", "CY"];

class Run {
  now = 1_000_000;
  readonly game: HallGame;
  constructor(readonly n = 1, seed = "s") {
    this.game = blendIn.create({ seed, together: n > 1, players: NAMES.slice(0, n), daily: false, best: null, host: { paint() {}, put() {}, tile: () => null, seat: (t) => t } });
    this.game.go(this.now);
  }
  get t(): number {
    return this.now - 1_000_000;
  }
  view(a: string | null = "ADA"): View {
    return this.game.view(a, this.now) as unknown as View;
  }
  act(msg: object, a = "ADA"): void {
    this.game.act!(a, { at: this.t, ...msg }, this.now);
  }
  play(ms: number, bot: (run: Run) => void = () => {}): this {
    for (const end = this.now + ms; this.now < end && !this.game.over; ) {
      this.now += 40;
      this.game.tick(this.now);
      if (!this.game.over) bot(this);
    }
    return this;
  }
  points(a = "ADA"): number {
    return this.game.standing().find((s) => s.address === a)!.points;
  }
}

/** What can be seen of somebody, beat by beat, in one word for each of them. */
function seen(did: string): Set<Odd | "?"> {
  const out = new Set<Odd | "?">();
  for (const b of strange(did)) {
    const h = read(did[b]!);
    const before = read(did[b - 1] ?? "");
    const by = { high: "high", spin: "spin", hat: "hat", far: "far", late: "late", backwards: "backwards" } as const;
    if (!h) out.add(did[b] === STAND ? "stops" : "?");
    else if (h.manner !== "plain") out.add(by[h.manner]);
    else if (before && (h.dir + 2) % 4 === before.dir) out.add("back");
    else out.add(read(did[b - 2] ?? "")?.dir === before?.dir ? "circle" : "zigzag");
  }
  return out;
}

test("in every square one of them does the same odd thing again and again, soon, and nobody else ever does it", () => {
  for (const odd of ODD) {
    for (const level of [0, 2, 4, 7, 10, 15]) {
      for (let s = 0; s < 25; s++) {
        const { n, every, ms } = squareOf(level);
        const beats = Math.ceil(ms / BEAT_MS);
        const name = `${odd}, level ${level}, ${s}`;
        const { ways, odd: which } = planSquare(seeded(name), { n, odd, every, beats });
        assert.equal(ways.length, n, name);
        ways.forEach((way, i) => {
          assert.equal(way.did.length, beats, name);
          if (i !== which) return assert.deepEqual(strange(way.did), [], `${name}: somebody else`);
          assert.deepEqual([...seen(way.did)], [odd], name);
          const at = strange(way.did);
          assert.ok(at[0]! * BEAT_MS <= 2300, `${name}: seen first on beat ${at[0]}`);
          if (level < NAMED) assert.ok(at.filter((b) => b * BEAT_MS < 6000).length >= 2, `${name}: ${at}`);
          const gaps = at.slice(1).map((b, k) => b - at[k]!);
          assert.ok(Math.max(...gaps) * BEAT_MS <= 3400, `${name}: ${gaps}`);
          assert.ok(at.length >= 4, `${name}: ${at}`);
        });
      }
    }
  }
});

test("a zigzag goes to one side and then to the other, and never around the same tiles", () => {
  for (const every of [3, 4, 5]) {
    for (let s = 0; s < 60; s++) {
      const { ways, odd } = planSquare(seeded(`z${s}`), { n: 12, odd: "zigzag", every, beats: 45 });
      const way = ways[odd]!;
      let at = way.at;
      const tiles = [at, ...[...way.did].map((d) => (at = after(at, d)))];
      for (let b = 0; b + 4 < tiles.length; b++) assert.notEqual(keyOf(tiles[b]!.x, tiles[b]!.z), keyOf(tiles[b + 4]!.x, tiles[b + 4]!.z), `${every}/${s}: ${way.did}`);
    }
  }
});

test("nobody gets in the way of anybody", () => {
  for (const odd of ODD) {
    for (let s = 0; s < 20; s++) {
      const beats = 40;
      const { ways } = planSquare(seeded(`${odd}${s}`), { n: 20, odd, every: 4, beats });
      const at = ways.map((w) => w.at);
      for (let b = 0; b < beats; b++) {
        const next = ways.map((w, i) => after(at[i]!, w.did[b]!));
        assert.equal(new Set(next.map((k) => keyOf(k.x, k.z))).size, ways.length, `${odd}: two on one tile`);
        for (const k of next) assert.ok(isFree(k.x, k.z), `${odd}: on something`);
        next.forEach((to, i) => at.forEach((from, j) => {
          if (i !== j && to.x === from.x && to.z === from.z) assert.ok(next[j]!.x !== at[i]!.x || next[j]!.z !== at[i]!.z, `${odd}: through each other`);
        }));
        next.forEach((to, i) => (at[i] = to));
      }
    }
  }
});

test("the plain ones come first, all of them come once, and none comes again soon", () => {
  for (let s = 0; s < 50; s++) {
    const odds = oddOnes(seeded(`o${s}`));
    const list = Array.from({ length: 40 }, () => odds.next().value);
    for (const o of list.slice(0, NAMED)) assert.ok(["stops", "back", "high", "spin", "hat"].includes(o), o);
    for (const o of list.slice(0, FINE_FROM)) assert.ok(o !== "late" && o !== "backwards", o);
    assert.equal(new Set(list.slice(0, ODD.length)).size, ODD.length);
    list.forEach((o, i) => i && assert.ok(!list.slice(Math.max(0, i - 4), i).includes(o), `${list}`));
  }
});

/** Who it is can be seen, but it is never said before it is solved. */
const oddOf = (v: View): number | undefined => v.crowd.find((w) => strange(w[3], v.first === 0).length)?.[0];

test("the first squares say what to look for, the next ones where, and none of them who", () => {
  const run = new Run(1, "hints");
  const told: string[] = [];
  let wait = 0;
  run.play(120_000, (r) => {
    const v = r.view();
    if (v.solved) {
      assert.equal(typeof v.solved.odd, "string");
      return r.act({ a: "on" });
    }
    const { crowd, who, guesses, ...rest } = v;
    void [crowd, who, guesses];
    assert.ok(!("odd" in rest) && !JSON.stringify(rest).includes("\"w\""), JSON.stringify(rest));
    told[v.level] = v.tells ?? v.looks ?? "";
    if (v.level >= FINE_FROM + 2) return;
    const w = oddOf(v);
    if (w !== undefined && r.t > v.zero + 1500 && wait < r.t) {
      wait = r.t + 200;
      r.act({ a: "point", w });
    }
  });
  assert.equal(run.points() > 0, true);
  for (let i = 0; i < NAMED; i++) assert.ok((ODD as readonly string[]).includes(told[i]!), told[i]);
  for (let i = NAMED; i <= FINE_FROM + 1; i++) assert.ok(["way", "hop"].includes(told[i]!), `${i}: ${told[i]}`);
  assert.ok(ABOUT_WAY.length > 0);
});

test("a wrong guess says so at once, the third one ends it, and they are shown who it was", () => {
  const run = new Run(1, "w").play(3000);
  const v = run.view();
  const odd = v.crowd.find((w) => [...w[3]].length && oddOf(v) === w[0])?.[0];
  const others = v.crowd.map((w) => w[0]).filter((id) => id !== odd);
  // The same one twice is one mistake.
  for (const w of [others[0], others[0], others[1]]) run.act({ a: "point", w });
  assert.equal(run.view().wrong, 2);
  assert.deepEqual(run.view().guesses.map((g: any) => g.right), [false, false]);
  assert.equal(run.view().solved, null);
  run.act({ a: "point", w: others[2] });
  const { solved, crowd, first } = run.view();
  assert.equal(solved.right, false);
  assert.ok(!others.slice(0, 3).includes(solved.w));
  // What is shown again has it in it, for all of them the same beats.
  const it = crowd.find((w) => w[0] === solved.w)!;
  assert.ok(strange(it[3], first === 0).some((b) => b < solved.n), it[3]);
  assert.ok(crowd.every((w) => w[3].length >= solved.n));
  run.play(8000);
  assert.ok(run.game.over);
});

test("what is shown again is where it was, also when it is long ago", () => {
  for (let s = 0; s < 30; s++) {
    const run = new Run(1, `again${s}`);
    const was = new Map<string, Tile>();
    run.play(1500 + s * 700, (r) => {
      const v = r.view();
      if (v.solved) return;
      for (const [id, x, z, did] of v.crowd) {
        let at: Tile = { x, z };
        [...did].forEach((d, i) => was.set(`${v.level}/${id}/${v.first + i}`, (at = after(at, d))));
      }
    });
    const v = run.view();
    const ids = v.crowd.map((w) => w[0]);
    for (const w of ids) run.act({ a: "point", w });
    const { solved, crowd, first, level } = run.view();
    assert.ok(solved);
    for (const [id, x, z, did] of crowd) {
      let at: Tile = { x, z };
      [...did].forEach((d, i) => {
        at = after(at, d);
        const then = was.get(`${level}/${id}/${first + i}`);
        if (then) assert.deepEqual(at, then);
      });
    }
  }
});

test("no time left costs a life, and whoever has seen enough goes on sooner", () => {
  const run = new Run(1, "late");
  run.play(squareOf(0).ms + 1600);
  assert.equal(run.view().wrong, 1);
  assert.equal(run.view().level, 0);
  assert.ok(run.view().solved);
  run.act({ a: "on" });
  run.play(1500);
  assert.equal(run.view().level, 1);
  assert.equal(run.points(), 0);
});

test("a square is the same however long the last one took", () => {
  const second = (wait: number): string => {
    const run = new Run(1, "same").play(wait);
    run.play(20_000, (r) => {
      const v = r.view();
      if (v.level === 0 && !v.solved && oddOf(v) !== undefined) r.act({ a: "point", w: oddOf(v) });
    });
    const v = run.view();
    assert.ok(v.level >= 1);
    return JSON.stringify([v.tells, v.crowd.map((w) => w[0])]);
  };
  assert.equal(second(2500), second(5500));
});

/** Goes to its tiles, on the ways that are free. */
function walks(r: Run, a: string): void {
  const v = r.view(a);
  const [, x, z, did] = v.crowd.find((c) => c[0] === v.me)!;
  const at = [...did].reduce((k, d) => after(k, d), { x, z } as Tile);
  const taken = new Set(v.crowd.filter((c) => c[0] !== v.me).map((c) => keyOf(c[1], c[2])));
  const way = wayTo(at, v.place, (p, q) => isFree(p, q) && (!taken.has(keyOf(p, q)) || (p === v.place.x && q === v.place.z)));
  r.act({ a: "want", d: way?.length ? way[0] : null }, a);
}

test("with others only players ever lift the hat, each time they have stood on their tile", () => {
  for (let s = 0; s < 6; s++) {
    const run = new Run(3, `hats${s}`);
    let [lifts, last] = [0, -1];
    run.play(60_000, (r) => {
      for (const a of NAMES) walks(r, a);
      const v = r.view(null);
      const mine = new Set(NAMES.map((a) => r.view(a).me));
      const now = v.first + v.crowd[0]![3].length - 1;
      if (now === last) return;
      last = now;
      for (const w of v.crowd) {
        for (const d of w[3]) assert.ok(d === HAT || d === STAND || read(d)?.manner === "plain", d);
        if (w[3].endsWith(HAT)) {
          lifts++;
          assert.ok(mine.has(w[0]), "one of the crowd has lifted the hat");
        }
      }
    });
    const got = NAMES.reduce((n, a) => n + run.view(a).got, 0);
    assert.ok(got >= 9, `${got}`);
    assert.ok(lifts >= got && lifts <= got + 3, `${lifts} for ${got}`);
  }
});

test("with others each one is told who they are, where to go and how long to stay, and nobody else is", () => {
  const run = new Run(3, "me");
  const { me, place, stays, got } = run.view("ADA");
  assert.ok(run.view("ADA").crowd.some((w) => w[0] === me));
  assert.ok(isFree(place.x, place.z));
  assert.equal(stays, null);
  assert.equal(got, 0);
  for (const k of ["me", "place", "stays", "found", "pointsFrom"]) assert.ok(!(k in run.view(null)), k);
  let full = 0;
  run.play(30_000, (r) => {
    walks(r, "ADA");
    const v = r.view("ADA");
    if (v.stays) [full] = [v.stays[1]];
    if (v.got && full) {
      const hat = v.crowd.find((w) => w[0] === v.me)![3].lastIndexOf(HAT);
      if (hat >= 0) assert.equal(v.zero + (v.first + hat) * BEAT_MS, full, "the ring is full when the hat goes up");
    }
  });
  assert.ok(full > 0);
});

test("with others: found, they are somebody else, and nobody sees who. Whoever is wrong can be found by everybody", () => {
  const run = new Run(3, "found").play(SHOWN_BEATS * BEAT_MS + 1500);
  const was = run.view("BEN").me;
  run.act({ a: "point", w: was }, "ADA");
  assert.equal(run.points("ADA"), RIGHT_POINTS);
  const ben = run.view("BEN");
  assert.notEqual(ben.me, was);
  assert.equal(ben.found.by, "ADA");
  // Everybody sees where they were, and not where they are.
  assert.deepEqual(run.view("CY").unmasked.map((m: any) => [m.a, m.w, m.found]), [["BEN", was, true]]);
  assert.ok(!JSON.stringify(run.view("CY").unmasked).includes(`"w":${ben.me}`));
  // Who was a moment too late is not punished for it.
  run.act({ a: "point", w: was }, "CY");
  assert.equal(run.view("CY").pointsFrom, 0);
  // A guess that is wrong shows who it was, there.
  const bodies = NAMES.map((a) => run.view(a).me);
  run.act({ a: "point", w: run.view().crowd.find((w) => !bodies.includes(w[0]) && w[0] !== was)![0] }, "CY");
  const mask = run.view("ADA").unmasked.find((m: any) => m.a === "CY");
  assert.deepEqual([mask.w, mask.found], [run.view("CY").me, false]);
  run.act({ a: "point", w: mask.w }, "BEN");
  assert.equal(run.points("BEN"), RIGHT_POINTS);
  // Not again before the time is up.
  const { pointsFrom } = run.view("BEN");
  assert.ok(pointsFrom > run.t);
  run.act({ a: "point", w: run.view("ADA").me }, "BEN");
  assert.equal(run.points("BEN"), RIGHT_POINTS);
});

test("with others the tiles are some way off, apart from each other, and somebody who never leaves one keeps nobody waiting", () => {
  const far = (a: Tile, b: Tile): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
  const now = (v: View, id = v.me): Tile => {
    const [, x, z, did] = v.crowd.find((c) => c[0] === id)!;
    return [...did].reduce((at, d) => after(at, d), { x, z });
  };
  let moved = 0;
  for (let seed = 0; seed < 30; seed++) {
    const run = new Run(3, `far${seed}`).play(200);
    const places = NAMES.map((a) => run.view(a).place as Tile);
    NAMES.forEach((a, i) => {
      const d = far(now(run.view(a)), places[i]!);
      assert.ok(d > 5 && d < 13, `${d} tiles`);
      for (let k = 0; k < i; k++) assert.ok(far(places[i]!, places[k]!) > 1);
    });
    // BEN goes to the tile of ADA and stays there for ever.
    const theirs = places[0]!;
    const go = (a: string, to: Tile): void => {
      const v = run.view(a);
      const others = new Set(v.crowd.filter((c) => c[0] !== v.me).map((c) => now(v, c[0])).filter((k) => far(k, to)).map((k) => keyOf(k.x, k.z)));
      const way = wayTo(now(v), to, (x, z) => isFree(x, z) && !others.has(keyOf(x, z)));
      run.act({ a: "want", d: way?.length ? way[0] : null }, a);
    };
    run.play(20_000, () => go("BEN", theirs));
    if (far(now(run.view("BEN")), theirs) || run.view().got) continue;
    run.play(50_000, () => run.view().got || go("ADA", run.view().place));
    assert.ok(run.view().got > 0, `ADA waits for ever (${seed})`);
    moved++;
  }
  assert.ok(moved > 15);
});
