import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { CommunityGames, GAMES_LIMITS, type GameStateMsg, type GamesHost, type GamesMsg } from "../src/communityGames/engine.js";
import { ADDONS_DIR, loadAddons, manifestProblems, type Addon } from "../src/communityGames/manifest.js";
import { GAME_KINDS } from "../src/communityGames/kinds/index.js";
import { GameSwitches, parseSwitch } from "../src/communityGames/switches.js";

const strings = { en: { title: "Test" } };
const base = { id: "test", version: "1.0.0", icon: "🎲", frontend: "frontend/index.html", strings };
const boardRules = (w = 3, h = 3, line = 3, place = "any-empty") => ({
  board: { width: w, height: h, place, win: { line }, full: "draw" },
  turns: { first: "inviter", seconds: 30, timeout: "forfeit" },
});
const rpsRules = {
  sealed: {
    options: ["rock", "paper", "scissors"],
    rounds: 3,
    seconds: 10,
    revealSeconds: 5,
    show: "rock-paper-scissors",
    score: { by: "beats", beats: { rock: ["scissors"], paper: ["rock"], scissors: ["paper"] } },
  },
};
const ADDONS = new Map<string, Addon>([
  ["ttt", { ...base, id: "ttt", kind: "board", calls: ["board.place"], rules: boardRules(), game: GAME_KINDS.board! }],
  ["four", { ...base, id: "four", kind: "board", calls: ["board.place"], rules: boardRules(7, 6, 4, "drop"), game: GAME_KINDS.board! }],
  ["rps", { ...base, id: "rps", kind: "sealed", calls: ["sealed.submit"], rules: rpsRules, game: GAME_KINDS.sealed! }],
]);

function world(people = ["A", "B", "C", "D"]) {
  let now = 1_000_000;
  const rooms = new Map(people.map((p) => [p, "hub"]));
  const busy = new Set<string>();
  const off = new Set<string>();
  const inbox: { to: string; msg: GamesMsg }[] = [];
  const logs: { address: string; event: string; why?: string }[] = [];
  const host: GamesHost = {
    now: () => now,
    random: () => 0.4,
    playerName: (room, a) => (rooms.get(a) === room ? `name-${a}` : null),
    findPlayer: (room, named) => [...rooms.keys()].find((a) => rooms.get(a) === room && a === named.trim()) ?? null,
    busyElsewhere: (_r, a) => busy.has(a),
    send: (to, msg) => void inbox.push({ to, msg: structuredClone(msg) }),
    broadcast: (room, msg) => {
      for (const [a, r] of rooms) if (r === room) inbox.push({ to: a, msg: structuredClone(msg) });
    },
    allowed: (id) => !off.has(id),
    log: (e) => void logs.push(e),
  };
  const games = new CommunityGames(host, ADDONS);
  let seq = 0;
  const to = <T extends GamesMsg["type"]>(who: string, type: T) =>
    inbox.filter((m) => m.to === who && m.msg.type === type).map((m) => m.msg as Extract<GamesMsg, { type: T }>);
  const state = (who: string) => to(who, "addonState").at(-1) as GameStateMsg;
  const call = (who: string, fn: string, args?: unknown, extra: Record<string, unknown> = {}) => {
    now += 250; // Within the limit of calls per second.
    games.call(who, rooms.get(who)!, { seq: ++seq, fn, args, gameId: state(who)?.gameId, turn: state(who)?.game?.turn, ...extra });
    const r = to(who, "addonResult").at(-1)!;
    assert.equal(r.seq, seq, "every call is answered");
    return r.ok ? "ok" : r.reason;
  };
  const pass = (ms: number) => {
    for (const end = now + ms; now < end; ) {
      now = Math.min(end, now + 250);
      games.tick();
    }
  };
  /** Start a game between two players, up to the first turn. */
  const play = (a: string, b: string, addonId: string) => {
    assert.equal(call(a, "invite.ask", { addonId, player: b }), "ok");
    assert.equal(call(b, "invite.accept"), "ok");
    pass(GAMES_LIMITS.startMs);
    assert.equal(state(a).phase, "playing");
  };
  return { games, call, pass, play, state, to, inbox, busy, off, rooms, logs, advance: (ms: number) => (now += ms) };
}

test("a line of three wins, and both players are told", () => {
  const w = world();
  w.play("A", "B", "ttt");
  assert.equal(w.state("A").me, "p1");
  assert.equal(w.call("B", "board.place", { x: 0, y: 0 }), "not-your-turn");
  for (const [who, x, y] of [["A", 0, 0], ["B", 0, 1], ["A", 1, 0], ["B", 1, 1], ["A", 2, 0]] as const) {
    assert.equal(w.call(who, "board.place", { x, y }), "ok");
  }
  for (const who of ["A", "B"]) {
    assert.deepEqual(w.state(who).result, { winners: ["p1"], why: "line" });
    assert.deepEqual(w.state(who).wins, { p1: 1, p2: 0 });
    assert.equal((w.state(who).game!.line as unknown[]).length, 3);
  }
  assert.deepEqual(w.logs.map((l) => l.event), ["start", "start", "end", "end"]);
});

test("a full board is a draw", () => {
  const w = world();
  w.play("A", "B", "ttt");
  const order = [[0, 0], [1, 0], [2, 0], [1, 1], [0, 1], [2, 1], [1, 2], [0, 2], [2, 2]];
  order.forEach(([x, y], i) => assert.equal(w.call(i % 2 ? "B" : "A", "board.place", { x, y }), "ok"));
  assert.deepEqual(w.state("A").result, { winners: [], why: "full" });
});

test("four in a row: pieces fall, a full column is refused, all four directions win", () => {
  for (const [moves, name] of [
    [[0, 6, 1, 6, 2, 6, 3], "across"],
    [[0, 1, 0, 1, 0, 1, 0], "up"],
    [[0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3], "rising"],
    [[3, 2, 2, 1, 1, 0, 1, 0, 0, 6, 0], "falling"],
  ] as const) {
    const w = world();
    w.play("A", "B", "four");
    moves.forEach((x, i) => assert.equal(w.call(i % 2 ? "B" : "A", "board.place", { x }), "ok", name));
    assert.deepEqual(w.state("B").result, { winners: ["p1"], why: "line" }, name);
  }
  const w = world();
  w.play("A", "B", "four");
  for (let i = 0; i < 6; i++) assert.equal(w.call(i % 2 ? "B" : "A", "board.place", { x: 0 }), "ok");
  assert.equal(w.call("A", "board.place", { x: 0 }), "not-allowed");
});

test("forged moves change nothing", () => {
  const w = world();
  w.play("A", "B", "ttt");
  const before = w.state("A").rev;
  const bad: unknown[] = [undefined, null, [], "x", {}, { x: 0 }, { x: 3, y: 0 }, { x: -1, y: 0 }, { x: 0.5, y: 0 }, { x: "0", y: 0 }, { x: NaN, y: 0 },
    { x: 0, y: 0, winner: "p1" }, JSON.parse('{"__proto__":{"x":0},"y":0}'), { x: { valueOf: 0 }, y: 0 }];
  for (const args of bad) assert.equal(w.call("A", "board.place", args), "not-allowed", JSON.stringify(args));
  assert.equal(w.call("A", "board.place", { x: 0, y: 0 }, { turn: 5 }), "not-now");
  assert.equal(w.call("A", "board.place", { x: 0, y: 0 }, { gameId: "__proto__" }), "not-now");
  assert.equal(w.call("C", "board.place", { x: 0, y: 0 }, { gameId: w.state("A").gameId, turn: 0 }), "not-now");
  for (const fn of ["score.set", "sealed.submit", "constructor", "", null, {}]) assert.equal(w.call("A", fn as string, { x: 0, y: 0 }), "undeclared");
  assert.equal(w.state("A").rev, before);
});

test("the clock: a slow player loses, and a move after the end is too late", () => {
  const w = world();
  w.play("A", "B", "ttt");
  w.advance(31_000);
  assert.equal(w.call("A", "board.place", { x: 0, y: 0 }), "not-now");
  w.pass(250);
  assert.deepEqual(w.state("A").result, { winners: ["p2"], why: "timeout" });
});

test("a choice stays secret until both chose", () => {
  const w = world();
  w.play("A", "B", "rps");
  assert.equal(w.call("C", "game.watch", {}, { gameId: w.state("A").gameId }), "ok");
  const mark = w.inbox.length;
  assert.equal(w.call("A", "sealed.submit", { option: 1 }), "ok");
  const seen = w.inbox.slice(mark).filter((m) => m.to !== "A");
  assert.ok(seen.length > 0);
  // The list of options names every option, so look at everything but that.
  for (const m of seen) {
    const text = JSON.stringify(m.msg, (k, v) => (k === "options" ? undefined : v));
    assert.ok(!/paper|"option"/.test(text), text);
  }
  assert.deepEqual(w.state("A").you, { choice: "paper" });
  assert.deepEqual(w.state("B").you, { choice: null });
  assert.equal(w.state("C").you, null);
  assert.deepEqual(w.state("B").game!.chosen, ["p1"]);
  assert.equal(w.call("A", "sealed.submit", { option: 0 }), "already");
  assert.equal(w.call("B", "sealed.submit", { option: 0 }), "ok");
  assert.deepEqual(w.state("B").game!.choices, { p1: "paper", p2: "rock" });
  assert.deepEqual(w.state("B").scores, { p1: 1, p2: 0 });
  const show = w.to("D", "addonShow").at(-1)!;
  assert.deepEqual(show.show, { stage: "reveal", choices: ["paper", "rock"], msAgo: 0 });
});

test("rock paper scissors ends when the lead is safe, and after two idle rounds", () => {
  const w = world();
  w.play("A", "B", "rps");
  for (let i = 0; i < 2; i++) {
    w.call("A", "sealed.submit", { option: 0 });
    w.call("B", "sealed.submit", { option: 2 });
    w.pass(5_250);
  }
  assert.deepEqual(w.state("A").result, { winners: ["p1"], why: "score" });
  assert.equal(w.to("D", "addonShow").at(-1)!.show, null, "the show over the heads ends");

  const idle = world();
  idle.play("A", "B", "rps");
  idle.pass(31_000);
  assert.deepEqual(idle.state("A").result, { winners: [], why: "timeout" });
});

test("invitations: decline, cooldown, limit, expiry, cancel", () => {
  const w = world(["A", "B", "C", "D", "E", "F", "G"]);
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: "B" }), "ok");
  assert.equal(w.to("C", "addonState").length, 0, "a personal invitation is not public");
  assert.deepEqual(w.to("C", "addonRoom").at(-1)!.games, []);
  assert.equal(w.call("C", "invite.accept", {}, { gameId: w.state("A").gameId }), "not-now");
  assert.equal(w.call("C", "invite.ask", { addonId: "ttt", player: "B" }), "busy");
  assert.equal(w.call("B", "invite.decline"), "ok");
  assert.equal(w.to("A", "addonGone").at(-1)!.why, "declined");
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: "B" }), "asked-recently");
  for (const p of ["C", "D", "E", "F"]) {
    assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: p }), "ok");
    assert.equal(w.call("A", "invite.cancel"), "ok");
  }
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: "G" }), "asked-recently");
  assert.equal(w.call("A", "invite.open", { addonId: "ttt" }), "ok");
  w.pass(GAMES_LIMITS.inviteMs + 250);
  assert.equal(w.to("A", "addonGone").at(-1)!.why, "expired");
  assert.equal(w.games.running().length, 0);
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: "A" }), "not-here");
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: "nobody" }), "not-here");
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: { a: 1 } }), "not-here");
  assert.equal(w.call("A", "invite.open", { addonId: "nope" }), "off");
  w.busy.add("A");
  assert.equal(w.call("A", "invite.open", { addonId: "ttt" }), "busy");
});

test("a player named in another form is found, and gets the invitation", () => {
  const w = world();
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: " B " }), "ok");
  assert.equal(w.state("B").asked!.address, "B");
  assert.equal(w.call("B", "invite.accept"), "ok");
});

test("two open invitations: accepting one closes your own", () => {
  const w = world();
  w.call("A", "invite.open", { addonId: "ttt" });
  w.call("B", "invite.open", { addonId: "rps" });
  assert.equal(w.call("B", "invite.accept", {}, { gameId: w.state("A").gameId }), "ok");
  assert.equal(w.games.running().length, 1);
  assert.equal(w.call("C", "invite.accept", {}, { gameId: w.state("A").gameId }), "not-now");
});

test("a lost connection keeps the seat for a while, then forfeits", () => {
  const w = world();
  w.play("A", "B", "ttt");
  w.call("A", "board.place", { x: 0, y: 0 });
  w.games.disconnect("B");
  assert.equal(w.state("A").seats[1]!.here, false);
  w.pass(10_000);
  w.games.arrive("B", "hub");
  w.games.resume("B");
  assert.equal(w.state("B").game!.cells, "1../.../...");
  assert.equal(w.state("A").seats[1]!.here, true);
  assert.ok(w.state("B").msLeft <= 20_000, "the clock went on");
  w.games.disconnect("B");
  w.pass(GAMES_LIMITS.awayMs + 250);
  assert.equal(w.state("A").result!.winners[0], "p1");
});

test("leaving the room gives the game to the other, who can start another", () => {
  const w = world();
  w.play("A", "B", "ttt");
  w.rooms.set("A", "chamber");
  w.games.depart("A");
  assert.deepEqual(w.state("B").result, { winners: ["p2"], why: "left" });
  assert.equal(w.to("A", "addonGone").length, 1);
  assert.equal(w.logs.filter((l) => l.event === "end" && l.address === "A").length, 1);
  assert.equal(w.call("B", "game.rematch"), "not-now");
  assert.equal(w.call("B", "invite.ask", { addonId: "ttt", player: "C" }), "ok");
});

test("a rematch swaps who starts and keeps the count; one player alone does not start it", () => {
  const w = world();
  w.play("A", "B", "ttt");
  w.pass(30_250);
  assert.equal(w.call("A", "game.rematch"), "ok");
  assert.equal(w.state("A").phase, "result");
  assert.equal(w.call("B", "game.rematch"), "ok");
  assert.equal(w.state("A").phase, "playing");
  assert.equal(w.state("A").game!.next, "p2");
  assert.deepEqual(w.state("A").wins, { p1: 0, p2: 1 });
});

test("watching shows the game and gives no move", () => {
  const w = world();
  w.play("A", "B", "ttt");
  const gameId = w.state("A").gameId;
  assert.equal(w.call("C", "game.watch", {}, { gameId }), "ok");
  assert.equal(w.state("C").me, null);
  assert.equal(w.call("C", "board.place", { x: 0, y: 0 }), "not-now");
  w.call("A", "board.place", { x: 0, y: 0 });
  assert.equal(w.state("C").game!.turn, 1);
  w.call("C", "game.unwatch");
  w.call("B", "board.place", { x: 1, y: 0 });
  assert.equal(w.state("C").game!.turn, 1);
});

test("many games at once stay apart, and the switch ends them", () => {
  const people = Array.from({ length: 80 }, (_, i) => `P${i}`);
  const w = world(people);
  for (let i = 0; i < 80; i += 2) {
    w.games.call(people[i]!, "hub", { seq: 1, fn: "invite.ask", args: { addonId: "rps", player: people[i + 1] } });
    w.games.call(people[i + 1]!, "hub", { seq: 1, fn: "invite.accept", gameId: w.state(people[i]!).gameId });
  }
  w.pass(GAMES_LIMITS.startMs);
  assert.equal(w.games.running().length, 40);
  w.call("P0", "sealed.submit", { option: 0 });
  assert.deepEqual(w.state("P2").game!.chosen, []);
  w.off.add("rps");
  w.games.switched(["hub"]);
  assert.equal(w.games.running().length, 0);
  assert.equal(w.to("P7", "addonGone").at(-1)!.why, "stopped");
  assert.deepEqual(w.to("P7", "addonList").at(-1)!.addons.map((a) => a.id), ["ttt", "four"]);
});

test("too many calls are refused", () => {
  const w = world();
  for (let i = 0; i < 30; i++) w.games.call("A", "hub", { seq: i, fn: "game.unwatch" });
  assert.equal(w.to("A", "addonResult").filter((r) => r.ok).length, GAMES_LIMITS.callBurst);
  assert.equal(w.to("A", "addonResult").at(-1)!.reason, "rate");
});

test("a broken game ends alone", (t) => {
  t.mock.method(console, "error", () => {});
  const w = world();
  w.play("A", "B", "ttt");
  w.play("C", "D", "rps");
  const addon = ADDONS.get("ttt")!;
  const start = addon.game;
  addon.game = { ...start, start: () => { throw new Error("boom"); } };
  try {
    w.pass(30_250);
    w.call("A", "game.rematch");
    w.call("B", "game.rematch");
  } finally {
    addon.game = start;
  }
  assert.equal(w.to("A", "addonGone").at(-1)!.why, "stopped");
  assert.deepEqual(w.games.running().map((g) => g.addonId), ["rps"]);
});

const good = () => ({
  id: "my-game", version: "1.0.0", apiVersion: "1", icon: "🔴", frontend: "frontend/index.html", kind: "board",
  capabilities: ["session", "board"], calls: ["board.place"], rules: { lobby: { mode: "1v1" }, ...boardRules() },
  storage: "none", budgets: { callsPerSecond: 2, bundleKB: 60, memoryMB: 20 }, strings, dependencies: {},
});

test("addon.json: a good one passes, each mistake is named", () => {
  assert.deepEqual(manifestProblems(good(), "my-game"), []);
  const cases: [string, (m: any) => void, RegExp][] = [
    ["other folder", (m) => (m.id = "other"), /id must equal the folder/],
    ["unknown field", (m) => (m.admin = true), /admin is not a known/],
    ["path out", (m) => (m.frontend = "frontend/../../x.html"), /frontend/],
    ["other capability", (m) => m.capabilities.push("chat"), /capabilities/],
    ["other call", (m) => m.calls.push("score.set"), /calls/],
    ["impossible line", (m) => (m.rules.board.win.line = 5), /longer than the board/],
    ["huge board", (m) => (m.rules.board.width = 999), /3 to 15/],
    ["hosted", (m) => (m.rules.lobby.mode = "hosted"), /not available yet/],
    ["extra rule", (m) => (m.rules.onWin = "x"), /onWin/],
    ["icon", (m) => (m.icon = "<b>"), /emoji/],
    ["big bundle", (m) => (m.budgets.bundleKB = 5000), /bundleKB/],
    ["strings", (m) => (m.strings.es = { nope: "x" }), /not in en/],
  ];
  for (const [name, spoil, expected] of cases) {
    const m = good();
    spoil(m);
    assert.match(manifestProblems(m, "my-game").join("\n"), expected, name);
  }
  for (const junk of [null, [], "x", 3]) assert.ok(manifestProblems(junk, "my-game").length > 0);
});

test("the addons in this repository are all fine", () => {
  const problems: string[] = [];
  const found = loadAddons(ADDONS_DIR, (l) => problems.push(l));
  assert.deepEqual(problems, []);
  for (const id of ["four-in-a-row", "tic-tac-toe", "rock-paper-scissors"]) assert.ok(found.has(id), id);
});

test("switches: off by default, kept in the file, and off when the file is broken", (t) => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "games-")), "s.json");
  const s = new GameSwitches("off", file);
  assert.equal(s.allows("x", "hub"), false);
  s.set("x", parseSwitch({ state: "room", roomId: "Test" })!);
  assert.equal(new GameSwitches("off", file).allows("x", "test"), true);
  assert.equal(new GameSwitches("all", file).allows("x", "hub"), false);
  assert.equal(new GameSwitches("all", file).allows("y", "hub"), true);
  for (const bad of [null, {}, { state: "on" }, { state: "room" }, { state: "room", roomId: "../x" }]) assert.equal(parseSwitch(bad), null);
  t.mock.method(console, "error", () => {});
  fs.writeFileSync(file, "{oops");
  assert.equal(new GameSwitches("all", file).allows("y", "hub"), false);
});
