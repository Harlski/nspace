/** Experiences in a real room: walking, a shut gate, a platform over missing floor, and gates that keep people out. */
import "./openConnected.js";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import type { WebSocket } from "ws";
import type { CoursesMessage } from "../src/connected/courses.js";
import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { addClient, startRoomTick } from "../src/rooms.js";

const OWNER = "NQ07 TESTCOURSEOWNER0000000000000001";
const ADA = "NQ07 TESTCOURSEPLAYER000000000000001";
const ROOMS_JSON = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "rooms.json");
const before = fs.existsSync(ROOMS_JSON) ? fs.readFileSync(ROOMS_JSON) : null;
test.after(() => {
  if (before) fs.writeFileSync(ROOMS_JSON, before);
  // The rooms module keeps timers running.
  setTimeout(() => process.exit(), 100);
});

type Wire = { type: string; [k: string]: unknown };
class Player extends EventEmitter {
  readyState = 1;
  sent: Wire[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Wire);
  }
  close(): void {
    this.emit("close");
  }
  constructor(readonly address: string, roomId: string, at?: { x: number; z: number }) {
    super();
    addClient(roomId, this as unknown as WebSocket, address, at);
  }
  async say(msg: object, ms = 0): Promise<void> {
    this.emit("message", JSON.stringify(msg));
    await wait(ms);
  }
  last(type: string): Wire | undefined {
    return this.sent.findLast((m) => m.type === type);
  }
  course<K extends CoursesMessage["kind"]>(kind: K) {
    return this.sent.findLast((m) => m.type === "courses" && m.kind === kind) as Extract<CoursesMessage, { kind: K }> | undefined;
  }
  /** Where the server last said they are. */
  at(): { x: number; z: number } {
    for (const m of [...this.sent].reverse()) {
      const list = m.type === "welcome" ? [m.self] : m.type === "state" || m.type === "stateDelta" ? m.players : m.type === "moveAbort" ? [m] : [];
      const p = (list as Array<{ address: string; x: number; z: number }>).find((q) => q.address === this.address);
      if (p) return { x: Math.round(p.x), z: Math.round(p.z) };
    }
    throw new Error("nowhere");
  }
}
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

test("an experience in a real room", async () => {
  startRoomTick();
  const owner = new Player(OWNER, CHAMBER_ROOM_ID);
  await owner.say({ type: "createRoom", widthTiles: 9, heightTiles: 9, displayName: "Course room", isPublic: false }, 20);
  const roomId = String(owner.last("welcome")!.roomId);
  assert.notEqual(roomId, CHAMBER_ROOM_ID);
  try {
    assert.deepEqual([owner.course("room")!.canEdit, owner.course("room")!.course], [true, null]);
    // No floor along x = 2: the far side is out of reach on foot.
    for (let z = -4; z <= 4; z++) await owner.say({ type: "removeExtraFloor", x: 2, z }, 220);
    const parts = [
      { id: "s", kind: "spawn", x: -3, z: 0, team: 0 },
      { id: "sw", kind: "switch", x: -2, z: 2, flip: false },
      { id: "g", kind: "gate", x: -1, z: 0, needs: { by: ["sw"], any: false, open: false, score: 0 } },
      { id: "w", kind: "wall", x: -1, z: -4, dx: 0, dz: 8 },
      { id: "p", kind: "platform", x: 1, z: 0, dx: 2, dz: 0, speed: 2, wait: 1 },
      { id: "f", kind: "finish", x: 4, z: 0, needs: { by: [], any: false, open: false, score: 0 } },
    ];
    await owner.say({ type: "courses", op: "save", rev: 0, course: { name: "Over the gap", parts } });
    await owner.say({ type: "courses", op: "publish", rev: 1 });
    assert.deepEqual(owner.course("draft")!.problems, []);

    const ada = new Player(ADA, roomId, { x: 0, z: 3 });
    assert.equal(ada.course("room")!.course!.name, "Over the gap");
    await ada.say({ type: "courses", op: "join" });
    await ada.say({ type: "courses", op: "begin" }, 20);
    assert.deepEqual(ada.at(), { x: -3, z: 0 });
    // Counting down: walking has to wait.
    await ada.say({ type: "moveTo", x: 0, z: 3, layer: 0 }, 400);
    assert.deepEqual(ada.at(), { x: -3, z: 0 });
    await wait(2800);
    assert.equal(ada.course("run")!.run!.phase, "go");
    // The wall is only there for her, and the way through it is shut.
    await ada.say({ type: "moveTo", x: 1, z: 2, layer: 0 }, 900);
    assert.deepEqual([ada.at(), ada.course("note")!.note], [{ x: -2, z: 0 }, "gate"]);
    await owner.say({ type: "moveTo", x: -1, z: 2, layer: 0 }, 1500);
    assert.deepEqual(owner.at(), { x: -1, z: 2 });
    await ada.say({ type: "moveTo", x: -2, z: 2, layer: 0 }, 600);
    assert.deepEqual(ada.course("run")!.run!.on, ["sw"]);
    await ada.say({ type: "moveTo", x: 1, z: 0, layer: 0 });
    for (let i = 0; i < 60 && !ada.course("run")!.run!.riding; i++) await wait(100);
    assert.equal(ada.course("run")!.run!.riding, true);
    // Stepping off over the gap is not possible.
    await ada.say({ type: "moveTo", x: 1, z: 0, layer: 0 });
    await ada.say({ type: "moveTo", stop: true }, 1300);
    assert.deepEqual(ada.at(), { x: 3, z: 0 });
    await ada.say({ type: "moveTo", x: 4, z: 0, layer: 0 }, 600);
    const run = ada.course("run")!.run!;
    assert.deepEqual([run.phase, run.results![0]!.place], ["over", 1]);
    assert.equal(owner.course("room")!.best.length, 1);
    // The far side has no way back on foot, so leaving takes them to where they were before.
    await ada.say({ type: "courses", op: "leave" }, 20);
    assert.equal(ada.course("run")!.run, null);
    assert.deepEqual(ada.at(), { x: 0, z: 3 });

    // With a locked gate as the way across, the platform would be a way around it.
    await owner.say({ type: "moveTo", x: 1, z: 3, layer: 0 }, 1200);
    await owner.say({ type: "placeExtraFloor", x: 2, z: -3, colorRgb: 0xffffff }, 220);
    await owner.say({ type: "placePendingGate", x: 2, z: -3, exitDir: 0 }, 150);
    const gate = (owner.last("obstaclesDelta") as { add?: Array<{ x: number; z: number }> } | undefined)?.add?.[0];
    assert.deepEqual([gate?.x, gate?.z], [2, -3]);
    await ada.say({ type: "courses", op: "join" });
    await ada.say({ type: "courses", op: "begin" }, 3200);
    await ada.say({ type: "moveTo", x: -2, z: 2, layer: 0 }, 900);
    await ada.say({ type: "moveTo", x: 1, z: 0, layer: 0 }, 4500);
    assert.deepEqual(ada.at(), { x: 1, z: 0 });
    assert.equal(ada.course("run")!.run!.riding, false);
    ada.close();
  } finally {
    await owner.say({ type: "deleteRoom", roomId }, 20);
    owner.close();
  }
});

test("a die that rolled onto a start or a finish does not keep anybody from playing", async () => {
  const owner = new Player(OWNER, CHAMBER_ROOM_ID);
  await owner.say({ type: "createRoom", widthTiles: 9, heightTiles: 9, displayName: "Dice room", isPublic: false }, 20);
  const roomId = String(owner.last("welcome")!.roomId);
  try {
    const parts = [
      { id: "s", kind: "spawn", x: -2, z: -2, team: 0 },
      { id: "f", kind: "finish", x: 2, z: 2, needs: { by: [], any: false, open: false, score: 0 } },
    ];
    await owner.say({ type: "courses", op: "save", rev: 0, course: { name: "Mind the dice", parts } });
    await owner.say({ type: "courses", op: "publish", rev: 1 }, 220);
    for (const p of parts) {
      await owner.say({ type: "placeDie", x: p.x, z: p.z }, 220);
      const added = (owner.last("obstaclesDelta") as { add: Array<{ x: number; z: number; die?: object }> }).add[0]!;
      assert.deepEqual([added.x, added.z, !!added.die], [p.x, p.z, true]);
    }
    await owner.say({ type: "courses", op: "join" });
    await owner.say({ type: "courses", op: "begin" }, 20);
    assert.equal(owner.course("run")!.run!.phase, "ready");
    assert.deepEqual(owner.at(), { x: -2, z: -2 });
  } finally {
    await owner.say({ type: "deleteRoom", roomId }, 20);
    owner.close();
  }
});
