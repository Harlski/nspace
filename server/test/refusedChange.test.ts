/** A change the server refuses leaves the block as it is, also one that an old save names by its tile only. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, mock } from "node:test";
import type { WebSocket } from "ws";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-old-save-"));
process.env.WORLD_STATE_DIR = dir;
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const block = { passable: false, half: false, quarter: false, ramp: false, rampDir: 0, colorRgb: 0x112233 };
fs.writeFileSync(
  path.join(dir, "world-state.json"),
  JSON.stringify({
    version: 1,
    rooms: {
      hub: {
        obstacles: [
          { tile: "6,6", props: { ...block, locked: true } },
          { tile: "7,6,0", props: { ...block, locked: true } },
          { tile: "8,6", props: { ...block, locked: false } },
        ],
        extraFloor: [],
      },
    },
  })
);

const { ADMIN_ADDRESSES } = await import("../src/config.js");
const { HUB_ROOM_ID } = await import("../src/roomLayouts.js");
const { addClient, getRoomLayoutSnapshot } = await import("../src/rooms.js");

type Msg = { type: string; [k: string]: any };
class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: Msg[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Msg);
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
}

mock.timers.enable({ apis: ["Date"], now: Date.now() });

const join = (address: string, x: number): FakeSocket => {
  const s = new FakeSocket();
  addClient(HUB_ROOM_ID, s as unknown as WebSocket, address, { x, z: 9 });
  return s;
};
const player = join("NQ07 TESTREFUSEDCHANGE0000000000001", 6);
const admin = join([...ADMIN_ADDRESSES][0]!, 8);
const recolor = async (s: FakeSocket, x: number, colorRgb: number): Promise<void> => {
  mock.timers.tick(1500);
  s.emit("message", JSON.stringify({ type: "setObstacleProps", x, z: 6, y: 0, ...block, colorRgb }));
  for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
};
const blockAt = (x: number): Msg | undefined =>
  (getRoomLayoutSnapshot(HUB_ROOM_ID)!.obstacles as unknown as Msg[]).find((o) => o.x === x && o.z === 6);

test("a locked block stays when a player's change is refused", async () => {
  for (const x of [6, 7]) {
    const before = blockAt(x);
    assert.equal(before?.locked, true);
    await recolor(player, x, 0xff0000);
    assert.equal(player.sent.findLast((m) => m.type === "error")?.code, "object_locked");
    assert.deepEqual(blockAt(x), before);
  }
});

test("whoever may change it still can", async () => {
  await recolor(player, 8, 0x00ff00);
  assert.equal(blockAt(8)?.colorRgb, 0x00ff00);
  await recolor(admin, 6, 0x0000ff);
  assert.equal(blockAt(6)?.colorRgb, 0x0000ff);
});
