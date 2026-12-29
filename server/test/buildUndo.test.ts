/** Undo while building: what comes back, what stays, and what it does to achievements. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { beforeEach, mock } from "node:test";
import type { WebSocket } from "ws";

import {
  countAchievementSeenWithPrefix,
  getAchievementCounterValue,
  getAchievementDailyState,
  totalPointsForWallet,
} from "../src/achievementStore.js";
import { patchAdminRuntimeSettings } from "../src/adminRuntimeSettingsStore.js";
import { buildUndoMode, forgetAllUndoSteps, UNDO_KEEP_MS, UNDO_STEPS, undoStepsKept } from "../src/buildUndo.js";
import { ADMIN_ADDRESSES } from "../src/config.js";
import { HUB_ROOM_ID } from "../src/roomLayouts.js";
import { createDynamicRoom, createOfficialDynamicRoom, updateDynamicRoomMetadata } from "../src/roomRegistry.js";
import { addClient, getRoomLayoutSnapshot, setRoomLand } from "../src/rooms.js";
import {
  parseRoomDeluxeProgress,
  parseRoomFurnisherProgress,
  ROOM_DELUXE_LIFETIME_DAY,
  roomDeluxeStateKey,
  roomFurnisherStateKey,
} from "../src/worldcraftAchievementEvaluator.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-undo-"));
process.env.ADMIN_RUNTIME_SETTINGS_FILE = path.join(dir, "settings.json");
process.env.CAMPAIGN_STORE_SQLITE_PATH = path.join(dir, "store.sqlite");
process.env.EVENT_LOG_DIR = path.join(dir, "events");
process.env.LAND_SQLITE_PATH = path.join(dir, "land.sqlite");
process.env.LAND_ENABLED = "1";
process.env.BUILD_UNDO_ENABLED = "1";

const ADMIN = [...ADMIN_ADDRESSES][0]!;
/** Every test has builders of its own. */
let testNo = 0;
let ME = "";
let FRIEND = "";

type Msg = { type: string; [k: string]: any };

class Player extends EventEmitter {
  readyState = 1;
  sent: Msg[] = [];
  seq = 0;
  constructor(
    readonly address: string,
    public roomId: string,
    at: { x: number; z: number } | undefined,
    flags: object = {}
  ) {
    super();
    addClient(roomId, this as unknown as WebSocket, address, at, flags);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Msg);
  }
  close(): void {
    this.readyState = 3;
    this.emit("close");
  }
  last(type: string): Msg | undefined {
    return this.sent.findLast((m) => m.type === type);
  }
  /** Sends one message, late enough for every rate limit, and returns what came back. */
  say(msg: Msg, waitMs = 1500): Msg[] {
    mock.timers.tick(waitMs);
    const from = this.sent.length;
    this.emit("message", JSON.stringify(msg));
    return this.sent.slice(from);
  }
  /** A numbered edit. Returns what the server says about its step. */
  edit(msg: Msg): number | null | undefined {
    this.seq += 1;
    const done = this.say({ ...msg, editSeq: this.seq, editRoom: this.roomId }).at(-1)!;
    assert.equal(done.type, "editDone");
    return done.undoStep;
  }
  undo(step: unknown): Msg {
    this.seq += 1;
    const got = this.say({ type: "undoBuild", step, editSeq: this.seq, editRoom: this.roomId } as Msg);
    assert.equal(got.at(-1)?.type, "editDone", "the answer comes last");
    const { type: _, step: about, ...result } = got.find((m) => m.type === "undoResult")!;
    if (Number(step) > 0) assert.equal(about, Number(step));
    return result as Msg;
  }
  place(x: number, z: number, extra: object = {}): number {
    const step = this.edit({ type: "placeBlock", x, z, colorRgb: 0x2050ff, ...extra });
    assert.ok(step, `placed at ${x},${z}`);
    return step;
  }
  paint(x: number, z: number, colorRgb: number, extra: object = {}): number | null | undefined {
    return this.edit({ type: "setObstacleProps", x, z, y: 0, passable: false, colorRgb, ...extra });
  }
  remove(x: number, z: number, y = 0): number | null | undefined {
    return this.edit({ type: "removeObstacle", x, z, y });
  }
  move(x: number, z: number, toX: number, toZ: number): number | null | undefined {
    return this.edit({ type: "moveObstacle", fromX: x, fromZ: z, fromY: 0, toX, toZ, toY: 0 });
  }
}

const players: Player[] = [];
function enter(address: string, x: number, z: number, roomId = HUB_ROOM_ID, flags = {}): Player {
  for (const p of players) if (p.address === address && p.readyState === 1) p.close();
  const p = new Player(address, roomId, { x, z }, flags);
  players.push(p);
  return p;
}

mock.timers.enable({ apis: ["Date"], now: Date.now() });

let me: Player;
let friend: Player;
let admin: Player;

const blocks = (roomId = HUB_ROOM_ID): Msg[] =>
  JSON.parse(JSON.stringify(getRoomLayoutSnapshot(roomId)!.obstacles)) as Msg[];
const blockAt = (x: number, z: number, y = 0, roomId = HUB_ROOM_ID): Msg | undefined =>
  blocks(roomId).find((o) => o.x === x && o.z === z && o.y === y);
const colorAt = (x: number, z: number, y = 0): number | undefined => blockAt(x, z, y)?.colorRgb;
/** Everything in the area the tests use, comparable whatever the order. */
const picture = (): string[] => blocks().map((o) => JSON.stringify(o)).sort();

const ok = (restored: number, skipped = 0): object => ({ ok: true, restored, skipped });
const no = (code: string, all = 1): object => ({ ok: false, restored: 0, skipped: all, code });
const later = (code: string): object => ({ ok: false, restored: 0, skipped: 0, kept: true, code });

beforeEach(() => {
  for (const p of players.splice(0)) p.close();
  forgetAllUndoSteps();
  patchAdminRuntimeSettings({ buildUndoMode: null });
  testNo += 1;
  ME = `NQ07 TESTUNDOBUILDME${String(testNo).padStart(17, "0")}`;
  FRIEND = `NQ07 TESTUNDOFRIEND${String(testNo).padStart(18, "0")}`;
  admin = enter(ADMIN, 8, 8);
  me = enter(ME, 9, 8);
  friend = enter(FRIEND, 8, 9);
  // A clean area for every test: x 2..12, z 1..7.
  for (const b of blocks().sort((a, c) => c.y - a.y)) {
    if (b.x >= 2 && b.z >= 1 && b.z <= 7) admin.say({ type: "removeObstacle", x: b.x, z: b.z, y: b.y });
  }
  forgetAllUndoSteps();
});

/** A prefab of 6 white cubes in 3x2 tiles, saved by `by`. */
function savePrefab(by: Player, hole?: [x: number, z: number]): string {
  for (const [x, z] of area(4, 6)) {
    if (x !== hole?.[0] || z !== hole[1]) by.say({ type: "placeBlock", x, z, colorRgb: 0xffffff });
  }
  by.say({ type: "publishDesign", kind: "object", minX: 4, maxX: 6, minZ: 6, maxZ: 7, name: "Six", visibility: "private" });
  const id = by.last("designPublished")!.design.id as string;
  for (const [x, z] of area(4, 6)) admin.say({ type: "removeObstacle", x, z, y: 0 });
  forgetAllUndoSteps();
  return id;
}
/** 3x2 tiles from this corner. */
function area(x0: number, z0: number): [number, number][] {
  return [0, 1].flatMap((z) => [0, 1, 2].map((x): [number, number] => [x0 + x, z0 + z]));
}
/** The middle of {@link area} is where a prefab is put down. */
function stamp(by: Player, designId: string, x0: number, z0: number): number {
  const step = by.edit({ type: "placeDesignInRoom", designId, anchorX: x0, anchorZ: z0, yawSteps: 0 });
  assert.equal(by.last("designStampResult")?.ok, true, JSON.stringify(by.last("designStampResult")));
  return step as number;
}

test("as I left it: every kind of step goes back to exactly what was there", () => {
  const pictures = [picture()];
  const steps: number[] = [];
  const then = (step: number | null | undefined): void => {
    assert.ok(step);
    steps.push(step);
    pictures.push(picture());
  };
  then(me.place(4, 3, { hex: true, hexRadiusScale: 1.2 }));
  then(me.place(4, 3, { ramp: true, rampDir: 2 }));
  then(me.paint(4, 3, 0x00ff00, { half: true }));
  then(me.move(4, 3, 6, 4));
  then(me.remove(6, 4));
  then(me.remove(4, 3, 1));
  assert.deepEqual(blockAt(4, 3, 1), undefined);
  while (steps.length > 0) {
    pictures.pop();
    assert.deepEqual(me.undo(steps.pop()), ok(1 + Number(steps.length === 3)));
    assert.deepEqual(picture(), pictures.at(-1));
  }
  assert.equal(undoStepsKept(), 0, "nothing is left in memory");
});

test("everybody sees it, before the builder gets the answer", () => {
  const step = me.place(4, 3);
  friend.sent = [];
  me.undo(step);
  assert.deepEqual(friend.last("obstaclesDelta"), { type: "obstaclesDelta", roomId: HUB_ROOM_ID, add: [], remove: ["4,3,0"] });
  assert.ok(!friend.sent.some((m) => m.type === "undoResult"), "only the builder hears how it went");
  assert.deepEqual(me.sent.slice(-3).map((m) => m.type), ["obstaclesDelta", "undoResult", "editDone"]);
});

test("somebody else recoloured, moved, removed or built on it: their work stays", () => {
  const theirs: [string, () => void][] = [
    ["recoloured", () => friend.paint(4, 3, 0xff0000)],
    ["moved", () => friend.move(4, 3, 5, 3)],
    ["removed", () => friend.remove(4, 3)],
    ["built on it", () => friend.place(4, 3)],
    ["replaced", () => (friend.remove(4, 3), friend.place(4, 3))],
  ];
  for (const [what, change] of theirs) {
    const step = me.place(4, 3);
    change();
    const before = picture();
    assert.deepEqual(me.undo(step), no("undo_changed"), what);
    assert.deepEqual(picture(), before, what);
    assert.deepEqual(me.undo(step), { ...no("undo_gone"), skipped: 0 }, "the step is gone");
    for (const b of blocks().filter((o) => o.z === 3 && o.x >= 4 && o.x <= 5).reverse()) admin.remove(b.x, b.z, b.y);
  }
});

test("two players, the same tile: each takes back only their own", () => {
  const mine = me.place(4, 3, { colorRgb: 1 });
  const red = friend.paint(4, 3, 0xff0000);
  assert.deepEqual(me.undo(mine), no("undo_changed"));
  assert.deepEqual(friend.undo(red), ok(1));
  assert.equal(colorAt(4, 3), 1);
  // A step of the other player is none of mine.
  const theirs = friend.place(5, 3);
  assert.deepEqual(me.undo(theirs), { ...no("undo_gone"), skipped: 0 });
  assert.ok(blockAt(5, 3));
  // After their undo the tile is as I left it again.
  const again = me.paint(4, 3, 0x00ff00);
  const blue = friend.paint(4, 3, 0x0000ff);
  friend.undo(blue);
  assert.deepEqual(me.undo(again), ok(1));
  assert.equal(colorAt(4, 3), 1);
});

test("a move goes back whole or not at all", () => {
  me.place(4, 3);
  const step = me.move(4, 3, 6, 3)!;
  friend.place(4, 3, { colorRgb: 7 });
  const before = picture();
  assert.deepEqual(me.undo(step), no("undo_changed", 2));
  assert.deepEqual(picture(), before, "not two blocks out of one");
});

test("a prefab over other people's blocks is one step", () => {
  const design = savePrefab(me);
  friend.place(4, 3, { colorRgb: 0x111111 });
  friend.place(4, 3, { colorRgb: 0x222222, pyramid: true });
  friend.place(6, 4, { colorRgb: 0x333333 });
  const before = picture();
  const step = stamp(me, design, 4, 3);
  assert.equal(colorAt(6, 4), 0xffffff);
  assert.equal(blockAt(4, 3, 1), undefined);
  assert.deepEqual(me.undo(step), ok(6));
  assert.deepEqual(picture(), before);
});

test("a prefab somebody changed since: 5 of 6", () => {
  const design = savePrefab(me);
  for (const [x, z] of area(4, 3)) friend.place(x, z, { colorRgb: 0x112233 });
  const step = stamp(me, design, 4, 3);
  friend.paint(5, 3, 0xff0000);
  assert.deepEqual(me.undo(step), ok(5, 1));
  assert.deepEqual(area(4, 3).map(([x, z]) => colorAt(x, z)), [0x112233, 0xff0000, 0x112233, 0x112233, 0x112233, 0x112233]);
});

test("a prefab after which everything was changed stays as it is", () => {
  const design = savePrefab(me);
  const step = stamp(me, design, 4, 3);
  for (const [x, z] of area(4, 3)) friend.paint(x, z, 0xff0000);
  assert.deepEqual(me.undo(step), no("undo_changed", 6));
});

test("somebody stands or walks where a solid block returns: nothing happens, the step stays", () => {
  me.place(4, 3);
  const step = me.remove(4, 3)!;
  friend.close();
  friend = enter(FRIEND, 4, 3);
  assert.deepEqual(me.undo(step), later("place_player"));
  assert.equal(blockAt(4, 3), undefined);
  // On the way to it.
  friend.close();
  friend = enter(FRIEND, 8, 3);
  friend.say({ type: "moveTo", x: 4, z: 3, layer: 0 });
  assert.deepEqual(me.undo(step), later("place_player_walks"));
  friend.close();
  // The builder is in the way, too.
  me.say({ type: "moveTo", x: 4, z: 3, layer: 0 });
  assert.deepEqual(me.undo(step), later("place_own_walk"));
  me.close();
  me = enter(ME, 4, 3);
  assert.deepEqual(me.undo(step), later("place_own_tile"));
  me.close();
  me = enter(ME, 9, 8);
  assert.deepEqual(me.undo(step), ok(1));
  assert.ok(blockAt(4, 3));
});

test("an admin nobody can see is not given away", () => {
  me.place(4, 3);
  const step = me.remove(4, 3)!;
  admin.close();
  admin = enter(ADMIN, 4, 3, HUB_ROOM_ID, { adminInvisible: true });
  assert.deepEqual(me.undo(step), later("place_blocked"));
});

test("somebody on one tile of a prefab: all of it waits", () => {
  const design = savePrefab(me, [5, 7]);
  friend.place(5, 4);
  const step = stamp(me, design, 4, 3);
  assert.equal(blockAt(5, 4), undefined, "the prefab has a hole here");
  friend.close();
  friend = enter(FRIEND, 5, 4);
  const before = picture();
  assert.deepEqual(me.undo(step), later("place_player"));
  assert.deepEqual(picture(), before);
  friend.close();
  assert.deepEqual(me.undo(step), ok(6));
  assert.deepEqual(area(4, 3).filter(([x, z]) => blockAt(x, z)), [[5, 4]]);
});

test("a block one can walk through becomes solid again only when nobody is in it", () => {
  me.place(4, 3);
  const step = me.paint(4, 3, 0x2050ff, { passable: true })!;
  friend.close();
  friend = enter(FRIEND, 4, 3);
  assert.deepEqual(me.undo(step), later("place_player"));
  friend.close();
  assert.deepEqual(me.undo(step), ok(1));
  assert.equal(blockAt(4, 3)!.passable, false);
});

test("special things are never written down and never come back", () => {
  const X = 4;
  const Z = 3;
  const design = savePrefab(admin);
  const things: [string, Msg[]][] = [
    ["a sign", [{ type: "placeSignboard", message: "hello" }]],
    ["a teleporter", [{ type: "placePendingTeleporter" }]],
    ["a gate", [{ type: "placePendingGate", exitDir: 0, faceDir: 0, colorRgb: 1 }]],
    ["a billboard", [{ type: "placeBillboard", orientation: "horizontal", advertId: "nimiq_bb", advertIds: ["nimiq_bb"], intervalMs: 8000 }]],
    ["a mining block", [{ type: "placeBlock", claimable: true }]],
    ["an unlock pad", [{ type: "placeUnlockPad", amountLuna: "100000" }]],
    ["a sale display", [{ type: "placeSaleDisplay" }]],
    ["a locked block", [{ type: "placeBlock" }, { type: "setObstacleProps", y: 0, locked: true, passable: false, colorRgb: 1 }]],
  ];
  for (const [what, messages] of things) {
    const make = (): void => {
      for (const m of messages) admin.say({ ...m, x: X, z: Z });
      assert.ok(blockAt(X, Z), what);
      forgetAllUndoSteps();
    };
    make();
    if (what === "a locked block" || what === "a mining block") assert.equal(admin.paint(X, Z, 5, { locked: what === "a locked block" }), 0, what);
    // Taken out by hand: 0 says that this cannot be taken back.
    assert.equal(admin.remove(X, Z), 0, what);
    assert.equal(blockAt(X, Z), undefined, what);
    assert.equal(undoStepsKept(), 0, what);
    // Under a prefab: its tiles keep what the prefab put there, the others come back.
    make();
    const last = admin.say({ type: "placeBlock", x: X + 2, z: Z + 1, colorRgb: 0x123456 });
    assert.ok(last.some((m) => m.type === "obstaclesDelta"), what);
    const theirs = area(X, Z).filter(([x, z]) => blockAt(x, z) && !(x === X + 2 && z === Z + 1)).length;
    const step = stamp(admin, design, X, Z);
    assert.deepEqual(admin.undo(step), ok(6 - theirs, theirs), what);
    assert.equal(colorAt(X, Z), 0xffffff, what);
    assert.equal(colorAt(X + 2, Z + 1), 0x123456, what);
    for (const b of blocks().filter((o) => o.x >= 2 && o.z >= 1 && o.z <= 7)) admin.remove(b.x, b.z, b.y);
  }
});

test("a block that became something special since stays", () => {
  const step = me.place(4, 3);
  const [x, z] = [5, 3];
  const under = me.place(x, z);
  admin.paint(4, 3, 0x2050ff, { locked: true });
  assert.deepEqual(me.undo(step), no("undo_changed"));
  assert.equal(blockAt(4, 3)!.locked, true);
  assert.deepEqual(me.undo(under), ok(1));
});

test("the floor is gone: refused, and the step with it", () => {
  // Outside the walls of the Hub there is only floor that somebody laid.
  me.close();
  me = enter(ME, 11, 11);
  const [x, z] = [13, 11];
  me.say({ type: "placeExtraFloor", x, z, colorRgb: 1 });
  me.place(x, z);
  const step = me.remove(x, z)!;
  me.say({ type: "removeExtraFloor", x, z });
  assert.deepEqual(me.undo(step), no("undo_no_floor"));
  assert.equal(blockAt(x, z), undefined);
  me.say({ type: "placeExtraFloor", x, z, colorRgb: 1 });
  assert.deepEqual(me.undo(step), { ...no("undo_gone"), skipped: 0 });
  me.say({ type: "removeExtraFloor", x, z });
});

/** A room of `owner` where `builders` may build, too. */
function ownRoom(owner: string, builders: string[] = []): string {
  const made = createDynamicRoom({ minX: -10, maxX: 9, minZ: -10, maxZ: 9 }, new Set(), owner, 10, "Undo room", true);
  assert.ok(made.ok);
  setBuilders(made.id, builders);
  return made.id;
}
function setBuilders(roomId: string, builderAddresses: string[]): void {
  assert.deepEqual(updateDynamicRoomMetadata(roomId, { builderAddresses }, ADMIN.replace(/ /g, ""), true), { ok: true });
}

test("the right to build is gone: refused, and the step with it", () => {
  const roomId = ownRoom(FRIEND, [ME]);
  me = enter(ME, 0, 0, roomId);
  const step = me.place(2, 2);
  setBuilders(roomId, []);
  assert.deepEqual(me.undo(step), no("undo_no_right"));
  assert.ok(blockAt(2, 2, 0, roomId));
  setBuilders(roomId, [ME]);
  assert.deepEqual(me.undo(step), { ...no("undo_gone"), skipped: 0 });
});

test("land: only where I may still build", () => {
  const made = createOfficialDynamicRoom({ minX: -9, maxX: 8, minZ: -9, maxZ: 8 }, new Set(), "Undo land", true);
  assert.ok(made.ok);
  setBuilders(made.id, [ME]);
  assert.equal(setRoomLand(made.id, true), null);
  me = enter(ME, 0, 0, made.id);
  const first = me.place(2, 2);
  const second = me.place(3, 2);
  assert.deepEqual(me.undo(second), ok(1));
  // Everybody has building tools on land, but this ground is not theirs any more.
  setBuilders(made.id, []);
  assert.deepEqual(me.undo(first), no("undo_not_here"));
  assert.ok(blockAt(2, 2, 0, made.id));
});

test("the last 20 steps, not more", () => {
  const steps: number[] = [];
  for (let i = 0; i < UNDO_STEPS + 3; i++) steps.push(me.paint(4, 3, 1000 * (i + 1)) ?? me.place(4, 3, { colorRgb: 500 }));
  assert.deepEqual(me.undo(steps[2]), { ...no("undo_gone"), skipped: 0 });
  for (const step of steps.slice(3).reverse()) assert.deepEqual(me.undo(step), ok(1));
  assert.equal(colorAt(4, 3), 3000);
});

test("the colours of one drag are one step", () => {
  me.place(4, 3, { colorRgb: 1 });
  const step = me.paint(4, 3, 2);
  assert.equal(me.paint(4, 3, 3, { sameStep: true }), step);
  const other = me.place(5, 3);
  assert.equal(me.paint(4, 3, 4, { sameStep: true }), step, "also when another edit came between");
  assert.deepEqual(me.undo(other), ok(1));
  assert.deepEqual(me.undo(step), ok(1));
  assert.equal(colorAt(4, 3), 1);
  // Somebody else in between: the drag goes on as a step of its own.
  const mine = me.paint(4, 3, 2);
  friend.paint(4, 3, 9);
  const next = me.paint(4, 3, 3, { sameStep: true })!;
  assert.notEqual(next, mine);
  assert.deepEqual(me.undo(next), ok(1));
  assert.equal(colorAt(4, 3), 9);
});

test("a change that ends where it began is no step, and older ones still work", () => {
  const placed = me.place(4, 3, { colorRgb: 1 });
  assert.equal(me.paint(4, 3, 1), null);
  const drag = me.paint(4, 3, 2);
  assert.ok(drag);
  assert.equal(me.paint(4, 3, 1, { sameStep: true }), null);
  assert.deepEqual(me.undo(drag), { ...no("undo_gone"), skipped: 0 });
  assert.deepEqual(me.undo(placed), ok(1));
  assert.equal(blockAt(4, 3), undefined);
});

test("a refused edit is no step", () => {
  assert.equal(me.edit({ type: "placeBlock", x: 9, z: 8 }), undefined, "I stand there");
  assert.equal(me.remove(4, 3), undefined, "nothing there");
  admin.say({ type: "placeBlock", x: 4, z: 3 });
  admin.paint(4, 3, 1, { locked: true });
  assert.equal(me.paint(4, 3, 2), undefined);
  assert.equal(me.remove(4, 3), undefined);
  assert.equal(undoStepsKept(), 1, "only the admin's own block");
});

test("steps wait for a lost connection, not for ever, and not in another room", () => {
  mock.timers.reset();
  mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() + 1e7 });
  const step = me.place(4, 3);
  assert.deepEqual(me.last("welcome")!.undoSteps, []);
  me.close();
  mock.timers.tick(UNDO_KEEP_MS - 10_000);
  me = enter(ME, 9, 8);
  assert.deepEqual(me.last("welcome")!.undoSteps, [step]);
  mock.timers.tick(UNDO_KEEP_MS * 2);
  assert.deepEqual(me.undo(step), ok(1), "while connected they stay");

  me.place(4, 3);
  me.close();
  mock.timers.tick(UNDO_KEEP_MS + 1);
  assert.equal(undoStepsKept(), 0);
  me = enter(ME, 9, 8);
  assert.deepEqual(me.last("welcome")!.undoSteps, []);

  me.place(5, 3);
  me.say({ type: "joinRoom", roomId: ownRoom(ME) });
  assert.deepEqual(me.last("welcome")!.undoSteps, []);
  assert.equal(undoStepsKept(), 0);
  me.say({ type: "joinRoom", roomId: HUB_ROOM_ID });
  assert.deepEqual(me.last("welcome")!.undoSteps, []);
  mock.timers.reset();
  mock.timers.enable({ apis: ["Date"], now: Date.now() + 2e7 });
});

test("a changed client gets nowhere", () => {
  const step = me.place(4, 3);
  for (const odd of [undefined, null, -1, 0, 1e99, "x", {}, [], NaN, true]) assert.equal(me.undo(odd).code, "undo_gone", String(odd));
  // Meant for another room.
  const [answer] = me.say({ type: "undoBuild", step, editSeq: 1, editRoom: "elsewhere" });
  assert.deepEqual(answer, { type: "editDone", editSeq: 1 });
  assert.ok(blockAt(4, 3));
  // Somebody else's.
  assert.equal(friend.undo(step).code, "undo_gone");
  // Only watching.
  const watcher = enter(ME.replace("ME", "TV"), 0, 0, HUB_ROOM_ID, { streamObserver: true });
  assert.equal(watcher.last("welcome")!.undoSteps, undefined);
  assert.deepEqual(watcher.say({ type: "undoBuild", step }), []);
  // A thousand at once: five are looked at, one of them does it.
  mock.timers.tick(60_000);
  const from = me.sent.length;
  for (let i = 0; i < 1000; i++) me.emit("message", JSON.stringify({ type: "undoBuild", step }));
  const got = me.sent.slice(from);
  assert.deepEqual(got.map((m) => m.type), ["obstaclesDelta", ...Array(5).fill("undoResult")]);
  assert.deepEqual(got.filter((m) => m.ok).length, 1);
  // Numbered ones hear that it was too soon.
  assert.deepEqual(me.say({ type: "undoBuild", step, editSeq: 9, editRoom: HUB_ROOM_ID }, 0), [{ type: "editDone", editSeq: 9, tooSoon: true }]);
});

const LEVELS = [
  { hex: true },
  { pyramid: true },
  { sphere: true },
  { ramp: true },
  {},
];
/** What the achievements know about this builder. */
function counts(roomId = HUB_ROOM_ID): object {
  const state = (key: string): string | null => getAchievementDailyState(ME, ROOM_DELUXE_LIFETIME_DAY, key);
  return {
    placed: getAchievementCounterValue(ME, "blocks_placed"),
    commons: getAchievementCounterValue(ME, "blocks_placed_commons"),
    shapes: countAchievementSeenWithPrefix(ME, "shape:"),
    deluxe: parseRoomDeluxeProgress(state(roomDeluxeStateKey(roomId))).blocks,
    ...parseRoomFurnisherProgress(state(roomFurnisherStateKey(roomId))),
  };
}
const NONE = { placed: 0, commons: 0, shapes: 0, deluxe: 0, blocks: 0, hueBuckets: [] };

test("achievements: place and undo in a loop collects nothing", () => {
  const roomId = ownRoom(ME);
  me = enter(ME, 0, 0, roomId);
  for (let i = 0; i < 60; i++) {
    const hue = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff][i % 6]!;
    me.undo(me.place(2, 2, { ...LEVELS[i % 5], colorRgb: hue }));
  }
  assert.deepEqual(counts(roomId), NONE);
  const got = me.sent.filter((m) => m.type === "achievementUnlocked").map((m) => m.achievementId);
  assert.deepEqual(got, ["first-block"], "only what a single placed block gives");
});

test("achievements: what was reached stays, with its points", () => {
  me.undo(me.place(4, 3));
  const points = totalPointsForWallet(ME);
  assert.ok(points > 0);
  assert.deepEqual(counts(), NONE);
  me.place(4, 3);
  assert.deepEqual(counts(), { ...NONE, placed: 1, commons: 1, shapes: 1 }, "the Hub is the Commons");
  assert.equal(totalPointsForWallet(ME), points, "and is not given twice");
  assert.equal(me.sent.filter((m) => m.type === "achievementUnlocked" && m.achievementId === "first-block").length, 1);
});

test("achievements: a block that comes back does not count", () => {
  me.place(4, 3);
  const before = counts();
  for (let i = 0; i < 10; i++) me.undo(me.remove(4, 3));
  assert.ok(blockAt(4, 3));
  const design = savePrefab(admin);
  assert.ok(design);
  me.undo(me.move(4, 3, 5, 3));
  me.undo(me.paint(4, 3, 7));
  assert.deepEqual(counts(), before);
});

test("achievements: blocks back out of a prefab do not count, nor does the prefab", () => {
  const design = savePrefab(me);
  for (const [x, z] of area(4, 3)) me.place(x, z);
  const before = counts();
  for (let i = 0; i < 5; i++) assert.deepEqual(me.undo(stamp(me, design, 4, 3)), ok(6));
  assert.deepEqual(counts(), before);
});

test("achievements: a block that stays goes on counting", () => {
  const roomId = ownRoom(ME, [FRIEND]);
  me = enter(ME, 0, 0, roomId);
  friend = enter(FRIEND, 1, 0, roomId);
  // Two hexagons in red: only taking back both means there never was one.
  const one = me.place(2, 2, { hex: true, colorRgb: 0xff0000 });
  const two = me.place(3, 2, { hex: true, colorRgb: 0xff0000 });
  const three = me.place(4, 2, { hex: true, colorRgb: 0xff0000 });
  friend.edit({ type: "removeObstacle", x: 4, z: 2, y: 0 });
  assert.deepEqual(counts(roomId), { ...NONE, placed: 3, shapes: 1, deluxe: 3, blocks: 3, hueBuckets: [0] });
  // Somebody else took the third one out: it was placed, as ever.
  assert.equal(me.undo(three).ok, false);
  assert.deepEqual(me.undo(two), ok(1));
  assert.deepEqual(me.undo(one), ok(1));
  assert.deepEqual(counts(roomId), { ...NONE, placed: 1, shapes: 1, deluxe: 1, blocks: 1, hueBuckets: [0] });

  const green = me.place(2, 2, { sphere: true, colorRgb: 0x00ff00 });
  const alsoGreen = me.place(3, 2, { sphere: true, colorRgb: 0x00ff00 });
  // Not in the order of the button: a changed client may do that.
  me.undo(green);
  assert.deepEqual(counts(roomId), { ...NONE, placed: 2, shapes: 2, deluxe: 2, blocks: 2, hueBuckets: [0, 4] });
  me.undo(alsoGreen);
  assert.deepEqual(counts(roomId), { ...NONE, placed: 1, shapes: 1, deluxe: 1, blocks: 1, hueBuckets: [0] });
});

test("achievements: a step that is too old to take back counts for good", () => {
  const first = me.place(4, 3, { pyramid: true });
  const second = me.place(5, 3, { pyramid: true });
  for (let i = 0; i < UNDO_STEPS - 1; i++) me.paint(6, 3, 100 + i) ?? me.place(6, 3);
  assert.equal(me.undo(first).code, "undo_gone");
  assert.equal(me.undo(second).ok, true);
  assert.equal(countAchievementSeenWithPrefix(ME, "shape:"), 2, "the pyramid and the cube");
});

const logged = (kind: string): object[] =>
  fs
    .readdirSync(process.env.EVENT_LOG_DIR!)
    .filter((f) => f.endsWith(".jsonl"))
    .flatMap((f) => fs.readFileSync(path.join(process.env.EVENT_LOG_DIR!, f), "utf8").trim().split("\n"))
    .map((l) => JSON.parse(l) as { kind: string; address: string; payload: object })
    .filter((e) => e.kind === kind && e.address.replace(/ /g, "") === ME.replace(/ /g, ""))
    .map((e) => e.payload);

test("the Event Log says that a step was taken back", () => {
  const design = savePrefab(me);
  const step = stamp(me, design, 4, 3);
  friend.paint(5, 3, 1);
  me.undo(step);
  const gone = me.place(9, 3);
  friend.remove(9, 3);
  me.undo(gone);
  assert.deepEqual(logged("undo_build"), [{ step: "prefab", restored: 5, skipped: 1 }]);
  assert.deepEqual(logged("refused").filter((p: any) => p.what === "undo"), [{ what: "undo", why: "undo_changed" }]);
});

test("off: nothing is said, done, counted or kept", () => {
  delete process.env.BUILD_UNDO_ENABLED;
  assert.equal(buildUndoMode(), "off");
  me.close();
  me = enter(ME, 9, 8);
  assert.ok(!("undoSteps" in me.last("welcome")!));
  const said = me.say({ type: "placeBlock", x: 4, z: 3, editSeq: 1, editRoom: HUB_ROOM_ID });
  assert.deepEqual(said.at(-1), { type: "editDone", editSeq: 1 });
  me.say({ type: "setObstacleProps", x: 4, z: 3, y: 0, passable: false, colorRgb: 1, sameStep: true, editSeq: 2, editRoom: HUB_ROOM_ID });
  me.say({ type: "moveObstacle", fromX: 4, fromZ: 3, fromY: 0, toX: 5, toZ: 3, toY: 0 });
  me.say({ type: "removeObstacle", x: 5, z: 3, y: 0 });
  assert.equal(undoStepsKept(), 0);
  const before = [picture(), counts()];
  assert.deepEqual(me.say({ type: "undoBuild", step: 1 }), []);
  assert.deepEqual(me.say({ type: "undoBuild", step: 1, editSeq: 3, editRoom: HUB_ROOM_ID }), [{ type: "editDone", editSeq: 3 }]);
  assert.deepEqual([picture(), counts()], before);
  process.env.BUILD_UNDO_ENABLED = "1";
});

test("admins only, and the setting wins over the deploy env", () => {
  patchAdminRuntimeSettings({ buildUndoMode: "admin" });
  assert.equal(me.edit({ type: "placeBlock", x: 4, z: 3 }), undefined);
  assert.ok(admin.edit({ type: "placeBlock", x: 5, z: 3 }));
  assert.equal(undoStepsKept(), 1);
  patchAdminRuntimeSettings({ buildUndoMode: "off" });
  assert.equal(admin.edit({ type: "placeBlock", x: 6, z: 3 }), undefined);
  patchAdminRuntimeSettings({ buildUndoMode: null });
  assert.equal(buildUndoMode(), "on");
});

// The world's own timers would keep this file running. The result is already out by then.
test.after(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  setTimeout(() => process.exit(), 100);
});
