/** The Experience Hall: lobbies with invites, runs alone and with others, people who watch, the way back, and the boards. */
import "./openConnected.js";
import assert from "node:assert/strict";
import test from "node:test";
import { HALL_GAMES } from "../src/hall/catalog.js";
import { ExperienceHall, type HallBoard, type HallHost, type HallSpot } from "../src/hall/hall.js";
import { SIDE, colorCall, makeRound } from "../src/hall/colorCall.js";
import { seeded } from "../src/hall/random.js";
import { EXPERIENCE_HALL_ROOM_ID, HALL_DOORWAYS } from "../src/hall/rooms.js";
import type { KeptLine } from "../src/hall/kept.js";
import { withNews, type State } from "../src/hall/shared/news.js";
import { HallStore } from "../src/hall/store.js";
import { connectedDb } from "../src/connected/database.js";
import type { HallMessage, HallRun } from "../src/hall/wire.js";

type Kind = HallMessage["kind"];
const GAME = "color-call";
let names = 0;

/** A world with rooms, where people are where they are put. */
function world() {
  let now = Date.UTC(2026, 11, 29, 12);
  let key = 0;
  const at = new Map<string, HallSpot>();
  const rooms = new Map<string, Set<string>>();
  const busy = new Set<string>();
  const apart = new Set<string>();
  const bubbles: string[][] = [];
  const shut = new Set<string>();
  /** Closed for everybody. */
  const closed = new Set<string>();
  const inbox = new Map<string, HallMessage[]>();
  const recorded: Array<{ roomId: string; at: number; line: KeptLine }> = [];
  const host: HallHost = {
    now: () => now,
    key: () => `k${++key}`,
    open: (a, game) => !shut.has(a) && !(game && closed.has(game)),
    letsGuests: () => true,
    doorway: (game) => !closed.has(game),
    name: (a) => a.toLowerCase(),
    send: (a, m) => void inbox.set(a, [...(inbox.get(a) ?? []), m]),
    records: () => true,
    record: (roomId, line) => void recorded.push({ roomId, at: now, line }),
    where: (a) => at.get(a) ?? null,
    busy: (a) => busy.has(a),
    apart: (a, b) => apart.has(`${a} ${b}`) || apart.has(`${b} ${a}`),
    bubble: (r, a, text) => void bubbles.push([r, a, text]),
    people: (r) => [...at].flatMap(([a, s]) => (s.roomId === r ? [a] : [])),
    lay: (r, l) => void rooms.set(r, new Set(l.floor.map((t) => `${t.x},${t.z}`))),
    paint: (r, tiles) => {
      for (const t of tiles) {
        if (t.rgb === null) rooms.get(r)!.delete(`${t.x},${t.z}`);
        else rooms.get(r)!.add(`${t.x},${t.z}`);
      }
    },
    clear: (r) => void rooms.delete(r),
    bring: (a, to) => go(a, to),
    back: (a, to, door) => {
      go(a, to ?? { roomId: "chamber", x: 0, z: 0 });
      if (door) leaps.push([a, door]);
    },
    bounceBack: (a, door) => void leaps.push([a, door]),
    boardChanged: () => void boards.push(hall.board(HALL_GAMES[0]!)),
    scored: (a) => void scores.push(a),
    put: (r, a, t) => void at.set(a, { roomId: r, ...t }),
    log: () => {},
  };
  /** Who came out of which banner. */
  const leaps: string[][] = [];
  const boards: HallBoard[] = [];
  const scores: string[] = [];
  const store = new HallStore();
  const hall = new ExperienceHall(host, store);
  function go(a: string, to: HallSpot): void {
    if (at.get(a)?.roomId !== to.roomId) hall.arrive(a, to.roomId);
    at.set(a, { ...to });
  }
  const last = <K extends Kind>(a: string, kind: K) => inbox.get(a)?.findLast((m) => m.kind === kind) as Extract<HallMessage, { kind: K }> | undefined;
  const run = (ms: number): void => {
    for (const end = now + ms; now < end; now += 50) hall.tick(now);
  };
  return {
    leaps, boards, scores, apart, bubbles,
    hall, store, at, rooms, busy, shut, closed, inbox, recorded, last, run, go,
    say: (a: string, msg: object) => hall.message(a, { type: "hall", ...msg }),
    /** Somebody new in a room. */
    person(roomId = "chamber", x = 1): string {
      const a = `P${++names}`;
      at.set(a, { roomId, x, z: 2 });
      return a;
    },
    note: (a: string) => last(a, "note")?.note,
    phase: (a: string) => last(a, "run")?.run?.phase ?? null,
    lobby: (a: string) => last(a, "lobby")?.lobby ?? null,
    pass: (ms: number) => void (now += ms),
    now: () => now,
    /** Off the floor when the round ends, so they fall. */
    jump(a: string): void {
      const s = at.get(a)!;
      s.x = 99;
      hall.walked(a, [{ x: 99, z: 0 }]);
    },
  };
}
type World = ReturnType<typeof world>;

const play = (w: World, a: string, mode: string): void => w.say(a, { op: "play", game: GAME, mode });
/** From choosing it to walking. */
function begin(w: World, ...all: string[]): void {
  for (const a of all) w.say(a, { op: "ready" });
  for (let i = 0; i < 42 && all.some((a) => w.phase(a) !== "go"); i++) w.run(100);
  w.run(200);
  for (const a of all) assert.equal(w.phase(a), "go");
}

test("alone: a room of its own, a result, another go in the same room, and back to the same spot", () => {
  const w = world();
  const a = w.person("abc123", 7);
  play(w, a, "alone");
  const { roomId } = w.at.get(a)!;
  assert.match(roomId, /^xp-/);
  assert.equal(w.rooms.get(roomId)!.size, SIDE * SIDE);
  assert.deepEqual([w.phase(a), w.hall.holds(a), w.hall.isPlaying(a)], ["gather", true, true]);
  begin(w, a);
  assert.equal(w.hall.holds(a), false);
  w.jump(a);
  w.run(12_000);
  const { run } = w.last(a, "run")!;
  assert.deepEqual([run!.phase, run!.results!.rows.map((r) => r.points)], ["over", [0]]);
  assert.deepEqual([w.hall.isPlaying(a), w.hall.inRun(a)], [false, true]);

  play(w, a, "alone");
  w.run(100);
  assert.deepEqual([w.at.get(a)!.roomId, w.phase(a), w.rooms.get(roomId)!.size], [roomId, "ready", SIDE * SIDE]);
  assert.notEqual(w.last(a, "run")!.run!.id, run!.id);

  w.say(a, { op: "leave" });
  w.run(100);
  assert.deepEqual([w.at.get(a), w.phase(a), w.rooms.size], [{ roomId: "abc123", x: 7, z: 2 }, null, 0]);
});

/** Through the banner `door` into the lobby of the game. */
function leap(w: World, a: string, door = "banner1"): void {
  assert.equal(w.hall.enter(a, HALL_GAMES[0]!, door), null);
  w.run(1100);
  assert.deepEqual([w.phase(a), w.lobby(a)?.door], ["choose", door]);
}

test("through a banner: they are seen to jump, choose in the lobby of the game, and come out of it again", () => {
  const w = world();
  const a = w.person("abc123", 7);
  assert.equal(w.hall.enter(a, HALL_GAMES[0]!, "banner1"), null);
  assert.deepEqual([w.hall.isPlaying(a), w.hall.inRun(a), w.hall.holds(a), w.at.get(a)!.roomId], [true, true, true, "abc123"], "still in the air");
  assert.equal(w.hall.enter(a, HALL_GAMES[0]!, "banner1"), "busy");
  w.run(1100);
  const { roomId } = w.at.get(a)!;
  assert.match(roomId, /^xp-/);
  const { run } = w.last(a, "run")!;
  assert.deepEqual([run!.phase, run!.watching, run!.door, run!.view.round], ["choose", true, "banner1", 1]);
  assert.deepEqual([w.last(a, "games")!.games[0]!.playing, w.last(a, "boards")!.game], [0, GAME], "what stands on each way to play");
  // Nothing goes on yet, so nothing is given up. They walk about beside the floor.
  assert.deepEqual([w.hall.isPlaying(a), w.hall.inRun(a), w.hall.holds(a), onStand(w, a)], [false, true, false, true]);
  w.run(400_000);
  assert.equal(w.phase(a), "choose");

  play(w, a, "alone");
  assert.notEqual(w.at.get(a)!.roomId, roomId, "alone in a room of their own");
  begin(w, a);
  assert.deepEqual([w.rooms.has(roomId), w.last(a, "run")!.run!.door], [false, "banner1"]);
  w.jump(a);
  w.run(12_000);
  assert.equal(w.phase(a), "over");
  // Another way to play, from the results.
  w.say(a, { op: "choose" });
  w.run(100);
  assert.deepEqual([w.phase(a), w.lobby(a)?.door, w.rooms.size, w.rooms.get(w.at.get(a)!.roomId)!.size >= SIDE * SIDE], ["choose", "banner1", 1, true]);
  assert.deepEqual(w.leaps, []);
  w.say(a, { op: "leave" });
  w.run(100);
  assert.deepEqual([w.at.get(a), w.leaps, w.phase(a), w.lobby(a), w.rooms.size], [{ roomId: "abc123", x: 7, z: 2 }, [[a, "banner1"]], null, null, 0]);
});

test("a game with others: one invites, others join from where they are, and only the one who invited can start it", () => {
  const w = world();
  const [a, b, c, there, far] = [w.person("one", 7), w.person("two"), w.person("one"), w.person("one"), w.person("three")];
  play(w, a, "together");
  const { roomId } = w.at.get(a)!;
  const mine = () => w.lobby(a)!.invites[0]!;
  assert.deepEqual([mine().players, mine().mine, mine().joined, w.lobby(a)!.min, w.lobby(a)!.max], [[{ address: a, name: a.toLowerCase() }], true, true, 2, 8]);
  // Where they came from everybody hears of it, and nobody else does.
  assert.deepEqual([w.last(c, "invite")!.invite!.players.length, w.last(c, "invite")!.invite!.game, w.last(far, "invite")], [1, GAME, undefined]);
  w.say(a, { op: "start" });
  w.run(60_000);
  assert.equal(w.phase(a), "choose", "it takes two, and there is no clock");

  // Whoever wants to play with others comes to those who wait already.
  play(w, b, "together");
  assert.deepEqual([w.at.get(b)!.roomId, w.lobby(b)!.invites.length, w.lobby(b)!.invites[0]!.joined], [roomId, 1, true]);
  // Whoever only comes to look sees the invite as well, and it is up to them.
  leap(w, far);
  assert.deepEqual([w.at.get(far)!.roomId, w.lobby(far)!.invites.map((i) => i.joined)], [roomId, [false]]);
  w.say(c, { op: "join", id: mine().id });
  assert.deepEqual([mine().players.map((p) => p.address), w.at.get(c)!.roomId, w.hall.live()[0]!.waiting], [[a, b, c], roomId, 3]);
  assert.deepEqual([w.lobby(b)!.invites[0]!.joined, w.lobby(b)!.invites[0]!.mine], [true, false]);
  w.say(b, { op: "start" });
  w.run(500);
  assert.equal(w.phase(b), "choose", "not theirs to start");
  // Coming and going keeps nobody waiting.
  for (let i = 0; i < 4; i++) {
    w.say(b, { op: "quit" });
    w.run(1000);
    w.say(b, { op: "join", id: mine().id });
    w.run(1000);
  }
  w.say(a, { op: "start" });
  w.run(100);
  assert.deepEqual([a, b, c].map((p) => [w.phase(p), w.at.get(p)!.roomId, onStand(w, p)]), [a, b, c].map(() => ["ready", roomId, false]));
  assert.deepEqual([w.lobby(a)!.invites, w.last(there, "invite")!.invite], [[], null]);
  begin(w, a, b, c);
  w.say(b, { op: "leave" });
  assert.equal(w.at.get(b)!.roomId, "two");
});

test("an invite passes on when its owner goes, and when they do nothing while others wait", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  invite(w, a, b, c);
  const owner = () => w.lobby(c)!.invites[0]!.players[0]!.address;
  w.say(a, { op: "quit" });
  assert.deepEqual([owner(), w.lobby(b)!.invites[0]!.mine, w.lobby(a)!.invites[0]!.joined], [b, true, false]);
  w.run(55_000);
  w.hall.stirred(c);
  w.run(4000);
  assert.equal(owner(), b);
  w.run(2000);
  assert.equal(owner(), c, "the one who is awake");
  // Nobody else is: then it stays where it is.
  w.run(200_000);
  assert.equal(owner(), c);
  w.at.delete(c);
  w.hall.disconnect(c);
  w.run(11_000);
  assert.deepEqual(w.lobby(b)!.invites[0]!.players.map((p) => p.address), [b]);
});

test("invites are refused when they are gone, full, or from somebody one keeps away from", () => {
  const w = world();
  const all = Array.from({ length: 9 }, () => w.person());
  const [a, last] = [all[0]!, all[8]!];
  invite(w, ...all.slice(0, 8));
  const { id } = w.lobby(a)!.invites[0]!;
  w.say(last, { op: "join", id });
  assert.deepEqual([w.note(last), w.at.get(last)!.roomId], ["full", "chamber"]);
  // Nobody is told about one that has no place left.
  w.run(1100);
  assert.equal(w.last(last, "invite")!.invite, null);
  w.say(last, { op: "join", id: 77 });
  assert.equal(w.note(last), "gone");
  w.say(all[7]!, { op: "quit" });
  w.apart.add(`${last} ${a}`);
  w.say(last, { op: "join", id });
  assert.equal(w.at.get(last)!.roomId, "chamber");
  // They do not see it, so they invite others themselves.
  play(w, last, "together");
  assert.deepEqual(w.lobby(last)!.invites.map((i) => i.mine), [true]);
  assert.deepEqual(w.lobby(a)!.invites.map((i) => i.mine), [true]);
});

test("everybody else in the lobby watches, walks about and cheers, and whoever is out joins them", () => {
  const w = world();
  const [a, b, c] = [w.person("one"), w.person("two"), w.person("three")];
  leap(w, c);
  pair(w, a, b);
  const { roomId } = w.at.get(a)!;
  const seen = () => w.last(c, "run")!.run!;
  assert.deepEqual([w.at.get(c)!.roomId, seen().phase, seen().watching, seen().players.map((p) => p.me), seen().door], [roomId, "go", true, [false, false], "banner1"]);
  assert.deepEqual([w.hall.isPlaying(c), w.hall.holds(c), w.last(a, "run")!.run!.watching], [false, false, undefined]);
  // Only those who play get it next to the game. Everybody sees it over their head.
  w.say(c, { op: "cheer", cheer: 1 });
  w.say(c, { op: "cheer", cheer: 99 });
  w.say(a, { op: "cheer", cheer: 1 });
  assert.deepEqual(w.bubbles, [[roomId, c, "🎉"]]);
  assert.deepEqual([w.last(a, "cheer")!.cheer, w.last(a, "cheer")!.name, w.last(c, "cheer")], [1, c.toLowerCase(), undefined]);
  for (let i = 0; i < 20; i++) w.say(c, { op: "cheer", cheer: 0 });
  assert.ok(w.bubbles.length <= 6, "not without an end");

  w.jump(b);
  stay(w, a);
  w.run(1600);
  assert.ok(onStand(w, b), "beside the floor");
  assert.notDeepEqual(w.at.get(b), w.at.get(c));
  w.say(b, { op: "cheer", cheer: 2 });
  assert.equal(w.last(a, "cheer")!.address, b);
  assert.deepEqual([seen().phase, seen().results!.rows[0]!.address, seen().results!.standing], ["over", a, null]);
  // Then the floor is whole again, and whoever still stands on it goes back to the others.
  w.run(7000);
  assert.deepEqual([seen().phase, seen().players.length, onStand(w, a), w.phase(a)], ["choose", 0, true, "over"]);
  assert.ok(w.rooms.get(roomId)!.size >= SIDE * SIDE);
  w.run(60_000);
  assert.deepEqual([w.phase(a), w.at.get(a)!.roomId, w.hall.inRun(a)], ["choose", roomId, true], "nobody is sent away from the lobby");
});

test("a second group gets a floor of its own, and newcomers go where something is going on", () => {
  const w = world();
  const [a, b, c, d, e] = [w.person(), w.person(), w.person(), w.person(), w.person()];
  pair(w, a, b);
  invite(w, c, d);
  const first = w.at.get(a)!.roomId;
  assert.equal(w.at.get(c)!.roomId, first);
  w.say(c, { op: "start" });
  w.run(100);
  assert.deepEqual([w.at.get(c)!.roomId === first, w.at.get(c)!.roomId === w.at.get(d)!.roomId, w.phase(c)], [false, true, "gather"]);
  begin(w, c, d);
  assert.equal(w.phase(a), "go");
  assert.equal(w.hall.enter(e, HALL_GAMES[0]!, "banner1"), null);
  w.run(1100);
  assert.deepEqual([w.phase(e), w.last(e, "run")!.run!.watching, [first, w.at.get(c)!.roomId].includes(w.at.get(e)!.roomId)], ["go", true, true]);
});

test("again after a game with others: whoever wants to first invites, and the next ones are in", () => {
  const w = world();
  const [a, b, c] = [w.person("one"), w.person("two"), w.person("three")];
  leap(w, c);
  pair(w, a, b);
  w.jump(b);
  stay(w, a);
  w.run(2000);
  assert.equal(w.phase(a), "over");
  play(w, b, "together");
  assert.deepEqual([w.lobby(b)!.invites.map((i) => i.players.length), w.lobby(a)!.invites[0]!.joined], [[1], false]);
  play(w, a, "together");
  assert.deepEqual(w.lobby(c)!.invites.map((i) => i.players.map((p) => p.address)), [[b, a]]);
  // At once, although the last one is still to be seen on the floor.
  w.say(b, { op: "start" });
  w.run(100);
  assert.deepEqual([w.phase(a), w.phase(c), w.last(c, "run")!.run!.players.length], ["ready", "ready", 2]);
  begin(w, a, b);
  w.say(a, { op: "leave" });
  assert.equal(w.at.get(a)!.roomId, "one");
});

test("games with a world of their own have a lobby too, and can be watched from there", () => {
  const w = world();
  const [a, b, c] = [w.person("one"), w.person("two"), w.person("three")];
  w.say(a, { op: "play", game: "crossfire", mode: "together" });
  for (const p of [b, c]) w.hall.enter(p, HALL_GAMES.find((g) => g.id === "crossfire")!, "x");
  w.run(1100);
  const lobby = w.at.get(c)!.roomId;
  assert.deepEqual([w.lobby(c)!.game, w.phase(c), w.lobby(c)!.invites.length], ["crossfire", null, 1]);
  w.say(b, { op: "join", id: w.lobby(b)!.invites[0]!.id });
  w.say(a, { op: "start" });
  w.run(100);
  const { roomId } = w.at.get(a)!;
  assert.deepEqual([roomId === lobby, w.at.get(b)!.roomId, w.at.get(c)!.roomId], [false, roomId, lobby]);
  begin(w, a, b);
  const [run] = w.lobby(c)!.runs;
  assert.deepEqual(run!.players.map((p) => p.address), [a, b]);
  w.say(c, { op: "watch", id: run!.id });
  w.run(500);
  assert.deepEqual([w.phase(c), w.last(c, "run")!.run!.watching, w.last(c, "run")!.run!.players.some((p) => p.me)], ["go", true, false]);
  w.say(c, { op: "cheer", cheer: 0 });
  assert.deepEqual([w.last(a, "cheer")!.address, w.bubbles.at(-1)![0]], [c, lobby]);
  w.say(c, { op: "unwatch" });
  assert.equal(w.phase(c), null);
  w.say(c, { op: "watch", id: run!.id });
  // Whoever is left alone goes on to the results, and from there back to the lobby.
  w.say(b, { op: "leave" });
  w.run(500);
  assert.deepEqual([w.phase(a), w.last(a, "run")!.run!.results!.dropped, w.phase(c)], ["over", true, "over"]);
  w.say(a, { op: "choose" });
  w.run(200);
  assert.deepEqual([w.at.get(a)!.roomId, w.phase(a), w.phase(c), w.rooms.has(roomId)], [lobby, null, null, false]);
});

test("whoever does not get in after all comes out of the banner again, where they stood", () => {
  const w = world();
  const [a, b, c, d, guest] = [w.person(), w.person(), w.person(), w.person(), "guest:1"];
  w.at.set(guest, { roomId: "chamber", x: 0, z: 0 });
  w.shut.add(guest);
  assert.deepEqual([w.hall.enter(guest, HALL_GAMES[0]!, "x"), w.hall.enter("nobody", HALL_GAMES[0]!, "x")], ["off", "off"]);
  w.busy.add(a);
  assert.equal(w.hall.enter(a, HALL_GAMES[0]!, "x"), "busy");
  w.busy.delete(a);
  for (const p of [a, b, c, d]) assert.equal(w.hall.enter(p, HALL_GAMES[0]!, "x"), null);
  // Something else took them, the switch, the line, and another room: all while they are in the air.
  w.busy.add(a);
  w.shut.add(b);
  w.hall.disconnect(c);
  w.go(d, { roomId: "abc", x: 1, z: 1 });
  w.run(1500);
  assert.deepEqual([w.leaps, w.note(b)], [[[a, "x"], [b, "x"]], "gameClosed"]);
  for (const p of [a, b, c, d]) assert.deepEqual([w.phase(p), w.hall.inRun(p), w.at.get(p)!.roomId.startsWith("xp-")], [null, false, false]);
  assert.equal(w.rooms.size, 0);
});

test("the banner shows who is in the game and the most points, and hears of every point", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  w.store.addBest(GAME, "TOP", 9000, 1);
  w.run(1100);
  assert.deepEqual(w.boards.at(-1), { people: [], best: { address: "TOP", name: "top", points: 9000 } });
  leap(w, a);
  play(w, b, "alone");
  w.run(1100);
  assert.deepEqual(w.boards.at(-1)!.people, [a, b].map((p) => ({ address: p, name: p.toLowerCase() })), "in the lobby or in a run");
  const told = w.boards.length;
  w.run(2000);
  assert.equal(w.boards.length, told, "only when something is new");
  play(w, a, "alone");
  w.run(1100);
  stay(w, a);
  w.run(300);
  assert.deepEqual([...new Set(w.scores)], [a]);
  w.hall.disconnect(a);
  w.run(1100);
  assert.deepEqual(w.boards.at(-1)!.people.map((p) => p.address), [b]);
});

test("nobody has to press anything after a result: they go back by themselves", () => {
  const w = world();
  const a = w.person();
  play(w, a, "alone");
  begin(w, a);
  w.jump(a);
  w.run(70_000);
  assert.deepEqual([w.at.get(a)!.roomId, w.rooms.size], ["chamber", 0]);
});

/** The first one invites, and the others are in. */
function invite(w: World, ...all: string[]): void {
  gather(w, GAME, ...all);
}
function gather(w: World, game: string, ...all: string[]): void {
  const [a, ...more] = all as [string, ...string[]];
  // Everybody else may have an invite already.
  w.say(a, { op: "play", game, mode: "together" });
  if (!w.lobby(a)!.invites.some((i) => i.mine)) w.say(a, { op: "play", game, mode: "together" });
  const { id } = w.lobby(a)!.invites.find((i) => i.mine)!;
  for (const p of more) w.say(p, { op: "join", id });
  assert.equal(w.lobby(a)!.invites.find((i) => i.mine)!.players.length, all.length);
}

/** Two who play against each other. */
function pair(w: World, ...who: string[]): string[] {
  const all = who.length ? who : [w.person("one"), w.person("two")];
  invite(w, ...all);
  w.say(all[0]!, { op: "start" });
  begin(w, ...all);
  return all;
}

/** Beside the floor, where nobody plays. */
function onStand(w: World, a: string): boolean {
  const { x, z } = w.at.get(a)!;
  return (x < -5 && z <= 4) || (z < -5 && x <= 4);
}

/** Through the first round, whatever holds in it: remember the colors, and go when one is called. */
function stay(w: World, a: string): void {
  const { roomId } = w.at.get(a)!;
  const view = () => w.last(a, "run")!.run!.view;
  let colors = "";
  for (let now = view(); now.step !== "drop"; w.run(50), now = view()) {
    if (now.step === "look") colors = now.cells;
    if (now.step !== "move") continue;
    const i = colors.indexOf(String(now.call));
    w.at.set(a, { roomId, x: (i % SIDE) - 4, z: Math.floor(i / SIDE) - 4 });
  }
}

test("with others: who falls is out, the last one wins, and wins are counted", () => {
  const w = world();
  const [a, b] = pair(w) as [string, string];
  assert.equal(w.last(a, "run")!.run!.view.round, 1);
  w.jump(b);
  stay(w, a);
  w.run(2000);
  const { results } = w.last(a, "run")!.run!;
  assert.deepEqual(results!.rows.map((r) => [r.address, r.name, r.place, r.me, r.steps]), [[a, a.toLowerCase(), 1, true, 1], [b, b.toLowerCase(), 2, false, 0]]);
  assert.equal(results!.trail.length, 1);
  assert.deepEqual([w.store.winsOf(GAME, a)!.points, w.store.winsOf(GAME, b)], [1, null]);
  w.say(b, { op: "leave" });
  assert.equal(w.at.get(b)!.roomId, "two");
});

type Told = State<HallRun> & { at: number };
/** What a recording has of a room, put together line by line, as session replay does it. */
function reader(): (line: { at: number; line: KeptLine }) => Told | null {
  let is: State<HallRun> | null = null;
  let n = -1;
  return ({ at, line }) => {
    if (line.type === "hallCheer" || line.type === "hallAct") return null;
    if (line.type === "hallRun") is = { run: line.run, ...(line.own && { own: line.own }) };
    else {
      assert.equal(line.n, n + 1, "nothing is missing");
      is = withNews(is, line.news) as State<HallRun>;
    }
    n = line.n!;
    return { ...is!, at };
  };
}
function kept(lines: Array<{ at: number; line: KeptLine }>): Told[] {
  const read = reader();
  return lines.flatMap((l) => read(l) ?? []);
}

test("a run is recorded whenever something happens in it, without names and for nobody in particular", () => {
  const w = world();
  const [a, b] = pair(w) as [string, string];
  const { roomId } = w.at.get(a)!;
  w.jump(b);
  stay(w, a);
  w.run(2000);
  assert.ok(w.recorded.every((r) => r.roomId === roomId));
  assert.deepEqual(w.recorded.map((r) => r.line.type).slice(0, 3), ["hallRun", "hallNews", "hallNews"], "all of it once, then what is new");
  const states = kept(w.recorded);
  const runs = states.map((r) => r.run);
  assert.deepEqual([...new Set(runs.map((r) => r.phase))], ["ready", "go", "over"]);
  assert.deepEqual([...new Set(runs.filter((r) => r.phase === "go").map((r) => r.view.step))], ["look", "move", "show", "drop"]);
  for (const r of runs) for (const p of [...r.players, ...(r.results?.rows ?? [])]) assert.deepEqual([p.name, p.me], ["", false]);
  const { results } = runs.at(-1)!;
  assert.deepEqual([results!.rows.length, results!.record, results!.standing], [2, false, null], "what only one of them is told is not for everybody");
  assert.deepEqual(states.at(-1)!.own, [{ a, standing: w.last(a, "run")!.run!.results!.standing }], "it stands beside it");
  // A recording can begin at any time, and knows at once how things stand.
  const { type, n, run, own } = w.hall.recording(roomId) as Extract<KeptLine, { type: "hallRun" }>;
  const last = states.at(-1)!;
  assert.deepEqual([type, run.phase, run.players, run.results, own], ["hallRun", "over", last.run.players, last.run.results, last.own]);
  assert.equal(n, (w.recorded.at(-1)!.line as { n: number }).n, "what comes next is about this");
  // Players hear about a run now and then even if nothing happened. The recording has no need for that.
  const before = w.recorded.length;
  const heard = w.inbox.get(a)!.length;
  w.run(8000);
  assert.ok(w.inbox.get(a)!.length > heard);
  assert.equal(w.recorded.length, before + 1);
  const now = w.hall.recording(roomId) as Extract<KeptLine, { type: "hallRun" }>;
  assert.deepEqual([kept(w.recorded).at(-1)!.run.phase, kept(w.recorded).at(-1)!.run.players, now.run.phase], ["choose", [], "choose"], "the floor is whole again");
  assert.equal(w.hall.recording("chamber"), null);
});

test("a recording says when somebody went away from the end, which may be long after the floor was free again", () => {
  const w = world();
  const [a, b] = pair(w) as [string, string];
  w.jump(b);
  stay(w, a);
  w.run(9000);
  assert.deepEqual([w.phase(a), kept(w.recorded).at(-1)!.run.phase], ["over", "choose"]);
  const before = w.recorded.length;
  w.say(b, { op: "leave" });
  w.run(9000);
  assert.deepEqual(w.recorded.slice(before).map((r) => r.line), [{ type: "hallAct", address: b, act: { a: "left", run: 1 } }], "and the end does not come back on the floor");
});

/** The others on the board did not play here: a recording does not say who they are. */
const unnamed = (r: NonNullable<HallRun["results"]>): NonNullable<HallRun["results"]> => ({ ...r, ...(r.climb && { climb: { ...r.climb, rows: r.climb.rows.map((c) => ({ ...c, name: "" })) } }) });

test("a recording has all that the one who plays is told, also what they are told again later", () => {
  // The clock goes on by itself, and how far the game has heard of them is for their screen only.
  const plain = ({ door, leftMs, players, view: { t, heard, ...view }, results, ...run }: HallRun & { view: { t?: number; heard?: number } }): object => {
    const who = <T extends object>(p: T): T => ({ ...p, name: "", me: false });
    return { ...run, view: { ...view, leftMs: 0 }, players: players.map(who), ...(results && { results: unnamed({ ...results, rows: results.rows.map(who) }) }) };
  };
  for (const game of ["color-call", "crossfire", "long-run", "vault", "slide", "hidden-path", "paint-rush", "blend-in"]) {
    const w = world();
    const a = w.person();
    w.say(a, { op: "play", game, mode: "alone" });
    const read = reader();
    let has: Told | null = null;
    for (let i = 0, done = 0, over = 0; i < 1500 && over < 80; i++) {
      w.run(100);
      for (; done < w.recorded.length; done++) has = read(w.recorded[done]!) ?? has;
      const told = w.last(a, "run")?.run;
      if (!told || !has) continue;
      if (told.phase === "over") over++;
      const own = has.own?.find((o) => o.a === a);
      assert.deepEqual(plain({ ...has.run, view: { ...has.run.view, ...own?.view } } as HallRun), JSON.parse(JSON.stringify(plain(told as HallRun))), `${game}, ${i}`);
    }
  }
});

test("the recording of a run alone has the result of the one who played", () => {
  const w = world();
  const a = w.person();
  play(w, a, "alone");
  begin(w, a);
  const { roomId } = w.at.get(a)!;
  w.jump(a);
  w.run(12_000);
  const mine = w.last(a, "run")!.run!.results!;
  const { results } = (w.hall.recording(roomId) as Extract<KeptLine, { type: "hallRun" }>).run;
  assert.deepEqual([results!.record, results!.standing], [mine.record, mine.standing]);
  assert.deepEqual(kept(w.recorded).at(-1)!.run.results, JSON.parse(JSON.stringify(results)));
});

for (const { id } of HALL_GAMES) {
  for (const mode of ["alone", "together"]) {
    test(`${id} ${mode}: a recording has all that each player was told, from the first moment to the picture at the end`, () => {
      const w = world();
      const all = mode === "alone" ? [w.person("one")] : [w.person("one"), w.person("two"), w.person("three")];
      if (mode === "alone") w.say(all[0]!, { op: "play", game: id, mode });
      else {
        gather(w, id, ...all);
        w.say(all[0]!, { op: "start" });
      }
      const { roomId } = w.at.get(all[0]!)!;
      for (const a of all) w.say(a, { op: "ready" });
      const rng = seeded(`${id} ${mode}`);
      const read = reader();
      let state: Told | null = null;
      let [lines, checked] = [0, 0];
      const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));
      const phases = new Set<string>();
      let own = 0;
      // Without a plan, so that everything happens that can: they fall, get caught, lose lives and points.
      for (let i = 0; i < 20 * 200 && !phases.has("over"); i++) {
        w.run(50);
        for (const a of all) if (i % 6 === 0 && rng.next() < 0.7) w.say(a, { op: "act", a: "hop", d: rng.int(4), n: i });
        if (id === "color-call" && i === 200) for (const a of all.slice(1)) w.jump(a);
        for (; lines < w.recorded.length; lines++) if (w.recorded[lines]!.roomId === roomId) state = read(w.recorded[lines]!) ?? state;
        // Said again without any news, only the time that is left is another.
        if (!state || state.at !== w.recorded.at(-1)!.at || state.at <= checked) continue;
        checked = state.at;
        phases.add(state.run.phase);
        for (const a of all) {
          const told = w.last(a, "run")!.run!;
          const mine = state.own?.find((o) => o.a === a);
          if (mine) own++;
          const { heard: _, t: _t, ...view } = plain(told.view) as Record<string, unknown>;
          const { heard: _h, t: _m, ...seen } = { ...state.run.view, ...mine?.view } as unknown as Record<string, unknown>;
          assert.deepEqual(seen, view);
          assert.deepEqual([state.run.id, state.run.phase], [told.id, told.phase]);
          assert.deepEqual(state.run.players, told.players.map((p) => ({ ...p, name: "", me: false })));
          if (told.results) {
            const { rows, ...results } = told.results;
            assert.deepEqual({ ...state.run.results, standing: mine?.standing ?? state.run.results!.standing }, plain(unnamed({ ...results, rows: rows.map((r) => ({ ...r, name: "", me: false })) })));
          }
        }
      }
      assert.ok(phases.has("go"));
      assert.equal(own > 0, mode === "together" && (id === "blend-in" || phases.has("over")), "only what differs is beside it");
    });
  }
}

test("what somebody does besides walking is recorded as well, and nothing else that they send", () => {
  const w = world();
  const a = w.person();
  w.say(a, { op: "play", game: "blend-in", mode: "alone" });
  begin(w, a);
  w.say(a, { op: "act", a: "hop", d: 1, at: 5, n: 1 });
  w.say(a, { op: "act", a: "point", w: 3, at: 5000, n: 2, text: "hello", x: "7" });
  w.say(a, { op: "act", a: "want", d: null, at: 5100 });
  w.say(a, { op: "act", a: "x".repeat(40) });
  w.say(a, { op: "act" });
  assert.deepEqual(w.recorded.map((r) => r.line).filter((l) => l.type === "hallAct"), [
    { type: "hallAct", address: a, act: { a: "point", w: 3, at: 5000 } },
    { type: "hallAct", address: a, act: { a: "want", d: null, at: 5100 } },
  ]);
});

test("whoever does not wait for the end to be complete did so in the recording too", () => {
  const w = world();
  const a = w.person();
  w.say(a, { op: "play", game: "crossfire", mode: "alone" });
  begin(w, a);
  w.say(a, { op: "act", a: "skip" });
  for (let i = 0; i < 1200 && w.phase(a) !== "over"; i++) w.run(100);
  for (const what of ["hop", "point", "skip"]) w.say(a, { op: "act", a: what });
  const lines = w.recorded.map((r) => r.line);
  const over = lines.findIndex((l) => l.type === "hallNews" && JSON.stringify(l.news).includes('"over"'));
  assert.ok(over > 0);
  assert.deepEqual(lines.slice(over + 1).filter((l) => l.type === "hallAct"), [{ type: "hallAct", address: a, act: { a: "skip" } }]);
});

test("an emoji for those who play is recorded once", () => {
  const w = world();
  const [a, b] = pair(w) as [string, string];
  const { roomId } = w.at.get(a)!;
  w.jump(b);
  stay(w, a);
  w.run(1600);
  w.say(b, { op: "cheer", cheer: 1 });
  assert.deepEqual(w.recorded.filter((r) => r.line.type === "hallCheer").map(({ roomId, line }) => ({ roomId, line })), [{ roomId, line: { type: "hallCheer", cheer: 1, address: b } }]);
});

test("a lost connection keeps its place for a while, then the game ends without a result", () => {
  const w = world();
  const [a, b] = pair(w) as [string, string];
  const { roomId } = w.at.get(b)!;
  w.at.delete(b);
  w.hall.disconnect(b);
  const back = w.hall.comeBack(b, roomId)!;
  assert.equal(back.roomId, roomId);
  assert.ok(Math.abs(back.x) <= 4 && Math.abs(back.z) <= 4);
  w.at.set(b, back);
  w.hall.arrive(b, roomId);
  assert.equal(w.phase(b), "go");

  // Both stand on something that holds until the second one is given up on.
  w.at.delete(b);
  w.hall.disconnect(b);
  w.hall.depart(b);
  w.run(100);
  assert.deepEqual([w.phase(a), w.last(a, "run")!.run!.results!.dropped], ["over", true]);
  assert.equal(w.store.winsOf(GAME, a), null);
});

test("after that they find the way back to where they were", () => {
  const w = world();
  const [a, b] = pair(w) as [string, string];
  const { roomId } = w.at.get(b)!;
  w.at.delete(b);
  w.hall.disconnect(b);
  w.run(16_000);
  assert.equal(w.hall.inRun(b), false);
  assert.equal(w.hall.comeBack(b, roomId)!.roomId, "two");
  assert.equal(w.hall.comeBack(a, "chamber"), null);
});

test("whoever goes before it begins is not waited for: the others are back in their invite", () => {
  const w = world();
  const [a, b, c] = [w.person("one"), w.person("two"), w.person("three")];
  invite(w, a, b);
  w.say(a, { op: "start" });
  w.run(200);
  assert.equal(w.phase(a), "ready");
  w.go(b, { roomId: "chamber", x: 0, z: 0 });
  w.run(100);
  assert.deepEqual([w.phase(a), onStand(w, a), w.lobby(a)!.invites.map((i) => [i.mine, i.players.length])], ["choose", true, [[true, 1]]]);
  w.say(c, { op: "join", id: w.lobby(a)!.invites[0]!.id });
  w.say(a, { op: "start" });
  begin(w, a, c);
  assert.deepEqual([w.lobby(b), w.hall.inRun(b)], [null, false]);
});

test("a lost connection keeps the place in a lobby and its invite for a while", () => {
  const w = world();
  const [a, b] = [w.person("one"), w.person("two")];
  invite(w, a, b);
  const { roomId } = w.at.get(b)!;
  w.at.delete(b);
  w.hall.disconnect(b);
  w.run(4000);
  w.say(a, { op: "start" });
  assert.equal(w.phase(a), "choose", "not without them");
  const back = w.hall.comeBack(b, roomId)!;
  assert.equal(back.roomId, roomId);
  w.at.set(b, back);
  w.hall.arrive(b, roomId);
  assert.deepEqual([w.lobby(b)!.invites[0]!.joined, w.phase(b)], [true, "choose"]);
  w.at.delete(b);
  w.hall.disconnect(b);
  w.run(11_000);
  assert.deepEqual([w.lobby(a)!.invites[0]!.players.length, w.hall.inRun(b), w.hall.comeBack(b, roomId)!.roomId], [1, false, "two"]);
});

test("the layout of the day is the same for everybody, and counts once", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  play(w, a, "daily");
  play(w, b, "daily");
  begin(w, a, b);
  assert.deepEqual(w.last(a, "run")!.run!.view.cells, w.last(b, "run")!.run!.view.cells);
  // Leaving in the middle uses it up too.
  w.say(a, { op: "leave" });
  play(w, a, "daily");
  assert.equal(w.note(a), "dailyDone");
  w.say(a, { op: "look" });
  const card = w.last(a, "games")!.games[0]!;
  assert.deepEqual([card.dailyDone, card.today, card.leader], [true, null, null]);
  // Another day, another layout.
  const before = w.last(b, "run")!.run!.view.cells;
  w.pass(86_400_000);
  play(w, a, "daily");
  begin(w, a);
  assert.notEqual(w.last(a, "run")!.run!.view.cells, before);
});

test("boards show names, who is ahead and where you are", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  const now = w.now();
  assert.equal(w.store.addBest(GAME, a, 9500, now), true);
  assert.equal(w.store.addBest(GAME, a, 9300, now), false);
  w.store.addBest(GAME, b, 9900, now + 1);
  w.store.addBest(GAME, c, 9500, now + 2);
  assert.deepEqual(w.store.bestOf(GAME, c), { points: 9500, place: 3, of: w.store.bestOf(GAME, a)!.of });
  w.store.addDaily(GAME, "2026-12-29", c, 700, now);
  w.store.addDaily(GAME, "2026-12-29", c, 900, now);
  w.store.addDaily(GAME, "2026-12-28", a, 650, now);
  w.say(a, { op: "boards", game: GAME });
  const { boards } = w.last(a, "boards")!;
  assert.deepEqual(boards.alone.slice(0, 3).map((r) => [r.name, r.points, r.me]), [
    [b.toLowerCase(), 9900, false], [a.toLowerCase(), 9500, true], [c.toLowerCase(), 9500, false],
  ]);
  assert.deepEqual([boards.daily[0]!.points, boards.yesterday!.name], [700, a.toLowerCase()]);
  assert.ok(!JSON.stringify(boards).includes("NQ"));
});

test("on the board of the day of Slide the rooms count, then the moves, then who was first", () => {
  const w = world();
  const [a, b, c, d] = [w.person(), w.person(), w.person(), w.person()];
  const now = w.now();
  const day = "2026-12-29";
  // What it was like before: other points, and not on this board.
  connectedDb().prepare("INSERT INTO hall_daily (game, day, wallet, points, at_ms) VALUES ('slide', ?, ?, 800, ?)").run(day, d, now);
  assert.equal(w.store.playedDaily("slide", day, d), false);
  w.store.addDaily("slide", day, a, 7, now, 41);
  w.store.addDaily("slide", day, b, 7, now + 1, 38);
  w.store.addDaily("slide", day, c, 7, now + 2, 41);
  w.store.addDaily("slide", day, d, 8, now + 3, 60);
  assert.deepEqual(w.store.dailyTop("slide", day).map((r) => [r.wallet, r.points, r.moves]), [[d, 8, 60], [b, 7, 38], [a, 7, 41], [c, 7, 41]]);
  assert.deepEqual(w.store.dailyOf("slide", day, c), { points: 7, moves: 41, place: 4, of: 4 });
  w.say(a, { op: "boards", game: "slide" });
  assert.deepEqual(w.last(a, "boards")!.boards.daily.slice(0, 2), [{ name: d.toLowerCase(), points: 8, moves: 60, me: false }, { name: b.toLowerCase(), points: 7, moves: 38, me: false }]);
  assert.ok(!("moves" in (w.last(a, "boards")!.boards.alone[0] ?? {})));
});

test("a run alone says what there is to beat, and who stands around it afterwards", () => {
  const w = world();
  const [a, top, next] = [w.person(), w.person(), w.person()];
  w.store.addBest("slide", top, 90, w.now());
  w.store.addBest("slide", next, 40, w.now());
  w.store.addBest("slide", a, 10, w.now());
  w.say(a, { op: "play", game: "slide", mode: "alone" });
  begin(w, a);
  assert.deepEqual(w.last(a, "run")!.run!.beat, { own: 10, top: 90 });
  const { game } = [...(w.hall as unknown as { runs: Set<{ game: { people: Map<string, { points: number }>; end(): void } }> }).runs][0]!;
  game.people.get(a)!.points = 95;
  game.end();
  w.run(300);
  const { climb } = w.last(a, "run")!.run!.results!;
  assert.deepEqual(climb, { from: 3, rows: [
    { name: a.toLowerCase(), points: 95, place: 1, me: true }, { name: top.toLowerCase(), points: 90, place: 2, me: false }, { name: next.toLowerCase(), points: 40, place: 3, me: false },
  ] });
});

test("coming out of the hall leads back in front of the doorway, and closing the hall sends everybody away", () => {
  const w = world();
  const door = HALL_DOORWAYS[0]!;
  const a = w.person();
  w.at.set(a, { roomId: EXPERIENCE_HALL_ROOM_ID, ...door.at });
  play(w, a, "alone");
  w.say(a, { op: "leave" });
  assert.deepEqual(w.at.get(a), { roomId: EXPERIENCE_HALL_ROOM_ID, ...door.front });
  play(w, a, "alone");
  w.shut.add(a);
  w.hall.accessChanged();
  assert.equal(w.at.get(a)!.roomId, "chamber");
  play(w, a, "alone");
  assert.equal(w.at.get(a)!.roomId, "chamber");
});

test("a run is never what its room was before", () => {
  // The first round of the free runs differs, or there would be nothing random about it.
  assert.notDeepEqual(makeRound("k1", 1, false).colors, makeRound("k2", 1, false).colors);
});

test("a game that is closed is gone for everybody, and the hall goes on without it", () => {
  const w = world();
  const [a, b, waiting, inHall] = [w.person("abc123"), w.person("abc123"), w.person(), w.person(EXPERIENCE_HALL_ROOM_ID)];
  w.hall.layHall();
  play(w, a, "alone");
  begin(w, a);
  play(w, waiting, "together");
  w.say(b, { op: "look" });
  w.hall.arrive(inHall, EXPERIENCE_HALL_ROOM_ID);
  assert.equal(w.last(inHall, "games")!.games.length, HALL_GAMES.length);
  w.at.set(inHall, { roomId: EXPERIENCE_HALL_ROOM_ID, ...HALL_DOORWAYS[0]!.at });

  w.closed.add(GAME);
  w.hall.accessChanged();
  assert.deepEqual([w.at.get(a)!.roomId, w.phase(a), w.note(a)], ["abc123", null, "gameClosed"]);
  assert.deepEqual([w.lobby(waiting), w.phase(waiting), w.at.get(waiting)!.roomId, w.last(b, "invite")?.invite ?? null], [null, null, "chamber", null]);
  // Whoever has the window open sees it go, and nobody is left standing in the wall.
  const { games, doorways } = w.last(b, "games")!;
  assert.deepEqual([games.length, doorways.length], [HALL_GAMES.length - 1, HALL_GAMES.length - 1]);
  assert.ok(!games.some((g) => g.id === GAME) && !doorways.some((d) => d.game === GAME));
  assert.deepEqual(w.at.get(inHall), { roomId: EXPERIENCE_HALL_ROOM_ID, ...HALL_DOORWAYS[0]!.front });

  w.inbox.clear();
  play(w, a, "alone");
  w.say(a, { op: "boards", game: GAME });
  assert.deepEqual([w.phase(a), w.note(a), w.last(a, "boards")], [null, "gameClosed", undefined]);
  w.closed.clear();
  w.hall.accessChanged();
  w.pass(5000);
  play(w, a, "alone");
  assert.equal(w.phase(a), "gather");
});

test("an error in a game ends that run and nothing else", (t) => {
  const said = t.mock.method(console, "error", () => {});
  const breaks: Record<string, (w: World, a: string) => void> = {
    tick: (w) => w.run(100),
    walked: (w, a) => w.hall.walked(a, [{ x: 0, z: 0 }]),
    holds: (w, a) => assert.equal(w.hall.holds(a), false),
    view: (w, a) => w.hall.arrive(a, w.at.get(a)!.roomId),
    leave: (w, a) => {
      w.say(a, { op: "leave" });
      assert.equal(w.at.get(a)!.roomId, "abc123");
      assert.equal(w.last(a, "run")!.run, null);
    },
    spot: (w, a) => {
      const { roomId } = w.at.get(a)!;
      w.hall.disconnect(a);
      assert.equal(w.hall.comeBack(a, roomId)!.roomId, "abc123");
    },
  };
  for (const [method, happens] of Object.entries(breaks)) {
    const w = world();
    const [a, b, c] = [w.person("abc123"), w.person("abc123"), w.person("abc123")];
    const create = colorCall.create;
    let game: object = {};
    const made = t.mock.method(colorCall, "create", (setup: Parameters<typeof create>[0]) => (game = create(setup)));
    play(w, c, "alone");
    begin(w, c);
    invite(w, a, b);
    w.say(a, { op: "start" });
    w.run(4200);
    assert.equal(w.phase(a), "go", method);
    const roomId = w.at.get(b)!.roomId;
    const before = said.mock.callCount();
    Object.defineProperty(game, method, { value: () => { throw new Error(`broken ${method}`); } });
    happens(w, a);
    assert.equal(said.mock.callCount(), before + 1, method);
    // The others are back where they came from and know why, and nothing of it is kept.
    assert.deepEqual([w.at.get(b)!.roomId, w.phase(b), w.note(b), w.hall.inRun(a), w.hall.inRun(b)], ["abc123", null, "failed", false, false], method);
    w.run(100);
    assert.equal(w.rooms.has(roomId), false, method);
    assert.equal(w.store.winsOf(GAME, b), null);
    // Somebody else plays on, and the same people can start again.
    assert.equal(w.hall.inRun(c), true, method);
    made.mock.restore();
    w.run(5000);
    play(w, b, "alone");
    begin(w, b);
    assert.equal(said.mock.callCount(), before + 1, method);
  }
});

test("a game that cannot even start leaves everybody where they are, and the run of the day unused", (t) => {
  t.mock.method(console, "error", () => {});
  const w = world();
  const a = w.person("abc123");
  const made = t.mock.method(colorCall, "create", () => { throw new Error("broken"); });
  play(w, a, "daily");
  w.run(1000);
  assert.deepEqual([w.at.get(a)!.roomId, w.note(a), w.hall.inRun(a), w.rooms.size], ["abc123", "failed", false, 0]);
  made.mock.restore();
  play(w, a, "daily");
  begin(w, a);
});

test("out of the middle of a run into the lobby of its game, and from there back to where they were", () => {
  const w = world();
  const a = w.person("abc123", 7);
  assert.equal(w.hall.enter(a, HALL_GAMES[0]!, "banner1"), null);
  w.run(1100);
  play(w, a, "alone");
  begin(w, a);
  // Also when they have just pressed a lot of other things.
  for (let i = 0; i < 40; i++) w.say(a, { op: "boards", game: GAME });
  w.say(a, { op: "choose" });
  w.run(100);
  assert.deepEqual([w.phase(a), w.lobby(a)?.door, w.hall.isPlaying(a)], ["choose", "banner1", false]);
  w.say(a, { op: "leave" });
  w.run(100);
  assert.deepEqual(w.at.get(a), { roomId: "abc123", x: 7, z: 2 });
});

/* ---------------- guests ---------------- */

const guestIn = (w: World): string => {
  const a = `guest:arcade-${String(++names).padStart(24, "0")}`;
  w.at.set(a, { roomId: "arcade", x: 1, z: 2 });
  return a;
};

test("guests: they are only told about games that let them in, and those are apart from the others", () => {
  const w = world();
  const [a, b, g] = [w.person("arcade"), w.person("arcade"), guestIn(w)];
  play(w, a, "together");
  leap(w, g);
  w.run(1100);
  const waiting = (who: string): number => w.last(who, "live")?.games[0]!.waiting ?? w.last(who, "games")!.games[0]!.waiting;
  assert.deepEqual([w.lobby(g)!.invites, w.last(g, "invite")?.invite ?? null, waiting(g), w.last(b, "invite")!.invite!.players.length], [[], null, 0, 1]);
  // Knowing its number does not help.
  const { id } = w.lobby(a)!.invites[0]!;
  w.say(g, { op: "join", id });
  assert.equal(w.note(g), "gone");
  // Nor can they invite, or open the game of somebody else.
  play(w, g, "together");
  assert.deepEqual([w.note(g), w.lobby(a)!.invites.length], ["signIn", 1]);
  w.say(g, { op: "guests", on: true });
  assert.equal(w.lobby(a)!.invites[0]!.guests, undefined);

  w.say(a, { op: "guests", on: true });
  w.run(1100);
  assert.deepEqual([w.lobby(g)!.invites.length, w.last(g, "invite"), w.lobby(a)!.invites[0]!.guests, waiting(g)], [1, w.last(g, "invite"), true, 1]);
  // Somebody with an account who wants to play with others gets a game of their own, and goes in there when they choose it.
  play(w, b, "together");
  assert.deepEqual([w.lobby(b)!.invites.map((i) => [i.guests ?? false, i.joined])], [[[true, false], [false, true]]]);
  w.say(b, { op: "join", id });
  w.say(g, { op: "join", id });
  assert.deepEqual(w.lobby(a)!.invites.find((i) => i.id === id)!.players.map((p) => p.address), [a, b, g]);
  // Off again: they have to go.
  w.say(a, { op: "guests", on: false });
  assert.deepEqual([w.note(g), w.lobby(g)!.invites, w.lobby(a)!.invites[0]!.players.length], ["gone", [], 2]);
});

test("guests: an invite is never theirs, and playing against them alone wins nothing", () => {
  const w = world();
  const [a, b, g, h] = [w.person("arcade"), w.person("arcade"), guestIn(w), guestIn(w)];
  play(w, a, "together");
  w.say(a, { op: "guests", on: true });
  for (const p of [g, h]) play(w, p, "together");
  assert.equal(w.lobby(a)!.invites[0]!.players.length, 3, "they come to whoever lets them in");
  w.say(b, { op: "join", id: w.lobby(a)!.invites[0]!.id });
  w.say(a, { op: "quit" });
  assert.deepEqual([w.lobby(g)!.invites[0]!.players[0]!.address, w.lobby(b)!.invites[0]!.mine], [b, true], "past the guests who were there before");
  w.say(b, { op: "quit" });
  assert.deepEqual([w.lobby(g)!.invites, w.note(g), w.note(h)], [[], "hostLeft", "hostLeft"]);

  play(w, a, "together");
  w.say(a, { op: "guests", on: true });
  w.say(g, { op: "join", id: w.lobby(a)!.invites[0]!.id });
  w.say(a, { op: "start" });
  w.run(100);
  begin(w, a, g);
  w.jump(g);
  w.jump(a);
  // They are back on the floor for the next round.
  for (let i = 0; i < 20 && w.phase(a) !== "over"; i++) {
    w.run(3000);
    if (w.phase(a) !== "over") for (const p of [g, a]) w.jump(p);
  }
  assert.deepEqual([w.phase(a), w.store.winsOf(GAME, a), w.store.winsOf(GAME, g)], ["over", null, null]);
});

test("guests: alone nothing of theirs is kept here, and the run of the day takes an account", () => {
  const w = world();
  const g = guestIn(w);
  leap(w, g);
  play(w, g, "daily");
  assert.deepEqual([w.note(g), w.phase(g)], ["signIn", "choose"]);
  play(w, g, "alone");
  begin(w, g);
  w.jump(g);
  w.run(12_000);
  assert.deepEqual([w.phase(g), w.store.bestOf(GAME, g), w.scores.includes(g)], ["over", null, false]);
});
