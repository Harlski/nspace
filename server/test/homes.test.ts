import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { closeConnectedDb, connectedDb } from "../src/connected/database.js";
import {
  Homes,
  KNOCK_MS,
  PASS_MS,
  cleanNote,
  type HomesHost,
  type HomesMessage,
  type HomesNotice,
  type MyHomeWire,
} from "../src/connected/homes.js";
import {
  HOME_FURNITURE,
  HOME_LAYOUTS,
  HOME_PALETTES,
  furnitureBlocks,
  planHome,
  sceneBlock,
  type HomeBlock,
} from "../src/connected/homesLooks.js";

const ADA = "NQ07ADA";
const BOB = "NQ07BOB";
const CLEO = "NQ07CLEO";
const HUB = "hub";

type Op = HomesMessage["op"];
type Of<O extends Op> = Extract<HomesMessage, { op: O }>;

function world() {
  let now = 1_000_000;
  let nextRoom = 1;
  const at = new Map([ADA, BOB, CLEO].map((a) => [a, { roomId: HUB, x: 0, z: 0 }]));
  const rooms = new Map<string, { owner: string; name: string; isPublic: boolean }>();
  const blocks = new Map<string, HomeBlock>();
  const sent: { to: string; msg: HomesMessage }[] = [];
  const friends = new Set([`${ADA}|${BOB}`, `${BOB}|${ADA}`]);
  const blockedBy = new Set<string>();
  const quiet = new Set<string>();
  const muted = new Set<string>();
  const closed = new Set<string>();
  const friendsOpen = { on: true };
  const key = (roomId: string, b: { x: number; z: number; y: number }) => `${roomId}:${b.x},${b.z},${b.y}`;
  const wall = (roomId: string, x: number, z: number) => blocks.has(`${roomId}:${x},${z},0`) && blocks.has(`${roomId}:${x},${z},1`);
  const move = (who: string, roomId: string) => {
    at.set(who, { roomId, x: 0, z: 0 });
    homes.entered(who, roomId);
  };
  const host: HomesHost = {
    now: () => now,
    open: (a) => !closed.has(a),
    friendsOpen: () => friendsOpen.on,
    isAdmin: () => false,
    isMuted: (a) => muted.has(a),
    areFriends: (a, b) => friends.has(`${a}|${b}`),
    blocked: (by, who) => blockedBy.has(`${by}|${who}`),
    name: (a) => a.slice(4),
    isOnline: (a) => at.has(a),
    takesVisitors: (a) => at.has(a) && !quiet.has(a),
    where: (a) => at.get(a) ?? null,
    peopleIn: (roomId) => [...at].filter(([, p]) => p.roomId === roomId).map(([a]) => a),
    ownRooms: (a) => [...rooms].filter(([, r]) => r.owner === a).map(([id, r]) => ({ id, name: r.name, isPublic: r.isPublic })),
    room: (id) => rooms.get(id) ?? null,
    isBuilder: () => false,
    roomLimit: () => 2,
    createHome: (a, name, plan) => {
      if (host.ownRooms(a).length >= 3) return "full";
      const roomId = `r${nextRoom++}`;
      rooms.set(roomId, { owner: a, name, isPublic: false });
      for (const b of plan.blocks) blocks.set(key(roomId, b), b);
      return { roomId, toRoom: (x, z) => ({ x, z }) };
    },
    canBuild: () => true,
    isFree: (roomId, x, z) => x >= 0 && z >= 0 && x < 12 && z < 12 && !blocks.has(`${roomId}:${x},${z},0`),
    hasWall: wall,
    putBlocks: (_a, roomId, put) => put.forEach((b) => blocks.set(key(roomId, b), b)),
    takeBlocks: (_a, roomId, put) => put.filter((b) => blocks.delete(key(roomId, b))).length,
    canPicture: (_a, roomId) => roomId !== "secret",
    picture: (_a, p) => (p.roomId === "secret" ? null : { place: p.roomId, scene: { w: 1, d: 1, floor: [5], blocks: [] } }),
    trophies: () => [
      { id: "a1", title: "First", points: 10 },
      { id: "a2", title: "Second", points: 50 },
    ],
    items: () => [{ id: "item:hat", kind: "item", name: "Hat" }],
    bring: (a, roomId) => (move(a, roomId), null),
    toHub: (a) => move(a, HUB),
    send: (to, msg) => void sent.push({ to, msg: JSON.parse(JSON.stringify(msg)) as HomesMessage }),
    log: () => {},
  };
  const homes = new Homes(host);
  const say = (who: string, a: string, rest: Record<string, unknown> = {}) => {
    now += 1000;
    homes.handle(who, { type: "homes", a, ...rest });
  };
  const last = <O extends Op>(to: string, op: O): Of<O> | undefined =>
    sent.filter((s): s is { to: string; msg: Of<O> } => s.to === to && s.msg.op === op).at(-1)?.msg;
  const state = (who = ADA): MyHomeWire => (say(who, "state"), last(who, "state")!.me);
  const notice = (who: string): HomesNotice | undefined => last(who, "notice")?.key;
  const settle = (who = ADA, layout = "cabin") => {
    say(who, "create", { layout, palette: "sunny", name: "Nest" });
    return state(who).home!.roomId;
  };
  return { homes, host, at, rooms, blocks, sent, friends, blockedBy, quiet, muted, closed, friendsOpen, move, say, last, state, notice, settle, pass: (ms: number) => (now += ms) };
}

beforeEach(() => closeConnectedDb());

test("every starter home is furnished, with a free way from the door to all displays", () => {
  for (const layout of HOME_LAYOUTS) {
    for (const palette of HOME_PALETTES) {
      const plan = planHome(layout, palette);
      const taken = new Set(plan.blocks.map((b) => `${b.x},${b.z}`));
      const keys = new Set(plan.blocks.map((b) => `${b.x},${b.z},${b.y}`));
      const seen = new Set([`${plan.spawn.x},${plan.spawn.z}`]);
      assert.ok(!taken.has([...seen][0]!), `${layout}: door is blocked`);
      const todo = [plan.spawn];
      for (let p = todo.pop(); p; p = todo.pop()) {
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const n = { x: p.x + dx, z: p.z + dz };
          const k = `${n.x},${n.z}`;
          if (n.x < 0 || n.z < 0 || n.x >= plan.width || n.z >= plan.depth || taken.has(k) || seen.has(k)) continue;
          seen.add(k);
          todo.push(n);
        }
      }
      // Next to it is enough: the guestbook lies on a block, and a shelf may hang over the sofa.
      const near = (x: number, z: number, r: number) =>
        [...seen].some((k) => {
          const [sx, sz] = k.split(",").map(Number);
          return Math.abs(sx! - x) + Math.abs(sz! - z) <= r;
        });
      for (const [kind, s] of Object.entries(plan.displays)) {
        assert.ok(near(s.x, s.z, 2), `${layout}: no way to ${kind}`);
        if (kind === "book") continue;
        const [bx, bz] = s.dir === 0 ? [s.x - 1, s.z] : [s.x, s.z - 1];
        assert.ok(keys.has(`${bx},${bz},0`) && keys.has(`${bx},${bz},1`), `${layout}: ${kind} has no wall`);
      }
      for (const b of plan.blocks) {
        if (b.y > 0) assert.ok(keys.has(`${b.x},${b.z},${b.y - 1}`), `${layout}: block floats`);
      }
      assert.equal(plan.floor.length, plan.width * plan.depth);
    }
  }
});

test("furniture keeps its shape in every direction", () => {
  for (const id of HOME_FURNITURE) {
    const straight = furnitureBlocks(id, 0, "sea");
    for (const turn of [1, 2, 3, 5, -1]) {
      const f = furnitureBlocks(id, turn, "sea");
      assert.equal(f.w * f.d, straight.w * straight.d);
      assert.equal(new Set(f.blocks.map((b) => `${b.x},${b.z},${b.y}`)).size, straight.blocks.length);
      for (const b of f.blocks) assert.ok(b.x >= 0 && b.z >= 0 && b.x < f.w && b.z < f.d);
    }
  }
});

test("the first home takes one step, brings the player in and hangs up a picture", () => {
  const w = world();
  assert.equal(w.state().home, null);
  const roomId = w.settle();
  assert.equal(w.at.get(ADA)!.roomId, roomId);
  const here = w.last(ADA, "here")!.home!;
  assert.equal(here.mine, true);
  assert.ok(here.photo);
  assert.deepEqual(here.trophies.map((t) => t.id), ["a1", "a2"]);
  assert.equal(Object.keys(here.displays).length, 4);
});

test("a home comes on top of the room limit, once", () => {
  const w = world();
  w.rooms.set("x1", { owner: ADA, name: "One", isPublic: false });
  w.rooms.set("x2", { owner: ADA, name: "Two", isPublic: false });
  assert.equal(w.homes.extraRooms(ADA), 0);
  const first = w.settle();
  assert.equal(w.homes.extraRooms(ADA), 1);
  assert.equal(w.state().canCreate, false);
  w.say(ADA, "use", { roomId: "x1" });
  w.say(ADA, "create", { layout: "loft", palette: "sea", name: "Another" });
  assert.equal(w.notice(ADA), "roomsFull");
  assert.equal(w.state().home!.roomId, "x1");
  assert.ok(w.rooms.has(first));
});

test("choosing an own room changes nothing in it; a stranger's room cannot be chosen", () => {
  const w = world();
  w.rooms.set("x1", { owner: ADA, name: "Castle", isPublic: false });
  w.rooms.set("y1", { owner: BOB, name: "Bobs", isPublic: false });
  w.say(ADA, "use", { roomId: "y1" });
  assert.equal(w.state().home, null);
  const before = w.blocks.size;
  w.say(ADA, "use", { roomId: "x1" });
  assert.equal(w.state().home!.name, "Castle");
  assert.equal(w.blocks.size, before);
});

test("deleting or giving away the room leaves no home, and the player can start again", () => {
  const w = world();
  const roomId = w.settle();
  w.move(BOB, roomId);
  w.say(BOB, "sign", { address: ADA, text: "Lovely fireplace" });
  const room = w.rooms.get(roomId)!;
  w.rooms.delete(roomId);
  assert.equal(w.state().home, null);
  assert.equal(w.homes.doorOnly(roomId), false);
  assert.equal(w.homes.mayEnter(roomId, CLEO), true, "rooms.ts refuses deleted rooms itself");
  w.rooms.set(roomId, { ...room, owner: CLEO });
  assert.equal(w.state().home, null);
  assert.equal(w.homes.mayEnter(roomId, BOB), true, "the new owner's room follows the normal rules");
  const next = w.settle();
  assert.notEqual(next, roomId);
  assert.equal(w.state().home!.notes, 1, "the guestbook moves with its owner");
});

test("a friend knocks, is let in, and never hears the room code before", () => {
  const w = world();
  const roomId = w.settle();
  assert.equal(w.homes.mayEnter(roomId, BOB), false);
  assert.equal(w.homes.doorOnly(roomId), true);
  assert.equal(w.homes.doorOnly(HUB), false);
  w.say(BOB, "card", { address: ADA });
  assert.equal(w.last(BOB, "card")!.state, "knock");
  w.say(BOB, "enter", { address: ADA });
  assert.equal(w.at.get(BOB)!.roomId, HUB, "not without an answer");
  w.say(BOB, "knock", { address: ADA });
  assert.equal(w.last(ADA, "knock")!.address, BOB);
  w.say(CLEO, "answer", { address: BOB, open: true });
  assert.equal(w.homes.mayEnter(roomId, BOB), false, "only the owner opens");
  w.say(ADA, "answer", { address: BOB, open: true });
  assert.equal(w.last(BOB, "answer")!.open, true);
  assert.ok(!JSON.stringify(w.sent.filter((s) => s.to === BOB)).includes(`"${roomId}"`));
  w.say(BOB, "enter", { address: ADA });
  assert.equal(w.at.get(BOB)!.roomId, roomId);
  assert.equal(w.last(BOB, "here")!.home!.mine, false);
});

test("a visit survives a lost connection, and ends when they go elsewhere", () => {
  const w = world();
  const roomId = w.settle();
  const visit = () => {
    w.pass(KNOCK_MS);
    w.say(BOB, "knock", { address: ADA });
    w.say(ADA, "answer", { address: BOB, open: true });
    w.say(BOB, "enter", { address: ADA });
    assert.equal(w.at.get(BOB)!.roomId, roomId);
  };
  visit();
  w.pass(60 * 60_000);
  w.homes.left(BOB);
  assert.equal(w.homes.mayEnter(roomId, BOB), true);
  w.move(BOB, roomId);
  w.move(BOB, HUB);
  assert.equal(w.homes.mayEnter(roomId, BOB), false);
  visit();
  w.homes.left(BOB);
  w.pass(11 * 60_000);
  assert.equal(w.homes.mayEnter(roomId, BOB), false);
});

test("an answer that is not used runs out", () => {
  const w = world();
  const roomId = w.settle();
  w.say(BOB, "knock", { address: ADA });
  w.say(ADA, "answer", { address: BOB, open: true });
  w.pass(PASS_MS);
  w.say(BOB, "enter", { address: ADA });
  assert.notEqual(w.at.get(BOB)!.roomId, roomId);
});

test("no and no answer look the same, and there is a rest before knocking again", () => {
  const w = world();
  w.settle();
  w.say(BOB, "knock", { address: ADA });
  w.pass(KNOCK_MS);
  w.homes.expire();
  const unanswered = w.last(BOB, "answer");
  w.pass(30_000);
  w.say(BOB, "knock", { address: ADA });
  w.say(ADA, "answer", { address: BOB, open: false });
  assert.deepEqual(w.last(BOB, "answer"), unanswered);
  w.say(BOB, "knock", { address: ADA });
  assert.equal(w.notice(BOB), "knockWait");
});

test("the owner decides who may use the door", () => {
  const w = world();
  const roomId = w.settle();
  const card = (who: string) => (w.say(who, "card", { address: ADA }), w.last(who, "card")!.state);
  assert.equal(card(CLEO), "closed");
  w.say(ADA, "door", { door: "everyone" });
  assert.equal(card(CLEO), "knock");
  w.quiet.add(ADA);
  assert.equal(card(CLEO), "away");
  w.say(ADA, "door", { door: "friendsIn" });
  assert.equal(card(CLEO), "closed");
  assert.equal(card(BOB), "in");
  w.say(BOB, "knock", { address: ADA });
  assert.equal(w.at.get(BOB)!.roomId, roomId, "walks straight in");
  w.move(BOB, HUB);
  w.say(ADA, "door", { door: "closed" });
  assert.equal(card(BOB), "closed");
  w.say(ADA, "code", { roomId, open: true });
  assert.equal(w.homes.mayEnter(roomId, CLEO), true);
});

test("an outstanding knock expires when the owner moves or closes the door", () => {
  for (const move of [true, false]) {
    const w = world();
    const original = w.settle();
    w.say(BOB, "knock", { address: ADA });
    if (move) {
      w.rooms.set("x1", { owner: ADA, name: "New", isPublic: false });
      w.say(ADA, "use", { roomId: "x1" });
    } else w.say(ADA, "door", { door: "closed" });
    w.say(ADA, "answer", { address: BOB, open: true });
    assert.equal(w.last(BOB, "answer")!.open, false);
    assert.equal(w.homes.mayEnter(move ? "x1" : original, BOB), false);
  }
});

test("a home that moved on still lets nobody in by its code until the owner says so", () => {
  const w = world();
  const old = w.settle();
  w.rooms.set("x1", { owner: ADA, name: "New", isPublic: false });
  w.say(ADA, "use", { roomId: "x1" });
  assert.equal(w.homes.mayEnter(old, BOB), false);
  assert.equal(w.state().rooms.find((r) => r.id === old)!.knockOnly, true);
  w.say(BOB, "code", { roomId: old, open: true });
  assert.equal(w.homes.mayEnter(old, BOB), false, "not theirs to open");
  w.say(ADA, "code", { roomId: old, open: true });
  assert.equal(w.homes.mayEnter(old, BOB), true);
});

test("shutting somebody out ends the visit and keeps them out", () => {
  const w = world();
  const roomId = w.settle();
  w.say(ADA, "door", { door: "friendsIn" });
  w.say(BOB, "enter", { address: ADA });
  w.say(ADA, "block", { address: BOB, on: true });
  assert.equal(w.at.get(BOB)!.roomId, HUB);
  assert.equal(w.homes.mayEnter(roomId, BOB), false);
  w.say(ADA, "block", { address: BOB, on: false });
  assert.equal(w.homes.mayEnter(roomId, BOB), true);
});

test("the guestbook takes notes from guests only, filtered and not too many", () => {
  const w = world();
  const roomId = w.settle();
  const sign = (text: string, who = BOB) => (w.pass(50_000), w.say(who, "sign", { address: ADA, text }));
  sign("From far away");
  assert.equal(w.state().home!.notes, 0);
  w.say(ADA, "door", { door: "friendsIn" });
  w.say(BOB, "enter", { address: ADA });
  for (const [text, says] of [
    ["  \n ", "noteEmpty"],
    ["see www.example.org", "noteLink"],
    ["buy at cheap-stuff.com", "noteLink"],
    ["what the f u c k", "noteWords"],
  ] as const) {
    sign(text);
    assert.equal(w.notice(BOB), says, text);
  }
  w.muted.add(BOB);
  sign("Hello");
  assert.equal(w.notice(BOB), "noteMuted");
  w.muted.clear();
  sign("Lovely home. Me too, please!");
  assert.equal(w.notice(BOB), "noteThanks");
  w.say(BOB, "sign", { address: ADA, text: "Again" });
  assert.equal(w.notice(BOB), "noteWait");
  for (let i = 0; i < 4; i++) sign(`Note ${i}`);
  sign("One too many");
  assert.equal(w.notice(BOB), "noteLimit");
  assert.equal(w.state().home!.notes, 5);

  const note = w.last(BOB, "book")!.notes[0]!;
  assert.equal(note.canErase, true);
  w.move(CLEO, roomId);
  w.say(CLEO, "erase", { address: ADA, id: note.id });
  assert.equal(w.state().home!.notes, 5);
  w.say(ADA, "erase", { address: ADA, id: note.id });
  assert.equal(w.state().home!.notes, 4);
  w.say(ADA, "bookOpen", { open: false });
  sign("Closed?", CLEO);
  assert.equal(w.notice(CLEO), "bookClosed");
  assert.equal(cleanNote(`a\u0000‮ ${"x".repeat(500)}`).length, 140);
});

test("displays need a wall, furniture finds room and can be undone", () => {
  const w = world();
  const roomId = w.settle();
  w.at.set(ADA, { roomId, x: 6, z: 8 });
  w.say(ADA, "display", { kind: "photo", do: "here" });
  assert.equal(w.notice(ADA), "noWall");
  w.at.set(ADA, { roomId, x: 8, z: 1 });
  w.say(ADA, "display", { kind: "photo", do: "here" });
  assert.deepEqual(w.state().home!.displays.photo, { x: 8, z: 1, dir: 1 });
  w.say(ADA, "display", { kind: "trophies", do: "off" });
  assert.equal(w.state().home!.displays.trophies, undefined);
  const before = w.blocks.size;
  w.say(ADA, "furnish", { piece: "plant", palette: "sea", turn: 0 });
  assert.equal(w.blocks.size, before + 2);
  w.say(ADA, "undo");
  assert.equal(w.blocks.size, before);
  w.move(ADA, HUB);
  w.say(ADA, "furnish", { piece: "plant", palette: "sea", turn: 0 });
  assert.equal(w.notice(ADA), "notAtHome");
});

test("photos come from places everybody may see, and only the owner's own can hang", () => {
  const w = world();
  w.settle();
  w.settle(BOB);
  const bobs = w.state(BOB).photos[0]!.id;
  w.say(ADA, "hang", { id: bobs });
  assert.notEqual(w.state().home!.photo, bobs);
  w.say(ADA, "dropPhoto", { id: bobs });
  assert.equal(w.state(BOB).photos.length, 1);
  w.at.set(ADA, { roomId: "secret", x: 0, z: 0 });
  w.say(ADA, "photo");
  assert.equal(w.notice(ADA), "photoNotHere");
  w.at.set(ADA, { roomId: HUB, x: 0, z: 0 });
  for (let i = 0; i < 12; i++) w.say(ADA, "photo");
  assert.equal(w.notice(ADA), "albumFull");
  assert.equal(w.state().photos.length, 12);
  w.say(ADA, "dropPhoto", { id: w.state().home!.photo });
  assert.equal(w.state().home!.photo, null);
});

test("pins keep only what the player really has; a visit gives a key", () => {
  const w = world();
  const roomId = w.settle();
  w.say(ADA, "pins", { kind: "trophies", ids: ["a2", "a2", "nope"] });
  assert.deepEqual(w.state().trophies.chosen, ["a2"]);
  w.say(ADA, "pins", { kind: "trophies", ids: null });
  assert.equal(w.state().trophies.auto, true);
  w.move(BOB, roomId);
  assert.deepEqual(w.state(BOB).souvenirs.all[0], { id: `key:${ADA}`, kind: "key", name: "ADA" });
});

test("guests and floods get nothing done", () => {
  const w = world();
  w.homes.handle("guest:abc", { type: "homes", a: "create", layout: "cabin", palette: "sea", name: "X" });
  assert.equal(w.rooms.size, 0);
  for (let i = 0; i < 40; i++) w.homes.handle(CLEO, { type: "homes", a: "state" });
  assert.equal(w.notice(CLEO), "tooFast");
  assert.ok(w.sent.filter((s) => s.to === CLEO && s.msg.op === "state").length < 30);
});

test("a full disk does not keep anybody out of a home", (t) => {
  const w = world();
  const roomId = w.settle();
  w.say(ADA, "door", { door: "friendsIn" });
  t.mock.method(console, "error", () => {});
  connectedDb().pragma("query_only = ON");
  w.say(BOB, "enter", { address: ADA });
  assert.equal(w.at.get(BOB)!.roomId, roomId);
  assert.ok(w.last(BOB, "here")!.home);
});

test("a die in a picture is as small as in the room", () => {
  const die = { passable: true, die: { face: 3, homeX: 1, homeZ: 1 } } as Parameters<typeof sceneBlock>[3];
  assert.deepEqual(sceneBlock(1, 1, 0, die, 0xffffff), [1, 1, 0, 0, 3, 0xffffff, 70, 0]);
});

test("without homes nothing is sent or done, and a private home still does not open by its code", () => {
  const w = world();
  const roomId = w.settle();
  w.say(BOB, "knock", { address: ADA });
  assert.ok(w.last(ADA, "knock"));
  for (const a of [ADA, BOB]) w.closed.add(a);
  w.homes.accessChanged();
  w.sent.length = 0;
  w.say(ADA, "code", { roomId, open: true });
  w.say(BOB, "knock", { address: ADA });
  w.homes.entered(ADA, roomId);
  assert.deepEqual(w.sent, []);
  assert.equal(w.homes.mayEnter(roomId, BOB), false);
  assert.equal(w.homes.mayEnter(roomId, ADA), true);
  assert.equal(w.homes.extraRooms(ADA), 1, "the room they have stays theirs");
  w.homes.refused(roomId, BOB);
  assert.equal(w.notice(BOB), "doorLocked");
  assert.equal(w.last(BOB, "card"), undefined);

  // Open to one of the two: to them the other has no home.
  w.closed.delete(BOB);
  w.say(BOB, "card", { address: ADA });
  assert.equal(w.last(BOB, "card")!.state, "none");
  w.closed.clear();
  w.homes.entered(ADA, roomId);
  assert.equal(w.last(ADA, "here")!.home!.mine, true);
  w.say(BOB, "knock", { address: ADA });
  assert.ok(w.last(ADA, "knock"), "the ended knock did not cost them a wait");
});

test("a first home asks at the door of everybody while there are no friends", () => {
  const w = world();
  w.friendsOpen.on = false;
  w.settle();
  assert.equal(w.state().home!.door, "everyone");
  w.friendsOpen.on = true;
  w.settle(BOB);
  assert.equal(w.state(BOB).home!.door, "friends");
});

test("somebody blocked everywhere finds the door closed, also as a friend, and cannot sign", () => {
  const w = world();
  const roomId = w.settle();
  w.say(ADA, "door", { door: "friendsIn" });
  assert.equal(w.homes.mayEnter(roomId, BOB), true);
  w.blockedBy.add(`${ADA}|${BOB}`);
  assert.equal(w.homes.mayEnter(roomId, BOB), false);
  w.say(BOB, "knock", { address: ADA });
  assert.equal(w.last(BOB, "card")!.state, "closed");
  assert.equal(w.last(ADA, "knock"), undefined);
  w.move(BOB, roomId);
  w.say(BOB, "sign", { address: ADA, text: "hello" });
  assert.equal(w.notice(BOB), "bookClosed");
});
