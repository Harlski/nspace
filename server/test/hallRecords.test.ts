/** The Experience Hall: achievements, replays, days that are over, links, and what whoever invited can do about their game. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ACHIEVEMENT_DEFINITIONS } from "../src/achievementDefinitions.js";
import { HALL_SCORES, partyFeats, placeEvents, scoreFeats, type Seat } from "../src/hall/achievements.js";
import { HALL_GAMES, hallGame, type HallGameId } from "../src/hall/catalog.js";
import { colorCall, makeRound } from "../src/hall/colorCall.js";
import { makeWave } from "../src/hall/crossfire.js";
import type { GameResult, GameSetup } from "../src/hall/game.js";
import { seeded } from "../src/hall/random.js";
import { RULES, plainSeed, readRules } from "../src/hall/shared/rules.js";
import { withNews, type State } from "../src/hall/shared/news.js";
import { slideGame } from "../src/hall/slide.js";
import { HallStore, REPLAY_DAYS, SHARED_MOST } from "../src/hall/store.js";
import { readTape } from "../src/hall/tape.js";
import type { HallRun } from "../src/hall/wire.js";
import { GAME, begin, play, world, type World } from "./hallWorld.js";

let guests = 0;
const guest = (w: World, room = "arcade"): string => {
  const a = `guest:t${++guests}`;
  w.at.set(a, { roomId: room, x: 1, z: 2 });
  return a;
};
const mine = (w: World, a: string) => w.lobby(a)?.invites.find((i) => i.joined);
const settled = async (): Promise<void> => {
  // The tape is packed beside the game.
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
};

/* ---------------- achievements ---------------- */

const seats = (points: number[], o: Partial<Seat> = {}): Seat[] => points.map((p, i) => ({ address: `s${i}`, guest: false, place: i + 1, points: p, left: false, from: `10.0.0.${i}`, ...o }));

test("achievements: a full lobby counts when everybody in it plays along, and to win it only when it was close", () => {
  const of = (s: Seat[], max = 4) => Object.fromEntries(partyFeats(max, s));
  const all = { s0: ["full", "close"], s1: ["full"], s2: ["full"], s3: ["full"] };
  assert.deepEqual(of(seats([100, 90, 60, 30])), all);
  assert.deepEqual(of(seats([100, 79, 60, 30])).s0, ["full"], "nobody was close");
  assert.deepEqual(of(seats([100, 90, 40, 30])).s0, ["full"], "only one of three was near");
  assert.deepEqual(of(seats([100, 90, 60])), {}, "a seat is free");
  assert.deepEqual(of(seats([100, 90, 60, 0])).s0, ["full", "close"], "one of them had a bad day");
  assert.deepEqual(of(seats([100, 90, 0, 0])), {}, "two of them only stood there");
  assert.deepEqual(of(seats([0, 0, 0, 0])), {});
  assert.deepEqual(of(seats([100, 90, 60, 30]).map((s, i) => ({ ...s, guest: i === 3 }))), {}, "without an account");
  assert.deepEqual(of(seats([100, 90, 60, 30]).map((s, i) => ({ ...s, left: i === 3 }))), {});
  assert.deepEqual(of(seats([100, 90, 60, 30], { from: "10.0.0.1" })), {}, "all from one place");
  assert.deepEqual(of(seats([100, 90, 60, 30]).map((s, i) => ({ ...s, from: i < 2 ? "a" : "b" }))), all, "two homes");
  assert.deepEqual(of(seats([100, 100, 90, 80]).map((s, i) => ({ ...s, place: i < 2 ? 1 : i + 1 }))).s0, ["full"], "nobody has won it alone");
});

test("achievements: points of a run alone and of the day, but not the rooms of Slide", () => {
  assert.deepEqual([999, 1000, 2500].map((p) => scoreFeats("crossfire", "alone", p)), [[], ["good"], ["good"]]);
  assert.deepEqual(scoreFeats("crossfire", "daily", 3500), ["good", "great"]);
  assert.deepEqual([scoreFeats("slide", "alone", 6000), scoreFeats("slide", "daily", 6000)], [["good", "great"], []]);
  assert.deepEqual([placeEvents("big-bounce", 990), placeEvents("big-bounce", 1000), placeEvents("big-bounce~infinite", 9e9), placeEvents("hush", 60)], [["game_big-bounce_good"], ["game_big-bounce_good", "game_big-bounce_great"], [], ["game_hush_good"]]);
  for (const { id } of HALL_GAMES) {
    assert.ok(HALL_SCORES[id][0] * 2 <= HALL_SCORES[id][1], `${id}: the second one is a long way from the first`);
    assert.deepEqual(ACHIEVEMENT_DEFINITIONS.filter((d) => d.id.startsWith(`hall-${id}-`)).map((d) => [d.id.split("-").at(-1), d.featureDependency]), ["good", "great", "full", "close"].map((f) => [f, `hall:${id}`]));
  }
});

/** The next games of Color Call end with these points, in the order of the players. */
function ends(t: test.TestContext, points: () => number[], went: GameSetup[] = []): void {
  const { create } = colorCall;
  t.mock.method(colorCall, "create", (setup: GameSetup) => {
    const game = create(setup);
    if (!setup.players.length) return game;
    went.push(setup);
    let over: { dropped: boolean; trail: number[]; results: GameResult[] } | null = null;
    const list = points();
    return Object.defineProperties(game, {
      tick: { value: () => {
        const place = (p: number): number => 1 + list.filter((o) => o > p).length;
        over ??= { dropped: false, trail: [], results: setup.players.map((address, i) => ({ address, points: list[i] ?? 0, place: place(list[i] ?? 0), left: false, steps: 1, tile: null })) };
      } },
      over: { get: () => over },
      standing: { value: () => setup.players.map((address, i) => ({ address, out: false, points: list[i] ?? 0, gained: 0 })) },
    });
  });
}
/** Everybody in one lobby, with the first one's invite. */
function party(w: World, n: number): string[] {
  const all = Array.from({ length: n }, () => w.person());
  for (const a of all) play(w, a, "together");
  all.forEach((a, i) => w.from.set(a, `10.0.0.${i}`));
  return all;
}
const start = (w: World, all: string[]): void => {
  w.say(all[0]!, { op: "start" });
  for (const a of all) w.say(a, { op: "ready" });
  w.run(6000);
};

test("achievements: they come at the end of a run, also for a best from before", (t) => {
  let points = [700];
  ends(t, () => points);
  const w = world();
  const [a, b] = [w.person(), w.person()];
  const once = (p: string, mode: string): void => {
    w.say(p, { op: "leave" });
    play(w, p, mode);
    w.say(p, { op: "ready" });
    w.run(3000);
  };
  once(a, "alone");
  assert.deepEqual(w.achieved, []);
  points = [3100];
  once(a, "alone");
  assert.deepEqual(w.achieved.splice(0), [[a, "hall_color-call_good", "hall_color-call_great"]]);
  points = [100];
  once(a, "alone");
  assert.deepEqual(w.achieved.splice(0), [[a, "hall_color-call_good", "hall_color-call_great"]], "it is said again, and the store knows that it is not new");
  points = [1600];
  once(b, "daily");
  assert.deepEqual(w.achieved.splice(0), [[b, "hall_color-call_good"]]);
  w.say(a, { op: "look" });
  w.say(a, { op: "look" });
  assert.equal(w.achieved.splice(0).length, 1, "once is enough");

  points = [100, 95, 90, 80, 70, 60, 50, 40];
  const all = party(w, 8);
  start(w, all);
  assert.deepEqual(w.achieved.splice(0), all.map((p, i) => [p, "hall_color-call_full", ...(i ? [] : ["hall_color-call_close"])]));
});

/* ---------------- replays ---------------- */

const replay = (w: World, a: string, id: number) => {
  w.pass(10_000);
  w.inbox.set(a, []);
  w.say(a, { op: "replay", id });
  return w.last(a, "replay") ?? w.note(a);
};
/** What a tape says at its end. */
async function lastOf(tape: string): Promise<HallRun> {
  let state: State<HallRun> | null = null;
  let n = 0;
  for (const [, line] of await readTape(Buffer.from(tape, "base64"))) {
    if (line.type === "hallRun") [state, n] = [{ run: line.run, ...(line.own ? { own: line.own } : {}) }, line.n ?? 0];
    else if (line.type === "hallNews") {
      assert.equal(line.n, ++n, "none is missing");
      state = withNews(state, line.news) as State<HallRun>;
    }
  }
  return state!.run;
}

test("replays: the best runs alone are kept whole, whether the room is recorded or not", async () => {
  for (const recording of [false, true]) {
    const w = world();
    w.record(recording);
    const [a, other] = [w.person(), w.person()];
    const store = new HallStore();
    w.say(a, { op: "play", game: "paint-rush", mode: "alone" });
    begin(w, a);
    // Somebody opens the recording of the room in the middle of it.
    if (recording) w.hall.recording(w.at.get(a)!.roomId);
    for (let i = 0; i < 900 && w.last(a, "run")!.run!.phase === "go"; i++) {
      w.say(a, { op: "act", a: "hop", d: Math.floor(i / 3) % 4, n: i });
      w.run(150);
    }
    w.run(1000);
    const points = w.last(a, "run")!.run!.players[0]!.points;
    await settled();
    const kept = store.replays("paint-rush", "alone");
    assert.ok(points > 20);
    const row = kept.find((r) => r.wallet === a)!;
    assert.deepEqual([row.points, row.players], [points, 1]);
    w.say(other, { op: "boards", game: "paint-rush" });
    assert.equal(w.last(other, "boards")!.boards.alone.find((r) => r.name === a.toLowerCase())!.replay, row.id);
    const got = replay(w, other, row.id);
    assert.ok(typeof got === "object");
    assert.deepEqual([got.game, got.mode, got.names], ["paint-rush", "alone", { [a]: a.toLowerCase() }]);
    const end = await lastOf(got.tape);
    assert.deepEqual([end.phase, end.results!.rows[0]!.points, end.players[0]!.name], ["over", points, ""]);
  }
});

test("replays: Color Call says where they walked, as it is played on the floor of a room", async (t) => {
  let points = [500];
  ends(t, () => points);
  const w = world();
  const a = w.person();
  play(w, a, "alone");
  const spot = w.at.get(a)!;
  begin2(w, a);
  w.run(1000);
  await settled();
  const row = new HallStore().replays(GAME, "alone").find((r) => r.wallet === a)!;
  const got = replay(w, a, row.id);
  assert.ok(typeof got === "object");
  const walks = (await readTape(Buffer.from(got.tape, "base64"))).filter(([, l]) => l.type === "hallWalk").map(([, l]) => l);
  assert.deepEqual(walks[0], { type: "hallWalk", address: a, to: [{ x: spot.x, z: spot.z }], put: true });
  points = [400];
  play(w, a, "alone");
  w.run(4000);
  await settled();
  assert.equal(new HallStore().replays(GAME, "alone").find((r) => r.wallet === a)!.id, row.id, "a worse one takes its place from nobody");
});
function begin2(w: World, ...all: string[]): void {
  for (const a of all) w.say(a, { op: "ready" });
  w.run(1600);
}

test("replays: of the day only when it is over for everybody", async (t) => {
  ends(t, () => [900]);
  const w = world();
  const [a, b] = [w.person(), w.person()];
  play(w, a, "daily");
  begin2(w, a);
  await settled();
  const day = new Date(w.now()).toISOString().slice(0, 10);
  const { id } = new HallStore().replays(GAME, "daily", day).find((r) => r.wallet === a)!;
  const row = () => {
    w.say(b, { op: "boards", game: GAME });
    w.say(b, { op: "history", game: GAME });
    const { boards } = w.last(b, "boards")!;
    return [...boards.daily, ...w.last(b, "history")!.days.flatMap((d) => d.rows)].find((r) => r?.name === a.toLowerCase())?.replay;
  };
  assert.deepEqual([row(), replay(w, b, id)], [undefined, "noReplay"], "it would show them the way");
  w.pass(12 * 3_600_000);
  assert.deepEqual([row(), replay(w, b, id)], [undefined, "noReplay"], "somebody may still be at it who began before midnight");
  w.pass(3_600_000);
  assert.equal(row(), id);
  assert.ok(typeof replay(w, b, id) === "object");
});

test("replays: only so many are kept, the best ones, and those of a day not for ever", () => {
  const store = new HallStore();
  const at = Date.UTC(2027, 3, 1);
  const it = (points: number, more: object = {}) => ({ game: "vault" as HallGameId, kind: "alone" as const, day: "", wallet: `W${points}`, points, who: [`W${points}`], at, ...more });
  let n = 0;
  const keep = (r: ReturnType<typeof it>): void => store.keepReplay({ ...r, code: `vault-many${++n}` }, Buffer.from("x"));
  for (let p = 1; p <= 25; p++) keep(it(p * 10));
  assert.deepEqual([store.replays("vault", "alone").length, store.replays("vault", "alone")[0]!.points, store.replays("vault", "alone").at(-1)!.points], [20, 250, 60]);
  assert.deepEqual([store.wantsReplay(it(50)), store.wantsReplay(it(61)), store.wantsReplay(it(240, { wallet: "W250" })), store.wantsReplay(it(0))], [false, true, false, false]);
  const day = { kind: "daily" as const, day: "2027-04-01" };
  keep(it(5, { ...day, wallet: "A", moves: 30 }));
  keep(it(5, { ...day, wallet: "B", moves: 20 }));
  keep(it(9, { ...day, wallet: "A" }));
  assert.deepEqual(store.replays("vault", "daily", day.day).map((r) => [r.wallet, r.points]), [["B", 5], ["A", 5]], "the first run of the day is the one that counts");
  const later = at + (REPLAY_DAYS + 2) * 86_400_000;
  keep(it(5, { kind: "daily", day: new Date(later).toISOString().slice(0, 10), at: later }));
  assert.equal(store.replays("vault", "daily", day.day).length, 0);
  assert.equal(store.replays("vault", "alone").length, 20);
});

test("replays: a link shows one without an account, also when a better one has taken its place", async (t) => {
  let points = 700;
  ends(t, () => [points]);
  const w = world();
  const [a, b] = [w.person(), w.person()];
  const best = async () => {
    play(w, a, "alone");
    begin2(w, a);
    await settled();
    return new HallStore().replays(GAME, "alone").find((r) => r.wallet === a)!;
  };
  const first = await best();
  const got = replay(w, b, first.id);
  assert.ok(typeof got === "object");
  const { code } = got;
  assert.match(code, /^color-call-[a-z0-9]+$/);
  assert.deepEqual([w.hall.sharedReplay(code, "")?.tape, w.hall.sharedReplay(code, "")?.names], [got.tape, got.names]);
  assert.deepEqual([w.hall.sharedReplay("color-call-000000000000", ""), w.hall.sharedReplay("", "")], [null, null]);
  w.say(b, { op: "share", id: first.id });
  w.say(b, { op: "share", id: first.id });
  w.say(b, { op: "share", id: "x" });
  points = 800;
  const second = await best();
  assert.notEqual(second.id, first.id);
  assert.equal(w.hall.sharedReplay(code, "")?.tape, got.tape, "somebody has the link to it");
  const other = replay(w, b, second.id);
  assert.ok(typeof other === "object" && other.code !== code);
  points = 900;
  await best();
  assert.equal(w.hall.sharedReplay(other.code, ""), null, "nobody has shared this one");
  w.closed.add(GAME);
  assert.equal(w.hall.sharedReplay(code, ""), null, "a game that is not open to them");
});

test("replays: a link to one of the day waits until the day is over, too", () => {
  const w = world();
  const day = new Date(w.now()).toISOString().slice(0, 10);
  w.store.keepReplay({ game: "vault", kind: "daily", day, wallet: "DAY", points: 5, who: ["DAY"], at: w.now(), code: "vault-ofthisday" }, Buffer.from("x"));
  assert.equal(w.hall.sharedReplay("vault-ofthisday", ""), null);
  w.pass(24 * 3_600_000);
  assert.equal(w.hall.sharedReplay("vault-ofthisday", "")?.day, day);
});

test("replays: of those shared the last ones are kept", () => {
  const store = new HallStore();
  for (let i = 0; i <= SHARED_MOST; i++) {
    store.keepReplay({ game: "blend-in", kind: "alone", day: "", wallet: "ONE", points: i + 1, who: ["ONE"], at: i, code: `blend-in-n${i}` }, Buffer.from("x"));
    store.shareReplay(store.replays("blend-in", "alone").find((r) => r.wallet === "ONE")!.id, 1e13 + i);
  }
  assert.deepEqual([store.replayByCode("blend-in-n0"), store.replayByCode("blend-in-n1")?.points], [null, 2]);
});

test("days that are over: the best five of each, how they did themselves, and page by page", () => {
  const w = world();
  const [a, g] = [w.person(), guest(w)];
  const day = (back: number): string => new Date(w.now() - back * 86_400_000).toISOString().slice(0, 10);
  for (let back = 0; back < 10; back++) for (let i = 1; i <= 6; i++) w.store.addDaily("hidden-path", day(back), `H${i}`, 100 + i * 10, w.now());
  w.store.addDaily("hidden-path", day(1), a, 20, w.now());
  w.say(a, { op: "history", game: "hidden-path" });
  const first = w.last(a, "history")!;
  assert.deepEqual([first.more, first.days.map((d) => d.day)], [true, [1, 2, 3, 4, 5, 6, 7].map(day)], "today is not over");
  assert.deepEqual([first.days[0]!.rows.map((r) => r.points), first.days[0]!.me, first.days[0]!.of], [[160, 150, 140, 130, 120], { points: 20, place: 7, of: 7 }, 7]);
  assert.equal(first.days[1]!.me, null);
  w.say(a, { op: "history", game: "hidden-path", before: day(7) });
  assert.deepEqual([w.last(a, "history")!.more, w.last(a, "history")!.days.map((d) => d.day)], [false, [8, 9].map(day)]);
  w.say(g, { op: "history", game: "hidden-path", before: "nonsense" });
  assert.equal(w.last(g, "history")!.days.length, 7);
});

/* ---------------- links ---------------- */

/** This one falls, and then it is over. */
function falls(w: World, a: string): void {
  w.jump(a);
  for (let i = 0; i < 1200 && w.phase(a) === "go"; i++) w.run(100);
  assert.equal(w.phase(a), "over");
}

test("a link: into the game, next to it once it has begun, and into its lobby when it is over", () => {
  const w = world();
  const [a, b, c, d] = [w.person("one"), w.person("two"), w.person("two"), w.person("three")];
  play(w, a, "together");
  const { code } = mine(w, a)!;
  assert.match(code!, /^color-call-\w+$/);
  w.say(b, { op: "link", code });
  assert.deepEqual([mine(w, b)?.players.map((p) => p.address), mine(w, b)!.code, w.note(b)], [[a, b], code, undefined]);
  w.say(b, { op: "link", code });
  assert.equal(w.note(b), undefined, "they are in it already");
  begin(w, ...(w.say(a, { op: "start" }), [a, b]));
  w.say(c, { op: "link", code });
  assert.deepEqual([w.note(c), w.phase(c), w.last(c, "run")!.run!.watching], ["begun", "go", true]);
  falls(w, b);
  // Again: it is the same link, for the same people.
  play(w, a, "together");
  assert.equal(mine(w, a)!.code, code);
  w.say(c, { op: "link", code });
  assert.equal(mine(w, c)!.players.length, 2);
  for (const p of [a, b, c]) w.say(p, { op: "leave" });
  w.run(70_000);
  w.say(d, { op: "link", code });
  assert.deepEqual([w.note(d), w.lobby(d)!.game, mine(w, d)], ["linkGone", GAME, undefined]);
  w.say(d, { op: "link", code: "nothing-at-all" });
  w.say(d, { op: "link", code: 7 });
  assert.equal(w.note(d), "linkGone");
});

test("a link lets a guest in although the game is not open to all of them, and full is full", () => {
  const w = world();
  const [a, g, stranger] = [w.person(), guest(w), guest(w)];
  play(w, a, "together");
  const { id, code } = mine(w, a)!;
  w.say(stranger, { op: "join", id });
  assert.deepEqual([w.note(stranger), w.last(stranger, "invite")], ["gone", undefined]);
  w.say(g, { op: "link", code });
  assert.deepEqual([mine(w, g)?.players.length, w.at.get(g)!.roomId === w.at.get(a)!.roomId], [2, true]);
  begin(w, ...(w.say(a, { op: "start" }), [a, g]));
  falls(w, a);
  play(w, a, "together");
  play(w, g, "together");
  assert.equal(mine(w, g)?.players.length, 2, "they find each other again");
  const more = Array.from({ length: 7 }, () => w.person());
  for (const p of more) w.say(p, { op: "link", code });
  assert.deepEqual([mine(w, a)!.players.length, w.note(more[6]!), w.lobby(more[6]!)?.invites.length], [8, "full", 1]);
});

/* ---------------- what the owner can do ---------------- */

test("the owner takes somebody out, and they do not come back in, also not to the next game", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  play(w, a, "together");
  const { id, code } = mine(w, a)!;
  for (const p of [b, c]) w.say(p, { op: "join", id });
  w.say(b, { op: "remove", address: c });
  w.say(a, { op: "remove", address: a });
  assert.equal(mine(w, a)!.players.length, 3, "only the owner, and never themselves");
  w.say(a, { op: "remove", address: b });
  assert.deepEqual([mine(w, a)!.players.map((p) => p.address), w.note(b), w.lobby(b)!.invites], [[a, c], "removed", []]);
  for (const msg of [{ op: "join", id }, { op: "link", code }]) {
    w.inbox.set(b, []);
    w.say(b, msg);
    assert.equal(w.note(b), "removed");
  }
  begin(w, ...(w.say(a, { op: "start" }), [a, c]));
  falls(w, c);
  play(w, a, "together");
  w.say(b, { op: "link", code });
  assert.deepEqual([mine(w, b), mine(w, a)!.players.length], [undefined, 1]);
});

test("rules: only choices there are, from the owner, for everybody to see, and again the next time", (t) => {
  assert.deepEqual(readRules("crossfire", { pace: 80, lives: 3, waves: 99, time: 60, seed: "  Friday   <b>7</b> " }), { pace: 80, seed: "Friday b7b" });
  assert.deepEqual([readRules("vault", null), readRules("nothing", { pace: 80 }), readRules("slide", { seed: "🙂" })], [{}, {}, {}]);
  assert.equal(plainSeed("x".repeat(99)).length, 24);
  for (const { id } of HALL_GAMES) for (const { of, usual } of Object.values(RULES[id]!)) assert.ok(of.includes(usual), id);

  const went: GameSetup[] = [];
  ends(t, () => [2600, 2500], went);
  const w = world();
  const [a, b] = party(w, 2) as [string, string];
  w.say(b, { op: "rules", rules: { pace: 60 } });
  assert.equal(mine(w, a)!.rules, undefined);
  w.say(a, { op: "rules", rules: { pace: 60, seed: "Friday" } });
  assert.deepEqual([mine(w, a)!.rules, mine(w, b)!.rules], [{ pace: 60, seed: "Friday" }, { pace: 60, seed: "Friday" }]);
  start(w, [a, b]);
  const { run } = w.last(a, "run")!;
  assert.deepEqual([run!.phase, run!.rules, run!.results!.standing, w.achieved], ["over", { pace: 60, seed: "Friday" }, null, []], "it counts for nothing");
  assert.equal(w.store.winsOf(GAME, a), null);
  play(w, a, "together");
  play(w, b, "together");
  assert.deepEqual(mine(w, b)!.rules, { pace: 60, seed: "Friday" });
  start(w, [a, b]);
  assert.deepEqual([went.length, went[0]!.seed, went[1]!.seed], [2, "custom:color-call:friday", "custom:color-call:friday"], "the same game again");
  play(w, a, "together");
  w.say(a, { op: "rules", rules: {} });
  assert.equal(mine(w, a)!.rules, undefined);
});

test("rules: they change what they say, and the same seed is the same game", () => {
  const usual = makeRound("s", 4, true);
  assert.deepEqual(makeRound("s", 4, true, 100), usual);
  assert.ok(makeRound("s", 4, true, 60).moveMs > usual.moveMs && makeRound("s", 4, true, 150).moveMs < usual.moveMs);
  assert.deepEqual(makeRound("s", 4, true, 60).holds, usual.holds, "only the time is another one");
  const [slow, wave, fast] = [60, 100, 150].map((pace) => makeWave(seeded("w"), 1, 0, pace));
  const wait = (v: typeof wave): number => v!.volleys[2]!.at - v!.volleys[2]!.from;
  assert.ok(wait(slow) > wait(wave) && wait(wave) > wait(fast));

  const made = (id: HallGameId, rules: object): { ends: number; view: string } => {
    const { create } = id === "slide" ? slideGame : colorCall;
    const game = create({ seed: "custom:x", together: true, daily: false, best: null, players: ["a", "b"], rules, host: { paint() {}, put() {}, tile: () => null, seat: (s) => s } });
    const view = game.view(null, 0) as unknown as { ends: number };
    return { ends: view.ends, view: JSON.stringify(view) };
  };
  assert.deepEqual([made("slide", {}).ends, made("slide", { time: 180 }).ends], [90_000, 180_000]);
  assert.equal(made("slide", {}).view, made("slide", {}).view);
});

/* ---------------- a guest signs in ---------------- */

test("a guest who signs in goes on in the same place of a game that has not begun", () => {
  const w = world();
  const [a, g, b] = [w.person(), guest(w), w.person()];
  play(w, a, "together");
  const { code, id } = mine(w, a)!;
  w.say(g, { op: "link", code });
  w.say(b, { op: "join", id });
  const account = `P-new-${guests}`;
  w.hall.disconnect(g);
  w.at.delete(g);
  w.hall.handOver(g, account);
  assert.deepEqual(mine(w, a)!.players.map((p) => p.address), [a, account, b]);
  const roomId = w.hall.lobbyRoom(account)!;
  assert.equal(roomId, w.at.get(a)!.roomId);
  const spot = w.hall.comeBack(account, roomId)!;
  w.at.set(account, spot);
  w.hall.arrive(account, roomId);
  w.run(15_000);
  assert.deepEqual([mine(w, account)!.mine, mine(w, account)!.players.length], [false, 3]);
  w.say(account, { op: "leave" });
  assert.equal(w.at.get(account)!.roomId, "arcade", "back to where the guest came from");
  assert.equal(w.hall.inRun(g), false);
});

test("a guest who signs in with an account that was taken out comes to the lobby and not into the game", () => {
  const w = world();
  const [a, b, g] = [w.person(), w.person(), guest(w)];
  play(w, a, "together");
  const { code, id } = mine(w, a)!;
  w.say(b, { op: "join", id });
  w.say(a, { op: "remove", address: b });
  w.say(b, { op: "leave" });
  w.say(g, { op: "link", code });
  w.hall.handOver(g, b);
  assert.deepEqual([mine(w, a)!.players.length, w.hall.lobbyRoom(b) !== null, w.at.get(g)!.roomId], [1, true, "chamber"]);
});

test("the rules of the games are the same file for the server and for players", () => {
  const read = (at: string): string => readFileSync(new URL(at, import.meta.url), "utf8");
  assert.equal(read("../src/hall/shared/rules.ts"), read("../../client/src/connected/worlds/shared/rules.ts"));
  assert.ok(hallGame("slide"));
});
