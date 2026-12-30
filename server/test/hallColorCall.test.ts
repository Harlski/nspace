/** Color Call: every floor can be survived, and who falls, goes on and wins. */
import assert from "node:assert/strict";
import test from "node:test";
import { BACK_MS, CHOSEN_MS, CLOSING_ALONE_MS, CLOSING_MS, COLORS, DROP_MS, GRACE_MS, LAST_ROUND, SHOW_MS, SIDE, cellsAt, colorCall, halfAt, makeRound } from "../src/hall/colorCall.js";
import type { Paint } from "../src/hall/game.js";
import type { Tile } from "../src/hall/rooms.js";

const HALF = (SIDE - 1) / 2;
const tileOf = (i: number): Tile => ({ x: (i % SIDE) - HALF, z: Math.floor(i / SIDE) - HALF });
const steps = (a: Tile, b: Tile): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

test("from every tile there is time to walk to one that holds", () => {
  const kinds = new Set<string>();
  for (let s = 0; s < 60; s++) {
    for (let n = 1; n <= LAST_ROUND; n++) {
      const r = makeRound(`seed${s}`, n, s % 2 === 0);
      kinds.add(r.kind);
      const safe = r.holds.flatMap((h, i) => (h ? [tileOf(i)] : []));
      assert.ok(safe.length > 0);
      const after = r.shrinks ? r.half - 1 : r.half;
      for (const t of safe) assert.ok(Math.max(Math.abs(t.x), Math.abs(t.z)) <= after, "a tile that breaks off never holds");
      const floor = Array.from({ length: SIDE * SIDE }, (_, i) => tileOf(i)).filter((t) => Math.max(Math.abs(t.x), Math.abs(t.z)) <= r.half);
      const worst = Math.max(...floor.map((f) => Math.min(...safe.map((t) => steps(f, t)))));
      const time = r.moveMs - r.cracksAt - worst * 200;
      assert.ok(time >= 240, `round ${n} (${r.kind}) leaves ${time} ms besides ${worst} steps`);
      // Half a second more than it takes to react, as long as it is not meant to end.
      if (n <= 20) assert.ok(time >= 850, `round ${n} (${r.kind}) leaves ${time} ms to react`);
      if (r.kind === "call") {
        r.holds.forEach((h, i) => assert.equal(h, r.colors[i] === r.call));
      }
    }
  }
  assert.deepEqual([...kinds].sort(), ["call", "cracks", "memory"]);
});

test("the same seed always gives the same floors, another one gives others", () => {
  const all = (seed: string): string => JSON.stringify(Array.from({ length: 20 }, (_, i) => makeRound(seed, i + 1, false)));
  assert.equal(all("2026-12-29"), all("2026-12-29"));
  assert.notEqual(all("2026-12-29"), all("2026-12-30"));
});

test("what must not be known yet is not told", () => {
  for (let s = 0; s < 40; s++) {
    for (let n = 1; n <= 14; n++) {
      const r = makeRound(`x${s}`, n, true);
      const shown = (step: "look" | "move", ms: number): string => cellsAt(r, step, ms).replace(/[.x]/g, "");
      // Whatever the floor shows at first is hidden while people choose.
      assert.match(shown("move", 0), /^n+$/);
      if (r.kind !== "cracks") assert.match(shown("move", r.moveMs), /^n+$/);
      assert.equal(r.lookMs > 0, r.kind === "call" || r.kind === "memory");
      if (r.kind === "call") assert.match(shown("look", 0), /^\d+$/);
      if (r.kind === "memory") assert.match(shown("look", 0), /s/);
    }
  }
});

test("every color lies in at most two patches, and none stands out before it is called", () => {
  for (let s = 0; s < 40; s++) {
    for (let n = 1; n <= 16; n++) {
      const r = makeRound(`p${s}`, n, true);
      if (r.kind !== "call") continue;
      const sizes = new Map<number, number>();
      const left = new Set(r.colors.flatMap((c, i) => (c < 0 ? [] : [i])));
      const places = new Map<number, number>();
      for (const start of left) {
        const color = r.colors[start]!;
        places.set(color, (places.get(color) ?? 0) + 1);
        const patch = [start];
        for (const i of patch) {
          left.delete(i);
          sizes.set(color, (sizes.get(color) ?? 0) + 1);
          for (const o of left) {
            if (r.colors[o] === color && steps(tileOf(o), tileOf(i)) === 1) {
              left.delete(o);
              patch.push(o);
            }
          }
        }
      }
      assert.ok(Math.max(...places.values()) <= 2, `round ${n}: ${[...places.values()]}`);
      const all = [...sizes.values()];
      assert.ok(Math.max(...all) <= Math.min(...all) * 3.5, `round ${n}: ${all}`);
    }
  }
});

test("the color is only told once the floor is hidden, and shown again before it falls", () => {
  const p = play(["a"], false);
  const r = makeRound("s", 1, false);
  const seen: string[] = [];
  for (let i = 0; i < 400 && p.game.view("a", p.now()).round === 1; i++) {
    const v = p.game.view("a", p.now());
    const line = `${v.step} ${v.call === r.call ? "told" : v.call} ${/\d/.test(v.cells) ? "colors" : "plain"} ${v.fell.length}`;
    if (seen.at(-1) !== line) seen.push(line);
    p.run(50);
    // Off the right tile, so there is somebody who falls.
    if (v.step === "look") p.stand("a", false);
  }
  assert.deepEqual(seen, ["look -1 colors 0", "move told plain 0", "show told colors 0", "drop told colors 1"]);
});

/** A room where people jump to where they want to be. */
function play(players: string[], together: boolean, seed = "s") {
  const at = new Map<string, Tile>();
  const floor = new Map<string, number>();
  const { floor: laid } = colorCall.layout(true);
  for (const t of laid) if (!t.stand) floor.set(`${t.x},${t.z}`, t.rgb);
  const game = colorCall.create({
    seed, together, players,
    host: {
      paint: (tiles: readonly Paint[]) => {
        for (const t of tiles) {
          if (t.rgb === null) floor.delete(`${t.x},${t.z}`);
          else floor.set(`${t.x},${t.z}`, t.rgb);
        }
      },
      put: (a, t) => void at.set(a, t),
      tile: (a) => at.get(a) ?? null,
      seat: (near) => laid.filter((t) => t.stand).reduce((a, b) => (steps(b, near) < steps(a, near) ? b : a)),
    },
  });
  for (const a of players) at.set(a, game.spot(a));
  let now = 1000;
  const run = (ms: number): void => {
    for (const end = now + ms; now < end; now += 50) game.tick(now);
  };
  const until = (step: string): void => {
    while (!game.over && game.view(players[0]!, now).step !== step) run(50);
  };
  const walk = (a: string, t: Tile): void => {
    at.set(a, t);
    game.walked(a, [t], now);
  };
  /** To a tile that holds in this round, or to one that does not. */
  const stand = (a: string, holds: boolean): void => {
    const n = game.view(a, now).round;
    const r = makeRound(seed, n, together);
    const here = at.get(a)!;
    const on = r.holds.findIndex((h, i) => h === holds && steps(tileOf(i), here) > 0 && Math.max(Math.abs(tileOf(i).x), Math.abs(tileOf(i).z)) <= r.half);
    walk(a, tileOf(on));
  };
  /** To the end of a round, with the floor back. */
  const round = (who: Record<string, boolean>): void => {
    for (const [a, holds] of Object.entries(who)) stand(a, holds);
    const { round: n } = game.view(players[0]!, now);
    until("drop");
    if (!game.over) run(DROP_MS);
    if (!game.over) run(BACK_MS);
    if (!game.over) assert.equal(game.view(players[0]!, now).round, n + 1);
  };
  game.go(now);
  return { game, at, floor, run, until, walk, stand, round, now: () => now };
}

test("once everybody has gone somewhere and stands still, the walk ends soon, and a step calls that off", () => {
  const p = play(["a", "b"], true);
  p.until("move");
  const left = (): number => p.game.view("a", p.now()).leftMs;
  p.stand("a", true);
  p.run(CHOSEN_MS + 100);
  assert.ok(left() > 3000, "b may still be thinking");
  p.stand("b", true);
  p.run(CHOSEN_MS + 100);
  assert.ok(left() <= CLOSING_MS, `${left()}`);
  // Somebody changes their mind.
  p.stand("b", false);
  p.run(100);
  assert.ok(left() > 2000, `${left()}`);
  p.run(CHOSEN_MS + CLOSING_MS + GRACE_MS);
  assert.notEqual(p.game.view("a", p.now()).step, "move");
});

test("whoever has not gone anywhere may still be thinking, and has all of the time", () => {
  const p = play(["a"], false);
  p.until("move");
  const { moveMs } = makeRound("s", 1, false);
  p.run(moveMs - 1000);
  assert.ok(p.game.view("a", p.now()).leftMs > 900, "still thinking");
  p.stand("a", true);
  p.run(100);
  assert.ok(p.game.view("a", p.now()).leftMs <= 1000, "a step never makes it longer");
});

test("alone it goes on until they fall, and being quick counts", () => {
  const p = play(["a"], false);
  p.round({ a: true });
  assert.equal(p.game.standing()[0]!.points, 150);
  p.until("move");
  p.run(1800);
  p.stand("a", false);
  p.round({ a: true });
  const points = p.game.standing()[0]!.points;
  assert.ok(points > 250 && points < 300, `${points}`);
  assert.equal(p.game.over, null);
  p.round({ a: false });
  const { results, ...rest } = p.game.over!;
  // For the picture at the end: how far they got, and the tile they went down with.
  const [{ tile, ...a }] = results as [(typeof results)[0]];
  assert.deepEqual(a, { address: "a", place: 1, points, left: false, steps: 2 });
  assert.ok(COLORS.includes(tile!), `${tile}`);
  assert.deepEqual([rest.dropped, rest.trail.length], [false, 2]);
  // On the stand, off the floor.
  assert.ok(p.at.get("a")!.z < -HALF);
});

test("nobody can walk while the floor falls, and a step in the last moment counts", () => {
  const p = play(["a", "b"], true);
  const r = makeRound("s", 1, true);
  p.until("move");
  // Whoever keeps walking has all of the time.
  for (let left = r.moveMs + GRACE_MS - 100; left > 0; left -= 400) {
    p.stand("a", false);
    p.run(Math.min(400, left));
  }
  // Changing one's mind is always fine until then.
  p.stand("a", false);
  assert.equal(p.game.holds("a"), false);
  p.stand("a", true);
  p.stand("b", true);
  p.run(150);
  assert.deepEqual([p.game.view("a", p.now()).step, p.game.holds("a")], ["show", true]);
  p.run(SHOW_MS);
  assert.equal(p.game.view("a", p.now()).step, "drop");
  assert.deepEqual([p.game.holds("a"), p.game.view("a", p.now()).fell], [true, []]);
  // Only what holds is still there.
  assert.equal(p.floor.size, r.holds.filter(Boolean).length);
});

test("the last one standing wins, and who falls together shares a place", () => {
  const p = play(["a", "b", "c", "d"], true);
  p.round({ a: true, b: false, c: false, d: true });
  assert.deepEqual(p.game.standing().map((s) => s.out), [false, true, true, false]);
  p.round({ a: true, d: false });
  assert.deepEqual(p.game.over!.results.map((r) => [r.address, r.place]), [["a", 1], ["d", 2], ["b", 3], ["c", 3]]);
  // One step for every round somebody got past, in the color of that round.
  assert.deepEqual(p.game.over!.results.map((r) => r.steps), [2, 1, 0, 0]);
  assert.deepEqual(p.game.over!.trail, [1, 2].map((n) => COLORS[makeRound("s", n, true).call]));
});

test("when everybody falls nobody is out, but not forever", () => {
  const p = play(["a", "b"], true);
  p.round({ a: false, b: false });
  assert.deepEqual(p.game.standing().map((s) => s.out), [false, false]);
  assert.ok(Math.abs(p.at.get("a")!.x) <= HALF && Math.abs(p.at.get("a")!.z) <= HALF);
  p.round({ a: false, b: false });
  p.round({ a: false, b: false });
  assert.deepEqual(p.game.over!.results.map((r) => r.place), [1, 1]);
});

test("of those who fall together, the one with the most points is in front", () => {
  const p = play(["a", "b", "c"], true);
  p.until("move");
  p.stand("b", true);
  p.run(1500);
  p.round({ a: true, c: false });
  const points = Object.fromEntries(p.game.standing().map((s) => [s.address, s.points]));
  assert.ok(points["b"]! > points["a"]!, JSON.stringify(points));
  for (let i = 0; i < 2; i++) {
    for (const a of ["a", "b"]) p.stand(a, false);
    p.until("drop");
    assert.equal(p.game.view("a", p.now()).again, true, "it is said while they fall");
    p.run(DROP_MS + BACK_MS);
  }
  for (const a of ["a", "b"]) p.stand(a, false);
  p.until("drop");
  assert.equal(p.game.view("a", p.now()).again, false);
  p.run(DROP_MS);
  assert.deepEqual(p.game.over!.results.map((r) => [r.address, r.place]), [["b", 1], ["a", 2], ["c", 3]]);
});

test("a step from one tile that holds to another costs no points", () => {
  const p = play(["a"], false);
  p.until("move");
  const r = makeRound("s", 1, false);
  const on = r.holds.flatMap((h, i) => (h ? [i] : []));
  const pair = on.map((i) => [i, on.find((o) => steps(tileOf(i), tileOf(o)) === 1)]).find(([, o]) => o !== undefined) as [number, number];
  p.walk("a", tileOf(pair[0]));
  p.run(1000);
  p.walk("a", tileOf(pair[1]));
  p.until("drop");
  assert.equal(p.game.standing()[0]!.gained, 150);
  // Off it and back again does.
  const q = play(["a"], false);
  q.until("move");
  q.walk("a", tileOf(pair[0]));
  q.stand("a", false);
  q.run(1000);
  q.walk("a", tileOf(pair[1]));
  q.until("drop");
  assert.ok(q.game.standing()[0]!.gained < 150);
});

test("nobody wins because the others left", () => {
  const p = play(["a", "b"], true);
  p.round({ a: true, b: true });
  p.game.leave("b");
  assert.deepEqual(p.game.over, { dropped: true, results: [], trail: [] });
  // Nor because the floor fell away under somebody who had lost the connection.
  const o = play(["a", "b"], true);
  o.stand("b", false);
  o.at.delete("b");
  o.round({ a: true });
  assert.deepEqual(o.game.over, { dropped: true, results: [], trail: [] });
  // But whoever beat somebody has won.
  const q = play(["a", "b", "c"], true);
  q.round({ a: true, b: true, c: false });
  q.game.leave("b");
  assert.deepEqual(q.game.over!.results.map((r) => [r.address, r.place, r.left]), [["a", 1, false], ["b", 2, true], ["c", 3, false]]);
});

test("the floor gets smaller", () => {
  assert.deepEqual([halfAt(1), halfAt(7), halfAt(13)], [4, 3, 2]);
  const p = play(["a", "b"], true);
  for (let n = 1; n <= 6; n++) p.round({ a: true, b: true });
  assert.equal(p.floor.size, 49);
});
