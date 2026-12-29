import assert from "node:assert/strict";
import test from "node:test";
import { connectedDb } from "../src/connected/database.js";
import { Courses, type Course, type CoursesHost, type CoursesMessage } from "../src/connected/courses.js";
import { COURSE_LIMITS, choices, courseProblems, emptyCourse, meets, normalizeCourse, platformAt, rollCourse, surePoints, wallTiles, type PartOf } from "../src/connected/coursesRules.js";

const ROOM = "room-1";
type Tile = { x: number; z: number };

/** A 40x40 floor on which players walk a tile per step. `gap` tiles have no floor. */
class World implements CoursesHost {
  t = 1_000_000;
  at = new Map<string, Tile>();
  rooms = new Map<string, string>();
  carried = new Map<string, { to: Tile; at: number }>();
  sent = new Map<string, CoursesMessage[]>();
  gap = new Set<string>();
  built = new Set<string>();
  tolled = new Set<string>();
  courses = new Courses(this);
  roomId: string;
  private static n = 0;
  constructor() {
    this.roomId = `${ROOM}-${World.n++}`;
  }
  closed = new Set<string>();
  now = () => this.t;
  open = (a: string) => !this.closed.has(a);
  owner = (r: string) => (r.startsWith(ROOM) ? "OWNER" : null);
  isAdmin = () => false;
  name = (a: string) => a.toLowerCase();
  people = () => this.at.keys();
  listed = new Map<string, { name: string; people: number }>();
  publicRooms = () => this.listed;
  doorOnly = () => false;
  send(a: string, m: CoursesMessage) {
    const list = this.sent.get(a) ?? [];
    list.push(structuredClone(m));
    this.sent.set(a, list);
  }
  tile = (r: string, a: string) => (this.rooms.get(a) === r ? this.at.get(a)! : null);
  usable = (_: string, x: number, z: number) => Math.abs(x) <= 20 && Math.abs(z) <= 20 && !this.gap.has(`${x},${z}`) && !this.built.has(`${x},${z}`);
  clear = (_: string, x: number, z: number) => !this.built.has(`${x},${z}`);
  allowed = (_r: string, _a: string, x: number, z: number) => !this.tolled.has(`${x},${z}`);
  /** The gap is a wall along x = 5. */
  canWalk = (_: string, a: string, x: number) => !this.gap.size || this.at.get(a)!.x > 5 === x > 5;
  put(_: string, a: string, x: number, z: number) {
    this.at.set(a, { x, z });
    this.carried.delete(a);
  }
  carry(_: string, a: string, x: number, z: number, speed: number) {
    const from = this.at.get(a)!;
    this.carried.set(a, { to: { x, z }, at: this.t + ((Math.abs(from.x - x) + Math.abs(from.z - z)) / speed) * 1000 });
  }
  busy = () => false;
  clean = (s: string) => s.replace(/darn/g, "****");

  enter(...who: string[]) {
    for (const a of who) {
      this.rooms.set(a, this.roomId);
      if (!this.at.has(a)) this.at.set(a, { x: 0, z: 0 });
      this.courses.arrive(a, this.roomId);
    }
  }
  op(a: string, op: string, more: object = {}) {
    this.t += 300;
    this.courses.message(a, this.roomId, { type: "courses", op, ...more });
  }
  wait(ms: number) {
    for (const end = this.t + ms; this.t < end; ) {
      this.t += 50;
      for (const [a, c] of this.carried) {
        if (this.t < c.at) continue;
        this.at.set(a, c.to);
        this.carried.delete(a);
      }
      this.courses.tick(this.t);
    }
  }
  walk(a: string, x: number, z: number) {
    for (let i = 0; i < 100; i++) {
      const p = this.at.get(a)!;
      if (p.x === x && p.z === z) return true;
      const next = p.x !== x ? { x: p.x + Math.sign(x - p.x), z: p.z } : { x, z: p.z + Math.sign(z - p.z) };
      this.at.set(a, next);
      this.courses.walked(a, [next]);
      this.wait(50);
      const now = this.at.get(a)!;
      if (now.x !== next.x || now.z !== next.z) return false;
    }
    return false;
  }
  last<K extends CoursesMessage["kind"]>(a: string, kind: K) {
    return this.sent.get(a)?.findLast((m) => m.kind === kind) as Extract<CoursesMessage, { kind: K }>;
  }
  run = (a: string) => {
    this.wait(150);
    return this.last(a, "run").run!;
  };
  publish(course: Partial<Course>) {
    this.op("OWNER", "save", { rev: this.last("OWNER", "draft")?.rev ?? 0, course: { name: "Test", ...course } });
    this.op("OWNER", "publish", { rev: this.last("OWNER", "draft").rev });
    assert.deepEqual(this.last("OWNER", "draft").problems, []);
    assert.equal(this.last("OWNER", "draft").live, true);
  }
  start(...who: string[]) {
    for (const a of who) this.op(a, "join");
    this.op(who[0]!, "begin");
    this.wait(3100);
    for (const a of who) assert.equal(this.last(a, "run").run!.phase, "go");
  }
}

const noNeeds = { by: [] as string[], any: false, open: false, score: 0 };
const by = (...ids: string[]) => ({ ...noNeeds, by: ids });
const spawn = (id: string, x: number, z: number, team = 0) => ({ id, kind: "spawn" as const, x, z, team });
const finish = (x: number, z: number, needs = noNeeds) => ({ id: "fin", kind: "finish" as const, x, z, needs });

test("a course from outside keeps to the limits", () => {
  const c = normalizeCourse({
    name: `  a‮\n${"x".repeat(99)}`, mode: "hack", seconds: 1e9, minPlayers: 99, maxPlayers: -1, extra: "no",
    parts: [
      { id: "a", kind: "coin", x: 1, z: 1, points: 1e9, run: "alert(1)" },
      { id: "b", kind: "coin", x: 1, z: 1 }, // same tile
      { id: "a", kind: "coin", x: 2, z: 1 }, // same id
      { id: "c", kind: "script", x: 3, z: 1 },
      { id: "d", kind: "coin", x: 1.5, z: 1 },
      { id: "e", kind: "platform", x: 4, z: 4, dx: 3, dz: 3 }, // not straight
      { id: "f", kind: "platform", x: 1, z: 5, dx: 0, dz: -4 }, // ends on the coin
      { id: "g", kind: "checkpoint", x: 9, z: 9, n: 7 },
      { id: "h", kind: "checkpoint", x: 8, z: 9, n: 3 },
      { id: "<b>", kind: "coin", x: 7, z: 7 },
      ...Array.from({ length: 300 }, (_, i) => ({ id: `z${i}`, kind: "coin", x: i, z: 20 })),
    ],
  });
  assert.equal([...c.name].length, COURSE_LIMITS.name);
  assert.ok(!/[‮\n]/.test(c.name));
  assert.deepEqual([c.mode, c.seconds, c.minPlayers, c.maxPlayers], ["race", 900, 8, 8]);
  assert.equal(c.parts.length, COURSE_LIMITS.parts);
  assert.deepEqual(c.parts[0], { id: "a", kind: "coin", x: 1, z: 1, points: 100, shared: false });
  assert.deepEqual(c.parts.slice(1, 3).map((p) => [p.id, (p as PartOf<"checkpoint">).n]), [["g", 2], ["h", 1]]);
  assert.deepEqual(normalizeCourse(c), c);
  assert.deepEqual(normalizeCourse("nonsense").parts, []);
});

test("what keeps a course from being played is named", () => {
  const codes = (raw: object): string[] => courseProblems(normalizeCourse(raw), (x) => x < 10, (x) => x !== 5).map((p) => p.code);
  assert.deepEqual(codes({}), ["noName", "noSpawn", "noFinish"]);
  assert.deepEqual(codes({ name: "a", mode: "teams", parts: [spawn("a", 0, 0, 1), finish(1, 0)] }), ["fewTeams"]);
  assert.deepEqual(codes({ name: "a", parts: [spawn("a", 0, 0), finish(1, 0, { ...by("gone"), score: 5 })] }), ["scoreTooHigh"]);
  assert.deepEqual(codes({ name: "a", parts: [spawn("a", 0, 0), finish(1, 0), { id: "g", kind: "gate", x: 2, z: 0, needs: by("gone") }] }), ["noKey"]);
  assert.deepEqual(codes({ name: "a", win: "score", parts: [spawn("a", 0, 0)] }), ["noScore"]);
  assert.deepEqual(codes({ name: "a", parts: [spawn("a", 0, 0), finish(11, 0)] }), ["badTile"]);
  assert.deepEqual(codes({ name: "a", parts: [spawn("a", 0, 0), finish(1, 0), { id: "p", kind: "platform", x: 3, z: 3, dx: 4, dz: 0 }] }), ["badPlatform"]);
  assert.deepEqual(codes({ name: "a", parts: [spawn("a", 0, 0), finish(1, 0), { id: "p", kind: "plate", x: 3, z: 3, people: 2 }] }), ["tooManyPeople"]);
});

test("only the owner edits, and an older copy does not overwrite a newer one", () => {
  const w = new World();
  w.enter("OWNER", "GUEST");
  assert.equal(w.last("OWNER", "room").canEdit, true);
  assert.equal(w.last("GUEST", "room").canEdit, false);
  for (const op of ["edit", "save", "publish", "unpublish", "test"]) w.op("GUEST", op, { rev: 0, course: { name: "Mine" } });
  assert.equal(w.last("GUEST", "draft"), undefined);
  assert.equal(w.last("GUEST", "run"), undefined);
  w.op("OWNER", "save", { rev: 0, course: { name: "darn one" } });
  assert.equal(w.last("OWNER", "draft").course.name, "**** one");
  w.op("OWNER", "save", { rev: 0, course: { name: "Stale" } });
  assert.equal(w.last("OWNER", "note").note, "saveFirst");
  assert.equal(w.last("OWNER", "draft").course.name, "**** one");
  w.op("OWNER", "publish", { rev: 1 });
  assert.equal(w.last("OWNER", "note").note, "notReady");
  assert.equal(w.last("GUEST", "room").course, null);
  // A room that is nobody's has none.
  w.sent.clear();
  w.courses.message("OWNER", "hub", { type: "courses", op: "edit" });
  w.courses.arrive("OWNER", "hub");
  assert.equal(w.sent.size, 0);
});

test("a race: gate, own signals, checkpoints in order, finish and best times", () => {
  const w = new World();
  w.enter("OWNER", "ADA", "BOB");
  w.publish({
    parts: [
      spawn("s1", 0, 0), spawn("s2", 0, 1),
      { id: "sw", kind: "switch", x: 2, z: 3, flip: false },
      { id: "g", kind: "gate", x: 4, z: 0, needs: by("sw") },
      { id: "c1", kind: "checkpoint", x: 6, z: 0, n: 1 },
      { id: "c2", kind: "checkpoint", x: 8, z: 0, n: 2 },
      finish(10, 0),
    ],
  });
  w.op("ADA", "join");
  w.op("BOB", "join");
  assert.deepEqual([w.last("OWNER", "lobby").lobby!.names, w.last("OWNER", "lobby").lobby!.joined], [["ada", "bob"], false]);
  w.op("OWNER", "begin");
  assert.equal(w.last("ADA", "run"), undefined, "only who takes part starts it");
  w.op("ADA", "begin");
  assert.deepEqual([w.at.get("ADA"), w.at.get("BOB")], [{ x: 0, z: 0 }, { x: 0, z: 1 }]);
  assert.equal(w.last("ADA", "run").course!.name, "Test");
  assert.ok(w.courses.holds("ADA"));
  w.wait(3100);
  assert.ok(!w.courses.holds("ADA"));

  // The gate is shut: Ada is put back on the tile in front of it.
  assert.equal(w.walk("ADA", 4, 0), false);
  assert.deepEqual(w.at.get("ADA"), { x: 3, z: 0 });
  assert.equal(w.last("ADA", "note").note, "gate");
  // Someone who does not play walks through.
  w.walk("OWNER", 4, 0);
  assert.deepEqual(w.at.get("OWNER"), { x: 4, z: 0 });
  // Bob's switch opens it for Bob alone.
  assert.ok(w.walk("BOB", 2, 3));
  assert.deepEqual([w.run("BOB").on, w.run("ADA").on], [["sw"], []]);
  assert.deepEqual([w.courses.blocked("ADA")!.gates, w.courses.blocked("BOB")!.gates, w.courses.blocked("OWNER")], [["4,0"], [], null]);
  assert.equal(w.walk("ADA", 4, 0), false);
  w.walk("ADA", 2, 0);
  assert.ok(w.walk("ADA", 2, 3) && w.walk("ADA", 2, 0) && w.walk("ADA", 5, 0));
  // Around the first checkpoint: the second does not count yet.
  assert.ok(w.walk("ADA", 5, 1) && w.walk("ADA", 8, 1) && w.walk("ADA", 8, 0));
  assert.deepEqual([w.last("ADA", "note").note, w.last("ADA", "note").n, w.run("ADA").step], ["order", 1, 0]);
  assert.ok(w.walk("ADA", 6, 0) && w.walk("ADA", 7, 0));
  assert.equal(w.run("ADA").step, 1);
  // Back to the checkpoint, and jumping is no way ahead.
  w.op("ADA", "reset");
  assert.deepEqual(w.at.get("ADA"), { x: 6, z: 0 });
  w.at.set("ADA", { x: 10, z: 0 });
  w.wait(50);
  assert.deepEqual(w.at.get("ADA"), { x: 6, z: 0 });
  assert.ok(w.walk("ADA", 10, 0));
  assert.equal(w.run("ADA").done, true);
  assert.ok(w.run("ADA").leftMs <= 60_000, "the others do not get all the time in the world");
  w.op("BOB", "leave");
  assert.equal(w.last("BOB", "run").run, null);
  w.wait(200);
  const { results, phase } = w.last("ADA", "run").run!;
  assert.equal(phase, "over");
  assert.deepEqual(results!.map((r) => [r.names, r.place, r.ms !== null, r.me]), [[["ada"], 1, true, true], [["bob"], 2, false, false]]);
  assert.deepEqual(w.last("OWNER", "room").best.map((b) => b.name), ["ada"]);
  w.wait(13_000);
  assert.equal(w.last("ADA", "run").run, null);
  assert.ok(!w.courses.isPlaying("ADA"));
  // Another name keeps the results, other rules do not.
  const { course } = w.last("OWNER", "draft");
  w.publish({ ...course, name: "New name" });
  assert.equal(w.last("ADA", "room").best.length, 1);
  w.publish({ ...course, seconds: 60 });
  assert.equal(w.last("ADA", "room").best.length, 0);
});

test("together: a plate for two that stays on for a while, points for a gate, and everyone has to finish", () => {
  const w = new World();
  w.enter("OWNER", "ADA", "BOB");
  w.publish({
    mode: "coop", minPlayers: 2,
    parts: [
      spawn("s1", 0, 0),
      { id: "pl", kind: "plate", x: 2, z: 0, people: 2, hold: 3 },
      { id: "co", kind: "coin", x: 3, z: 3, points: 5, shared: false },
      { id: "g1", kind: "gate", x: 5, z: 0, needs: by("pl") },
      { id: "g2", kind: "gate", x: 5, z: 1, needs: { ...noNeeds, score: 5 } },
      finish(7, 0),
    ],
  });
  w.op("ADA", "join");
  w.op("ADA", "begin");
  assert.deepEqual([w.last("ADA", "note").note, w.last("ADA", "note").n], ["waiting", 1]);
  w.start("BOB", "ADA");
  w.walk("ADA", 2, 0);
  assert.deepEqual([w.run("ADA").on, w.run("ADA").plates], [[], { pl: 1 }]);
  w.walk("BOB", 2, 0);
  assert.deepEqual(w.run("BOB").on, ["pl"]);
  assert.ok(w.walk("ADA", 6, 0), "the plate stays on after somebody left it");
  assert.deepEqual(w.run("ADA").on, ["pl"]);
  w.wait(3500);
  assert.deepEqual(w.run("ADA").on, []);
  assert.equal(w.walk("BOB", 5, 0), false);
  // One finger points for both.
  w.walk("ADA", 7, 0);
  assert.equal(w.run("ADA").phase, "go");
  assert.ok(w.walk("BOB", 4, 3) && w.walk("BOB", 3, 3) && w.walk("BOB", 3, 1) && w.walk("BOB", 7, 1));
  assert.equal(w.run("ADA").score, 5);
  w.walk("BOB", 7, 0);
  const run = w.run("BOB");
  assert.deepEqual([run.phase, run.results!.length, run.results![0]!.names], ["over", 1, ["ada", "bob"]]);
});

test("a wall stops a player where no other part makes a hole in it", () => {
  assert.deepEqual(wallTiles({ id: "w", kind: "wall", x: 2, z: 0, dx: 0, dz: -2 }), [{ x: 2, z: -2 }, { x: 2, z: -1 }, { x: 2, z: 0 }]);
  assert.equal(wallTiles({ id: "w", kind: "wall", x: 4, z: 4, dx: -4, dz: 3 }).length, 14);
  const w = new World();
  w.enter("OWNER", "ADA");
  w.publish({
    parts: [
      spawn("s", 0, 0), finish(6, 0),
      { id: "w", kind: "wall", x: 4, z: -2, dx: 4, dz: 4 },
      { id: "g", kind: "gate", x: 4, z: 0, needs: by("a", "b") },
      { id: "a", kind: "switch", x: 1, z: 2, flip: false },
      { id: "b", kind: "timer", x: 1, z: 3, on: 2, off: 60 },
    ],
  });
  w.start("ADA");
  const { walls, gates } = w.courses.blocked("ADA")!;
  assert.deepEqual([walls.size, walls.has("4,0"), gates], [15, false, ["4,0"]]);
  assert.equal(w.walk("ADA", 4, 1), false);
  assert.deepEqual(w.at.get("ADA"), { x: 3, z: 0 });
  w.walk("OWNER", 4, 1);
  assert.deepEqual(w.at.get("OWNER"), { x: 4, z: 1 }, "only players of the run");
  w.op("ADA", "restart");
  w.op("ADA", "leave");
  w.start("ADA");
  // Both at the same time: the timer is on for its first seconds only.
  w.walk("ADA", 1, 2);
  assert.deepEqual(w.run("ADA").on, ["a", "b"]);
  assert.ok(w.walk("ADA", 1, 0) && w.walk("ADA", 4, 0));
  w.wait(2500);
  assert.deepEqual(w.run("ADA").on, ["a"]);
});

test("a tile falls after somebody stepped on it, takes them back, and is there again", () => {
  const w = new World();
  w.enter("OWNER", "ANN", "BEN");
  w.op("OWNER", "edit");
  w.publish({
    parts: [spawn("s", 0, 0), { id: "c", kind: "checkpoint", x: 1, z: 0, n: 1 }, { id: "d", kind: "drop", x: 3, z: 0, after: 1, back: 2 }, finish(6, 0)],
    maxPlayers: 4,
  });
  w.start("ANN", "BEN");
  // Quick enough, and it falls behind them.
  assert.ok(w.walk("ANN", 5, 0));
  assert.equal(Object.keys(w.run("ANN").drops).join(), "d");
  w.wait(1000);
  assert.deepEqual([w.at.get("ANN"), w.courses.blocked("BEN")!.gates], [{ x: 5, z: 0 }, ["3,0"]]);
  // Whoever walks into the hole falls too, back to the last checkpoint.
  assert.equal(w.walk("BEN", 5, 0), false);
  assert.deepEqual([w.at.get("BEN"), w.last("BEN", "note").note], [{ x: 1, z: 0 }, "fell"]);
  w.wait(2000);
  assert.deepEqual([w.run("BEN").drops, w.courses.blocked("BEN")!.gates], [{}, []]);
  // Standing still on it is a bad idea.
  assert.ok(w.walk("BEN", 3, 0));
  w.wait(800);
  assert.deepEqual(w.at.get("BEN"), { x: 3, z: 0 });
  w.wait(300);
  assert.deepEqual(w.at.get("BEN"), { x: 1, z: 0 });
  assert.ok(w.walk("ANN", 6, 0));
  w.wait(200);
  assert.equal(w.run("ANN").done, true);
});

const star = (id: string, x: number, points = 1) => ({ id, kind: "coin" as const, x, z: 5, points, shared: false });

test("a random area shows as many parts as it should, others every time, and leaves the rest alone", () => {
  const parts = [
    spawn("s", 0, 0), star("a", 1), star("b", 2, 5), star("c", 3), { id: "w", kind: "wall" as const, x: 1, z: 6, dx: 2, dz: 0 },
    // Half outside, and a part that is never left out.
    { id: "v", kind: "wall" as const, x: 3, z: 4, dx: 4, dz: 0 }, { id: "n", kind: "checkpoint" as const, x: 4, z: 5, n: 1 }, star("far", 9),
    { id: "r", kind: "random" as const, x: 4, z: 7, dx: -3, dz: -3, show: 2 },
  ];
  const c = { ...emptyCourse(), parts };
  assert.deepEqual([...choices(c).values()].map((l) => l.map((p) => p.id)), [["a", "b", "c", "w"]]);
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const got = rollCourse(c).parts.map((p) => p.id);
    assert.deepEqual(got.filter((id) => !"abcw".includes(id)), ["s", "v", "n", "far"]);
    assert.equal(got.length, 6);
    seen.add(got.join());
  }
  assert.equal(seen.size, 6, "every pair comes up");
  assert.equal(c.parts.length, 9, "what the owner built stays as it is");
  // Two of four can hide the best star and one more.
  assert.equal(surePoints(c), 1 + 1 + 0);
  assert.equal(surePoints({ parts: parts.filter((p) => p.kind !== "random") }), 8);
  const same = { ...emptyCourse(), parts: [spawn("s", 0, 0)] };
  assert.equal(rollCourse(same), same);
});

test("more points than there always are cannot be asked for", () => {
  const area = { id: "r", kind: "random" as const, x: 0, z: 5, dx: 9, dz: 0, show: 1 };
  const parts = [spawn("s", 0, 0), star("a", 1, 2), star("b", 2, 5), area];
  const codes = (target: number) => courseProblems({ ...emptyCourse(), name: "x", win: "score", target, parts }, () => true, () => true).map((p) => p.code);
  assert.deepEqual([codes(2), codes(3)], [[], ["scoreTooHigh"]]);
});

test("a run plays what was chosen for it, and starting over chooses again", () => {
  const w = new World();
  w.enter("OWNER");
  w.op("OWNER", "edit");
  const stars = Array.from({ length: 12 }, (_, i) => star(`c${i}`, i + 1));
  w.publish({ win: "score", parts: [spawn("s", 0, 0), ...stars, { id: "r", kind: "random", x: 0, z: 5, dx: 14, dz: 0, show: 3 }] });
  const layouts = new Set<string>();
  w.start("OWNER");
  for (let i = 0; i < 6; i++) {
    const { course } = w.sent.get("OWNER")!.findLast((m) => m.kind === "run" && m.course) as Extract<CoursesMessage, { kind: "run" }>;
    const coins = course!.parts.filter((p) => p.kind === "coin");
    assert.deepEqual([course!.parts.length, coins.length], [4, 3]);
    layouts.add(coins.map((p) => p.x).join());
    if (i === 5) {
      w.wait(3100);
      // All that is there has been collected.
      for (const p of coins) w.walk("OWNER", p.x, p.z);
      assert.equal(w.run("OWNER").phase, "over");
    }
    w.op("OWNER", "restart");
  }
  assert.ok(layouts.size > 1);
  assert.equal(w.last("OWNER", "room").course!.parts.length, 14);
});

test("what a gate asks for", () => {
  const lets = (needs: object, on: string[], score = 0): boolean => meets({ ...noNeeds, ...needs }, new Set(on), score);
  assert.deepEqual([lets({}, []), lets({ score: 2 }, [], 1), lets({ score: 2 }, [], 2)], [true, false, true]);
  assert.deepEqual([lets(by("a", "b"), ["a"]), lets(by("a", "b"), ["a", "b"]), lets({ ...by("a", "b"), any: true }, ["b"])], [false, true, true]);
  assert.deepEqual([lets({ open: true }, []), lets({ ...by("a"), open: true }, []), lets({ ...by("a"), open: true }, ["a"])], [true, true, false]);
});

test("a finish that opens under somebody's feet counts", () => {
  const w = new World();
  w.enter("OWNER", "ADA", "BOB");
  w.publish({
    mode: "coop", minPlayers: 2, finishBy: "one",
    parts: [spawn("s", 0, 0), { id: "p", kind: "plate", x: 0, z: 4, people: 1, hold: 0 }, finish(4, 0, by("p"))],
  });
  w.start("ADA", "BOB");
  w.walk("ADA", 4, 0);
  assert.deepEqual([w.last("ADA", "note").note, w.run("ADA").done], ["finishNeeds", false]);
  w.walk("BOB", 0, 4);
  assert.equal(w.run("ADA").phase, "over");
});

test("collecting everything ends it, without a number to reach", () => {
  const w = new World();
  w.enter("OWNER", "ADA", "BOB");
  w.publish({
    win: "score",
    parts: [
      spawn("s", 0, 0),
      { id: "c1", kind: "coin", x: 2, z: 0, points: 1, shared: false },
      { id: "c2", kind: "coin", x: 4, z: 0, points: 3, shared: true },
    ],
  });
  w.start("ADA", "BOB");
  w.walk("ADA", 4, 0);
  assert.equal(w.run("ADA").phase, "go");
  w.walk("BOB", 2, 0);
  const run = w.run("BOB");
  assert.deepEqual([run.phase, run.results!.map((r) => [r.names[0], r.place, r.score])], ["over", [["ada", 1, 4], ["bob", 2, 1]]]);
});

test("teams race for shared coins, and the most points win", () => {
  const w = new World();
  w.enter("OWNER", "A", "B", "C");
  w.publish({
    mode: "teams", win: "score", target: 5, minPlayers: 2,
    parts: [
      spawn("s1", 0, 0, 1), spawn("s2", 0, 5, 2),
      { id: "c1", kind: "coin", x: 2, z: 0, points: 2, shared: true },
      { id: "c2", kind: "coin", x: 2, z: 5, points: 5, shared: false },
    ],
  });
  w.start("A", "B", "C");
  assert.deepEqual(w.run("A").players.map((p) => p.team), [1, 2, 1]);
  assert.deepEqual(w.at.get("B"), { x: 0, z: 5 });
  w.walk("A", 2, 0);
  assert.deepEqual([w.run("C").score, w.run("B").score, w.run("B").taken], [2, 0, ["c1"]]);
  w.walk("B", 0, 0);
  w.walk("B", 2, 0);
  assert.equal(w.run("B").score, 0);
  w.walk("B", 2, 5);
  const run = w.run("C");
  assert.deepEqual([run.phase, run.results!.map((r) => [r.team, r.place, r.score, r.me])], ["over", [[2, 1, 5, false], [1, 2, 2, true]]]);
});

test("a platform takes who stands on it over a gap, and nobody is stranded", () => {
  const w = new World();
  for (let z = -20; z <= 20; z++) w.gap.add(`5,${z}`);
  w.enter("OWNER", "ADA");
  const platform = { id: "p", kind: "platform" as const, x: 4, z: 0, dx: 4, dz: 0, speed: 2, wait: 3 };
  w.publish({ parts: [spawn("s1", 0, 0), platform, { id: "c", kind: "checkpoint", x: 9, z: 0, n: 1 }, finish(12, 0)] });
  assert.deepEqual(platformAt(platform, 2999), { trip: 0, docked: 0, t: 0, sinceLeft: -1 });
  assert.deepEqual(platformAt(platform, 4000), { trip: 0, docked: null, t: 0.5, sinceLeft: 1000 });
  assert.equal(platformAt(platform, 5000).docked, 1);
  assert.equal(platformAt(platform, 9000).t, 0.5);
  w.at.set("ADA", { x: -3, z: -3 });
  w.start("ADA");
  assert.ok(w.walk("ADA", 4, 0));
  w.wait(2800);
  assert.ok(w.courses.holds("ADA"));
  assert.equal(w.run("ADA").riding, true);
  w.wait(2000);
  assert.deepEqual([w.at.get("ADA"), w.courses.holds("ADA")], [{ x: 8, z: 0 }, false]);
  w.walk("ADA", 9, 0);
  // A lost connection: safe ground is remembered, and the place in the run comes back.
  w.courses.disconnect("ADA");
  assert.deepEqual(w.at.get("ADA"), { x: -3, z: -3 });
  w.rooms.delete("ADA");
  w.wait(5000);
  w.enter("ADA");
  assert.deepEqual(w.at.get("ADA"), { x: 9, z: 0 });
  assert.equal(w.last("ADA", "run").course!.name, "Test");
  w.op("ADA", "leave");
  assert.deepEqual(w.at.get("ADA"), { x: -3, z: -3 });

  // Built in the way, or with something to pay for in between: it does not carry anyone.
  w.built.add("6,0");
  w.op("OWNER", "edit");
  assert.deepEqual(w.last("OWNER", "draft").problems, [{ code: "badPlatform", part: "p" }]);
  w.op("ADA", "join");
  w.op("ADA", "begin");
  assert.equal(w.last("ADA", "note").note, "cannotStart");
  w.built.clear();
  w.tolled.add("8,0");
  w.start("ADA");
  w.walk("ADA", 4, 0);
  w.wait(4000);
  assert.deepEqual(w.at.get("ADA"), { x: 4, z: 0 });
  w.op("ADA", "leave");
  w.tolled.add("0,0");
  w.op("ADA", "join");
  w.op("ADA", "begin");
  assert.equal(w.last("ADA", "run").run, null);
});

test("trying it out is for the owner alone, starts over, and leaves no results", () => {
  const w = new World();
  w.enter("OWNER", "ADA");
  w.op("OWNER", "save", {
    rev: 0,
    course: { mode: "coop", minPlayers: 2, parts: [spawn("s", 1, 1), { id: "p", kind: "plate", x: 1, z: 3, people: 2, hold: 1 }, finish(3, 3, by("p"))] },
  });
  w.op("OWNER", "test");
  w.wait(3100);
  w.walk("OWNER", 1, 3);
  assert.deepEqual(w.run("OWNER").on, ["p"], "a plate for two gives way to one alone");
  w.op("OWNER", "restart");
  assert.deepEqual([w.at.get("OWNER"), w.last("OWNER", "run").run!.phase, w.last("OWNER", "run").run!.test], [{ x: 1, z: 1 }, "ready", true]);
  w.wait(3100);
  w.walk("OWNER", 1, 3);
  w.walk("OWNER", 3, 3);
  assert.equal(w.run("OWNER").phase, "over");
  assert.equal(w.last("ADA", "room").course, null);
  assert.equal(w.last("ADA", "run"), undefined);
});

test("time runs out, people who do nothing or go away make room, and there is a limit to runs", () => {
  const w = new World();
  const who = ["A", "B", "C", "D", "E", "F"];
  w.enter("OWNER", ...who);
  w.publish({ seconds: 120, parts: [spawn("s", 0, 0), finish(9, 9)] });
  for (const a of who.slice(0, 4)) w.start(a);
  w.op("E", "join");
  w.op("E", "begin");
  assert.equal(w.last("E", "note").note, "runsFull");
  w.courses.depart("A");
  w.op("E", "begin");
  assert.equal(w.last("E", "run").run!.phase, "ready");
  for (let i = 0; i < 9; i++) {
    w.wait(9500);
    w.walk("E", i % 2, 0);
  }
  assert.equal(w.last("B", "note").note, "idle");
  assert.ok(!w.courses.isPlaying("B") && w.courses.isPlaying("E"));
  for (let i = 0; i < 4; i++) {
    w.wait(9500);
    w.walk("E", i % 2, 0);
  }
  assert.equal(w.last("E", "run").run!.phase, "over");
  assert.deepEqual([w.last("E", "run").run!.results![0]!.ms, w.last("OWNER", "room").best], [null, []]);
  // A flood of messages is dropped.
  for (let i = 0; i < 50; i++) w.courses.message("F", w.roomId, { type: "courses", op: "join" });
  assert.equal(w.last("F", "note").note, "slowDown");
});

test("a full disk loses a result, not the run or the server", (t) => {
  const w = new World();
  w.enter("OWNER", "ADA");
  w.op("OWNER", "edit");
  w.publish({ parts: [spawn("s", 0, 0), finish(2, 0)] });
  t.mock.method(console, "error", () => {});
  connectedDb().pragma("query_only = ON");
  t.after(() => connectedDb().pragma("query_only = OFF"));
  w.op("ADA", "join");
  // Nobody presses start: the room's own tick starts the run and ends it.
  w.wait(23_500);
  assert.equal(w.run("ADA").phase, "go");
  w.walk("ADA", 2, 0);
  assert.equal(w.run("ADA").phase, "over");
  assert.equal(w.run("ADA").results![0]!.place, 1);
  assert.deepEqual(w.last("ADA", "room").best, []);
});

test("whoever loses experiences stops playing, and hears nothing more about them", () => {
  const w = new World();
  w.enter("OWNER", "ANN", "BOB");
  w.publish({ minPlayers: 1, maxPlayers: 4, parts: [spawn("a", 3, 0), finish(9, 0)] });
  w.op("ANN", "join");
  w.op("ANN", "begin");
  w.wait(3100);
  w.op("BOB", "join");
  assert.equal(w.last("BOB", "lobby").lobby!.joined, true);

  w.closed.add("ANN").add("BOB");
  w.courses.accessChanged();
  assert.equal(w.courses.isPlaying("ANN"), false);
  assert.equal(w.last("ANN", "run").run, null);
  assert.equal(w.last("OWNER", "lobby").lobby, null);

  w.sent.clear();
  w.op("ANN", "join");
  w.op("ANN", "look");
  w.enter("BOB");
  w.op("OWNER", "unpublish");
  assert.equal(w.sent.get("ANN"), undefined);
  assert.equal(w.sent.get("BOB"), undefined);
  assert.ok(w.sent.get("OWNER"));
});

test("lists what can be played, but only in rooms that are open to everybody", () => {
  const w = new World();
  w.enter("OWNER", "ADA");
  const list = (a: string, room = w.roomId) => {
    w.t += 300;
    w.courses.message(a, room, { type: "courses", op: "look" });
    return w.last(a, "list").rooms.filter((r) => r.roomId === w.roomId);
  };
  w.listed.set(w.roomId, { name: "Hall", people: 2 });
  assert.deepEqual(list("ADA"), []);
  w.publish({ name: "Hop", parts: [spawn("s", 0, 0), finish(4, 0)] });
  assert.deepEqual(list("ADA"), [{ roomId: w.roomId, room: "Hall", name: "Hop", people: 2 }]);
  // Also from a room that cannot have one.
  assert.equal(list("ADA", "hub").length, 1);
  w.listed.clear();
  assert.deepEqual(list("ADA"), []);
  assert.deepEqual(list("OWNER"), []);
});

test("starts at once when nobody else is there to wait for", () => {
  const w = new World();
  w.enter("ADA");
  w.enter("OWNER");
  w.publish({ minPlayers: 1, maxPlayers: 4, parts: [spawn("s", 0, 0), spawn("t", 0, 1), finish(4, 0)] });
  w.op("ADA", "join");
  assert.equal(w.last("ADA", "lobby").lobby?.joined, true);
  assert.equal(w.courses.isPlaying("ADA"), false);
  w.op("OWNER", "join");
  assert.ok(w.courses.isPlaying("ADA") && w.courses.isPlaying("OWNER"));
});

test("tells the World map what there is to play, and when somebody is at it", () => {
  const w = new World();
  w.enter("OWNER", "ADA");
  const now = () => w.courses.activity(w.roomId);
  assert.equal(now(), null);
  w.op("OWNER", "save", { rev: 0, course: { name: "Hop", parts: [spawn("s", 0, 0), finish(4, 0)] } });
  w.op("OWNER", "test");
  assert.equal(now(), null, "a draft and a try are the owner's own");
  w.op("OWNER", "leave");
  w.publish({ name: "Hop", minPlayers: 1, maxPlayers: 4, parts: [spawn("s", 0, 0), spawn("t", 0, 1), finish(4, 0)] });
  assert.deepEqual(now(), { name: "Hop", phase: "available", players: 0 });
  w.op("ADA", "join");
  assert.deepEqual(now(), { name: "Hop", phase: "open", players: 1 });
  w.op("OWNER", "join");
  assert.deepEqual(now(), { name: "Hop", phase: "live", players: 2 });
});
