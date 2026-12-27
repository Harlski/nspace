import assert from "node:assert/strict";
import { test } from "node:test";
import {
  OVERSPACE_BOUNDS,
  OVERSPACE_LAUNCH_MS,
  OVERSPACE_PORTAL,
  OVERSPACE_ROOM_ID,
  OVERSPACE_SCENERY,
  OVERSPACE_SPAWNS,
  Overspace,
  overspaceExtraFloor,
} from "../src/wilds/overspace.js";
import { ZONES } from "../src/wilds/layout.js";

const key = (t: { x: number; z: number }) => `${t.x},${t.z}`;

function makeOverspace() {
  let now = 1_000_000;
  const launched: { address: string; ms: number }[] = [];
  const left: string[] = [];
  const space = new Overspace({
    now: () => now,
    beginLaunch: (address, ms) => launched.push({ address, ms }),
    leave: (address) => {
      left.push(address);
      space.onLeave(address); // what the room change does
    },
  });
  return {
    space,
    launched,
    left,
    advance: (ms: number) => {
      now += ms;
      space.tick();
    },
  };
}

test("the portal and every arrival spot are on the island, clear of scenery and connected", () => {
  const floor = new Set(overspaceExtraFloor().map(key));
  for (let x = OVERSPACE_BOUNDS.minX; x <= OVERSPACE_BOUNDS.maxX; x++) {
    for (let z = OVERSPACE_BOUNDS.minZ; z <= OVERSPACE_BOUNDS.maxZ; z++) floor.add(`${x},${z}`);
  }
  for (const t of OVERSPACE_SCENERY) assert.ok(floor.delete(key(t)), `scenery at ${key(t)} is on the island`);

  const seen = new Set([key(OVERSPACE_PORTAL)]);
  const queue = [OVERSPACE_PORTAL];
  for (let at = queue.pop(); at; at = queue.pop()) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const t = { x: at.x + dx, z: at.z + dz };
      if (floor.has(key(t)) && !seen.has(key(t))) {
        seen.add(key(t));
        queue.push(t);
      }
    }
  }
  assert.equal(seen.size, floor.size, "no part of the island is cut off");
  for (const s of OVERSPACE_SPAWNS) {
    assert.ok(seen.has(key(s)), `spawn ${key(s)}`);
    // Leaving has to be a walk, not a step taken by accident.
    assert.ok(Math.hypot(s.x - OVERSPACE_PORTAL.x, s.z - OVERSPACE_PORTAL.z) >= 5, `spawn ${key(s)} is away from the portal`);
  }
});

test("the Overspace is not a Wilds zone", () => {
  assert.ok(!ZONES.some((z) => z.roomId === OVERSPACE_ROOM_ID));
  assert.doesNotMatch(OVERSPACE_ROOM_ID, /^dev-wilds(-\d+)?$/, "clients would open the Wilds HUD there");
});

test("only a knockout lets a player in", () => {
  const { space } = makeOverspace();
  assert.equal(space.mayEnter("A"), false);
  space.admit("A");
  assert.equal(space.mayEnter("A"), true);
  space.onLeave("A");
  assert.equal(space.mayEnter("A"), false, "gone is gone");
});

test("nothing happens until the player asks, from under the portal", () => {
  const w = makeOverspace();
  w.space.admit("A");
  w.advance(60 * 60 * 1000);
  assert.deepEqual(w.left, [], "they may stay as long as they like");
  assert.equal(w.space.launch("A", { x: OVERSPACE_PORTAL.x + 1, z: OVERSPACE_PORTAL.z }), false);
  assert.equal(w.space.launch("B", OVERSPACE_PORTAL), false, "someone who is not here");
  assert.deepEqual(w.launched, []);
});

test("the portal holds the player for the whole launch, then lets go once", () => {
  const w = makeOverspace();
  w.space.admit("A");
  assert.equal(w.space.launch("A", OVERSPACE_PORTAL), true);
  assert.deepEqual(w.launched, [{ address: "A", ms: OVERSPACE_LAUNCH_MS }]);
  assert.equal(w.space.isLaunching("A"), true);
  assert.equal(w.space.launch("A", OVERSPACE_PORTAL), false, "asking again does not restart it");
  w.advance(OVERSPACE_LAUNCH_MS - 1);
  assert.deepEqual(w.left, []);
  w.advance(1);
  assert.deepEqual(w.left, ["A"]);
  w.advance(OVERSPACE_LAUNCH_MS);
  assert.deepEqual(w.left, ["A"]);
  assert.equal(w.space.isLaunching("A"), false);
});

test("a lost connection calls the launch off and keeps the place for a while", () => {
  const w = makeOverspace();
  w.space.admit("A");
  w.space.launch("A", OVERSPACE_PORTAL);
  w.space.onDisconnect("A");
  w.advance(OVERSPACE_LAUNCH_MS + 1);
  assert.deepEqual(w.left, [], "nobody there to send on");
  assert.equal(w.space.mayEnter("A"), true);
  w.space.onConnect("A");
  assert.equal(w.space.isLaunching("A"), false);
  assert.equal(w.space.launch("A", OVERSPACE_PORTAL), true, "they can leave again");

  w.space.admit("B");
  w.space.onDisconnect("B");
  w.advance(11 * 60 * 1000);
  assert.equal(w.space.mayEnter("B"), false);
});
