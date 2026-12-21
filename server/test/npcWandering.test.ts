import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { patchBuiltinRoomSettings, resetBuiltinRoomNamesCacheForTests } from "../src/builtinRoomNames.js";
import { floorWalkableTerrain, type TerrainProps } from "../src/grid.js";
import { loadRoomRegistry } from "../src/roomRegistry.js";
import {
  advanceWanderer, allowsWanderers, canStep, NPC_REST_MS, pickNpcSpawn, planWander,
} from "../src/npcWandering.js";

test("only public social built-ins and public official rooms get wanderers", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "npc-visibility-"));
  const previous = process.env.BUILTIN_ROOM_NAMES_FILE;
  process.env.BUILTIN_ROOM_NAMES_FILE = path.join(root, "settings.json");
  resetBuiltinRoomNamesCacheForTests();
  t.after(() => {
    if (previous === undefined) delete process.env.BUILTIN_ROOM_NAMES_FILE;
    else process.env.BUILTIN_ROOM_NAMES_FILE = previous;
    resetBuiltinRoomNamesCacheForTests();
    fs.rmSync(root, { recursive: true, force: true });
  });
  for (const id of ["hub", "lobby", "chamber", "canvas", "directory"]) assert.ok(allowsWanderers(id), id);
  assert.ok(patchBuiltinRoomSettings("hub", { isPublic: false }).ok);
  assert.ok(!allowsWanderers("hub") && !allowsWanderers("lobby"));
  assert.ok(patchBuiltinRoomSettings("hub", { isPublic: true }).ok);
  assert.ok(allowsWanderers("hub"));

  // Supply a registry in memory without writing the developer's rooms.json.
  const bounds = { minX: -3, maxX: 3, minZ: -3, maxZ: 3 };
  const rooms = [
    { id: "official", isPublic: true, isOfficial: true },
    { id: "private", isPublic: false, isOfficial: true },
    { id: "deleted", isPublic: true, isOfficial: true, deletedAt: 1 },
    { id: "listed", isPublic: true, ownerAddress: "player" },
    { id: "owned", isPublic: false, ownerAddress: "player" },
    { id: "legacy", isPublic: true },
  ].map(r => ({ ...r, bounds }));
  const exists = t.mock.method(fs, "existsSync", () => true);
  const read = t.mock.method(fs, "readFileSync", () => JSON.stringify({ version: 8, rooms }));
  try {
    loadRoomRegistry(new Set());
  } finally {
    exists.mock.restore();
    read.mock.restore();
  }
  assert.ok(allowsWanderers("official"));
  for (const id of ["private", "deleted", "listed", "owned", "legacy", "unknown", "pixel",
    "tutorial", "tutorial-staging", "wilds", "cosmetic-gallery", "invite-lobby-abc"]) {
    assert.equal(allowsWanderers(id), false, id);
  }
});

test("bounded walks use local lookups and respect both obstacle key formats and floor rules", () => {
  const placed = new Map<string, TerrainProps>([
    ["1,0,0", { passable: false } as TerrainProps],
    ["0,1", { passable: false } as TerrainProps],
    ["-1,0,0", { passable: false, ramp: true } as TerrainProps],
  ]);
  const removed = new Set(["0,-1"]);
  const noWalk = new Set(["-1,1"]);
  const extra = new Set<string>();
  let checks = 0;
  const open = (x: number, z: number) => {
    checks++;
    return floorWalkableTerrain(x, z, placed, extra, "hub", removed, noWalk);
  };
  const start = { x: 0, z: 0 };
  assert.equal(canStep(start, { x: 1, z: 1 }, open), false);
  checks = 0;
  const route = planWander(start, open, () => 0.9);
  assert.deepEqual(route[0], { x: -1, z: 0 });
  assert.equal(route.length, 5);
  assert.equal(new Set(route.map(p => p.x + "," + p.z)).size, 5);
  assert.ok(checks <= 5 * 8 * 3);
  assert.deepEqual(planWander(start, () => false, Math.random), []);
});

test("spawn attempts stay bounded even when the entire room is blocked", () => {
  let probes = 0;
  const bounds = { minX: -250, maxX: 249, minZ: -250, maxZ: 249 };
  assert.equal(pickNpcSpawn(bounds, () => { probes++; return false; }, Math.random), null);
  assert.ok(probes > 0 && probes <= 48);
});

test("a build can interrupt a diagonal mid-step and the NPC rests on its previous tile", () => {
  const player = { x: 0, z: 0, vx: 0, vz: 0 };
  const bot = { player, origin: { x: 0, z: 0 }, path: [{ x: 1, z: 1 }], idleUntil: 0, nextChatTime: 0 };
  assert.ok(advanceWanderer(bot, 0, 0.05, 3, () => true));
  assert.ok(player.x > 0 && player.z > 0);
  assert.ok(advanceWanderer(bot, 50, 0.05, 3, (x, z) => x !== 1 || z !== 0));
  assert.deepEqual(player, { x: 0, z: 0, vx: 0, vz: 0 });
  assert.equal(bot.idleUntil, 50 + NPC_REST_MS);
  assert.equal(bot.path.length, 0);
});
