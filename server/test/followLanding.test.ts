import assert from "node:assert/strict";
import { test } from "node:test";
import { pickFollowLanding } from "../src/followLanding.js";

/** `#` wall, `.` floor, `b` floor with something on it, `E` entrance, `P` the player. */
function land(rows: string[]) {
  const at = (x: number, z: number): string => rows[z]?.[x] ?? "#";
  const find = (c: string) => {
    const z = rows.findIndex((r) => r.includes(c));
    return { x: rows[z]!.indexOf(c), z };
  };
  return pickFollowLanding({
    target: find("P"),
    entrance: find("E"),
    canWalk: (x, z) => at(x, z) !== "#",
    isClear: (x, z) => at(x, z) !== "b",
  });
}

test("arrives on the tile beside the player", () => {
  const t = land(["E.......", "........", ".....P.."])!;
  assert.equal(Math.abs(t.x - 5) + Math.abs(t.z - 2), 1);
});

test("skips tiles with something on them", () => {
  assert.deepEqual(land(["E...bP#", "#####b.", "####..."]), { x: 3, z: 0 });
});

test("a player in a closed room is met outside it", () => {
  const t = land(["E........", "..#####..", "..#...#..", "..#.P.#..", "..#...#..", "..#####..", "........."])!;
  assert.ok(t.x < 2 || t.x > 6 || t.z < 1 || t.z > 5, JSON.stringify(t));
});

test("something built on the arrival tile does not matter", () => {
  const t = pickFollowLanding({
    target: { x: 5, z: 0 },
    entrance: { x: 0, z: 0 },
    canWalk: (x, z) => !(x === 0 && z === 0) && Math.abs(x) < 8 && Math.abs(z) < 3,
    isClear: () => true,
  });
  assert.equal(t && Math.abs(t.x - 5) + Math.abs(t.z), 1);
});

test("a player nobody can walk to: use the usual arrival tile", () => {
  assert.equal(land(["E.############", "############P."]), null);
});

test("a huge open room is not searched to the end", () => {
  let looked = 0;
  const t = pickFollowLanding({
    target: { x: 0, z: 0 },
    entrance: { x: 5000, z: 5000 },
    canWalk: () => (looked++, true),
    isClear: () => true,
  });
  assert.ok(t);
  assert.ok(looked < 25_000, String(looked));
});
