import assert from "node:assert/strict";
import test from "node:test";
import { findMapWalk } from "../src/mapWalk.js";

const at = (x: number, z: number) => ({ x, z });

test("a free tile is used as is", () => {
  const got = findMapWalk(5, 5, () => true, at);
  assert.deepEqual(got, { x: 5, z: 5, route: { x: 5, z: 5 } });
});

test("a wall sends the player to the closest tile next to it", () => {
  const got = findMapWalk(0, 0, (x) => x >= 3, at);
  assert.deepEqual([got?.x, got?.z], [3, 0]);
});

test("a closed building sends the player outside it", () => {
  // Floor inside (|x|,|z| < 5), walls at 5, open ground beyond.
  const ring = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z));
  const got = findMapWalk(
    0,
    0,
    (x, z) => ring(x, z) !== 5,
    (x, z) => (ring(x, z) > 5 ? true : null)
  );
  assert.ok(got && ring(got.x, got.z) > 5 && ring(got.x, got.z) <= 9);
});

test("gives up when nothing is near, and when the search takes too long", () => {
  assert.equal(findMapWalk(0, 0, () => false, at), null);
  let t = 0;
  let tries = 0;
  const got = findMapWalk(0, 0, () => true, () => (tries++, null), () => (t += 30));
  assert.equal(got, null);
  assert.equal(tries, 2);
});
