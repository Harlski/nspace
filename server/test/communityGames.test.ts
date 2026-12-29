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
const withKeep = (keep: number, r = boardRules()) => ({ ...r, board: { ...r.board, keep } });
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
const duelRules = {
  sealed: {
    options: ["charge", "block", "strike", "smash"],
    rounds: 6,
    seconds: 10,
    revealSeconds: 3,
    show: "panel",
    score: { by: "beats", beats: { strike: ["charge", "smash"], smash: ["charge", "block"] } },
    hearts: { each: 3, takes: { smash: 2 } },
    energy: { start: 1, most: 3, gives: { charge: 1 }, costs: { strike: 1, smash: 2 } },
  },
};
const moveRules = (over = {}) => ({
  move: { width: 4, height: 4, directions: "all", reach: 3, behind: "gone", win: "last-to-move", ...over },
  turns: { first: "inviter", seconds: 30, timeout: "forfeit" },
});
const ADDONS = new Map<string, Addon>([
  ["ttt", { ...base, id: "ttt", kind: "board", calls: ["board.place"], rules: boardRules(), game: GAME_KINDS.board! }],
  ["ttt3", { ...base, id: "ttt3", kind: "board", calls: ["board.place"], rules: withKeep(3), game: GAME_KINDS.board! }],
  ["four", { ...base, id: "four", kind: "board", calls: ["board.place"], rules: boardRules(7, 6, 4, "drop"), game: GAME_KINDS.board! }],
  ["rps", { ...base, id: "rps", kind: "sealed", calls: ["sealed.submit"], rules: rpsRules, game: GAME_KINDS.sealed! }],
  ["duel", { ...base, id: "duel", kind: "sealed", calls: ["sealed.submit"], rules: duelRules, game: GAME_KINDS.sealed! }],
  ["floor", { ...base, id: "floor", kind: "move", calls: ["move.to"], rules: moveRules(), game: GAME_KINDS.move! }],
  ["steps", { ...base, id: "steps", kind: "move", calls: ["move.to"], rules: moveRules({ directions: "straight", reach: 1 }), game: GAME_KINDS.move! }],
]);

function world(people = ["A", "B", "C", "D"]) {
  let now = 1_000_000;
  const rooms = new Map(people.map((p) => [p, "hub"]));
  const busy = new Set<string>();
  const off = new Set<string>();
  /** `B>A`: B blocked A. */
  const blocks = new Set<string>();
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
      for (const [a, r] of rooms) {
        if (r !== room) continue;
        inbox.push({ to: a, msg: structuredClone(msg.type === "addonRoom" ? { ...msg, games: games.offersFor(a, msg.games) } : msg) });
      }
    },
    blocked: (by, who) => blocks.has(`${by}>${who}`),
    allowed: (id) => !off.has(id),
    stood: () => null,
    bannerGame: () => null,
    bannersIn: () => [],
    bannerRooms: () => [],
    nameOf: (a) => `name-${a}`,
    liveRooms: () => new Set(rooms.values()),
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
  const block = (by: string, who: string, on = true) => {
    if (on) blocks.add(`${by}>${who}`);
    else blocks.delete(`${by}>${who}`);
    games.blockChanged(by, who, rooms.get(by)!);
  };
  return { games, call, pass, play, state, to, inbox, busy, off, rooms, logs, block, advance: (ms: number) => (now += ms) };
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

test("keep: the oldest piece goes, does not count for a line, and there is no draw", () => {
  const w = world();
  w.play("A", "B", "ttt3");
  const move = (who: string, x: number, y: number) => w.call(who, "board.place", { x, y });
  const board = () => w.state("A").game!;
  // A: top left, top middle, bottom left. B: middle left, middle, bottom right.
  for (const [who, x, y] of [["A", 0, 0], ["B", 0, 1], ["A", 1, 0], ["B", 1, 1], ["A", 0, 2]] as const) {
    assert.equal(move(who, x, y), "ok");
    assert.equal(board().leaving, null, "nobody whose turn it is has three yet");
  }
  assert.equal(move("B", 2, 2), "ok");
  assert.equal(board().cells, "11./22./1.2");
  assert.deepEqual(board().leaving, { x: 0, y: 0 });
  assert.equal(move("A", 0, 0), "not-allowed", "its square is free only afterwards");
  // This would finish the top row, but the first piece of it goes.
  assert.equal(move("A", 2, 0), "ok");
  assert.equal(board().cells, ".11/22./1.2");
  assert.equal(w.state("A").result, null);
  assert.deepEqual(board().leaving, { x: 0, y: 1 }, "now the oldest of the other player");
  assert.equal(move("B", 0, 0), "ok");
  assert.equal(board().cells, "211/.2./1.2");
  // The first player to have a line of the three that stay wins, after any number of turns.
  assert.deepEqual(w.state("A").result, { winners: ["p2"], why: "line" });
  assert.equal(board().leaving, null);

  // Squares that never make a line. Without `keep`, the ninth turn is a draw.
  const long = world();
  long.play("A", "B", "ttt3");
  const squares = { A: [[0, 0], [1, 0], [0, 1], [2, 2]], B: [[1, 1], [2, 1], [0, 2], [1, 2]] } as const;
  for (let i = 0; i < 30; i++) {
    const who = i % 2 ? "B" : "A";
    const [x, y] = squares[who][(i >> 1) % 4]!;
    assert.equal(long.call(who, "board.place", { x, y }), "ok", `turn ${i + 1}`);
    assert.equal(long.state("A").result, null, `turn ${i + 1}`);
  }
  assert.equal((long.state("A").game!.cells as string).replace(/[^12]/g, "").length, 6);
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

test("who won is shown over the heads: the same for all, another one for a rematch, none for a draw", () => {
  const w = world();
  const win = (first: string, second: string) => {
    for (const [who, x, y] of [[first, 0, 0], [second, 0, 1], [first, 1, 0], [second, 1, 1], [first, 2, 0]] as const) {
      assert.equal(w.call(who, "board.place", { x, y }), "ok");
    }
  };
  w.play("A", "B", "ttt");
  win("A", "B");
  const shown = (who: string) => w.to(who, "addonShow").at(-1)!;
  const first = shown("D").show as { stage: string; finish: string; winner: number; msAgo: number };
  assert.deepEqual({ ...first, finish: "" }, { stage: "finish", finish: "", winner: 0, msAgo: 0 });
  assert.deepEqual(shown("A"), shown("D"), "a bystander sees the same");
  // Somebody comes in while it plays, and somebody else too late.
  w.pass(2_000);
  assert.deepEqual(w.games.arrive("C", "hub").shows.map((s) => s.show), [{ ...first, msAgo: 2_000 }]);
  w.pass(GAMES_LIMITS.finishMs);
  assert.deepEqual(w.games.arrive("C", "hub").shows, []);

  w.call("A", "game.rematch");
  w.call("B", "game.rematch");
  assert.equal(shown("D").show, null, "a rematch ends it");
  win("B", "A");
  const second = shown("D").show as typeof first;
  assert.equal(second.winner, 1);
  assert.notEqual(second.finish, first.finish);
  const count = w.to("D", "addonShow").length;
  w.call("A", "game.leave");
  w.call("B", "game.leave");
  assert.equal(w.to("D", "addonShow").length, count, "it plays on when both have left");

  const draw = world();
  draw.play("A", "B", "ttt");
  [[0, 0], [1, 0], [2, 0], [1, 1], [0, 1], [2, 1], [1, 2], [0, 2], [2, 2]].forEach(([x, y], i) => draw.call(i % 2 ? "B" : "A", "board.place", { x, y }));
  assert.equal(draw.state("A").result!.why, "full");
  assert.equal(draw.to("D", "addonShow").length, 0);
});

test("a game with its own show tells who won itself, unless somebody left", () => {
  const w = world();
  w.play("A", "B", "rps");
  w.call("A", "sealed.submit", { option: 0 });
  w.call("A", "game.leave");
  const show = w.to("D", "addonShow").at(-1)!.show!;
  assert.ok(show.stage === "finish" && show.winner === 1);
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

const [CHARGE, BLOCK, STRIKE, SMASH] = [0, 1, 2, 3];

test("hearts and energy: what a round costs, and the first without hearts loses", () => {
  const w = world();
  w.play("A", "B", "duel");
  const round = (a: number, b: number) => {
    assert.equal(w.call("A", "sealed.submit", { option: a }), "ok");
    assert.equal(w.call("B", "sealed.submit", { option: b }), "ok");
    const { hearts, energy, roundWinner } = w.state("B").game as any;
    w.pass(3_000);
    return [hearts.left.p1, hearts.left.p2, energy.left.p1, energy.left.p2, roundWinner];
  };
  assert.equal(w.call("A", "sealed.submit", { option: SMASH }), "not-allowed", "one energy does not pay for it");
  assert.deepEqual(w.state("A").you, { choice: null });
  assert.equal(w.state("A").scores, null, "the hearts say how it stands");
  assert.deepEqual(round(STRIKE, CHARGE), [3, 2, 0, 2, "p1"]);
  assert.equal(w.call("A", "sealed.submit", { option: STRIKE }), "not-allowed", "nothing left");
  assert.deepEqual(round(CHARGE, STRIKE), [2, 2, 1, 1, "p2"]);
  assert.deepEqual(round(BLOCK, STRIKE), [2, 2, 1, 0, null]);
  assert.deepEqual(round(CHARGE, BLOCK), [2, 2, 2, 0, null]);
  assert.equal(w.state("A").phase, "playing");
  assert.deepEqual(round(SMASH, BLOCK), [2, 0, 0, 0, "p1"], "takes two, and energy is paid");
  assert.deepEqual(w.state("A").result, { winners: ["p1"], why: "score" });
  assert.equal(w.to("D", "addonShow").at(-1)!.show!.stage, "finish");
});

test("hearts: whoever does not choose is hit, energy has a limit, and the last round counts hearts", () => {
  const w = world();
  w.play("A", "B", "duel");
  for (let i = 0; i < 2; i++) {
    w.call("A", "sealed.submit", { option: CHARGE });
    w.pass(13_250);
  }
  let g = w.state("A").game as any;
  assert.deepEqual([g.hearts.left, g.energy.left], [{ p1: 3, p2: 1 }, { p1: 3, p2: 1 }]);
  const both = (a: number, b: number) => {
    w.call("A", "sealed.submit", { option: a });
    w.call("B", "sealed.submit", { option: b });
    w.pass(3_000);
  };
  both(CHARGE, BLOCK);
  g = w.state("A").game;
  assert.equal(g.energy.left.p1, 3, "never more than the most");
  // Far behind in hearts is not lost yet: only the last round ends it.
  both(BLOCK, BLOCK);
  both(BLOCK, BLOCK);
  assert.equal(w.state("A").phase, "playing");
  both(BLOCK, BLOCK);
  assert.deepEqual(w.state("A").result, { winners: ["p1"], why: "score" });
});

test("energy does not give a choice away", () => {
  const w = world();
  w.play("A", "B", "duel");
  const before = JSON.stringify((w.state("B").game as any).energy);
  w.call("A", "sealed.submit", { option: STRIKE });
  const seen = w.state("B");
  assert.equal(JSON.stringify((seen.game as any).energy), before);
  assert.deepEqual([seen.game!.chosen, seen.game!.choices, seen.you], [["p1"], null, { choice: null }]);
});

test("a piece slides until something is in the way, and the square it left is gone", () => {
  const w = world();
  w.play("A", "B", "floor");
  const g = () => w.state("A").game as any;
  assert.equal(g().cells, "..2./..../..../.1..");
  const sorted = () => g().moves.map((m: { x: number; y: number }) => `${m.x}${m.y}`).sort().join(" ");
  assert.equal(sorted(), "02 10 11 12 03 22 23 31 33".split(" ").sort().join(" "));
  for (const args of [{ x: 1, y: 3 }, { x: 2, y: 0 }, { x: 0, y: 0 }, { x: 4, y: 3 }, { x: 1 }, null]) assert.equal(w.call("A", "move.to", args), "not-allowed", JSON.stringify(args));
  assert.equal(w.call("B", "move.to", { x: 2, y: 1 }), "not-your-turn");
  assert.equal(w.call("A", "move.to", { x: 1, y: 1 }), "ok");
  assert.equal(g().cells, "..2./.1../..../.#..");
  assert.deepEqual([g().from, g().last, g().next], [{ x: 1, y: 3 }, { x: 1, y: 1 }, "p2"]);
  assert.ok(!sorted().includes("02"), "not over the other piece");
  assert.equal(w.call("B", "move.to", { x: 2, y: 3 }), "ok");
  assert.ok(!sorted().split(" ").includes("20") && !sorted().split(" ").includes("13"), "not onto or over a gone square");
});

test("whoever cannot move loses, always before the squares run out", () => {
  for (const [id, seed] of ["floor", "steps"].flatMap((id) => Array.from({ length: 25 }, (_, i) => [id, i] as const))) {
    const w = world();
    w.play("A", "B", id);
    let r = seed + 1;
    let turns = 0;
    let mover = "";
    while (w.state("A").phase === "playing") {
      const g = w.state("A").game as any;
      assert.ok(g.moves.length > 0, "a turn always has a move");
      const m = g.moves[(r = (r * 48271) % 2147483647) % g.moves.length];
      mover = g.next;
      assert.equal(w.call(mover === "p1" ? "A" : "B", "move.to", m), "ok");
      assert.ok(++turns <= 14, "16 squares, two of them taken");
      assert.equal((w.state("A").game!.cells as string).replace(/[^#]/g, "").length, turns);
    }
    assert.deepEqual(w.state("A").result, { winners: [mover], why: "stuck" });
    assert.deepEqual(w.state("A").game!.moves, []);
  }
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

test("a rematch rechecks both seats when the first voter starts another activity", () => {
  const w = world();
  w.play("A", "B", "ttt");
  w.pass(30_250);
  assert.equal(w.call("A", "game.rematch"), "ok");
  w.busy.add("A");
  assert.equal(w.call("B", "game.rematch"), "busy");
  assert.equal(w.state("B").phase, "result");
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

test("two players keep their running score in a new game, whoever invites, but not in another one", () => {
  const w = world();
  const loses = (): void => {
    w.pass(30_250);
    assert.equal(w.state("A").phase, "result");
    w.pass(GAMES_LIMITS.resultMs + 250);
  };
  w.play("A", "B", "ttt");
  loses();
  w.play("B", "A", "ttt");
  assert.deepEqual(w.state("A").wins, { p1: 1, p2: 0 }, "B sits first now and has the win");
  loses();
  w.play("A", "B", "ttt3");
  assert.deepEqual(w.state("A").wins, { p1: 0, p2: 0 });
  loses();
  w.play("A", "C", "ttt");
  assert.deepEqual(w.state("A").wins, { p1: 0, p2: 0 });
  loses();
  w.play("A", "B", "ttt");
  assert.deepEqual(w.state("A").wins, { p1: 1, p2: 1 });
  loses();
  w.pass(GAMES_LIMITS.scoreMs + 60_000);
  w.play("A", "B", "ttt");
  assert.deepEqual(w.state("A").wins, { p1: 0, p2: 0 });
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
  assert.deepEqual(w.to("P7", "addonList").at(-1)!.addons.map((a) => a.id), ["ttt", "ttt3", "four", "duel", "floor", "steps"]);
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
  storage: "none", budgets: { callsPerSecond: 2, bundleKB: 60, memoryMB: 20 }, strings: structuredClone(strings), dependencies: {},
});

test("addon.json: a good one passes, each mistake is named", () => {
  assert.deepEqual(manifestProblems(good(), "my-game"), []);
  assert.deepEqual(manifestProblems({ ...good(), rules: { ...good().rules, ...withKeep(3) } }, "my-game"), []);
  const cases: [string, (m: any) => void, RegExp][] = [
    ["other folder", (m) => (m.id = "other"), /id must equal the folder/],
    ["unknown field", (m) => (m.admin = true), /admin is not a known/],
    ["path out", (m) => (m.frontend = "frontend/../../x.html"), /frontend/],
    ["other capability", (m) => m.capabilities.push("chat"), /capabilities/],
    ["other call", (m) => m.calls.push("score.set"), /calls/],
    ["impossible line", (m) => (m.rules.board.win.line = 5), /longer than the board/],
    ["keep less than a line", (m) => (m.rules.board.keep = 3, m.rules.board.win.line = 4, m.rules.board.width = 4), /keep is too small/],
    ["keep nothing", (m) => (m.rules.board.keep = null), /keep must be a whole number/],
    ["keep in columns", (m) => (m.rules = { ...m.rules, ...withKeep(4, boardRules(7, 6, 4, "drop")) }), /keep needs place/],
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

test("addon.json: mistakes in hearts, energy and move are named", () => {
  const sealed = () => ({ ...good(), kind: "sealed", capabilities: ["session", "sealed"], calls: ["sealed.submit"], rules: { lobby: { mode: "1v1" }, ...structuredClone(duelRules) } }) as any;
  const move = () => ({ ...good(), kind: "move", capabilities: ["session", "move"], calls: ["move.to"], rules: { lobby: { mode: "1v1" }, ...moveRules() } }) as any;
  assert.deepEqual(manifestProblems(sealed(), "my-game"), []);
  assert.deepEqual(manifestProblems(move(), "my-game"), []);
  const cases: [() => any, (rules: any) => void, RegExp][] = [
    [sealed, (r) => (r.sealed.hearts.each = 0), /hearts.each must be a whole/],
    [sealed, (r) => (r.sealed.hearts.takes = { nope: 1 }), /takes names "nope"/],
    [sealed, (r) => (r.sealed.hearts.takes.smash = -1), /takes has a number/],
    [sealed, (r) => (r.sealed.energy.costs.smash = 4), /nobody can ever pay/],
    [sealed, (r) => (r.sealed.energy.start = 5), /start is more/],
    [sealed, (r) => (r.sealed.energy.costs = { charge: 1, block: 1, strike: 1, smash: 1 }), /one option free/],
    [sealed, (r) => (r.sealed.energy.gives = null), /gives must list/],
    [sealed, (r) => (r.turns = {}), /turns is not a known/],
    [move, (r) => (r.move.width = 3), /4 to 10/],
    [move, (r) => (r.move.behind = "stays"), /behind must be/],
    [move, (r) => (r.move.win = "score"), /win must be/],
    [move, (r) => (r.turns.seconds = 1), /10 to 120/],
  ];
  for (const [make, spoil, expected] of cases) {
    const m = make();
    spoil(m.rules);
    assert.match(manifestProblems(m, "my-game").join("\n"), expected);
  }
});

test("the addons in this repository are all fine", () => {
  const problems: string[] = [];
  const found = loadAddons(ADDONS_DIR, (l) => problems.push(l));
  assert.deepEqual(problems, []);
  for (const id of ["four-in-a-row", "tic-tac-toe", "rock-paper-scissors", "duel", "falling-floor"]) assert.ok(found.has(id), id);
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

// ---- block a person: B blocked A ----------------------------------------------------------------

/** Everything A was told, without the ids. */
const toldA = (w: ReturnType<typeof world>) =>
  w.inbox.filter((m) => m.to === "A").map((m) => JSON.stringify(m.msg).replace(/"(gameId|id)":"[^"]*"/g, '"$1":0'));
const heardByB = (w: ReturnType<typeof world>) =>
  w.inbox.filter((m) => m.to === "B" && (m.msg.type === "addonState" || m.msg.type === "addonGone"));

test("blocked: whatever happens to an invitation, the one who asks is told the same as always", () => {
  type W = ReturnType<typeof world>;
  const ask = (w: W, who = "A") => w.call(who, "invite.ask", { addonId: "ttt", player: "B" });
  /** What happens after A asked, and what B would have to do for that if they had been asked. */
  const cases: [string, (w: W) => void, (w: W) => void][] = [
    ["no answer", (w) => w.pass(61_000), (w) => w.pass(61_000)],
    ["A takes it back", (w) => w.call("A", "invite.cancel"), (w) => w.call("A", "invite.cancel")],
    ["B leaves the room", (w) => w.games.depart("B"), (w) => w.games.depart("B")],
    ["B's line is cut", (w) => w.games.disconnect("B"), (w) => w.games.disconnect("B")],
    ["A leaves", (w) => w.games.depart("A"), (w) => w.games.depart("A")],
    ["B opens a game for others", (w) => {
      w.call("B", "invite.open", { addonId: "rps" });
    }, (w) => {
      w.call("B", "invite.decline");
      w.call("B", "invite.open", { addonId: "rps" });
    }],
  ];
  for (const [name, blocked, asAlways] of cases) {
    const [one, two] = [world(), world()];
    one.block("B", "A");
    assert.deepEqual([ask(one), ask(two)], ["ok", "ok"], name);
    blocked(one);
    asAlways(two);
    // B's own game is not shown to A: that is the one thing they can't be told.
    const same = (w: W) => toldA(w).filter((m) => !m.includes('"addonId":"rps"') && !m.includes('"games":[]'));
    assert.deepEqual(same(one), same(two), name);
    assert.deepEqual(heardByB(one).filter((m) => m.msg.type === "addonState" && m.msg.seats[0]!.address === "A"), [], name);
    assert.equal(ask(one), ask(two), `${name}: asking again`);
  }
});

test("blocked: busy is busy, and one invitation at a time, also when it is not heard", () => {
  const w = world();
  w.block("B", "A");
  w.block("B", "D");
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: "B" }), "ok");
  assert.equal(w.call("D", "invite.ask", { addonId: "ttt", player: "B" }), "busy");
  // Others can play with B meanwhile. A is told what they are told when B says no.
  assert.equal(w.call("C", "invite.ask", { addonId: "ttt", player: "B" }), "ok");
  assert.equal(w.call("B", "invite.accept"), "ok");
  assert.equal(w.to("A", "addonGone").at(-1)!.why, "declined");
  assert.equal(w.call("D", "invite.ask", { addonId: "ttt", player: "B" }), "busy");
});

test("blocked: a changed client can't accept what it was not shown", () => {
  const w = world();
  w.block("B", "A");
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: "B" }), "ok");
  const { gameId } = w.state("A");
  assert.equal(w.call("B", "invite.accept", undefined, { gameId }), "not-now");
  assert.equal(w.call("B", "invite.decline", undefined, { gameId }), "not-now");
  assert.equal(w.call("A", "invite.cancel"), "ok");
  // An open invitation is for everybody else, both ways.
  for (const [host, other] of [["A", "B"], ["B", "A"]] as const) {
    assert.equal(w.call(host, "invite.open", { addonId: "ttt" }), "ok");
    assert.equal(w.to(other, "addonRoom").at(-1)!.games.length, 0);
    assert.equal(w.to("C", "addonRoom").at(-1)!.games.length, 1);
    assert.equal(w.games.arrive(other, "hub").games.length, 0);
    assert.equal(w.games.arrive("C", "hub").games.length, 1);
    assert.equal(w.call(other, "invite.accept", undefined, { gameId: w.state(host).gameId }), "not-now");
    assert.equal(w.call(host, "invite.cancel"), "ok");
  }
});

test("you can't ask somebody you blocked", () => {
  const w = world();
  w.block("B", "A");
  assert.equal(w.call("B", "invite.ask", { addonId: "ttt", player: "A" }), "blocked");
  w.block("B", "A", false);
  assert.equal(w.call("B", "invite.ask", { addonId: "ttt", player: "A" }), "ok");
});

test("blocking while an invitation is open: it is gone for you, and runs on for them", () => {
  const w = world();
  assert.equal(w.call("A", "invite.ask", { addonId: "ttt", player: "B" }), "ok");
  const before = toldA(w).length;
  w.block("B", "A");
  assert.equal(w.to("B", "addonGone").at(-1)!.why, "cancelled");
  assert.equal(toldA(w).length, before, "A hears nothing");
  assert.equal(w.call("C", "invite.ask", { addonId: "ttt", player: "B" }), "ok", "B is free again");
  w.pass(61_000);
  assert.equal(w.to("A", "addonGone").at(-1)!.why, "expired");

  // One that you sent is taken back.
  assert.equal(w.call("B", "invite.ask", { addonId: "ttt", player: "D" }), "ok");
  w.block("B", "D");
  assert.equal(w.to("D", "addonGone").at(-1)!.why, "cancelled");

  // An open one disappears for the other, and comes back when you unblock them.
  assert.equal(w.call("B", "invite.open", { addonId: "ttt" }), "ok");
  assert.equal(w.to("C", "addonRoom").at(-1)!.games.length, 1);
  w.block("B", "C");
  assert.equal(w.to("C", "addonRoom").at(-1)!.games.length, 0);
  w.block("B", "C", false);
  assert.equal(w.to("C", "addonRoom").at(-1)!.games.length, 1);
});

test("blocking while you play together: the game goes on to its end, and there is no other round", () => {
  const w = world();
  w.play("A", "B", "ttt");
  w.block("B", "A");
  for (const [who, x, y] of [["A", 0, 0], ["B", 0, 1], ["A", 1, 0], ["B", 1, 1], ["A", 2, 0]] as const) {
    assert.equal(w.call(who, "board.place", { x, y }), "ok");
  }
  w.pass(GAMES_LIMITS.finishMs);
  for (const who of ["A", "B"]) assert.deepEqual(w.state(who).result, { winners: ["p1"], why: "line" });
  assert.equal(w.call("A", "game.rematch"), "ok");
  assert.deepEqual([w.state("A").rematch, w.state("B").rematch], [["p1"], []], "B is not asked");
  assert.equal(w.call("B", "game.rematch"), "blocked");
});

test("blocking while you both look at the result: for them you closed it", () => {
  const [one, two] = [world(), world()];
  for (const w of [one, two]) {
    w.play("A", "B", "ttt");
    assert.equal(w.call("B", "game.leave"), "ok");
    w.pass(GAMES_LIMITS.finishMs);
    assert.equal(w.state("A").phase, "result");
  }
  one.block("B", "A");
  assert.deepEqual(toldA(one), toldA(two));
});
