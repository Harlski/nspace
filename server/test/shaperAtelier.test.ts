import assert from "node:assert/strict";
import test from "node:test";
import {
  ATELIER_BOUNDS,
  ATELIER_SPAWN,
  atelierBlockedTiles,
  atelierFloorColors,
  buildAtelierShowcases,
  buildAtelierWire,
} from "../src/shaperAtelier.js";
import { SHAPER_CATALOG } from "../src/shaperCatalog.js";

const inBounds = (x: number, z: number) =>
  x >= ATELIER_BOUNDS.minX &&
  x <= ATELIER_BOUNDS.maxX &&
  z >= ATELIER_BOUNDS.minZ &&
  z <= ATELIER_BOUNDS.maxZ;

test("every Shaper Look has a mannequin or usable demo in the Atelier", () => {
  const shown = new Set(buildAtelierShowcases().map((s) => s.presetId));
  for (const row of SHAPER_CATALOG) {
    assert.ok(shown.has(row.presetId), `${row.presetId} missing from the Atelier`);
  }
});

test("showcases, try-on spots and interactions sit inside the room", () => {
  for (const s of buildAtelierShowcases()) {
    assert.ok(inBounds(s.x, s.z), `${s.id} at ${s.x},${s.z}`);
    if (s.trailPaceTiles) assert.ok(inBounds(s.x, s.z + s.trailPaceTiles), `${s.id} lane end`);
    assert.ok(inBounds(s.tryOnX ?? s.x, s.tryOnZ ?? s.z), `${s.id} try-on spot`);
  }
  for (const it of buildAtelierWire().interacts) assert.ok(inBounds(it.x, it.z), it.id);
});

test("furniture blocks walking but never the spawn, the aisle or an interaction spot", () => {
  const blocked = new Set(atelierBlockedTiles().map((t) => `${t.x},${t.z}`));
  const key = (x: number, z: number) => `${Math.round(x)},${Math.round(z)}`;
  assert.ok(!blocked.has(key(ATELIER_SPAWN.x, ATELIER_SPAWN.z)), "spawn");
  for (const it of buildAtelierWire().interacts) {
    assert.ok(!blocked.has(key(it.x, it.z)), `${it.id} spot`);
  }
  for (const s of buildAtelierShowcases()) {
    assert.ok(!blocked.has(key(s.tryOnX ?? s.x, s.tryOnZ ?? s.z)), `${s.id} try-on`);
  }
  for (const t of atelierBlockedTiles()) assert.ok(inBounds(t.x, t.z));
});

test("floor tint covers the whole room exactly once", () => {
  const tiles = atelierFloorColors();
  const w = ATELIER_BOUNDS.maxX - ATELIER_BOUNDS.minX + 1;
  const d = ATELIER_BOUNDS.maxZ - ATELIER_BOUNDS.minZ + 1;
  assert.equal(new Set(tiles.map((t) => `${t.x},${t.z}`)).size, w * d);
  assert.equal(tiles.length, w * d);
});

test("every place to stand is a whole tile, one action per tile, never under a mannequin", () => {
  const spots = [
    ...buildAtelierShowcases().map((s) => ({ id: s.id, x: s.tryOnX ?? s.x, z: s.tryOnZ ?? s.z })),
    ...buildAtelierWire().interacts.map((it) => ({ id: it.id, x: it.x, z: it.z })),
  ];
  const seen = new Map<string, string>();
  for (const sp of spots) {
    assert.ok(Number.isInteger(sp.x) && Number.isInteger(sp.z), `${sp.id} at ${sp.x},${sp.z}`);
    const k = `${sp.x},${sp.z}`;
    assert.ok(!seen.has(k), `${sp.id} shares ${k} with ${seen.get(k)}`);
    seen.set(k, sp.id);
  }
  for (const s of buildAtelierShowcases()) {
    assert.ok(Number.isInteger(s.x) && Number.isInteger(s.z), `${s.id} mannequin off-grid`);
    assert.ok(!seen.has(`${s.x},${s.z}`) || s.kind === "floor", `${s.id} stands on a try-on tile`);
  }
});
