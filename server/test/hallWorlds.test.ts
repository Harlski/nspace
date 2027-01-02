import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { blendIn } from "../src/hall/blendIn.js";
import { crossfire, makeWave, passable, SIDE } from "../src/hall/crossfire.js";
import type { GameMaker, HallGame } from "../src/hall/game.js";
import { hiddenPath } from "../src/hall/hiddenPath.js";
import { longRun } from "../src/hall/longRun.js";
import { overboard } from "../src/hall/overboard.js";
import { paintRush } from "../src/hall/paintRush.js";
import { seeded } from "../src/hall/random.js";
import { LIVES, SAFE_MS, crosses, hitBy, unpackBeams, type Beam } from "../src/hall/shared/beams.js";
import { HOP_MS, LAG_MS, Track, WAYS, keyOf, unpackHops, wayTo, type Dir, type Tile } from "../src/hall/shared/hops.js";
import { DEEP, WIDE } from "../src/hall/shared/ice.js";
import { STEP_MS as LAKE_STEP } from "../src/hall/shared/lake.js";
import { FREEZE_MS, VAULT_DEEP, VAULT_WIDE, isLit, lampAt, tileIn, vaultAt, vaultFront, vaultMap, type VaultRoom } from "../src/hall/shared/lamps.js";
import { newFloor, tread } from "../src/hall/shared/paint.js";
import { BLINKS, CRACKED, SHAKES_MS, blinkLeft, unpackRoad } from "../src/hall/shared/road.js";
import { skid } from "../src/hall/skid.js";
import { makeRoom, slideGame, solve } from "../src/hall/slide.js";
import { makeVaultRoom, vault } from "../src/hall/vault.js";

const ALL: Record<string, GameMaker> = { crossfire, longRun, vault, slideGame, hiddenPath, paintRush, blendIn, skid, overboard };
const NAMES = ["ADA", "BEN", "CY", "DOT"];
type View = Record<string, any> & { t: number | null; who: Array<{ a: string; h: number[]; out: number | null; down: number }> };

/** A run whose clock the test moves. */
class Run {
  now = 1_000_000;
  readonly began = this.now;
  readonly game: HallGame;
  readonly players: string[];
  constructor(maker: GameMaker, n: number, seed = "s", more: { daily?: boolean; best?: number } = {}) {
    this.players = NAMES.slice(0, n);
    this.game = maker.create({
      seed, together: n > 1, players: this.players, daily: more.daily ?? false, best: more.best ?? null,
      host: { paint() {}, put() {}, tile: () => null },
    });
    this.game.go(this.now);
  }
  get t(): number {
    return this.now - this.began;
  }
  view(a: string | null = this.players[0]!): View {
    return this.game.view(a, this.now) as unknown as View;
  }
  at(a = this.players[0]!): Tile & { lands: number } {
    const last = unpackHops(this.view(a).who.find((w) => w.a === a)!.h).at(-1)!;
    return { x: last.x, z: last.z, lands: last.at + last.ms };
  }
  act(msg: object, a = this.players[0]!): void {
    this.game.act!(a, { at: this.t, ...msg }, this.now);
  }
  /** `bot` thinks this often, as long as it goes on. */
  play(forMs: number, bot: (run: Run) => void = () => {}, every = 50): this {
    for (const end = this.now + forMs; this.now < end && !this.game.over; ) {
      this.now += every;
      this.game.tick(this.now);
      if (!this.game.over) bot(this);
    }
    return this;
  }
  points(a = this.players[0]!): number {
    return this.game.standing().find((s) => s.address === a)!.points;
  }
}

test("rules that both sides have are the same file", () => {
  const [here, there] = ["../src/hall/shared", "../../client/src/connected/worlds/shared"].map((d) => join(import.meta.dirname, d));
  const files = readdirSync(here!).sort();
  assert.deepEqual(readdirSync(there!).sort(), files);
  for (const f of files) assert.equal(readFileSync(join(there!, f), "utf8"), readFileSync(join(here!, f), "utf8"), f);
});

test("every game starts, goes on without anybody, and says so in a view that can be sent", () => {
  for (const [name, maker] of Object.entries(ALL)) {
    for (const n of [1, 3]) {
      const run = new Run(maker, n);
      run.play(6 * 60_000);
      if (n > 1) assert.ok(run.game.over, `${name}: with others there is an end`);
      const view = run.view();
      assert.deepEqual(JSON.parse(JSON.stringify(view)), view, name);
      assert.ok(JSON.stringify(view).length < 14_000, `${name}: ${JSON.stringify(view).length} bytes`);
      if (run.game.over) assert.ok(view.end, `${name}: something for the picture`);
      for (const r of run.game.over?.results ?? []) assert.ok(Number.isInteger(r.points) && r.points >= 0, name);
    }
  }
});

test("news stays small while everybody runs about", () => {
  for (const [name, maker] of Object.entries(ALL)) {
    const run = new Run(maker, 4, "size");
    const rng = seeded("bots");
    let most = 0;
    let said = 0;
    let version = -1;
    run.play(40_000, (r) => {
      for (const a of r.players) if (rng.int(3) === 0) r.act({ a: "hop", d: rng.int(4) }, a);
      if (r.game.version === version) return;
      version = r.game.version;
      said++;
      most = Math.max(most, JSON.stringify(r.view()).length);
    });
    assert.ok(most < 9000, `${name}: ${most} bytes`);
    assert.ok(said / (run.t / 1000) <= 16, `${name}: ${said} times in ${run.t} ms`);
  }
});

test("too few are left: it does not count", () => {
  for (const [name, maker] of Object.entries(ALL)) {
    const run = new Run(maker, 2);
    run.play(1500);
    run.game.leave("BEN");
    assert.equal(run.game.over?.dropped, true, name);
    const three = new Run(maker, 3);
    three.play(1500);
    three.game.leave("CY");
    assert.equal(three.game.over, null, name);
  }
});

test("nonsense from a client changes nothing and breaks nothing", () => {
  for (const [name, maker] of Object.entries(ALL)) {
    for (const n of [1, 2]) {
      const run = new Run(maker, n);
      run.play(3000, (r) => {
        for (const m of [{ a: "hop", d: 7 }, { a: "hop", d: "0", at: NaN }, { a: "hop", d: 0, at: 1e12 }, { a: "hop", d: 1, at: -1e12, n: "x" }, { a: "pick", x: 99 }, { a: "point", w: -4 }, { a: "want", d: {} }, {}, { a: null }]) r.act(m);
        r.game.act!("NOBODY", { a: "hop", d: 0 }, r.now);
      });
      assert.ok(run.view(), name);
    }
  }
});

/* ---------------- Crossfire ---------------- */

test("Crossfire: whoever sees a line and goes gets past it, in every wave", () => {
  for (let s = 0; s < 40; s++) {
    for (let n = 0; n < 9; n++) {
      const wave = makeWave(seeded(`w${s}:${n}`), n, 1000);
      assert.ok(wave.volleys.length >= 5, `wave ${n}: ${wave.volleys.length}`);
      assert.ok(passable(wave.volleys.slice(-1), 0), `knot of wave ${n}`);
      for (const v of wave.volleys) assert.ok(v.at - v.from >= 800, `wave ${n}: ${v.at - v.from} ms of warning`);
    }
  }
});

/** Goes to the closest tile that nothing comes over, some time after a line shows itself. */
const dodge = (reactMs: number, a?: string) => (run: Run): void => {
  const v = run.view(a);
  const beams = unpackBeams(v.beams).filter((b) => b.at > run.t && b.from + reactMs <= run.t);
  if (!beams.length) return;
  const first = Math.min(...beams.map((b) => b.at));
  const me = run.at(a);
  if (me.lands > run.t) return;
  const soon = beams.filter((b) => b.at < first + 700);
  const free = (x: number, z: number): boolean => !soon.some((b) => crosses(b, x, z));
  if (free(me.x, me.z)) return;
  let best: Dir[] | null = null;
  for (let x = 0; x < SIDE; x++) {
    for (let z = 0; z < SIDE; z++) {
      if (!free(x, z)) continue;
      const way = wayTo(me, { x, z }, (a, b) => a >= 0 && b >= 0 && a < SIDE && b < SIDE);
      if (way && (!best || way.length < best.length)) best = way;
    }
  }
  if (best?.length) run.act({ a: "hop", d: best[0] }, a);
};

test("Crossfire: attention gets far, sleep does not", () => {
  const far = [1, 2, 3, 4, 5].map((s) => new Run(crossfire, 1, `c${s}`).play(100_000, dodge(320)).t);
  const none = [1, 2, 3, 4, 5].map((s) => new Run(crossfire, 1, `c${s}`).play(100_000).t);
  assert.ok(far.sort((a, b) => a - b)[2]! > 60_000, `${far}`);
  assert.ok(none.sort((a, b) => a - b)[2]! < 40_000, `${none}`);
});

test("Crossfire: three hits end it, from the very first line on, and no beam costs two lives", () => {
  for (const daily of [false, true]) {
    for (let s = 0; s < 30; s++) {
      const run = new Run(crossfire, 1, `l${s}`, { daily });
      const first = unpackBeams(run.view().beams)[0]!;
      const hits = new Map<number, number>();
      let left = LIVES;
      // It wanders about without looking, also along with a beam that wanders.
      run.play(200_000, (r) => {
        const v = r.view();
        for (const h of v.hits) hits.set(h.at, h.at);
        assert.ok(v.lives[0].left <= left && v.lives[0].left >= left - 1);
        left = v.lives[0].left;
        assert.equal(left, LIVES - hits.size);
        assert.equal(v.who[0]!.out, null);
        if (s % 2 && hits.size && r.at().lands <= r.t) r.act({ a: "hop", d: Math.floor(r.t / 1500) % 4 });
      });
      const all = run.view().hits.map((h: any) => h.at) as number[];
      assert.equal(all.length, LIVES);
      assert.equal(all[0], first.at, "the first line goes through the middle");
      assert.equal(run.view().lives[0].left, 0);
      for (let i = 1; i < all.length; i++) assert.ok(all[i]! - all[i - 1]! >= SAFE_MS, `${all}`);
    }
  }
});

test("Crossfire: whoever is outside on their own screen is never hit, however slow the line is", () => {
  for (const [slow, uneven] of [[0, 0], [200, 50], [300, 90]] as const) {
    let seen = 0;
    let close = 0;
    for (let s = 0; s < 25; s++) {
      const run = new Run(crossfire, 1, `net${s}`);
      const rng = seeded(`net${s}`);
      const track = new Track(run.at());
      const wire: Array<{ comes: number; msg: object }> = [];
      const beams = new Map<string, Beam>();
      let plan: number | null = null;
      while (!run.game.over && run.t < 60_000) {
        run.now += 5;
        while (wire.length && wire[0]!.comes <= run.t) run.act(wire.shift()!.msg);
        run.game.tick(run.now);
        for (const b of unpackBeams(run.view().beams)) beams.set(`${b.at}:${b.kind}:${b.i}`, b);
        // They leave just around the moment it strikes.
        const next = [...beams.values()].filter((b) => b.at > run.t - 100 && crosses(b, track.last.x, track.last.z)).sort((a, b) => a.at - b.at)[0];
        if (next && plan === null) plan = next.at - 260 + rng.int(330);
        if (plan === null || run.t < plan || track.landsAt > run.t) continue;
        plan = null;
        const d = rng.int(4) as Dir;
        const to = { x: track.last.x + WAYS[d]!.x, z: track.last.z + WAYS[d]!.z };
        if (to.x < 0 || to.z < 0 || to.x >= SIDE || to.z >= SIDE) continue;
        track.add(to, run.t, HOP_MS);
        wire.push({ comes: Math.max(wire.at(-1)?.comes ?? 0, run.t + slow + rng.int(uneven + 1)), msg: { a: "hop", d, at: run.t } });
      }
      const { hits, decided } = run.view();
      const said = new Set(hits.map((h: any) => h.at));
      let left = LIVES;
      let safe = 0;
      for (const at of [...new Set([...beams.values()].map((b) => b.at))].sort((a, b) => a - b)) {
        if (at > decided || !left) continue;
        const by = hitBy(track, [...beams.values()].filter((b) => b.at === at), at);
        const hit = !!by && at >= safe;
        assert.equal(said.has(at), hit, `${slow} ms: a beam at ${at}`);
        seen++;
        if (!hit && [...beams.values()].some((b) => b.at === at && crosses(b, track.tile(at - 200).x, track.tile(at - 200).z))) close++;
        if (hit) [left, safe] = [left - 1, at + SAFE_MS];
      }
    }
    assert.ok(seen > 200 && close > 20, `${seen} beams, ${close} of them close`);
  }
});

test("Crossfire: with others the third hit puts them out, the rest go on, and the last one wins", () => {
  // CY and DOT look, but DOT only for a while. ADA and BEN sleep.
  const run = new Run(crossfire, 4, "four");
  let alone = false;
  run.play(200_000, (r) => {
    for (const a of ["CY", "DOT"]) if (a === "CY" || r.t < 30_000) dodge(300, a)(r);
    const out = r.view("CY").who.filter((w) => w.out !== null).map((w) => w.a);
    for (const a of out) assert.equal(r.view("CY").lives.find((l: any) => l.a === a).left, 0);
    if (out.length === 2) alone = true;
  });
  const { results, dropped } = run.game.over!;
  assert.ok(alone && !dropped);
  assert.deepEqual([results[0]!.address, results[0]!.place], ["CY", 1]);
  assert.equal(results[1]!.address, "DOT");
  assert.ok(run.view().who.filter((w) => w.out !== null).length === 3 || run.view().waves.at(-1)! < run.t);
});

test("Crossfire: every line is told before it shows itself, also to somebody who does nothing", () => {
  // Others run about in the calm and then stand still: nothing else happens that would be told.
  const run = new Run(crossfire, 1, "told");
  let version = -1;
  let told: View["beams"] = [];
  run.play(100_000, (r) => {
    if (r.t > 14_000 && r.t < 15_500) r.act({ a: "hop", d: (Math.floor(r.t / 200) % 2) * 2 });
    if (r.game.version !== version) [version, told] = [r.game.version, r.view().beams];
    const known = new Set(unpackBeams(told).map((b) => `${b.at}:${b.kind}:${b.i}`));
    for (const b of unpackBeams(r.view().beams)) if (b.from <= r.t && b.at > r.t) assert.ok(known.has(`${b.at}:${b.kind}:${b.i}`), `a line at ${b.from}, now ${r.t}`);
  });
});

/* ---------------- The Long Run ---------------- */

/** Runs along the road by its shortest way, and waits where it has to. */
const runner = (every: number, who?: string) => {
  let next = 0;
  return (run: Run): void => {
    if (run.t < next) return;
    const v = run.view();
    const tiles = new Map(unpackRoad(v.road).map((k) => [keyOf(k.x, k.z), k]));
    const me = run.at(who);
    if (me.lands > run.t + 40) return;
    // By rows, over gaps as well.
    const came = new Map<string, { d: Dir; before: string } | null>([[keyOf(me.x, me.z), null]]);
    const queue: Tile[] = [me];
    let goal = keyOf(me.x, me.z);
    let top = me.z;
    for (const at of queue) {
      for (const d of [0, 1, 3] as Dir[]) {
        const w = WAYS[d]!;
        for (const k of [1, 2]) {
          const key = keyOf(at.x + w.x * k, at.z + w.z * k);
          const tile = tiles.get(key);
          if (!tile || (tile.falls && tile.falls < run.t + 500)) continue;
          if (!came.has(key)) {
            came.set(key, { d, before: keyOf(at.x, at.z) });
            queue.push(tile);
            if (tile.z < top) [top, goal] = [tile.z, key];
          }
          break;
        }
      }
    }
    let first: Dir | null = null;
    for (let k = goal; came.get(k); k = came.get(k)!.before) first = came.get(k)!.d;
    if (first === null) return;
    // A tile that blinks has to stay until they have landed and gone on.
    const to = tiles.get(keyOf(me.x + WAYS[first]!.x, me.z + WAYS[first]!.z));
    if (to?.kind === BLINKS && blinkLeft(to.turn, run.t) < 330) return;
    run.act({ a: "hop", d: first }, who);
    next = run.t + every;
  };
};

test("The Long Run: there is always a way on, and it gets too fast in the end", () => {
  const fast = [1, 2, 3, 4, 5, 6].map((s) => new Run(longRun, 1, `r${s}`).play(150_000, runner(150)));
  const slow = [1, 2, 3, 4, 5, 6].map((s) => new Run(longRun, 1, `r${s}`).play(150_000, runner(290)));
  const points = (runs: Run[]): number[] => runs.map((r) => r.points()).sort((a, b) => a - b);
  assert.ok(points(fast)[2]! > 220, `fast: ${points(fast)}`);
  assert.ok(points(slow)[2]! > 60 && points(slow)[2]! < points(fast)[2]!, `slow: ${points(slow)}`);
  // Whoever does nothing is not left alone for long.
  assert.ok(new Run(longRun, 1).play(30_000).game.over);
});

test("The Long Run: the end says how many islands are behind them", () => {
  const run = new Run(longRun, 1, "r1").play(60_000, runner(150)).play(60_000);
  const { steps, points } = run.game.over!.results[0]!;
  const { islands } = (run.view() as any).end;
  assert.ok(steps > 1 && steps === islands.filter((o: number) => o <= points).length, `${steps} islands with ${points} tiles`);
});

/** What is under this tile now, as everybody sees it. */
const roadAt = (run: Run) => new Map(unpackRoad(run.view().road).map((k) => [keyOf(k.x, k.z), k]));

test("The Long Run: every tile that lets go says so long enough before", () => {
  let told = 0;
  for (const n of [1, 3]) for (const seed of ["r1", "r2", "r3"]) {
    const run = new Run(longRun, n, seed);
    const falls = new Map<string, number>();
    const bot = runner(170);
    run.play(60_000, (r) => {
      bot(r);
      for (const [key, k] of roadAt(r)) {
        const was = falls.get(key) ?? 0;
        if (k.kind === CRACKED || k.falls === was) continue;
        falls.set(key, k.falls);
        // Called off, or told anew: never sooner than one can see it, on a slow line too.
        if (!k.falls) assert.ok(was > r.t + 100, `${key} fell already for some of them`);
        else assert.ok(k.falls - r.t >= SHAKES_MS + 200, `${key} falls in ${k.falls - r.t} ms`);
        told++;
      }
    });
  }
  assert.ok(told > 200, `${told} tiles`);
});

test("The Long Run: whoever goes on before the tile falls is not lost on a slow line", () => {
  const run = new Run(longRun, 1, "slow");
  const me = run.at();
  run.play(20_000, () => {}, 10);
  // Again, and this time they leave the tile in the last moment, and the server hears of it later.
  const falls = run.view().fell[0].at as number;
  const late = new Run(longRun, 1, "slow");
  late.play(falls + 180, () => {}, 10);
  const last = [...roadAt(late).values()].filter((k) => !k.falls || k.falls > falls + 500);
  const d = ([0, 1, 3] as Dir[]).find((k) => last.some((o) => o.x === me.x + WAYS[k]!.x && o.z === me.z + WAYS[k]!.z));
  assert.notEqual(d, undefined);
  late.act({ a: "hop", d, at: falls - 60 });
  late.play(400, () => {}, 10);
  assert.equal(late.view().fell.length, 0);
});

test("The Long Run: a light and an island hold back what already shakes", () => {
  let held = 0;
  for (const seed of ["r1", "r2", "r3", "r4", "r5", "r6"]) {
    const run = new Run(longRun, 1, seed);
    let was = 0;
    // Slow enough that the end of the road is close behind.
    const bot = runner(230);
    run.play(90_000, (r) => {
      bot(r);
      const h = r.view().held as { from: number; until: number } | null;
      if (!h || h.from === was) return;
      was = h.from;
      held++;
      assert.ok(h.until > h.from + 600, "it stands still for a while");
      for (const k of roadAt(r).values()) if (k.kind !== CRACKED && k.falls) assert.ok(k.falls <= h.from + LAG_MS + 200 || k.falls >= h.until, `${k.x},${k.z} falls while it stands still`);
    });
  }
  assert.ok(held >= 6, `${held} times`);
});

test("The Long Run: the short way over cracked tiles always has a light", () => {
  const forks = new Set<string>();
  for (const seed of ["r1", "r2", "r3", "r4", "r5", "r6"]) {
    const bot = runner(150);
    new Run(longRun, 1, seed).play(60_000, (run) => {
      bot(run);
      const lights = run.view().lights as number[];
      const lit = new Set(Array.from({ length: lights.length / 4 }, (_, i) => keyOf(lights[4 * i + 1]!, lights[4 * i + 2]!)));
      const tiles = roadAt(run);
      for (const k of tiles.values()) {
        const beyond = tiles.get(keyOf(k.x, k.z - 2));
        // A gap between two cracked ones, and a way around it three tiles to the side.
        if (k.kind !== CRACKED || beyond?.kind !== CRACKED || tiles.has(keyOf(k.x, k.z - 1)) || ![-3, 3].some((dx) => tiles.has(keyOf(k.x + dx, k.z)))) continue;
        forks.add(`${seed}:${k.z}`);
        assert.ok(lit.has(keyOf(beyond.x, beyond.z)), `${seed}: the fork at ${k.x},${k.z}`);
      }
    });
  }
  assert.ok(forks.size > 6, `${forks.size} forks`);
});

test("The Long Run: with others, whoever fell has time to look when they are back", () => {
  let back = 0;
  for (const seed of ["r1", "r2", "r3"]) {
    const run = new Run(longRun, 2, seed);
    const bot = runner(150);
    let down = 0;
    run.play(80_000, (r) => {
      bot(r);
      const ben = r.view().who.find((w) => w.a === "BEN")!;
      if (ben.down > r.t || ben.down === down) return;
      const at = r.at("BEN");
      const k = roadAt(r).get(keyOf(at.x, at.z));
      assert.ok(k && (!k.falls || k.falls > r.t + 2500), `${seed}: ${k ? k.falls - r.t : "nothing"} ms on ${at.x},${at.z}`);
      down = ben.down;
      back++;
    });
  }
  assert.ok(back >= 3, `${back} times`);
});

test("The Long Run: with others, whoever comes second finds a road, too", () => {
  let grown = 0;
  for (const seed of ["r1", "r2", "r3", "r4", "r5", "r6"]) {
    const run = new Run(longRun, 2, seed);
    const bots = [runner(150), runner(150, "BEN")];
    const fell = new Map<string, number>();
    let since = { at: "", t: 0 };
    run.play(85_000, (r) => {
      bots[0]!(r);
      // A few steps behind, right where the first one has broken the cracked tiles.
      if (r.t > 1500) bots[1]!(r);
      for (const [key, k] of roadAt(r)) {
        if (k.kind !== CRACKED) continue;
        if (k.falls) fell.set(key, k.falls);
        else if (fell.delete(key)) grown++;
      }
      const at = r.at("BEN");
      const key = keyOf(at.x, at.z);
      if (key !== since.at || r.view().who[1]!.down > r.t) since = { at: key, t: r.t };
      assert.ok(r.t - since.t < 4000, `${seed}: BEN waits on ${key} at ${r.t}`);
    });
  }
  assert.ok(grown > 20, `${grown} grew again`);
});

test("The Long Run: with others, the end of the road comes to whoever is last, however many lights the first ones take", () => {
  for (const seed of ["r1", "r2", "r3", "r4"]) {
    const run = new Run(longRun, 3, seed);
    const bots = [runner(150), runner(170, "BEN")];
    let falls = 0;
    let was = 0;
    run.play(89_000, (r) => {
      for (const bot of bots) bot(r);
      const { down } = r.view().who[2]!;
      if (down !== was) falls++;
      was = down;
    });
    // They only stand there. The first time it takes until somebody runs.
    assert.ok(falls >= 9, `${seed}: CY fell ${falls} times`);
  }
});

test("The Long Run: whoever hears of it later still sees the same sky over the same islands", () => {
  const run = new Run(longRun, 1, "r1");
  const { sky } = run.view();
  const first = run.view().road;
  run.play(70_000, runner(150));
  const late = run.view();
  assert.equal(late.sky, sky);
  assert.ok(late.isles >= 2 && late.isles >= late.reached, `${late.isles} islands, ${late.reached} reached`);
  assert.notDeepEqual(late.road.slice(0, 50), first.slice(0, 50), "the beginning of the road is gone");
  const skies = new Set(Array.from({ length: 40 }, (_, i) => new Run(longRun, 1, `s${i}`).view().sky));
  assert.ok(skies.size > 25, `${skies.size} skies`);
});

/* ---------------- The Vault ---------------- */

test("The Long Run: a step to the side to try it out is not the start", () => {
  const run = new Run(longRun, 1, "try");
  run.act({ a: "hop", d: 1 });
  run.play(8_000);
  assert.equal(run.game.over, null);
  run.play(12_000);
  assert.ok(run.game.over, "but it does not wait for ever");
});

test("The Vault: every gem and every way out can be reached, and one sees the room from where it is dark", () => {
  const rng = seeded("v");
  let into = 3;
  for (let n = 0; n < 60; n++) {
    const room = makeVaultRoom(rng, n % 8, into);
    const open = vaultMap([room]);
    const door = { x: into, z: vaultFront(room.n) };
    for (const g of room.gems) assert.ok(wayTo(door, tileIn(room.n, g), open), `gem in room ${n}`);
    assert.ok(room.gems.length >= 3, `room ${n}: ${room.gems.length} gems`);
    assert.ok(wayTo(door, { x: room.out, z: vaultFront(room.n) - VAULT_DEEP }, open), `way out of room ${n}`);
    for (let t = 0; t < 12_000; t += 100) for (const l of room.lamps) for (let x = 0; x < VAULT_WIDE; x++) assert.equal(isLit(l, lampAt(l, t), x, VAULT_DEEP - 1), false);
    into = room.out;
  }
});

/** Takes `gems` in every room and then goes for the door. `careful`: stands still in the light. */
const thief = (gems: number, careful: boolean, who = 0) => (run: Run): void => {
  const a = run.players[who]!;
  const v = run.view(a);
  const me = run.at(a);
  const n = vaultAt(me.z);
  const room = (v.rooms as VaultRoom[]).find((r) => r.n === n);
  const mine = v.thieves[who] as { bag: number[]; pose: { until: number } | null };
  if (!room || me.lands > run.t) return;
  if (careful && mine.pose && run.t < mine.pose.until + 30) return;
  // In the door, one step more leads into the next room.
  if (me.z === vaultFront(n) - VAULT_DEEP) return run.act({ a: "hop", d: 0 }, a);
  const open = vaultMap(v.rooms);
  const taken = new Set<string>();
  for (let i = 0; i < v.taken.length; i += 2) taken.add(`${v.taken[i]}:${v.taken[i + 1]}`);
  const goals = mine.bag.length < gems ? room.gems.filter((g) => !taken.has(`${n}:${g}`)).map((g) => tileIn(n, g)) : [];
  const ways = (goals.length ? goals : [{ x: room.out, z: vaultFront(n) - VAULT_DEEP }]).flatMap((g) => wayTo(me, g, open) ?? []).length
    ? (goals.length ? goals : [{ x: room.out, z: vaultFront(n) - VAULT_DEEP }]).map((g) => wayTo(me, g, open)).filter((w): w is Dir[] => !!w?.length).sort((a, b) => a.length - b.length)
    : [];
  if (ways[0]) run.act({ a: "hop", d: ways[0][0] }, a);
};

test("The Vault: patience gets further than haste", () => {
  const results = (bot: () => (run: Run) => void): number[] => Array.from({ length: 12 }, (_, s) => new Run(vault, 1, `v${s}`).play(400_000, bot()).points()).sort((a, b) => a - b);
  const [careful, hasty, asleep] = [results(() => thief(3, true)), results(() => thief(3, false)), results(() => () => {})];
  assert.ok(careful[6]! >= hasty[6]! * 2, `${careful} against ${hasty}`);
  assert.equal(asleep[11], 0);
});

test("The Vault: whoever is caught in the first room is back at its door, and in the next one it is over", () => {
  const rooms = new Set<number>();
  for (let k = 0; k < 40; k++) {
    const run = new Run(vault, 1, `w${k}`);
    // Some of them stand still in the first room, and never again.
    const bot = (r: Run): void => thief(3, k % 2 === 0 && vaultAt(r.at().z) === 0)(r);
    while (!run.game.over && run.t < 30_000 && !run.view().caught.length) run.play(50, bot);
    const [first] = run.view().caught;
    if (!first) continue;
    rooms.add(Math.min(1, first.room));
    assert.equal(run.game.over, null, "one sees why");
    const { points } = run.game.standing()[0]!;
    run.play(2_000);
    assert.equal(!!run.game.over, first.room > 0);
    if (first.room > 0) assert.equal(run.points(), points, "nothing counts any more");
    if (first.room === 0) assert.deepEqual([run.view().taken, run.view().thieves[0].bag], [[], []], "the gems lie where they were");
  }
  assert.equal(rooms.size, 2);
});

test("The Vault: a key that is let go in time does not betray them, one that is still held does", () => {
  const seen = { early: 0, late: 0 };
  for (let k = 0; k < 30; k++) {
    for (const late of [false, true]) {
      const run = new Run(vault, 1, `freeze${k}`);
      // Between the first two rows, until a lamp stops at them.
      const goes = (r: Run): void => {
        const me = r.at();
        if (me.lands > r.t) return;
        if (me.z === 0) r.act({ a: "hop", d: 0 });
        else r.act({ a: "hop", d: me.x < 3 ? 1 : 3 });
      };
      while (!run.view().thieves[0].pose && run.t < 20_000 && !run.game.over) run.play(25, goes, 25);
      const pose = run.view().thieves[0].pose as { from: number; until: number } | null;
      if (!pose || run.view().caught.length) continue;
      assert.ok(pose.until > pose.from + FREEZE_MS + 300);
      const until = pose.from + FREEZE_MS + (late ? 200 : -10);
      while (run.t < until) run.play(5, goes, 5);
      run.play(pose.until - run.t - 20);
      run.play(400);
      const { caught } = run.view();
      assert.equal(caught.length, late ? 1 : 0, `${k} ${late ? "late" : "early"}`);
      if (late) assert.equal(caught[0].dawn, false);
      seen[late ? "late" : "early"]++;
    }
  }
  assert.ok(seen.early > 5 && seen.late > 5, JSON.stringify(seen));
});

test("The Vault: with others the time ends it, not a last room, and there is more to fetch", () => {
  const alone = new Run(vault, 1, "more").view().rooms as VaultRoom[];
  const run = new Run(vault, 3, "more");
  assert.ok((run.view().rooms as VaultRoom[])[0]!.gems.length > alone[0]!.gems.length);
  // The first of them only goes for the doors.
  run.play(400_000, thief(0, true));
  assert.ok(run.game.over && run.t >= 90_000 && run.t < 91_000, `${run.t}`);
  const { end } = run.view();
  assert.ok(end.thieves[0].rooms > 8, `${end.thieves[0].rooms} rooms`);
  for (const k of end.thieves) assert.equal(k.hues.length, k.safe, "each gem has its color");
});

test("The Vault: whoever is behind the others finds gems, too", () => {
  let rooms = 0;
  for (let k = 0; k < 6; k++) {
    const run = new Run(vault, 2, `behind${k}`);
    let came = 0;
    const [first, second] = [thief(9, true), thief(1, true, 1)];
    run.play(89_000, (r) => {
      first(r);
      if (r.t < 22_000) return;
      second(r);
      const v = r.view();
      const n = v.thieves[1].room as number;
      if (n <= came) return void (came = n);
      came = n;
      rooms++;
      const { gems } = (v.rooms as VaultRoom[]).find((q) => q.n === n)!;
      const taken = v.taken.filter((_: number, i: number) => i % 2 === 0 && v.taken[i] === n).length;
      const carried = v.thieves[0].room === n ? v.thieves[0].bag.length : 0;
      assert.ok(gems.length - taken >= gems.length / 2 - carried, `${gems.length - taken} of ${gems.length} in room ${n}`);
    });
  }
  assert.ok(rooms >= 12, `${rooms}`);
});

/* ---------------- Slide ---------------- */

test("Slide: no room can be got stuck in, and rooms ask for more and more pushes", () => {
  const rng = seeded("ice");
  let into = 3;
  const pushes: number[] = [];
  for (let n = 0; n < 24; n++) {
    const room = makeRoom(rng, n, into);
    const way = solve(room);
    assert.ok(way && way.pushes === room.pushes, `room ${n}`);
    pushes.push(room.pushes);
    into = room.out;
  }
  assert.ok(pushes[0]! <= 3 && Math.max(...pushes.slice(6)) >= 7, `${pushes}`);
  assert.ok(WIDE * DEEP < 60);
});

test("Slide: the shortest way keeps enough ice for many rooms, pushing at random does not", () => {
  const solver = (run: Run): void => {
    const v = run.view();
    const me = run.at();
    if (me.lands > run.t) return;
    const dirs = bestPush(v.rooms, me);
    if (dirs !== null) run.act({ a: "hop", d: dirs });
  };
  const best = new Run(slideGame, 1, "a").play(120_000, solver);
  assert.ok(best.game.over === null || best.view().sliders[0].room > 12, `room ${best.view().sliders[0].room}`);
  best.play(400_000, solver);
  assert.ok(best.game.over && best.view().sliders[0].room >= 20, "nobody goes on for ever");
  const rng = seeded("push");
  const luck = [1, 2, 3, 4, 5].map((s) => new Run(slideGame, 1, `l${s}`).play(200_000, (r) => r.at().lands <= r.t && r.act({ a: "hop", d: rng.int(4) }))).map((r) => r.view().sliders[0].room as number);
  assert.ok(Math.max(...luck) < 6, `${luck}`);
});

test("Slide: the layout of the day is 90 seconds long, and says how many rooms and how many moves in them", () => {
  // Whoever needs more moves for a room is slower too, so both think as long as it takes for the same number of rooms.
  const day = (rooms: number, detour: boolean): Run => {
    let strayed = -1;
    return new Run(slideGame, 1, "d", { daily: true }).play(95_000, (run) => {
      const { rooms: all, sliders: [s] } = run.view();
      const me = run.at();
      if (me.lands > run.t || s.room >= rooms) return;
      const best = bestPush(all, me);
      const open = ice.iceMap(all);
      // One push to a wall and back is two moves more than it takes.
      const aside = detour && strayed !== s.room ? ([0, 1, 2, 3] as Dir[]).find((d) => d !== best && ice.slide(open, me, d).tiles > 0 && ice.roomAt(ice.slide(open, me, d).z) === s.room) : undefined;
      if (aside !== undefined) strayed = s.room;
      const dir = aside ?? best;
      if (dir !== null) run.act({ a: "hop", d: dir });
    });
  };
  const [short, long] = [day(4, false), day(4, true)];
  const of = (run: Run): { points: number; moves?: number } => run.game.over!.results[0]!;
  const v = short.view();
  assert.deepEqual([v.ends, v.sliders[0].ice, of(short).points, of(long).points], [90_000, -1, 4, 4], "every room is one, and a push costs nothing");
  assert.equal(of(short).moves, v.end.rooms.slice(0, 4).reduce((n: number, r: any) => n + r.pushes, 0));
  assert.ok(of(long).moves! > of(short).moves!);
  assert.ok(short.t >= 90_000 && short.t < 96_000);

  // Moves in a room that they did not get out of do not count, but are seen while they play.
  const last = new Run(slideGame, 1, "d", { daily: true });
  const { rooms } = last.view();
  last.play(95_000, (run) => {
    const me = run.at();
    if (me.lands > run.t || run.view().sliders[0].moves >= rooms[0].pushes + 1) return;
    const dir = bestPush(run.view().rooms, me);
    if (dir !== null) run.act({ a: "hop", d: dir });
  });
  assert.deepEqual([of(last).points, of(last).moves, last.view().sliders[0].moves], [1, rooms[0].pushes, rooms[0].pushes + 1]);
});

test("Slide: both sides count the same crystals, and a room is solved at its gate", () => {
  const run = new Run(slideGame, 1, "a");
  let crystals: number = run.view().sliders[0].ice;
  let gates = 0;
  let expects: { room: number; at: number } | null = null;
  run.play(60_000, (r) => {
    const v = r.view();
    const me = r.at();
    if (expects && r.t > expects.at + 400) {
      assert.equal(v.sliders[0].room, expects.room + 1);
      gates++;
      expects = null;
    }
    if (me.lands > r.t) return;
    const dir = bestPush(v.rooms, me);
    if (dir === null) return;
    r.act({ a: "hop", d: dir });
    const hops = unpackHops(r.view().who[0]!.h);
    const gate = ice.gateOf(hops.at(-2)!, hops.at(-1)!);
    crystals--;
    if (gate) {
      crystals += v.rooms.find((k: any) => k.n === gate.room + 1).pushes + ice.spareIn(gate.room + 1);
      assert.ok(gate.at > hops.at(-1)!.at && gate.at < hops.at(-1)!.at + hops.at(-1)!.ms);
      expects = gate;
    }
    assert.equal(r.view().sliders[0].ice, crystals);
  });
  assert.ok(gates > 5, `${gates} rooms`);
});

test("Slide: with others it is who gets furthest, whatever it took them", () => {
  const run = new Run(slideGame, 2, "race");
  const rng = seeded("race");
  run.play(100_000, (r) => {
    for (const a of r.players) {
      const me = r.at(a);
      // BEN thinks longer, and ADA pushes at random half of the time.
      if (me.lands + (a === "BEN" ? 2500 : 0) > r.t) continue;
      const dir = a === "ADA" && rng.int(2) ? (rng.int(4) as Dir) : bestPush(r.view(a).rooms, me);
      if (dir !== null) r.act({ a: "hop", d: dir }, a);
    }
  });
  const { results } = run.game.over!;
  const rooms = Object.fromEntries(run.view().sliders.map((s: any) => [s.a, s.room]));
  assert.ok(rooms.ADA > rooms.BEN, JSON.stringify(rooms));
  assert.deepEqual(results.map((r) => [r.address, r.points]), [["ADA", rooms.ADA * 100], ["BEN", rooms.BEN * 100]]);
});

function bestPush(rooms: any[], me: Tile): Dir | null {
  const { iceMap, slide, roomAt } = ice;
  const open = iceMap(rooms);
  const goal = roomAt(me.z) + 1;
  const seen = new Set([keyOf(me.x, me.z)]);
  const queue: Array<Tile & { first: Dir | null }> = [{ ...me, first: null }];
  for (const at of queue) {
    for (const d of [0, 1, 2, 3] as Dir[]) {
      const to = slide(open, at, d);
      if (!to.tiles) continue;
      if (roomAt(to.z) >= goal) return at.first ?? d;
      if (seen.has(keyOf(to.x, to.z))) continue;
      seen.add(keyOf(to.x, to.z));
      queue.push({ x: to.x, z: to.z, first: at.first ?? d });
    }
  }
  return null;
}
import * as ice from "../src/hall/shared/ice.js";

/* ---------------- Hidden Path ---------------- */

const lakePath = (v: View): Tile[] => Array.from({ length: v.path.length / 2 }, (_, i) => ({ x: v.path[2 * i], z: v.path[2 * i + 1] }));
const walker = (forgets: (i: number) => boolean) => (run: Run): void => {
  const v = run.view();
  const me = run.at();
  if (run.t < v.walks || me.lands + 400 > run.t) return;
  const path = lakePath(v);
  const on = me.z === 1 ? -1 : path.findIndex((p) => p.x === me.x && p.z === me.z);
  const to = path[on + 1];
  if (!to) return;
  const d = WAYS.findIndex((w) => (me.z === 1 && to.x !== me.x ? w.z === 0 && Math.sign(to.x - me.x) === w.x : me.x + w.x === to.x && me.z + w.z === to.z));
  run.act({ a: "hop", d: forgets(on + 1) ? (d === 0 ? (me.x > 2 ? 3 : 1) : 0) : d });
};

test("Hidden Path: from memory it goes on and on, and three splashes end it", () => {
  const all = new Run(hiddenPath, 1, "h").play(150_000, walker(() => false));
  assert.ok(all.view().path.length / 2 >= 12, `${all.view().path.length / 2} stones`);
  const some = new Run(hiddenPath, 1, "h").play(150_000, walker((i) => i > 7));
  assert.ok(some.game.over && some.points() >= 100 && some.points() < all.points(), `${some.points()}`);
  assert.equal(some.view().lost.ADA, 3);
});

test("Hidden Path: every step counts, however quickly they come", () => {
  const run = new Run(hiddenPath, 1, "h").play(1);
  const { walks } = run.view();
  while (run.t < walks) run.play(50);
  const path = lakePath(run.view());
  // One step after the other, without waiting for any answer.
  let me = run.at();
  let at = run.t;
  const go = (d: number, ms: number): void => {
    run.act({ a: "hop", d, at });
    run.play(ms, () => {}, ms);
    at += ms;
    me = run.at();
  };
  while (me.x !== path[0]!.x) go(path[0]!.x > me.x ? 1 : 3, 150);
  for (const to of path) go(WAYS.findIndex((w) => me.x + w.x === to.x && me.z + w.z === to.z), LAKE_STEP);
  run.play(400);
  const v = run.view();
  assert.deepEqual([v.known, v.path.length / 2, v.times, v.splashes.length], [4, 6, 1, 0]);
  assert.equal(run.points(), 40);
  assert.equal(v.crossed, at);
});

test("Hidden Path: nobody gets away from a wrong stone by being quick, and one that has answered holds", () => {
  const run = new Run(hiddenPath, 1, "h").play(1);
  while (run.t < run.view().walks) run.play(50);
  const [first, second] = lakePath(run.view());
  const wrong = first!.x > 2 ? first!.x - 1 : first!.x + 1;
  const go = (d: number, ms = LAKE_STEP): void => {
    run.act({ a: "hop", d });
    run.play(ms, () => {}, 25);
  };
  while (run.at().x !== wrong) go(wrong > run.at().x ? 1 : 3, 150);
  go(0);
  // On at once, before the server has judged the one they stand on.
  go(wrong < first!.x ? 1 : 3);
  assert.deepEqual([run.at().x, run.at().z], [wrong, 0], "there is nothing to push off from");
  run.play(250);
  assert.equal(run.view().lost.ADA, 1);
  assert.deepEqual(run.view().splashes.map((s: any) => [s.x, s.z, s.i]), [[wrong, 0, 0]]);
  // Back on the bank, they can go on as soon as they are there.
  run.play(1700);
  assert.equal(run.at().z, 1);
  while (run.at().x !== first!.x) go(first!.x > run.at().x ? 1 : 3, 150);
  go(0);
  const d = WAYS.findIndex((w) => first!.x + w.x === second!.x && first!.z + w.z === second!.z);
  go(d);
  go((d + 2) % 4);
  go(d);
  run.play(400);
  assert.equal(run.view().lost.ADA, 1, "back over stones that have answered");
  assert.equal(run.view().on.ADA[0], 1);
});

/** Where `viewer` sees somebody: the stone, -1 on the bank, and undefined next to the path. */
const stoneSeen = (run: Run, viewer: string | null, who: string): number | undefined => {
  const last = unpackHops(run.view(viewer).who.find((w) => w.a === who)!.h).filter((h) => h.at + h.ms <= run.t).at(-1)!;
  if (last.z === 1) return -1;
  const i = lakePath(run.view(viewer)).findIndex((s) => s.x === last.x && s.z === last.z);
  return i < 0 ? undefined : i;
};
/** Walks as one of several, with this much time between two steps, until `stop` says that it is far enough. */
const racer = (a: string, everyMs: number, stop: (on: number) => boolean = () => false, forgets: (i: number) => boolean = () => false) => {
  let next = 0;
  return (run: Run): void => {
    const v = run.view(a);
    const me = run.at(a);
    if (run.t < v.walks || run.t < next || me.lands > run.t) return;
    const path = lakePath(v);
    const on = me.z === 1 ? -1 : path.findIndex((p) => p.x === me.x && p.z === me.z);
    const to = path[on + 1];
    if (!to || stop(on)) return;
    const right = WAYS.findIndex((w) => (me.z === 1 && to.x !== me.x ? w.z === 0 && Math.sign(to.x - me.x) === w.x : me.x + w.x === to.x && me.z + w.z === to.z));
    const aside = [1, 3].find((d) => d !== right && me.x + WAYS[d]!.x >= 0 && me.x + WAYS[d]!.x < 5 && !path.some((p) => p.x === me.x + WAYS[d]!.x && p.z === me.z))!;
    run.act({ a: "hop", d: forgets(on + 1) && on >= 0 ? aside : right }, a);
    next = run.t + everyMs;
  };
};
const all = (...bots: Array<(run: Run) => void>) => (run: Run): void => bots.forEach((b) => b(run));

test("Hidden Path: with others everybody goes as quickly as alone, and nobody is seen ahead of oneself", () => {
  const run = new Run(hiddenPath, 2, "h").play(1);
  while (run.t < run.view().walks) run.play(25);
  const began = run.t;
  // Ada runs to the end. Ben has not made a step.
  run.play(2500, racer("ADA", 0, () => false), 25);
  const { across } = run.view("ADA");
  assert.deepEqual(across, ["ADA"]);
  const last = unpackHops(run.game.view("ADA", run.now).who.find((w: { a: string }) => w.a === "ADA")!.h).at(-1)!;
  assert.ok(last.at + last.ms - began < 1300, `${last.at + last.ms - began} ms for four stones and the way along the bank`);
  const ben = run.view("BEN");
  assert.deepEqual([stoneSeen(run, "BEN", "ADA"), ben.across, ben.on.ADA, ben.lost.ADA], [-1, ["ADA"], undefined, undefined], "it is said that they are across, and nothing of the way");
  assert.equal(run.points("ADA"), 0, "nor do the points");
  assert.ok(!JSON.stringify(ben).includes(`${last.at}`), "or when they got there");
  assert.equal(stoneSeen(run, null, "ADA"), 3, "whoever watches sees everything");
  // With every stone Ben finds, Ada comes along to it.
  for (let far = 0; far < 4; far++) {
    run.play(900, racer("BEN", 0, (on) => on >= far), 25);
    assert.deepEqual([stoneSeen(run, "BEN", "BEN"), stoneSeen(run, "BEN", "ADA")], [far, far]);
  }
  // Now it is said who was first, and everybody goes back for a longer one.
  assert.deepEqual([run.points("ADA"), run.points("BEN")], [70, 60]);
  run.play(2500);
  assert.deepEqual([run.view().times, run.view().path.length / 2, run.at("ADA").z, run.at("BEN").z], [1, 8, 1, 1]);
  assert.deepEqual([stoneSeen(run, "BEN", "ADA"), stoneSeen(run, "ADA", "BEN")], [-1, -1]);
  assert.deepEqual(["ADA", "BEN"].map((a) => run.view(a).got), [{ stones: 4, place: 0, extra: 30 }, { stones: 4, place: 1, extra: 20 }]);
});

test("Hidden Path: a splash of somebody else is only seen by whoever knows which stone was right", () => {
  const run = new Run(hiddenPath, 3, "h").play(1);
  while (run.t < run.view().walks) run.play(25);
  // Cy has found three stones, Ben one, and Ada goes wrong after the second one.
  run.play(1300, all(racer("CY", 0, (on) => on >= 2), racer("BEN", 0, (on) => on >= 0), racer("ADA", 0, () => false, (i) => i === 2)), 25);
  const of = (a: string): number => run.view(a).splashes.filter((s: { a: string }) => s.a === "ADA").length;
  assert.deepEqual([of("ADA"), of("CY"), of("BEN")], [1, 1, 0]);
  assert.ok(["ADA", "CY"].every((a) => stoneSeen(run, a, "ADA") === undefined), "next to the path");
  assert.equal(stoneSeen(run, "BEN", "ADA"), 0, "still with them on their stone");
  // Then she is back on the bank for all of them, and was never seen to go to and fro.
  run.play(1500);
  for (const a of ["BEN", "CY"]) assert.ok(run.view(a).who.find((w) => w.a === "ADA")!.h.length <= 4 * 6, a);
  assert.deepEqual(["ADA", "BEN", "CY"].map((a) => stoneSeen(run, a, "ADA")), [-1, -1, -1]);
});

test("Hidden Path: the others have a while when the first one is across, and nobody waits forever", () => {
  const run = new Run(hiddenPath, 2, "h").play(1);
  while (run.t < run.view().walks) run.play(25);
  const { closes } = run.view("BEN");
  assert.ok(closes - run.t > 15_000);
  run.play(2500, racer("ADA", 0), 25);
  const v = run.view("BEN");
  assert.ok(v.rushes && v.closes < closes && v.closes - run.t > 7000, `${v.closes - run.t}`);
  while (run.view().times === 0) run.play(50);
  assert.ok(run.t >= v.closes && run.t < v.closes + 400, `${run.t - v.closes}`);
  assert.deepEqual([run.points("ADA"), run.points("BEN")], [70, 0]);
  assert.deepEqual([run.view("BEN").got, run.view(null).got], [{ stones: 0, place: -1, extra: 0 }, undefined], "nobody is told that they were across when they were not");
  // Nobody does anything any more, and it still comes to an end.
  run.play(200_000);
  assert.deepEqual(run.game.over!.results.map((r) => [r.address, r.place]), [["ADA", 1], ["BEN", 2]]);
});

test("Hidden Path: when all who are left are across, it goes on at once", () => {
  const run = new Run(hiddenPath, 3, "h").play(1);
  while (run.t < run.view().walks) run.play(25);
  run.play(2500, all(racer("ADA", 0), racer("BEN", 0)), 25);
  assert.equal(run.view().times, 0);
  run.game.leave("CY");
  run.play(300);
  assert.equal(run.view().times, 1);
});

/* ---------------- Paint Rush ---------------- */

test("Paint Rush: a line that comes home fills what is inside, also other people's ground", () => {
  const f = newFloor(9);
  const at = (x: number, z: number): number => z * 9 + x;
  f.ground[at(1, 1)] = 0;
  f.ground[at(3, 3)] = 1;
  const way = [[2, 1], [3, 1], [4, 1], [4, 2], [4, 3], [4, 4], [3, 4], [2, 4], [1, 4], [1, 3], [1, 2]] as const;
  for (const [x, z] of way) assert.equal(tread(f, 0, at(x, z)).closed.length, 0);
  assert.equal(tread(f, 0, at(1, 1)).closed.length, 15);
  assert.equal(f.ground[at(3, 3)], 0);
  tread(f, 0, at(5, 4));
  assert.deepEqual(tread(f, 1, at(5, 4)).cut, [0], "whoever crosses a line wipes it away");
});

test("Paint Rush: loops fill a floor, larger ones faster", () => {
  /** Along the edge of a square and back. */
  const loops = (wide: number) => {
    let steps: Dir[] = [];
    let turns = 0;
    return (run: Run): void => {
      const me = run.at();
      const v = run.view();
      if (me.lands > run.t || run.t < v.opens) return;
      if (!steps.length) {
        const side = turns++ % 2 ? 3 : 1;
        const n = Math.min(wide, side === 1 ? 8 - me.x : me.x);
        const up = Math.min(wide, me.z);
        steps = [...Array(up).fill(0), ...Array(n).fill(side), ...Array(up).fill(2), ...Array(n).fill(side === 1 ? 3 : 1)] as Dir[];
        if (!steps.length) steps = [1, 0];
      }
      run.act({ a: "hop", d: steps.shift() });
    };
  };
  const run = new Run(paintRush, 1, "p").play(120_000, loops(4));
  assert.ok(run.game.over, "the time is up");
  assert.ok(run.points() > 60, `${run.points()}`);
  assert.equal(new Run(paintRush, 1, "p").play(120_000).points(), 0);
});

/** Goes this way, step by step. */
const walks = (run: Run, way: string): void => {
  const dirs = [...way].map((c) => "urdl".indexOf(c));
  while (dirs.length && !run.game.over && run.t < 60_000) run.play(25, (r) => r.at().lands <= r.t && r.t >= r.view().opens && dirs.length > 0 && r.act({ a: "hop", d: dirs.shift() }), 25);
  run.play(600);
};

test("Paint Rush: with an empty pot the line is gone, and it is said why", () => {
  const run = new Run(paintRush, 1, "dry");
  walks(run, "llll" + "uuuuuuu" + "rrrrrrrr" + "ddddddd");
  assert.equal(run.view().cuts.length, 0);
  walks(run, "dl");
  const { cuts, line } = run.view();
  assert.deepEqual(cuts.map((c: { by: number; of: number }) => [c.by, c.of]), [[0, 0]], "nobody else did it");
  assert.ok(!line.includes("0"));
});

test("Paint Rush: a full floor counts, and the next one begins where they land", () => {
  const run = new Run(paintRush, 1, "full");
  walks(run, "llll" + "uuuuuuu" + "rrrr" + "dddddd");
  assert.equal(run.view().n, 0);
  const before = run.points();
  assert.ok(before > 0);
  walks(run, "d" + "rrrr" + "uuuuuuu" + "llll");
  const v = run.view();
  assert.equal(v.n, 1);
  assert.ok(run.points() > before + 100);
  const me = run.at();
  assert.deepEqual([me.x, me.z, me.lands], [4, 7, v.opens]);
  run.act({ a: "hop", d: 0 });
  assert.deepEqual([run.at().x, run.at().z], [4, 7], "not before it is there");
});

test("Paint Rush: with others every tile is a point, from the beginning", () => {
  const run = new Run(paintRush, 3, "count");
  assert.deepEqual(run.game.standing().map((s) => s.points), [9, 9, 9]);
});

/* ---------------- Blend In ---------------- */

const beatOf = (v: View): number => v.crowd.length;

test("Blend In: exactly one walks in another way, and pointing at the others three times ends it", () => {
  const run = new Run(blendIn, 1, "b").play(5000);
  assert.ok(beatOf(run.view()) >= 6);
  assert.equal("me" in run.view(), false);
  const others = run.view().crowd.map((c: any[]) => c[0]) as number[];
  let right = 0;
  for (const w of others) {
    if (run.game.over || run.view().solved) break;
    const before = run.points();
    run.act({ a: "point", w });
    if (run.points() > before) right++;
    run.play(100);
  }
  assert.ok(right === 1 || run.view().wrong === 3);
  // It is shown to them again before it is over.
  run.play(7000);
  if (!right) assert.ok(run.game.over);
});

test("Blend In: with others nobody is told who the others are, and places count", () => {
  const run = new Run(blendIn, 3, "b").play(4000);
  const text = JSON.stringify({ ...run.view("ADA"), who: [], me: 0 });
  for (const a of ["ADA", "BEN", "CY"]) assert.ok(!text.includes(a), "somebody is given away");
  assert.ok(!JSON.stringify({ ...run.view(null), who: [] }).includes("\"me\""));
  const ids = ["ADA", "BEN", "CY"].map((a) => run.view(a).me as number);
  assert.equal(new Set(ids).size, 3);
  // ADA walks to her places.
  run.play(60_000, (r) => {
    const v = r.view("ADA");
    const [, x, z, did] = v.crowd.find((c: any[]) => c[0] === v.me)!;
    let at = { x, z } as Tile;
    for (const c of did as string) if (c >= "0" && c <= "3") at = { x: at.x + WAYS[Number(c)]!.x, z: at.z + WAYS[Number(c)]!.z };
    const taken = new Set(v.crowd.filter((c: any[]) => c[0] !== v.me).map((c: any[]) => keyOf(c[1], c[2])));
    const way = wayTo(at, v.place, (a, b) => crowd.isFree(a, b) && (!taken.has(keyOf(a, b)) || (a === v.place.x && b === v.place.z)));
    r.act({ a: "want", d: way?.length ? way[0] : null }, "ADA");
  });
  assert.ok(run.points("ADA") >= 300, `${run.points("ADA")}`);
  const before = run.points("BEN");
  run.act({ a: "point", w: run.view("CY").me }, "BEN");
  assert.equal(run.points("BEN") - before, 150);
});
import * as crowd from "../src/hall/shared/crowd.js";
