import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { WebSocket } from "ws";
import type { EventRecord } from "../src/eventLog.js";
import { deviceFromUserAgent, noteBlockedClick, routeForLog } from "../src/replayCapture.js";
import { CHAMBER_ROOM_ID, HUB_ROOM_ID } from "../src/roomLayouts.js";
import { addClient } from "../src/rooms.js";

const at = (x: number, z: number, layer: 0 | 1 = 0) => ({ x, z, layer });

test("a route keeps its start, corners, level changes and end", () => {
  assert.deepEqual(routeForLog({ x: 0, z: 0 }, [at(1, 0), at(2, 0), at(3, 0)]), [0, 0, 0, 3, 0, 0]);
  assert.deepEqual(routeForLog({ x: 0, z: 0 }, [at(1, 0), at(1, 1), at(1, 2)]), [0, 0, 0, 1, 0, 0, 1, 2, 0]);
  assert.deepEqual(routeForLog({ x: 0, z: 0 }, [at(1, 0), at(2, 0, 1), at(3, 0, 1)]), [0, 0, 0, 1, 0, 0, 2, 0, 1, 3, 0, 1]);
  // Starting between two tiles, mid-walk.
  assert.deepEqual(routeForLog({ x: 0.3333, z: 0 }, [at(1, 0), at(2, 0)]), [0.33, 0, 0, 2, 0, 0]);
  assert.deepEqual(routeForLog({ x: 0, z: 0 }, []), []);
});

test("frantic clicks on one dead end become one line with a count", () => {
  const state = { key: "", at: 0, skipped: 0 };
  const logged = [1000, 1100, 1200, 1300, 1600, 1700, 3000].map((t) => noteBlockedClick(state, "a", t));
  assert.deepEqual(
    logged.map((r) => (r.log ? r.skipped : null)),
    [0, null, null, null, 3, null, 1]
  );
});

test("many different dead ends cannot flood the log", () => {
  const state = { key: "", at: 0, skipped: 0 };
  let lines = 0;
  for (let i = 0; i < 1000; i++) if (noteBlockedClick(state, `tile ${i}`, 10_000 + i).log) lines++;
  assert.ok(lines <= 9, `${lines} lines in one second`);
});

test("device type from the browser's name", () => {
  const cases: [string | undefined, string | undefined][] = [
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1", "phone"],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0 Mobile Safari/537.36", "phone"],
    ["Mozilla/5.0 (Linux; Android 13; SM-X700) Chrome/120.0 Safari/537.36", "tablet"],
    ["Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) Safari/604.1", "tablet"],
    ["Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36", "desktop"],
    [undefined, undefined],
  ];
  for (const [ua, want] of cases) assert.equal(deviceFromUserAgent(ua), want, ua);
});

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: { type: string; [k: string]: unknown }[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.emit("close");
  }
}

test("a visit leaves what a replay needs in the Event Log", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "replay-capture-"));
  const before = process.env.EVENT_LOG_DIR;
  process.env.EVENT_LOG_DIR = dir;
  t.after(() => {
    if (before === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = before;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const me = "NQ07 TESTREPLAYCAPTURE00000000000001";
  const sock = new FakeSocket();
  const send = async (msg: object): Promise<void> => {
    sock.emit("message", JSON.stringify(msg));
    await new Promise((r) => setTimeout(r, 160));
  };
  addClient(CHAMBER_ROOM_ID, sock as unknown as WebSocket, me, undefined, { device: "phone" });
  const self = sock.sent.find((m) => m.type === "welcome")!.self as { x: number; z: number };

  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) await send({ type: "moveTo", x: self.x + dx!, z: self.z + dz! });
  await send({ type: "movementWatchClickIntent", x: 3, z: 4, layer: 0, reason: "no_path" });
  await send({ type: "movementWatchClickIntent", x: 5, z: 6, layer: 0, reason: "mine_empty" });
  // Only for Movement Watch: mining itself is logged where it happens.
  await send({ type: "movementWatchClickIntent", x: 7, z: 8, layer: 0, reason: "mine" });
  await send({ type: "movementWatchClickIntent", x: 1e9, z: 8, layer: 0, reason: "no_path" });
  await send({ type: "joinRoom", roomId: HUB_ROOM_ID });
  sock.close();

  const log = fs
    .readdirSync(dir)
    .flatMap((f) => fs.readFileSync(path.join(dir, f), "utf8").trim().split("\n"))
    .map((l) => JSON.parse(l) as EventRecord)
    .filter((r) => r.address === me);
  const of = (kind: string): EventRecord[] => log.filter((r) => r.kind === kind);

  assert.deepEqual(of("session_start")[0]!.payload, { x: self.x, z: self.z, device: "phone" });
  const walk = of("move_to")[0]!.payload!;
  const route = walk.route as number[];
  assert.deepEqual(route.slice(-3, -1), [walk.toX, walk.toZ]);
  const dead = of("walk_blocked").filter((r) => r.payload!.x === 3);
  assert.deepEqual(dead.map((r) => [r.payload!.z, r.payload!.stopped]), [[4, undefined]]);
  assert.deepEqual(of("mine_empty").map((r) => [r.payload!.x, r.payload!.z]), [[5, 6]]);
  assert.equal(log.some((r) => r.payload?.x === 7 || Number(r.payload?.x) > 5000), false);
  const [arrive] = of("player_arrive");
  assert.deepEqual([arrive!.roomId, arrive!.payload!.fromRoomId], [HUB_ROOM_ID, CHAMBER_ROOM_ID]);
  assert.equal(log[log.length - 1]!.kind, "session_end");
});

test("a refused block says why, and frantic clicking is told once", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "refused-build-"));
  const before = process.env.EVENT_LOG_DIR;
  process.env.EVENT_LOG_DIR = dir;
  t.after(() => {
    if (before === undefined) delete process.env.EVENT_LOG_DIR;
    else process.env.EVENT_LOG_DIR = before;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const join = (address: string, flags: { streamObserver?: boolean } = {}) => {
    const sock = new FakeSocket();
    addClient(HUB_ROOM_ID, sock as unknown as WebSocket, address, { x: 0, z: 0 }, flags);
    const { x, z } = sock.sent.find((m) => m.type === "welcome")!.self as { x: number; z: number };
    return { sock, x: Math.round(x), z: Math.round(z) };
  };
  const me = "NQ07 TESTREFUSEDBUILD00000000000001";
  // Everyone comes back to the same tile. A stream viewer is not visible, so is not given away.
  const unseen = join("NQ07 TESTREFUSEDBUILD00000000000003", { streamObserver: true });
  const other = join("NQ07 TESTREFUSEDBUILD00000000000002");
  const { sock, x, z } = join(me);
  assert.deepEqual([unseen.x, unseen.z, other.x, other.z], [x, z, x, z]);
  const place = async (px: number, pz: number, waitMs = 250): Promise<void> => {
    sock.emit("message", JSON.stringify({ type: "placeBlock", x: px, z: pz }));
    await new Promise((r) => setTimeout(r, waitMs));
  };
  const codes = () => sock.sent.filter((m) => m.type === "error").map((m) => m.code);

  await place(x, z);
  unseen.sock.close();
  await place(x, z);
  other.sock.close();
  await place(x, z);
  assert.deepEqual(codes(), ["place_blocked", "place_player", "place_own_tile"]);
  await place(x + 40, z);
  assert.deepEqual(codes().slice(3), ["place_too_far"]);
  // Five at once are fine.
  for (let i = 0; i < 8; i++) await place(x + 4, z + (i < 3 ? 0 : 1), 10);
  assert.deepEqual(codes().slice(4), ["place_too_fast"]);
  sock.close();

  const why = fs
    .readdirSync(dir)
    .flatMap((f) => fs.readFileSync(path.join(dir, f), "utf8").trim().split("\n"))
    .map((l) => JSON.parse(l) as EventRecord)
    .filter((r) => r.address === me && r.kind === "refused")
    .map((r) => r.payload!.why);
  assert.deepEqual(why, codes());
});

// The rooms module keeps timers running.
test.after(() => setTimeout(() => process.exit(), 100));
