/** The Experience Hall: waiting in line, runs in rooms of their own, the way back, and the boards. */
import "./openConnected.js";
import assert from "node:assert/strict";
import test from "node:test";
import { HALL_GAMES } from "../src/hall/catalog.js";
import { ExperienceHall, type HallBoard, type HallHost, type HallSpot } from "../src/hall/hall.js";
import { SIDE, colorCall, makeRound } from "../src/hall/colorCall.js";
import { EXPERIENCE_HALL_ROOM_ID, HALL_DOORWAYS } from "../src/hall/rooms.js";
import { HallStore } from "../src/hall/store.js";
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
  const shut = new Set<string>();
  /** Closed for everybody. */
  const closed = new Set<string>();
  const inbox = new Map<string, HallMessage[]>();
  const recorded: Array<{ roomId: string; run: HallRun }> = [];
  const host: HallHost = {
    now: () => now,
    key: () => `k${++key}`,
    open: (a, game) => !shut.has(a) && !(game && closed.has(game)),
    doorway: (game) => !closed.has(game),
    name: (a) => a.toLowerCase(),
    send: (a, m) => void inbox.set(a, [...(inbox.get(a) ?? []), m]),
    record: (roomId, { run }) => void recorded.push({ roomId, run }),
    where: (a) => at.get(a) ?? null,
    busy: (a) => busy.has(a),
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
    leaps, boards, scores,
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
  w.run(4200);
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

/** Through the banner `door` onto the floor of the game. */
function leap(w: World, a: string, door = "banner1"): void {
  assert.equal(w.hall.enter(a, HALL_GAMES[0]!, door), null);
  w.run(1100);
  assert.equal(w.phase(a), "choose");
}

test("through a banner: they are seen to jump, choose on the floor of the game, and come out of it again", () => {
  const w = world();
  const a = w.person("abc123", 7);
  assert.equal(w.hall.enter(a, HALL_GAMES[0]!, "banner1"), null);
  assert.deepEqual([w.hall.isPlaying(a), w.hall.inRun(a), w.hall.holds(a), w.at.get(a)!.roomId], [true, true, true, "abc123"], "still in the air");
  assert.equal(w.hall.enter(a, HALL_GAMES[0]!, "banner1"), "busy");
  w.run(1100);
  const { roomId } = w.at.get(a)!;
  assert.match(roomId, /^xp-/);
  const { run } = w.last(a, "run")!;
  assert.deepEqual([run!.phase, run!.door, run!.view.round], ["choose", "banner1", 1]);
  assert.deepEqual([w.last(a, "games")!.games[0]!.playing, w.last(a, "boards")!.game], [0, GAME], "what stands on each way to play");
  // Nothing goes on yet, so nothing is given up. They wait on the floor.
  assert.deepEqual([w.hall.isPlaying(a), w.hall.inRun(a), w.hall.holds(a)], [false, true, true]);
  w.run(100_000);
  assert.equal(w.phase(a), "choose");

  play(w, a, "alone");
  w.run(100);
  assert.deepEqual([w.at.get(a)!.roomId, w.phase(a)], [roomId, "ready"]);
  w.run(4000);
  assert.deepEqual([w.phase(a), w.last(a, "run")!.run!.door], ["go", "banner1"]);
  w.jump(a);
  w.run(12_000);
  assert.equal(w.phase(a), "over");
  // Another way to play, from the results.
  w.say(a, { op: "choose" });
  w.run(100);
  assert.deepEqual([w.phase(a), w.at.get(a)!.roomId, w.rooms.get(roomId)!.size], ["choose", roomId, SIDE * SIDE]);
  assert.deepEqual(w.leaps, []);
  w.say(a, { op: "leave" });
  w.run(100);
  assert.deepEqual([w.at.get(a), w.leaps, w.phase(a), w.rooms.size], [{ roomId: "abc123", x: 7, z: 2 }, [[a, "banner1"]], null, 0]);
});

test("through a banner to others: the way back is still the banner, and choosing again is in a room of their own", () => {
  const w = world();
  const [a, b] = [w.person("one"), w.person("two")];
  leap(w, a);
  play(w, a, "together");
  assert.deepEqual([w.phase(a), w.last(a, "line")!.line!.joined], ["choose", true]);
  // Longer than anybody else may look at it.
  w.run(400_000);
  assert.equal(w.phase(a), "choose");
  play(w, b, "together");
  w.run(20_100);
  begin(w, a, b);
  const { roomId } = w.at.get(a)!;
  assert.equal(w.at.get(b)!.roomId, roomId);
  assert.deepEqual([w.last(a, "run")!.run!.door, w.last(b, "run")!.run!.door], ["banner1", undefined], "everybody the way they came");
  assert.ok(w.recorded.every((r) => r.run.door === undefined));
  w.jump(b);
  stay(w, a);
  w.run(2000);
  assert.equal(w.phase(a), "over");
  // Not for somebody who came from the window.
  w.say(b, { op: "choose" });
  assert.equal(w.phase(b), "over");
  w.say(a, { op: "choose" });
  w.run(100);
  assert.deepEqual([w.phase(a), w.phase(b), w.at.get(a)!.roomId === roomId], ["choose", "over", false]);
  w.say(a, { op: "leave" });
  w.say(b, { op: "leave" });
  assert.deepEqual([w.at.get(a)!.roomId, w.at.get(b)!.roomId, w.leaps], ["one", "two", [[a, "banner1"]]]);
});

test("whoever chooses hears of people who wait in other rooms", () => {
  const w = world();
  const [a, b, c] = [w.person("one"), w.person("two"), w.person("two")];
  leap(w, a);
  const heard = (p: string): number | undefined => w.last(p, "live")?.games[0]!.waiting;
  play(w, b, "together");
  w.run(1100);
  assert.deepEqual([heard(a), w.last(a, "line"), heard(c)], [1, undefined, undefined]);
  play(w, a, "alone");
  w.run(1100);
  w.say(b, { op: "leaveLine" });
  w.run(1100);
  assert.equal(heard(a), 1, "not while they play");
});

test("whoever does not get in after all comes out of the banner again, where they stood", () => {
  const w = world();
  const [a, b, c, d, guest] = [w.person(), w.person(), w.person(), w.person(), "guest:1"];
  w.at.set(guest, { roomId: "chamber", x: 0, z: 0 });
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
  assert.deepEqual(w.boards.at(-1)!.people, [a, b].map((p) => ({ address: p, name: p.toLowerCase() })));
  const told = w.boards.length;
  w.run(2000);
  assert.equal(w.boards.length, told, "only when something is new");
  play(w, a, "alone");
  w.run(4200);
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

test("a line starts a while after there are enough, and at once when it is full", () => {
  const w = world();
  const [a, b, watcher, far] = [w.person(), w.person("elsewhere"), w.person(), w.person("third")];
  play(w, a, "together");
  const line = () => w.last(a, "line")!.line!;
  assert.deepEqual([line().names, line().startsInMs, line().joined], [[a.toLowerCase()], null, true]);
  // Who is in the same room sees it and can join. Nobody else is told.
  assert.equal(w.last(watcher, "line")!.line!.joined, false);
  assert.equal(w.last(far, "line"), undefined);
  w.run(60_000);
  assert.equal(w.phase(a), null);
  play(w, b, "together");
  assert.equal(line().startsInMs, 20_000);
  w.run(19_000);
  assert.equal(w.at.get(a)!.roomId, "chamber");
  w.run(1500);
  assert.equal(w.at.get(a)!.roomId, w.at.get(b)!.roomId);
  assert.match(w.at.get(a)!.roomId, /^xp-/);
  assert.equal(w.last(watcher, "line")!.line, null);

  const full = Array.from({ length: 8 }, () => w.person());
  for (const p of full) play(w, p, "together");
  assert.equal(new Set(full.map((p) => w.at.get(p)!.roomId)).size, 1);
  assert.notEqual(w.at.get(full[0]!)!.roomId, w.at.get(a)!.roomId);
});

test("leaving the line, being busy, and losing the connection while waiting", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  for (const p of [a, b, c]) play(w, p, "together");
  w.run(1000);
  w.say(b, { op: "leaveLine" });
  assert.deepEqual(w.last(a, "line")!.line!.names, [a, c].map((p) => p.toLowerCase()));
  w.busy.add(c);
  w.run(20_000);
  // Too few are left, so it waits again.
  assert.deepEqual([w.note(c), w.at.get(a)!.roomId, w.last(a, "line")!.line!.startsInMs], ["missed", "chamber", null]);
  w.at.delete(a);
  w.hall.disconnect(a);
  w.run(16_000);
  assert.equal(w.hall.live()[0]!.waiting, 0);
  w.busy.delete(c);
  play(w, c, "together");
  w.at.set(a, { roomId: "chamber", x: 0, z: 0 });
  w.hall.arrive(a, "chamber");
  assert.equal(w.last(a, "line")!.line!.joined, false);
});

function pair(w: World, ...more: string[]): string[] {
  const all = [w.person("one"), w.person("two"), ...more];
  for (const p of all) play(w, p, "together");
  w.run(20_100);
  begin(w, ...all);
  return all;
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

test("a run is recorded whenever something happens in it, without names and for nobody in particular", () => {
  const w = world();
  const [a, b] = pair(w) as [string, string];
  const { roomId } = w.at.get(a)!;
  w.jump(b);
  stay(w, a);
  w.run(2000);
  assert.ok(w.recorded.every((r) => r.roomId === roomId));
  const runs = w.recorded.map((r) => r.run);
  assert.deepEqual([...new Set(runs.map((r) => r.phase))], ["ready", "go", "over"]);
  assert.deepEqual([...new Set(runs.filter((r) => r.phase === "go").map((r) => r.view.step))], ["look", "move", "show", "drop"]);
  for (const r of runs) for (const p of [...r.players, ...(r.results?.rows ?? [])]) assert.deepEqual([p.name, p.me], ["", false]);
  const { results } = runs.at(-1)!;
  assert.deepEqual([results!.rows.length, results!.record, results!.standing], [2, false, null], "what only one of them is told stays out");
  // Players hear about a run now and then even if nothing happened. The recording has no need for that.
  const before = w.recorded.length;
  const heard = w.inbox.get(a)!.length;
  w.run(8000);
  assert.ok(w.inbox.get(a)!.length > heard);
  assert.equal(w.recorded.length, before);
  // A recording can begin at any time, and knows at once how things stand.
  assert.deepEqual(w.hall.recording(roomId)!.run.results, results);
  assert.equal(w.hall.recording("chamber"), null);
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
  const { results } = w.hall.recording(roomId)!.run;
  assert.deepEqual([results!.record, results!.standing], [mine.record, mine.standing]);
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

test("when somebody does not even start, nobody is kept waiting", () => {
  const w = world();
  const [a, b] = [w.person("one"), w.person("two")];
  play(w, a, "together");
  play(w, b, "together");
  w.run(20_100);
  assert.match(w.at.get(a)!.roomId, /^xp-/);
  w.go(b, { roomId: "chamber", x: 0, z: 0 });
  assert.deepEqual([w.at.get(a)!.roomId, w.note(a)], ["one", "dropped"]);
  w.run(100);
  assert.equal(w.rooms.size, 0);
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

test("who wants to go again is seen by the others among the results, and by whoever comes in", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  for (const p of [a, b]) w.say(p, { op: "play", game: GAME, mode: "together" });
  w.run(20_100);
  for (const p of [a, b]) w.say(p, { op: "ready" });
  w.run(5_000);
  assert.equal(w.phase(a), "go");
  for (let i = 0; i < 400 && w.phase(a) === "go"; i++) {
    w.jump(b);
    w.run(100);
  }
  assert.equal(w.phase(a), "over");
  w.say(a, { op: "play", game: GAME, mode: "together" });
  assert.deepEqual([w.last(b, "line")?.line?.names.length, w.last(b, "line")?.line?.joined], [1, false]);
  assert.equal(w.last(a, "line")?.line?.joined, true);

  // Back in the room they came from, they hear of the line again, as every room starts without.
  const before = w.inbox.get(a)!.length;
  w.say(a, { op: "leave" });
  w.run(1_100);
  assert.ok(w.inbox.get(a)!.slice(before).some((m) => m.kind === "line" && m.line?.joined));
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
  assert.equal(w.last(inHall, "games")!.games.length, 1);
  w.at.set(inHall, { roomId: EXPERIENCE_HALL_ROOM_ID, ...HALL_DOORWAYS[0]!.at });

  w.closed.add(GAME);
  w.hall.accessChanged();
  assert.deepEqual([w.at.get(a)!.roomId, w.phase(a), w.note(a)], ["abc123", null, "gameClosed"]);
  assert.equal(w.last(waiting, "line")!.line, null);
  // Whoever has the window open sees it go, and nobody is left standing in the wall.
  assert.deepEqual([w.last(b, "games")!.games, w.last(b, "games")!.doorways], [[], []]);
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
    for (const p of [a, b]) play(w, p, "together");
    w.run(20_500);
    for (const p of [a, b]) w.say(p, { op: "ready" });
    w.run(4200);
    assert.equal(w.phase(a), "go", method);
    const roomId = w.at.get(b)!.roomId;
    const before = said.mock.callCount();
    Object.defineProperty(game, method, { value: () => { throw new Error(`broken ${method}`); } });
    happens(w, a);
    assert.equal(said.mock.callCount(), before + 1, method);
    // The others are back where they came from and know why, and nothing of it is kept.
    assert.deepEqual([w.at.get(b)!.roomId, w.phase(b), w.note(b), w.hall.inRun(a), w.hall.inRun(b)], ["abc123", null, "failed", false, false], method);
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
