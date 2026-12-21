import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getAdminSystemSnapshot } from "../src/adminSystemMonitor.js";
import { setTimeout as wait } from "node:timers/promises";

test("batched directory and disconnect saves preserve unrelated files and pending full saves", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-saves-"));
  const old = process.env.WORLD_STATE_DIR;
  process.env.WORLD_STATE_DIR = dir;
  t.after(() => {
    if (old === undefined) delete process.env.WORLD_STATE_DIR;
    else process.env.WORLD_STATE_DIR = old;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const w = await import("../src/worldPersistence.js");
  async function waitForSave() {
    const before = getAdminSystemSnapshot().worldSaves.length;
    for (let i = 0; i < 100; i++) {
      await wait(40);
      const samples = getAdminSystemSnapshot().worldSaves;
      if (samples.length > before) {
        assert.ok(samples.at(-1)?.ok);
        return;
      }
    }
    assert.fail("save did not finish");
  }
  const floor = new Map([["hub", new Map([["0,0", 123]])]]);
  const spawns = new Map([["hub", new Map([["player", { x: 1, z: 2 }]])]]);
  w.registerWorldStateRefs(new Map(), floor, new Map(), new Map(), spawns, id => id);
  w.flushPersistWorldStateSync();
  const hub = path.join(dir, "rooms/hub.json");
  const hall = path.join(dir, "rooms/hall.json");
  const spawn = path.join(dir, "spawns/hub.json");
  fs.utimesSync(hub, 1, 1);
  floor.set("hall", new Map([["1,1", 456]]));
  spawns.get("hub")!.get("player")!.x = 3;
  w.schedulePersistWorldState({ roomId: "hall", kind: "room" });
  w.schedulePersistWorldState({ roomId: "hub", kind: "spawns" });
  await waitForSave();
  assert.equal(fs.statSync(hub).mtimeMs, 1000);
  assert.ok(fs.existsSync(hall));
  assert.equal(JSON.parse(fs.readFileSync(spawn, "utf8")).spawns.player.x, 3);
  floor.delete("hall");
  w.schedulePersistWorldState();
  w.schedulePersistWorldState({ roomId: "hub", kind: "spawns" });
  await waitForSave();
  assert.ok(!fs.existsSync(hall));
  assert.notEqual(fs.statSync(hub).mtimeMs, 1000);
});
