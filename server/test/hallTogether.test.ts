/** Playing with others: who comes to whom, asking somebody, waiting on the floor of a game, and going again together. */
import assert from "node:assert/strict";
import test from "node:test";
import { ASK_AGAIN_MS } from "../src/hall/asks.js";
import { EXPERIENCE_HALL_ROOM_ID } from "../src/hall/rooms.js";
import { world, type World } from "./hallWorld.js";

const together = (w: World, a: string, game = "crossfire", more: object = {}): void => w.say(a, { op: "play", game, mode: "together", ...more });
const title = (w: World, a: string, game = "crossfire"): void => {
  together(w, a, game);
  w.say(a, { op: "quit" });
  w.run(100);
};
const people = (w: World, a: string) => w.lobby(a)!.people.map((p) => [p.address, p.does, p.friend ?? false, p.ask ?? null]);
const members = (w: World, a: string): string[] | undefined => w.lobby(a)?.invites.find((i) => i.joined)?.players.map((p) => p.address);
/** Two who are on the results of a game of Color Call. */
function played(w: World, ...all: string[]): void {
  for (const a of all) w.say(a, { op: "play", game: "color-call", mode: "together" });
  w.say(all[0]!, { op: "start" });
  w.run(100);
  for (const a of all) w.say(a, { op: "ready" });
  for (let i = 0; i < 60 && w.phase(all[0]!) !== "go"; i++) w.run(100);
  for (const a of all.slice(1)) w.jump(a);
  for (let i = 0; i < 300 && w.phase(all[0]!) !== "over"; i++) w.run(100);
  assert.equal(w.phase(all[0]!), "over");
}
const after = (w: World, a: string) => w.last(a, "run")!.run!.after!;

/* ---------------- who makes the game, and who comes to it ---------------- */

test("two people on the title of the same game who both want to play with others are in one game", () => {
  const w = world();
  const [a, b] = [w.person(), w.person("other")];
  title(w, a);
  title(w, b);
  assert.equal(w.at.get(a)!.roomId, w.at.get(b)!.roomId);
  together(w, a);
  w.run(100);
  assert.deepEqual([members(w, a), members(w, b), w.lobby(b)!.invites.length], [[a], undefined, 1]);
  together(w, b);
  w.run(100);
  for (const p of [a, b]) assert.deepEqual([members(w, p), w.lobby(p)!.invites.length], [[a, b], 1]);
  assert.deepEqual(w.lobby(b)!.invites.map((i) => i.mine), [false], "and it is clear whose it is");
});

test("whoever wants a game of their own gets one, and both can still come together", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  together(w, a);
  title(w, b);
  together(w, b, "crossfire", { own: true });
  w.run(100);
  assert.deepEqual([members(w, a), members(w, b)], [[a], [b]]);
  const theirs = w.lobby(b)!.invites.find((i) => !i.joined)!;
  w.say(b, { op: "join", id: theirs.id });
  w.run(100);
  assert.deepEqual([members(w, a), w.lobby(a)!.invites.length], [[a, b], 1], "nothing is left of the other one");
});

/* ---------------- who is there ---------------- */

test("everybody in a game is counted, with what they do, and friends who are somewhere else come after them", () => {
  const w = world();
  const [a, b, c, far, off] = [w.person(), w.person(), w.person(), w.person("other"), w.person("other")];
  w.friends.add(`${a} ${far}`);
  w.friends.add(`${c} ${a}`);
  w.hidden.add(off);
  w.friends.add(`${a} ${off}`);
  for (const p of [a, c]) title(w, p);
  together(w, b, "crossfire");
  w.run(5_100);
  assert.equal(w.lobby(a)!.here, 3);
  assert.deepEqual(people(w, a), [[c, "looks", true, "can"], [far, "away", true, "can"], [b, "waits", false, "can"]].sort((x, y) => Number(y[2]) - Number(x[2])), "whoever is hidden is not there");
  // Somebody in another game does not count.
  const d = w.person();
  title(w, d, "vault");
  w.run(5_100);
  assert.deepEqual([w.lobby(a)!.here, w.lobby(d)!.here, w.lobby(d)!.people], [3, 1, []]);
});

test("whoever keeps apart from somebody is not seen by them, and whoever wants to be left alone cannot be asked", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  w.apart.add(`${b} ${a}`);
  w.alone.add(c);
  for (const p of [a, b, c]) title(w, p);
  w.run(5_100);
  assert.deepEqual([w.lobby(a)!.here, people(w, a)], [2, [[c, "looks", false, null]]]);
  for (const who of [b, c, "P999", 7]) {
    w.say(a, { op: "ask", address: who });
    w.run(100);
    assert.equal(w.last(b, "invite")?.invite ?? null, null);
  }
  assert.equal(w.note(a), "cannotAsk");
  assert.equal(members(w, a), undefined, "and no game is made for it");
});

/* ---------------- asking somebody ---------------- */

test("asking somebody makes a game when there is none, and they come to it from wherever they are", () => {
  const w = world();
  const [a, b] = [w.person(), w.person("garden", 7)];
  title(w, a);
  w.say(a, { op: "ask", address: b });
  w.run(100);
  assert.deepEqual(members(w, a), [a]);
  const { invite } = w.last(b, "invite")!;
  assert.deepEqual([invite!.by!.address, invite!.game, invite!.players.map((p) => p.address), invite!.max], [a, "crossfire", [a], 8]);
  assert.equal(w.at.get(b)!.roomId, "garden", "nobody is moved by somebody else");
  w.say(b, { op: "join", id: invite!.id });
  w.run(100);
  assert.deepEqual([members(w, a), w.last(b, "invite")!.invite], [[a, b], null]);
  // And back to the very spot.
  w.say(b, { op: "leave" });
  w.run(100);
  assert.deepEqual(w.at.get(b), { roomId: "garden", x: 7, z: 2 });
});

test("whoever is on the title of the same game, or of another one, hears of it as well", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  title(w, a);
  title(w, b);
  title(w, c, "vault");
  w.friends.add(`${a} ${c}`);
  for (const p of [b, c]) {
    w.say(a, { op: "ask", address: p });
    w.run(100);
    assert.equal(w.last(p, "invite")!.invite!.by!.address, a);
  }
  w.say(c, { op: "join", id: w.last(c, "invite")!.invite!.id });
  w.run(100);
  assert.deepEqual([members(w, a), w.lobby(c)!.game], [[a, c], "crossfire"]);
  w.say(c, { op: "leave" });
  w.run(100);
  assert.equal(w.at.get(c)!.roomId, "chamber", "all the way back to the room they came from");
});

test("not now is not now for a while, whoever asked sees it in their list, and nobody is asked all the time", () => {
  const w = world();
  const [a, b] = [w.person(), w.person("garden")];
  title(w, a);
  w.say(a, { op: "ask", address: b });
  w.run(100);
  const asked = (): boolean => !!w.last(b, "invite")?.invite;
  w.friends.add(`${a} ${b}`);
  w.run(5_100);
  assert.deepEqual(people(w, a), [[b, "away", true, "asked"]]);
  w.say(a, { op: "ask", address: b });
  assert.equal(w.note(a), "slowDown");
  w.say(b, { op: "decline", id: w.last(b, "invite")!.invite!.id });
  assert.equal(asked(), false);
  w.run(5_100);
  assert.deepEqual([people(w, a), w.last(a, "note")!.note], [[[b, "away", true, "no"]], "slowDown"]);
  w.run(ASK_AGAIN_MS);
  assert.deepEqual(people(w, a), [[b, "away", true, "no"]]);
  w.say(a, { op: "ask", address: b });
  w.run(100);
  assert.equal(asked(), false, "too soon after a no");
  w.run(5 * 60_000);
  assert.deepEqual(people(w, a), [[b, "away", true, "can"]]);
  w.say(a, { op: "ask", address: b });
  w.run(100);
  assert.equal(asked(), true);
  w.run(95_000);
  assert.equal(asked(), false, "it does not stay there forever");
});

test("whoever is in the middle of a game is asked right after it, and still sees how it went", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  w.friends.add(`${a} ${b}`);
  w.say(b, { op: "play", game: "color-call", mode: "alone" });
  w.say(b, { op: "ready" });
  w.run(4_500);
  assert.equal(w.phase(b), "go");
  title(w, a);
  w.run(5_100);
  assert.equal(w.lobby(a)!.people.find((p) => p.address === b)!.busy, true, "which is said where they are asked");
  w.say(a, { op: "ask", address: b });
  w.run(500);
  assert.equal(w.last(b, "invite")?.invite ?? null, null);
  w.jump(b);
  for (let i = 0; i < 200 && w.phase(b) !== "over"; i++) w.run(100);
  w.run(1_100);
  const { invite } = w.last(b, "invite")!;
  assert.deepEqual([w.phase(b), invite?.by?.address], ["over", a]);
  w.say(b, { op: "join", id: invite!.id });
  w.run(100);
  assert.deepEqual([members(w, a), w.at.get(b)!.roomId], [[a, b], w.at.get(a)!.roomId]);
  w.say(b, { op: "leave" });
  w.run(100);
  assert.equal(w.at.get(b)!.roomId, "chamber");
});

test("a friend comes to the game somebody is in, to play or to watch, and goes back to their spot", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person("garden", 5), w.person("garden", 6)];
  for (const p of [b, c]) w.friends.add(`${a} ${p}`);
  assert.equal(w.hall.gameOf(b, a), null);
  together(w, a);
  w.run(100);
  assert.deepEqual(w.hall.gameOf(b, a), { id: "crossfire", waits: true });
  w.say(b, { op: "to", address: a });
  w.run(100);
  assert.deepEqual(members(w, a), [a, b]);
  w.say(a, { op: "start" });
  w.run(100);
  assert.deepEqual([w.phase(a), w.phase(b)], ["gather", "gather"]);
  assert.deepEqual(w.hall.gameOf(c, a), { id: "crossfire", waits: false });
  w.say(c, { op: "to", address: a });
  w.run(100);
  assert.deepEqual([w.last(c, "run")!.run!.watching, w.last(c, "run")!.run!.players.length], [true, 2], "beside it until the next one");
  for (const [p, x] of [[b, 5], [c, 6]] as const) {
    w.say(p, { op: "leave" });
    w.run(100);
    assert.deepEqual(w.at.get(p), { roomId: "garden", x, z: 2 });
  }
  w.hidden.add(a);
  assert.equal(w.hall.gameOf(b, a), null, "whoever is hidden is in no game");
  w.say(b, { op: "to", address: a });
  assert.deepEqual([w.note(b), w.at.get(b)!.roomId], ["gone", "garden"]);
});

test("coming to a friend who does not wait for anybody makes a game and asks them", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person("garden", 5), w.person("garden", 6)];
  for (const p of [b, c]) w.friends.add(`${a} ${p}`);
  title(w, a);
  assert.deepEqual(w.hall.gameOf(b, a), { id: "crossfire", waits: false });
  w.say(b, { op: "to", address: a });
  w.run(100);
  assert.deepEqual([members(w, b), w.last(a, "invite")!.invite!.by!.address], [[b], b]);
  w.say(a, { op: "join", id: w.last(a, "invite")!.invite!.id });
  w.run(100);
  assert.deepEqual(members(w, a), [b, a]);
  // Whoever plays alone hears of it when their run is over.
  w.say(c, { op: "play", game: "color-call", mode: "alone" });
  w.say(c, { op: "ready" });
  w.run(4_500);
  w.say(a, { op: "leave" });
  w.run(100);
  w.say(a, { op: "to", address: c });
  w.run(100);
  const asks = (): string | undefined => w.last(c, "invite")?.invite?.by?.address;
  assert.deepEqual([w.lobby(a)!.game, members(w, a), asks()], ["color-call", [a], undefined]);
  w.jump(c);
  for (let i = 0; i < 200 && w.phase(c) !== "over"; i++) w.run(100);
  w.run(1_100);
  assert.equal(asks(), a);
});

test("people in the hall and in the room somebody came from can be asked, once each and after everybody in the game", () => {
  const w = world();
  const [a, b, near, there, off, shy] = [w.person("garden"), w.person("cave"), w.person("garden"), w.person(EXPERIENCE_HALL_ROOM_ID), w.person("cellar"), w.person("garden")];
  w.alone.add(shy);
  title(w, a);
  title(w, b);
  w.run(1_100);
  assert.deepEqual(people(w, a).map(([p, does, , ask]) => [p, does, ask]), [[b, "looks", "can"], [near, "near", "can"], [there, "near", "can"]].sort((x, y) => Number(x[1] === "near") - Number(y[1] === "near") || (x[0]! < y[0]! ? -1 : 1)), "whoever does not want to be asked is not in it");
  assert.ok(!JSON.stringify(w.lobby(a)).includes(off));
  assert.equal(w.lobby(a)!.here, 2, "they do not count as people in this game");
  w.say(a, { op: "ask", address: there });
  w.run(100);
  assert.equal(w.last(there, "invite")!.invite!.by!.address, a);
});

/* ---------------- waiting ---------------- */

test("whoever waits with others walks about on the floor of the game, until it begins there", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  together(w, a);
  w.run(300);
  const floor = () => w.last(a, "wait")!.run!;
  const who = (): string[] => (floor().view as unknown as { who: Array<{ a: string }> }).who.map((p) => p.a);
  assert.deepEqual([floor().phase, floor().players.map((p) => p.address), who()], ["wait", [a], [a]]);
  together(w, b);
  w.run(300);
  assert.deepEqual([floor().players.length, who(), w.last(b, "wait")!.run!.id === floor().id], [2, [a, b], true]);
  const hops = (p: string): number[] => (w.last(p, "wait")!.run!.view as unknown as { who: Array<{ a: string; h: number[] }> }).who.find((q) => q.a === b)!.h;
  const before = hops(a).length;
  const { t, who: all } = floor().view as unknown as { t: number; who: Array<{ out: number | null; down: number }> };
  // Their own screen lets nobody go who is down or out.
  assert.ok(all.every((p) => p.out === null && p.down <= t));
  w.say(b, { op: "act", a: "hop", d: 1, at: t });
  w.run(300);
  assert.ok(hops(a).length > before, "and is seen to by the others");
  // Out of it, and it is not theirs any more.
  w.say(b, { op: "quit" });
  w.run(300);
  assert.deepEqual([who(), w.last(b, "wait")!.run], [[a], null]);
  together(w, b);
  w.run(200);
  w.say(a, { op: "start" });
  w.run(100);
  assert.deepEqual([w.phase(a), w.last(a, "wait")!.run, w.last(b, "wait")!.run], ["gather", null, null]);
  assert.ok(!w.recorded.some((r) => JSON.stringify(r.line).includes('"wait"')), "nothing of it is kept");
});

/* ---------------- again ---------------- */

test("again: the others see that somebody wants to, and when all of them do it begins at once", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  played(w, a, b);
  const id = w.last(a, "run")!.run!.id;
  w.say(a, { op: "again", on: true });
  w.run(100);
  assert.deepEqual([w.phase(a), after(w, b).again, after(w, b).startsInMs], ["over", [a], null], "nobody has left the picture");
  w.say(a, { op: "again", on: false });
  w.run(100);
  assert.deepEqual(after(w, b).again, []);
  w.say(a, { op: "again", on: true });
  w.say(b, { op: "again", on: true });
  w.run(100);
  assert.ok(after(w, a).startsInMs !== null && after(w, a).startsInMs! <= 2_000);
  for (let i = 0; i < 30 && w.last(a, "run")!.run!.id === id; i++) w.run(100);
  assert.deepEqual([w.phase(a), w.phase(b), w.last(b, "run")!.run!.players.length], ["ready", "ready", 2], "on the floor that they know");
});

test("again: enough of them do not wait forever for the last one, who can still say so until then", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  played(w, a, b, c);
  w.say(b, { op: "again", on: true });
  w.say(a, { op: "again", on: true });
  w.run(100);
  const { startsInMs } = after(w, c);
  assert.ok(startsInMs! > 4_000, `${startsInMs}`);
  w.run(startsInMs! + 200);
  assert.deepEqual([w.phase(a), w.phase(b), w.phase(c)], ["ready", "ready", "over"]);
});

test("whoever goes away from the results is said to be gone, and the last one is not left waiting there", () => {
  const w = world();
  const [a, b] = [w.person(), w.person("garden", 4)];
  played(w, a, b);
  w.say(a, { op: "again", on: true });
  w.say(b, { op: "leave" });
  w.run(100);
  assert.deepEqual([after(w, a).gone, w.at.get(b)], [[b], { roomId: "garden", x: 4, z: 2 }]);
  // Then they wait where others find them, with the same link.
  w.run(6_000);
  assert.deepEqual([w.phase(a) === "over", members(w, a)], [false, [a]]);
  const d = w.person();
  w.say(d, { op: "play", game: "color-call", mode: "together" });
  w.run(100);
  assert.deepEqual(members(w, a), [a, d]);
});

test("again: whoever is alone on the results waits where people come to, at once", () => {
  const w = world();
  const [a, b] = [w.person(), w.person("garden", 4)];
  played(w, a, b);
  w.say(b, { op: "leave" });
  w.run(3_000);
  assert.equal(w.phase(a), "over", "they can look at them as long as they like");
  w.say(a, { op: "again", on: true });
  w.run(200);
  assert.deepEqual([w.phase(a) === "over", members(w, a)], [false, [a]]);
});

test("again: when nobody answers, they do not wait there forever, and whoever says it later comes to them", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  played(w, a, b);
  w.say(a, { op: "again", on: true });
  w.run(100);
  const { waitsMs, startsInMs } = after(w, a);
  assert.ok(startsInMs === null && waitsMs! > 15_000 && waitsMs! <= 20_000, `${waitsMs}`);
  // Not any more, and once again: it is counted from the beginning.
  w.run(10_000);
  w.say(a, { op: "again", on: false });
  w.run(100);
  assert.equal(after(w, a).waitsMs, undefined);
  w.say(a, { op: "again", on: true });
  w.run(100);
  assert.ok(after(w, a).waitsMs! > 19_000);
  w.run(20_500);
  assert.deepEqual([w.phase(a) === "over", members(w, a), w.phase(b)], [false, [a], "over"]);
  // To whoever still looks at the results, they have not gone: they want to play.
  const { again, gone, more } = after(w, b);
  assert.deepEqual([again, gone, more], [[a], [], []]);
  w.say(b, { op: "again", on: true });
  w.run(3_000);
  assert.deepEqual(w.last(a, "run")!.run!.players.map((p) => p.address), [a, b]);
});

test("again: somebody new can come to it while the others still look at the results", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  played(w, a, b);
  w.say(a, { op: "again", on: true });
  w.run(100);
  w.say(c, { op: "play", game: "color-call", mode: "together" });
  w.run(300);
  assert.deepEqual([members(w, c), ...[a, b].map((p) => after(w, p).more.map((m) => m.address))], [[a, c], [c], [c]]);
  assert.ok(after(w, a).startsInMs! > 0);
  w.run(12_000);
  assert.deepEqual(w.last(a, "run")!.run!.players.map((p) => p.address), [a, c]);
});

test("whoever comes after all is not kept out by what they said before", () => {
  const w = world();
  const [a, b] = [w.person(), w.person("garden")];
  w.friends.add(`${a} ${b}`);
  title(w, a);
  w.say(a, { op: "ask", address: b });
  w.run(100);
  w.say(b, { op: "decline", id: w.last(b, "invite")!.invite!.id });
  // The other way round it says so before anybody is moved, and nobody waits for an answer that cannot come.
  w.say(a, { op: "leave" });
  w.say(b, { op: "play", game: "vault", mode: "alone" });
  w.run(5_100);
  w.say(a, { op: "to", address: b });
  assert.deepEqual([w.note(a), w.lobby(a)], ["notNow", null]);
  w.say(b, { op: "leave" });
  title(w, a);
  together(w, a);
  together(w, b);
  w.run(5_100);
  assert.deepEqual(members(w, a), [a, b]);
  w.say(b, { op: "leave" });
  w.run(5_100);
  assert.deepEqual(people(w, a), [[b, "away", true, "can"]]);
});

test("a friend who wants to be left alone is seen to be there, and a stranger is not", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person("garden"), w.person()];
  w.friends.add(`${a} ${b}`);
  w.alone.add(b);
  w.alone.add(c);
  title(w, a);
  assert.deepEqual(w.lobby(a)!.people.map((p) => [p.address, p.quiet, p.ask]), [[b, true, undefined]]);
  w.hidden.add(b);
  w.run(5_100);
  assert.deepEqual(w.lobby(a)!.people, []);
});

test("a friend who is somewhere else is asked to a game of one's own choice", () => {
  const w = world();
  const [a, b] = [w.person("garden"), w.person()];
  w.friends.add(`${a} ${b}`);
  w.say(a, { op: "to", address: b, game: "nothing" });
  assert.deepEqual([w.note(a), w.lobby(a)], ["cannotAsk", null]);
  w.say(a, { op: "to", address: b, game: "crossfire" });
  w.run(100);
  assert.deepEqual([members(w, a), w.last(b, "invite")!.invite!.by!.address, w.last(b, "invite")!.invite!.game], [[a], a, "crossfire"]);
  w.say(b, { op: "join", id: w.last(b, "invite")!.invite!.id });
  w.run(100);
  assert.deepEqual(members(w, b), [a, b]);
  // Whoever wants to be left alone is not asked, and nobody is moved for nothing.
  const c = w.person("garden");
  w.alone.add(b);
  w.say(c, { op: "to", address: b, game: "vault" });
  assert.deepEqual([w.note(c), w.lobby(c)], ["cannotAsk", null]);
});

test("whoever presses Join a moment too late sees that game, and is told that it has begun", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person("garden")];
  together(w, a);
  together(w, b);
  w.run(100);
  const { id } = w.lobby(a)!.invites[0]!;
  title(w, c);
  w.say(a, { op: "start" });
  w.say(c, { op: "join", id });
  w.run(200);
  assert.deepEqual([w.note(c), members(w, c), w.last(c, "run")!.run?.watching], ["begun", undefined, true]);
  // Not when they are kept apart from somebody in it.
  const d = w.person("garden");
  w.apart.add(`${d} ${b}`);
  w.say(d, { op: "join", id });
  assert.deepEqual([w.note(d), w.lobby(d)], ["gone", null]);
});

test("whoever goes away from the results and makes the next game has the others in it as soon as they want to", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  played(w, a, b, c);
  w.say(a, { op: "choose" });
  w.run(1_100);
  assert.deepEqual(after(w, b).gone, [a]);
  w.say(a, { op: "play", game: "color-call", mode: "together" });
  w.say(a, { op: "rules", rules: { lives: 1 } });
  w.run(1_100);
  // They have not gone for good, and it is seen what they want.
  assert.deepEqual([after(w, b).again, after(w, b).gone], [[a], []]);
  assert.deepEqual(w.lobby(a)!.invites[0]!.looks!.map((p) => p.address), [b, c]);
  w.say(b, { op: "again", on: true });
  w.run(1_100);
  assert.deepEqual([members(w, b), w.lobby(b)!.invites[0]!.rules, w.lobby(a)!.invites[0]!.looks!.map((p) => p.address)], [[a, b], { lives: 1 }, [c]]);
  assert.notEqual(w.phase(a), "ready", "and the one who made it says when");
  w.say(a, { op: "start" });
  w.run(300);
  assert.deepEqual(w.last(a, "run")!.run!.players.map((p) => p.address), [a, b]);
  assert.deepEqual([after(w, c).again, after(w, c).startsInMs], [[], null]);
});

test("whoever left in the middle of a game and waits for the next one is found there by the others", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  for (const p of [a, b, c]) w.say(p, { op: "play", game: "color-call", mode: "together" });
  w.say(a, { op: "start" });
  w.run(100);
  for (const p of [a, b, c]) w.say(p, { op: "ready" });
  for (let i = 0; i < 60 && w.phase(a) !== "go"; i++) w.run(100);
  w.say(c, { op: "choose" });
  w.say(c, { op: "play", game: "color-call", mode: "together" });
  w.jump(b);
  for (let i = 0; i < 300 && w.phase(a) !== "over"; i++) w.run(100);
  assert.deepEqual([after(w, a).again, after(w, a).gone], [[c], []]);
  w.say(a, { op: "again", on: true });
  w.run(1_100);
  assert.deepEqual(members(w, a), [c, a]);
});

test("whoever comes to the next game of people on the results sees when it begins", () => {
  const w = world();
  const [a, b, c] = [w.person(), w.person(), w.person()];
  played(w, a, b);
  w.say(a, { op: "again", on: true });
  w.say(c, { op: "play", game: "color-call", mode: "together" });
  w.run(1_100);
  const { startsInMs, looks } = w.lobby(c)!.invites[0]!;
  assert.ok(startsInMs! > 5_000 && startsInMs! <= after(w, a).startsInMs! + 1_100, `${startsInMs}`);
  assert.deepEqual(looks!.map((p) => p.address), [b]);
});

test("nobody wins when nobody has done anything", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  for (const p of [a, b]) w.say(p, { op: "play", game: "hidden-path", mode: "together" });
  w.say(a, { op: "start" });
  w.run(100);
  for (const p of [a, b]) w.say(p, { op: "ready" });
  for (let i = 0; i < 3000 && w.phase(a) !== "over"; i++) w.run(100);
  const { rows, standing } = w.last(a, "run")!.run!.results!;
  assert.deepEqual([rows.map((r) => [r.place, r.points]), standing?.points ?? 0], [[[1, 0], [1, 0]], 0]);
});

test("whoever is left when a game is broken off sees who has gone, and nobody else does", () => {
  const w = world();
  const [a, b] = [w.person(), w.person()];
  for (const p of [a, b]) w.say(p, { op: "play", game: "color-call", mode: "together" });
  w.say(a, { op: "start" });
  w.run(100);
  for (const p of [a, b]) w.say(p, { op: "ready" });
  for (let i = 0; i < 60 && w.phase(a) !== "go"; i++) w.run(100);
  w.say(b, { op: "leave" });
  for (let i = 0; i < 60 && w.phase(a) !== "over"; i++) w.run(100);
  const { dropped, rows, with: others } = w.last(a, "run")!.run!.results!;
  assert.deepEqual([w.phase(a), dropped, rows, others!.map((p) => p.address)], ["over", true, [], [b]]);
});
