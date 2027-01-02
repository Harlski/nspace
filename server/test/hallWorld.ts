/** The Experience Hall in a world that is only rooms and places. For the tests of it. */
import "./openConnected.js";
import assert from "node:assert/strict";
import { HALL_GAMES } from "../src/hall/catalog.js";
import { ExperienceHall, type HallBoard, type HallHost, type HallSpot } from "../src/hall/hall.js";
import type { KeptLine } from "../src/hall/kept.js";
import { HallStore } from "../src/hall/store.js";
import type { HallMessage } from "../src/hall/wire.js";

type Kind = HallMessage["kind"];
export const GAME = "color-call";
let names = 0;
let key = 0;

/** A world with rooms, where people are where they are put. */
export function world() {
  let now = Date.UTC(2026, 11, 29, 12);
  let recording = true;
  const at = new Map<string, HallSpot>();
  const rooms = new Map<string, Set<string>>();
  const busy = new Set<string>();
  const apart = new Set<string>();
  /** Pairs of friends, and people who do not want to be seen, or to be asked. */
  const friends = new Set<string>();
  const hidden = new Set<string>();
  const alone = new Set<string>();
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
    records: () => recording,
    record: (roomId, line) => void recorded.push({ roomId, at: now, line }),
    where: (a) => at.get(a) ?? null,
    busy: (a) => busy.has(a),
    apart: (a, b) => apart.has(`${a} ${b}`) || apart.has(`${b} ${a}`),
    between: (viewer, other) => (hidden.has(other) || apart.has(`${viewer} ${other}`) || apart.has(`${other} ${viewer}`) ? null : alone.has(other) ? "see" : "ask"),
    friends: (a) => [...friends].flatMap((k) => { const [x, y] = k.split(" ") as [string, string]; return x === a ? [y] : y === a ? [x] : []; }),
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
    achieved: (a, what) => void achieved.push([a, ...what]),
    from: (a) => from.get(a) ?? null,
  };
  /** Who came out of which banner. */
  const leaps: string[][] = [];
  const achieved: string[][] = [];
  /** Internet addresses. */
  const from = new Map<string, string>();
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
    achieved, from, leaps, boards, scores, apart, friends, hidden, alone, bubbles,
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
    record: (on: boolean) => void (recording = on),
    /** Off the floor when the round ends, so they fall. With their last life, so they are out. */
    jump(a: string): void {
      const { game } = (hall as unknown as { runOf: Map<string, { game: unknown }> }).runOf.get(a)!;
      (game as { players: Map<string, { lives: number }> }).players.get(a)!.lives = 1;
      const s = at.get(a)!;
      s.x = 99;
      hall.walked(a, [{ x: 99, z: 0 }]);
    },
  };
}
export type World = ReturnType<typeof world>;

export const play = (w: World, a: string, mode: string): void => w.say(a, { op: "play", game: GAME, mode });
/** From choosing it to walking. */
export function begin(w: World, ...all: string[]): void {
  for (const a of all) w.say(a, { op: "ready" });
  for (let i = 0; i < 42 && all.some((a) => w.phase(a) !== "go"); i++) w.run(100);
  w.run(200);
  for (const a of all) assert.equal(w.phase(a), "go");
}
