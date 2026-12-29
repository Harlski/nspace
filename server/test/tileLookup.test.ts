/**
 * Looking up the blocks of one tile, and the blocks that change by themselves, must give what
 * searching the whole room gives, whatever was edited before.
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { mock } from "node:test";

import { ChunkIndexedMap } from "../src/chunkIndexedMap.js";
import { stackEntriesAt, teleporterInColumn, tileHasPlacedBlocks, type TerrainProps } from "../src/grid.js";
import { timedBlockKeys } from "../src/timedBlocks.js";

let seed = 5;
const int = (n: number): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 2 ** 32) * n);
};

const BLOCKS: Array<Partial<TerrainProps>> = [
  {},
  { claimable: true, active: true },
  { claimable: true, active: false },
  { gateOpen: { untilMs: 1 } as TerrainProps["gateOpen"] },
  { teleporter: { pending: true } },
];
const randomBlock = (): TerrainProps => ({ colorRgb: int(9), ...BLOCKS[int(BLOCKS.length)] }) as TerrainProps;
const randomKey = (): string => {
  const y = int(4); // 3 stands for the old form of a ground key
  return `${int(7) - 3},${int(7) - 3}${y === 3 ? "" : `,${y}`}`;
};

/** The whole room searched for one tile, as slow as it is plain. */
function searchTile(placed: ReadonlyMap<string, TerrainProps>, x: number, z: number) {
  return [...placed]
    .map(([key, props]) => ({ at: key.split(",").map(Number), key, props }))
    .filter(({ at }) => at[0] === x && at[1] === z)
    .map(({ at, key, props }) => ({ y: at[2] ?? 0, key, props }))
    .sort((a, b) => a.y - b.y);
}

test("a tile's blocks are the same as in a search of the whole room", () => {
  let placed = new ChunkIndexedMap<TerrainProps>();
  for (let i = 0; i < 4000; i++) {
    const what = int(100);
    const keys = [...placed.keys()];
    if (what < 55 || keys.length === 0) {
      placed.set(randomKey(), randomBlock());
    } else if (what < 85) {
      placed.delete(keys[int(keys.length)]!);
    } else if (what < 97) {
      const from = keys[int(keys.length)]!;
      const props = placed.get(from)!;
      placed.delete(from);
      placed.set(randomKey(), props);
    } else if (what < 99) {
      placed = new ChunkIndexedMap(placed); // loaded again
    } else {
      placed.clear();
    }

    const [x, z] = [int(7) - 3, int(7) - 3];
    const found = searchTile(placed, x, z);
    assert.deepEqual(stackEntriesAt(placed, x, z), found, `edit ${i}: ${x},${z}`);
    const leveled = found.filter((b) => b.key.split(",").length === 3);
    assert.equal(tileHasPlacedBlocks(placed, x, z), leveled.length > 0);
    assert.equal(teleporterInColumn(placed, x, z), leveled.some((b) => b.props.teleporter));

    const timed = [...placed].filter(([, p]) => p.gateOpen || (p.claimable && p.active === false));
    assert.deepEqual(timedBlockKeys(placed), timed.map(([k]) => k), `edit ${i}`);
  }
});

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: Array<{ type: string; [k: string]: any }> = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.emit("close");
  }
}

test("mined blocks and open gates of a loaded room change on time and in order", async (t) => {
  const start = Date.now();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "timed-blocks-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const mined = { claimable: true, active: false };
  const block = (tile: string, props: object) => ({ tile, props: { passable: false, colorRgb: 1, ...props } });
  fs.mkdirSync(path.join(dir, "rooms"));
  fs.writeFileSync(
    path.join(dir, "rooms", "chamber.json"),
    JSON.stringify({
      version: 1,
      roomId: "chamber",
      obstacles: [
        block("5,5,0", { ...mined, claimReactivateAtMs: start + 1000 }),
        block("-5,5", { ...mined, lastClaimedAt: start - 59_000 }), // a minute by default
        block("4,-5,0", { ...mined, lastClaimedAt: start - 1000, cooldownMs: 2000 }),
        block("-4,-5,0", { ...mined, claimReactivateAtMs: start - 1 }),
        block("0,5,0", mined), // no time known: stays mined
        block("2,5,0", { ...mined, claimReactivateAtMs: start + 3000 }),
        block("3,5,0", { ...mined, claimReactivateAtMs: start + 3000 }),
      ],
      extraFloor: [],
      baseFloorColors: [],
      removedBaseFloor: [],
    })
  );
  process.env.WORLD_STATE_DIR = dir;
  mock.timers.enable({ apis: ["Date", "setInterval", "setTimeout"], now: start });
  const { addClient, getRoomLayoutSnapshot, startRoomTick } = await import("../src/rooms.js");
  const { ADMIN_ADDRESSES } = await import("../src/config.js");
  startRoomTick();
  const isMined = (x: number, z: number): boolean =>
    getRoomLayoutSnapshot("chamber")!.obstacles.find((o) => o.x === x && o.z === z)!.active === false;
  assert.equal(isMined(-4, -5), false, "time was up while the server was down");

  const admin = new FakeSocket();
  addClient("chamber", admin as never, [...ADMIN_ADDRESSES][0]!, { x: 0, z: 0 });
  /** Moves on by one tick: the blocks that came back or closed in it, in order. */
  const changedIn = (ms: number): string[] => {
    admin.sent.length = 0;
    mock.timers.tick(ms);
    return admin.sent
      .filter((m) => m.type === "obstaclesDelta")
      .flatMap((m) => m.add.map((o: { x: number; z: number }) => `${o.x},${o.z}`));
  };
  const send = async (msg: object): Promise<void> => {
    admin.emit("message", JSON.stringify(msg));
    await new Promise((r) => setImmediate(r));
  };

  assert.deepEqual(changedIn(950), []);
  assert.deepEqual(changedIn(50), ["5,5", "-5,5", "4,-5"]);

  // Edited while they wait: one is moved, one goes away.
  await send({ type: "moveObstacle", fromX: 2, fromZ: 5, fromY: 0, toX: 2, toZ: 3, toY: 0 });
  assert.equal(isMined(2, 3), true);
  assert.deepEqual(changedIn(1000), []);
  await send({ type: "removeObstacle", x: 3, z: 5, y: 0 });
  assert.deepEqual(changedIn(950), []);
  assert.deepEqual(changedIn(50), ["2,3"]);
  assert.deepEqual(changedIn(60_000), []);
  assert.equal(isMined(0, 5), true);

  await send({ type: "placePendingGate", x: 1, z: 0, exitDir: 0, faceDir: 0, colorRgb: 2 });
  await send({ type: "openGate", x: 1, z: 0, y: 0 });
  const until = getRoomLayoutSnapshot("chamber")!.obstacles.find((o) => o.gateOpen)!.gateOpen!.untilMs;
  assert.deepEqual(changedIn(until - Date.now() - 50), []);
  assert.deepEqual(changedIn(50), ["1,0"]);
});

// The world's own timers would keep this file running. The result is already out by then.
test.after(() => {
  mock.timers.reset();
  setTimeout(() => process.exit(), 100);
});
