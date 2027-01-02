/** The Experience Hall in real rooms: going there and back, a floor that falls, and a lost connection. */
import "./openConnected.js";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { WebSocket } from "ws";
import { patchAdminRuntimeSettings } from "../src/adminRuntimeSettingsStore.js";
import { ADMIN_ADDRESSES } from "../src/config.js";
import { SIDE, colorCall, type ColorCallView } from "../src/hall/colorCall.js";
import { HALL_GAMES, hallGameSwitch } from "../src/hall/catalog.js";
import { EXPERIENCE_HALL_ROOM_ID, HALL_DOORWAYS, HALL_EXIT, hallWith } from "../src/hall/rooms.js";
import type { HallMessage, HallRun } from "../src/hall/wire.js";
import { getRecordedSegment } from "../../analytics-service/src/replay/recording.js";
import { withNews, type Kept, type State } from "../src/hall/shared/news.js";
import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { addClient, connectedFeaturesChanged, liveRoomIds, resolveResumeLogin, roomRecorder, startRoomTick } from "../src/rooms.js";

test.after(() => void setTimeout(() => process.exit(), 100));

type Wire = { type: string; [k: string]: unknown };
type Kind = HallMessage["kind"];
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

class Player extends EventEmitter {
  readyState = 1;
  sent: Wire[] = [];
  constructor(readonly address: string, roomId: string, at?: { x: number; z: number }) {
    super();
    addClient(roomId, this as unknown as WebSocket, address, at);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Wire);
  }
  close(): void {
    this.emit("close");
  }
  async say(msg: object, ms = 0): Promise<void> {
    this.emit("message", JSON.stringify(msg));
    await wait(ms);
  }
  last(type: string): Wire | undefined {
    return this.sent.findLast((m) => m.type === type);
  }
  hall<K extends Kind>(kind: K) {
    return this.sent.findLast((m) => m.type === "hall" && m.kind === kind) as Extract<HallMessage, { kind: K }> | undefined;
  }
  get room(): string {
    return String(this.last("welcome")!.roomId);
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
  /** Walks to a tile, however long that takes on this computer. */
  async walk(to: { x: number; z: number }): Promise<void> {
    await this.say({ type: "moveTo", ...to, layer: 0 });
    await this.until(() => this.at().x === to.x && this.at().z === to.z);
  }
  /** The floor as this player has heard of it. */
  floor(): Set<string> {
    const from = this.sent.findLastIndex((m) => m.type === "welcome");
    const out = new Set<string>();
    for (const t of this.sent[from]!.extraFloorTiles as Array<{ x: number; z: number }>) out.add(`${t.x},${t.z}`);
    for (const m of this.sent.slice(from)) {
      if (m.type !== "extraFloorDelta") continue;
      for (const t of m.add as Array<{ x: number; z: number }>) out.add(`${t.x},${t.z}`);
      for (const k of m.remove as string[]) out.delete(k);
    }
    return out;
  }
  async until(what: () => boolean, ms = 12_000): Promise<void> {
    for (const end = Date.now() + ms; !what(); await wait(20)) assert.ok(Date.now() < end, "took too long");
  }
}
const player = (n: number, roomId = CHAMBER_ROOM_ID, at?: { x: number; z: number }): Player => new Player(`NQ07 TESTHALL00000000000000000000000${n}`, roomId, at);
const PLAY = { type: "hall", op: "play", game: "color-call" };

test("alone: into a room of its own, off the floor, and back to the same tile", async () => {
  startRoomTick();
  const ada = player(1);
  const before = { x: -3, z: 2 };
  await ada.walk(before);
  await ada.say({ ...PLAY, mode: "alone" }, 60);
  const { room } = ada;
  assert.match(room, /^xp-/);
  assert.equal(ada.floor().size, SIDE * SIDE);
  assert.deepEqual([ada.last("welcome")!.allowPlaceBlocks, ada.last("welcome")!.roomBackgroundNeutral], [false, "#0e1322"]);
  assert.equal((ada.last("welcome")!.dayNight as { look?: string }).look, "dusk", "a sky that leaves the eye on the floor");
  // Nobody walks before everybody is there.
  await ada.say({ type: "moveTo", x: 2, z: 0, layer: 0 }, 300);
  assert.deepEqual(ada.at(), { x: 0, z: 0 });
  await ada.say({ type: "hall", op: "ready" }, 100);
  await ada.walk({ x: 2, z: 0 });

  // Nobody else gets into the room, whatever they know about it.
  const eve = player(2);
  await eve.say({ type: "joinRoom", roomId: room }, 40);
  assert.equal(eve.room, CHAMBER_ROOM_ID);
  await eve.say({ type: "joinPlayer", address: ada.address }, 40);
  assert.equal(eve.room, CHAMBER_ROOM_ID);
  eve.close();

  // Stand where it does not hold, until the floor is gone. The colors are only there at first.
  const view = () => ada.hall("run")!.run!.view as unknown as ColorCallView;
  await ada.until(() => ada.hall("run")!.run!.phase === "go" && view().step === "look");
  const { cells } = view();
  await ada.until(() => view().step === "move");
  const { call } = view();
  const here = ada.at();
  const holds = (at: number): boolean => cells[at] === String(call);
  // One that does not hold, right next to one that does.
  const wrong = [...cells].map((_, at) => at).filter((at) => !holds(at) && ((at % SIDE < SIDE - 1 && holds(at + 1)) || holds(at + SIDE)))
    .map((at) => ({ x: (at % SIDE) - 4, z: Math.floor(at / SIDE) - 4 }))
    .sort((a, b) => Math.abs(a.x - here.x) + Math.abs(a.z - here.z) - Math.abs(b.x - here.x) - Math.abs(b.z - here.z))[0]!;
  await ada.walk(wrong);
  await ada.until(() => view().step === "drop");
  assert.ok(ada.floor().size < SIDE * SIDE);
  // Stuck to the tile while it falls, and not moved to the one that holds.
  await wait(200);
  assert.deepEqual(ada.at(), wrong);
  await ada.say({ type: "moveTo", x: 0, z: 0, layer: 0 }, 300);
  assert.deepEqual(ada.at(), wrong);
  // It cost them a life, and they are on a floor that is whole again.
  await ada.until(() => view().step === "look");
  assert.deepEqual([view().lives!.left[ada.address], ada.floor().size], [2, SIDE * SIDE]);
  const { x, z } = ada.at();
  assert.ok(ada.floor().has(`${x},${z}`));
  await ada.say({ type: "hall", op: "leave" }, 120);
  assert.deepEqual([ada.room, ada.at(), ada.hall("run")!.run], [CHAMBER_ROOM_ID, before, null]);
  assert.ok(!liveRoomIds().includes(room));
  ada.close();
});

test("what is played in the hall is kept for session replay, although rooms are not recorded", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hall-recorded-"));
  process.env.EVENT_LOG_DIR = dir;
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  patchAdminRuntimeSettings({ roomRecordingEnabled: false, [hallGameSwitch("crossfire")]: "on" });
  const fay = player(8);
  assert.equal(roomRecorder.isRecording(CHAMBER_ROOM_ID), false);
  await fay.say({ ...PLAY, game: "crossfire", mode: "alone" }, 60);
  const { room } = fay;
  assert.match(room, /^xp-/);
  assert.ok(roomRecorder.isRecording(room));
  await fay.say({ type: "hall", op: "ready" });
  await fay.until(() => fay.hall("run")!.run!.phase === "go");
  await fay.say({ type: "hall", op: "act", a: "hop", d: 0, n: 1 }, 400);
  const during = Date.now();
  const mine = fay.hall("run")!.run!;
  await fay.say({ type: "hall", op: "leave" }, 60);
  fay.close();
  assert.equal(roomRecorder.isRecording(room), false);
  await roomRecorder.closeAll();
  assert.deepEqual(fs.readdirSync(path.join(dir, "recordings")).flatMap((d) => fs.readdirSync(path.join(dir, "recordings", d)).map((f) => f.split("~")[0])), [room], "and only that");
  const seg = (await getRecordedSegment(room, during))!;
  let is: State<HallRun> | null = null;
  const phases = new Set<string>();
  for (const [at, m] of seg.shown as unknown as Array<[number, Kept<HallRun>]>) {
    if (at > during || !/^hall(Run|News)$/.test(m.type)) continue;
    if (m.type === "hallRun") is = m;
    else if (m.type === "hallNews") is = withNews(is, m.news) as State<HallRun>;
    phases.add(is!.run.phase);
  }
  assert.deepEqual([...phases], ["gather", "ready", "go"], "from the first moment");
  assert.deepEqual([is!.run.id, (is!.run.view as unknown as { who: unknown }).who], [mine.id, (mine.view as unknown as { who: unknown }).who]);
  assert.ok(JSON.stringify(is!.run.view).includes(fay.address));
});

test("a lost connection leads back into the run, and later to where they were", async () => {
  const bob = player(3);
  await bob.say({ ...PLAY, mode: "alone" }, 60);
  const { room } = bob;
  const at = bob.at();
  bob.close();
  assert.deepEqual(resolveResumeLogin(bob.address), { roomId: room, spawn: at });
  const again = player(3, room);
  assert.deepEqual([again.room, again.hall("run")!.run!.phase, again.floor().size], [room, "gather", SIDE * SIDE]);
  await again.say({ type: "hall", op: "leave" }, 80);
  assert.equal(again.room, CHAMBER_ROOM_ID);
  again.close();
  // Not theirs any more, or never was.
  const late = player(3, room);
  assert.notEqual(late.room, room);
  late.close();
});

test("back to where they stood: as a guest in a private home, and on top of a block", async () => {
  const ada = player(5);
  await ada.say({ type: "homes", a: "create", layout: "garden", palette: "sea", name: "Test nest" }, 40);
  const home = ada.room;
  await ada.say({ type: "homes", a: "door", door: "everyone" }, 20);
  let bob = player(6);
  await bob.say({ type: "homes", a: "knock", address: ada.address }, 20);
  await ada.say({ type: "homes", a: "answer", address: bob.address, open: true }, 20);
  await bob.say({ type: "homes", a: "enter", address: ada.address }, 40);
  assert.equal(bob.room, home);
  const guests = () => (ada.sent.findLast((m) => m.type === "homes" && m.op === "state") as unknown as { me: { home: { guests: unknown[] } } }).me.home.guests.length;
  assert.equal(guests(), 1);
  await bob.say({ ...PLAY, mode: "alone" }, 60);
  assert.match(bob.room, /^xp-/);
  assert.equal(guests(), 0);
  // Also when the connection is lost on the way.
  bob.close();
  bob = player(6, bob.room);
  await bob.say({ type: "hall", op: "leave" }, 60);
  assert.equal(bob.room, home);
  // Going somewhere else is leaving, as ever.
  await bob.say({ ...PLAY, mode: "alone" }, 60);
  await bob.say({ type: "joinRoom", roomId: CHAMBER_ROOM_ID }, 60);
  await bob.say({ type: "joinRoom", roomId: home }, 60);
  assert.equal(bob.room, CHAMBER_ROOM_ID);
  bob.close();

  await ada.say({ type: "createRoom", widthTiles: 9, heightTiles: 9, displayName: "Tower", isPublic: false }, 60);
  const tower = ada.room;
  await ada.say({ type: "placeBlock", x: 2, z: 2, colorRgb: 0x3366ff }, 60);
  const cat = player(7, tower, { x: 2, z: 2 });
  const height = () => (cat.last("welcome")!.self as { y: number }).y;
  const before = height();
  assert.ok(before > 0.5);
  await cat.say({ ...PLAY, mode: "alone" }, 60);
  assert.equal(height(), 0);
  await cat.say({ type: "hall", op: "leave" }, 60);
  assert.deepEqual([cat.room, cat.at(), height()], [tower, { x: 2, z: 2 }, before]);
  cat.close();
  ada.close();
});

test("a game that breaks sends its players back, and the world goes on", async (t) => {
  const said = t.mock.method(console, "error", () => {});
  const create = colorCall.create;
  const made = t.mock.method(colorCall, "create", (setup: Parameters<typeof create>[0]) => Object.defineProperty(create(setup), "tick", { value: () => { throw new Error("broken"); } }));
  const [ada, bob] = [player(5, CHAMBER_ROOM_ID, { x: 3, z: 3 }), player(6, CHAMBER_ROOM_ID, { x: 3, z: 4 })];
  await ada.say({ ...PLAY, mode: "alone" }, 60);
  await ada.say({ type: "hall", op: "ready" });
  await ada.until(() => ada.hall("note")?.note === "failed");
  assert.deepEqual([ada.room, ada.at(), said.mock.callCount()], [CHAMBER_ROOM_ID, { x: 3, z: 3 }, 1]);
  await wait(100);
  assert.deepEqual(liveRoomIds().filter((id) => id.startsWith("xp-")), []);
  await bob.walk({ x: 3, z: 5 });
  made.mock.restore();
  ada.close();
  bob.close();
});

test("nothing in the hall stands in the way, and only a doorway that is open has lamps", () => {
  const open = hallWith(new Set(HALL_GAMES.map((g) => g.id)));
  const taken = new Set(open.blocks.map((b) => `${b.x},${b.z}`));
  for (const t of [open.spawn, HALL_EXIT, ...HALL_DOORWAYS.flatMap((d) => [d.at, d.front, ...[2, 3].map((k) => ({ x: d.at.x + k * (d.front.x - d.at.x), z: d.at.z + k * (d.front.z - d.at.z) }))])]) {
    assert.ok(!taken.has(`${t.x},${t.z}`), `${t.x},${t.z}`);
  }
  const { minX, minZ, maxX, maxZ } = open.bounds;
  for (const { game, at, front } of HALL_DOORWAYS) {
    // In a wall, with a lamp on both sides of it.
    const along = front.x === at.x ? [at.x, minX, maxX] : [at.z, minZ, maxZ];
    assert.ok((at.x === minX || at.z === minZ) && along[0]! > along[1]! && along[0]! < along[2]!, `the hall has to be larger for ${game}`);
  }
  const lamps = (l: typeof open): number => l.blocks.filter((b) => b.y === 2).length;
  assert.deepEqual([lamps(open), lamps(hallWith(new Set()))], [2 * HALL_DOORWAYS.length, 0]);
});

test("the hall is a room to walk into, nobody builds there, and closing it empties it", async () => {
  const cat = player(4);
  await cat.say({ type: "joinRoom", roomId: EXPERIENCE_HALL_ROOM_ID }, 80);
  assert.equal(cat.room, EXPERIENCE_HALL_ROOM_ID);
  assert.equal((cat.last("welcome")!.dayNight as { look?: string }).look, "violet");
  const { doorways, games } = cat.hall("games")!;
  assert.deepEqual([doorways.length, games[0]!.id], [games.length, "color-call"]);
  await cat.say({ type: "placeBlock", x: 2, z: 4, colorRgb: 0xffffff }, 60);
  assert.ok(!(cat.last("obstaclesDelta") as { add?: unknown[] } | undefined)?.add?.length);
  await cat.walk(doorways[0]!.at);
  assert.ok((cat.last("welcome")!.doors as Array<{ x: number; z: number }>).some((d) => d.x === HALL_EXIT.x && d.z === HALL_EXIT.z));

  // Its games for admins only: others have nothing to play here, and for the admin the doorways are wall.
  const admin = new Player([...ADMIN_ADDRESSES][0]!, EXPERIENCE_HALL_ROOM_ID);
  const switchTo = async (mode: "admin" | "on"): Promise<void> => {
    patchAdminRuntimeSettings(Object.fromEntries(HALL_GAMES.map((g) => [hallGameSwitch(g.id), mode])));
    connectedFeaturesChanged();
    await wait(40);
  };
  const isWall = (): boolean => (admin.last("obstacles")!.tiles as Array<{ x: number; z: number }>).some((o) => o.x === doorways[0]!.at.x && o.z === doorways[0]!.at.z);
  await switchTo("admin");
  assert.deepEqual([cat.room, cat.last("connectedFeatures")!.hall], [CHAMBER_ROOM_ID, false]);
  assert.deepEqual([admin.room, isWall(), admin.hall("games")!.games.length, admin.hall("games")!.doorways], [EXPERIENCE_HALL_ROOM_ID, true, HALL_GAMES.length, []]);
  await switchTo("on");
  assert.deepEqual([isWall(), admin.hall("games")!.doorways], [false, HALL_DOORWAYS.map(({ game, at, front }) => ({ game, at, front }))]);
  admin.close();
  await cat.say({ type: "joinRoom", roomId: EXPERIENCE_HALL_ROOM_ID }, 80);
  assert.equal(cat.room, EXPERIENCE_HALL_ROOM_ID);

  patchAdminRuntimeSettings({ hallMode: "admin" });
  connectedFeaturesChanged();
  await wait(40);
  assert.deepEqual([cat.room, cat.last("connectedFeatures")!.hall], [CHAMBER_ROOM_ID, false]);
  await cat.say({ type: "joinRoom", roomId: EXPERIENCE_HALL_ROOM_ID }, 60);
  await cat.say({ ...PLAY, mode: "alone" }, 60);
  assert.equal(cat.room, CHAMBER_ROOM_ID);
  patchAdminRuntimeSettings({ hallMode: "on" });
  cat.close();
});
