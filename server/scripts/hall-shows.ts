/**
 * Plays every game of the hall that has a world of its own and keeps one run of each, which goes on behind its
 * title screen (`client/src/connected/worlds/show.ts`). Whoever looks at it sees their own face in it: `@me`.
 * Again after the rules or the view of a game have changed: `npx tsx server/scripts/hall-shows.ts [game …]`
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { GameMaker, HallGame } from "../src/hall/game.js";
import { blendIn } from "../src/hall/blendIn.js";
import { crossfire } from "../src/hall/crossfire.js";
import { hiddenPath } from "../src/hall/hiddenPath.js";
import { longRun } from "../src/hall/longRun.js";
import { overboard } from "../src/hall/overboard.js";
import { paintRush } from "../src/hall/paintRush.js";
import { seeded, type Rng } from "../src/hall/random.js";
import { skid } from "../src/hall/skid.js";
import { slideGame } from "../src/hall/slide.js";
import { vault } from "../src/hall/vault.js";
import { crosses, unpackBeams } from "../src/hall/shared/beams.js";
import { HOP_MS, WAYS, keyOf, unpackHops, wayTo, type Dir, type Tile } from "../src/hall/shared/hops.js";
import * as ice from "../src/hall/shared/ice.js";
import { VAULT_DEEP, tileIn, vaultAt, vaultFront, vaultMap } from "../src/hall/shared/lamps.js";
import { newsOf } from "../src/hall/shared/news.js";
import * as rink from "../src/hall/shared/rink.js";
import { BLINKS, blinkLeft, unpackRoad } from "../src/hall/shared/road.js";
import { isPlace, placesOf, reachesAt, type Wave } from "../src/hall/shared/tide.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- a player only reads what the game tells everybody */
type View = any;
type Sees = { view: View; t: number; me: Tile & { lands: number }; rng: Rng; game: HallGame; next: number; mind: any };
type Does = { d: Dir } | { act: object } | null;
type Player = (s: Sees) => Does;

/** Not more often than every so many ms, a little unevenly. */
function may(s: Sees, every: number): boolean {
  if (s.t < s.next) return false;
  s.next = s.t + every * (0.8 + 0.5 * s.rng.next());
  return true;
}
const go = (d: Dir | undefined | null): Does => (d === undefined || d === null ? null : { d });

/** Looks ahead over every line it has seen: what can be reached, and is still safe later. */
const dodges: Player = (s) => {
  const { view: v, me, t } = s;
  if (me.lands > t + 10) return null;
  const S: number = v.side;
  const step = HOP_MS / 2;
  const beams = unpackBeams(v.beams).filter((k) => k.at > t - 40 && k.from + 350 <= t);
  if (!beams.length) return null;
  const hit = beams.map((k) => ({ k, n: Math.round((k.at - t) / step) }));
  let one: boolean[] = Array<boolean>(S * S).fill(true);
  let [two, first, second] = [one, one, one];
  for (let n = Math.max(...hit.map((h) => h.n)) + 2; n >= 0; n--) {
    const now = one.map((stay, i) => {
      const [x, z] = [i % S, Math.floor(i / S)];
      if (hit.some((h) => h.n === n && crosses(h.k, x, z))) return false;
      return stay || WAYS.some((w) => x + w.x >= 0 && z + w.z >= 0 && x + w.x < S && z + w.z < S && two[(z + w.z) * S + x + w.x]);
    });
    [two, one] = [one, now];
    if (n === 2) second = now;
    if (n === 1) first = now;
  }
  const here = me.z * S + me.x;
  const danger = beams.some((k) => crosses(k, me.x, me.z));
  if (!danger && first[here]) return null;
  const ways = WAYS.map((w, d) => ({ d: d as Dir, x: me.x + w.x, z: me.z + w.z })).filter((o) => o.x >= 0 && o.z >= 0 && o.x < S && o.z < S && second[o.z * S + o.x]);
  let [best, far] = [ways[0], Infinity];
  for (const o of ways) for (let x = 0; x < S; x++) for (let z = 0; z < S; z++) {
    if (beams.some((k) => crosses(k, x, z))) continue;
    const d = Math.abs(o.x - x) + Math.abs(o.z - z) + (x === me.x && z === me.z ? 9 : 0);
    if (d < far) [far, best] = [d, o];
  }
  return go(best?.d);
};

const runs: Player = (s) => {
  const { view: v, me, t } = s;
  if (t < s.next || me.lands > t + 20) return null;
  const tiles = new Map(unpackRoad(v.road).map((k) => [keyOf(k.x, k.z), k]));
  const came = new Map<string, { d: Dir; before: string } | null>([[keyOf(me.x, me.z), null]]);
  const queue: Tile[] = [me];
  let [goal, top] = [keyOf(me.x, me.z), me.z];
  for (const at of queue) for (const d of [0, 1, 3] as Dir[]) for (const k of [1, 2]) {
    const w = WAYS[d]!;
    const key = keyOf(at.x + w.x * k, at.z + w.z * k);
    const tile = tiles.get(key);
    if (!tile || (tile.falls && tile.falls < t + 500)) continue;
    if (!came.has(key)) {
      came.set(key, { d, before: keyOf(at.x, at.z) });
      queue.push(tile);
      if (tile.z < top) [top, goal] = [tile.z, key];
    }
    break;
  }
  let first: Dir | null = null;
  for (let k = came.get(goal); k; k = came.get(k.before)) first = k.d;
  if (first === null) return null;
  const to = tiles.get(keyOf(me.x + WAYS[first]!.x, me.z + WAYS[first]!.z));
  if (to?.kind === BLINKS && blinkLeft(to.turn, t) < 330) return null;
  s.next = t + 230 + s.rng.int(60);
  return go(first);
};

const sneaks: Player = (s) => {
  const { view: v, me, t } = s;
  const n = vaultAt(me.z);
  const room = v.rooms.find((r: any) => r.n === n);
  const mine = v.thieves[0];
  if (!room || !mine || me.lands > t) return null;
  if (me.z === vaultFront(n) - VAULT_DEEP) return may(s, 210) ? go(0) : null;
  if ((mine.pose && t < mine.pose.until + 60) || !may(s, 210)) return null;
  const open = vaultMap(v.rooms);
  const taken = new Set<string>();
  for (let i = 0; i < v.taken.length; i += 2) taken.add(`${v.taken[i]}:${v.taken[i + 1]}`);
  const gems = mine.bag.length < 4 ? room.gems.filter((g: number) => !taken.has(`${n}:${g}`)).map((g: number) => tileIn(n, g)) : [];
  const ways = (gems.length ? gems : [{ x: room.out, z: vaultFront(n) - VAULT_DEEP }]).map((g: Tile) => wayTo(me, g, open)).filter((w: Dir[] | null) => w?.length);
  ways.sort((p: Dir[], q: Dir[]) => p.length - q.length);
  return go(ways[0]?.[0]);
};

const slides: Player = (s) => {
  const { view: v, me, t } = s;
  if (me.lands > t || !may(s, 620)) return null;
  const open = ice.iceMap(v.rooms);
  const goal = ice.roomAt(me.z) + 1;
  const seen = new Set([keyOf(me.x, me.z)]);
  const queue: Array<Tile & { first: Dir | null }> = [{ ...me, first: null }];
  for (const at of queue) for (const d of [0, 1, 2, 3] as Dir[]) {
    const to = ice.slide(open, at, d);
    if (!to.tiles) continue;
    if (ice.roomAt(to.z) >= goal) return go(at.first ?? d);
    if (seen.has(keyOf(to.x, to.z))) continue;
    seen.add(keyOf(to.x, to.z));
    queue.push({ x: to.x, z: to.z, first: at.first ?? d });
  }
  return null;
};

const remembers: Player = (s) => {
  const { view: v, me, t } = s;
  if (t < v.walks || me.lands + 120 > t || !may(s, 330)) return null;
  const path = Array.from({ length: v.path.length / 2 }, (_, i) => ({ x: v.path[2 * i], z: v.path[2 * i + 1] }));
  const on = me.z === 1 ? -1 : path.findIndex((p) => p.x === me.x && p.z === me.z);
  const to = path[on + 1];
  if (!to) return null;
  const d = WAYS.findIndex((w) => (me.z === 1 && to.x !== me.x ? w.z === 0 && Math.sign(to.x - me.x) === w.x : me.x + w.x === to.x && me.z + w.z === to.z));
  const forgets = on + 1 > 8 && s.rng.int(3) === 0;
  return go((forgets ? (d === 0 ? (me.x > 2 ? 3 : 1) : 0) : d) as Dir);
};

const paints: Player = (s) => {
  const { view: v, me, t } = s;
  if (me.lands > t + 10 || t < v.opens || !may(s, 60)) return null;
  const m = (s.mind ??= { steps: [] as Dir[], turns: 0 });
  if (!m.steps.length) {
    const wide = 2 + s.rng.int(3);
    const S = v.side - 1;
    const side = m.turns++ % 2 ? 3 : 1;
    const down = s.rng.int(2) ? 0 : 2;
    const n = Math.min(wide, side === 1 ? S - me.x : me.x);
    const up = Math.min(wide, down === 0 ? me.z : S - me.z);
    m.steps = up && n ? [...Array(up).fill(down), ...Array(n).fill(side), ...Array(up).fill(2 - down), ...Array(n).fill(side === 1 ? 3 : 1)] : [s.rng.int(4)];
  }
  return go(m.steps.shift());
};

const points: Player = (s) => {
  const { view: v, t, game } = s;
  const m = (s.mind ??= { level: -1 });
  if (v.solved) return null;
  if (m.level !== v.level) {
    m.level = v.level;
    s.next = t + 3400;
    return null;
  }
  if (t < s.next) return null;
  s.next = t + 1500;
  const odd = (game as unknown as { walkers: Array<{ id: number; odd: boolean }> }).walkers.find((w) => w.odd)?.id;
  const other = v.crowd[s.rng.int(v.crowd.length)][0];
  return { act: { a: "point", w: v.level >= 5 ? other : (odd ?? other) } };
};

/** By the shortest way, and sometimes by another one. */
const skids: Player = (s) => {
  const { view: v, me, t } = s;
  if (!v.star || t < v.star.from + 200 || me.lands + 90 > t || !may(s, 330)) return null;
  if (s.rng.int(7) === 0) return go(s.rng.int(4) as Dir);
  const seen = new Set([keyOf(me.x, me.z)]);
  const queue: Array<Tile & { first: Dir | null }> = [{ ...me, first: null }];
  for (const at of queue) for (const d of [0, 1, 2, 3] as Dir[]) {
    const to = rink.skate(v.rink, at, d);
    if (!to.tiles) continue;
    if (rink.passes(at, { ...to, at: 0, ms: 1 }, v.star) !== null) return go(at.first ?? d);
    if (seen.has(keyOf(to.x, to.z))) continue;
    seen.add(keyOf(to.x, to.z));
    queue.push({ x: to.x, z: to.z, first: at.first ?? d });
  }
  return null;
};

/** To the next raft that is free, or to one that is not. */
const boards: Player = (s) => {
  const { view: v, me, t } = s;
  const w: Wave | undefined = [...v.waves].reverse().find((k: Wave) => k.from <= t);
  if (!w || me.lands > t || t < w.from + 330 || t < s.next) return null;
  const others: Tile[] = v.crabs.map((c: any) => unpackHops(c.h).at(-1)!);
  const far = (a: Tile, b: Tile): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
  const on = (k: Tile): boolean => others.some((o) => far(o, k) === 0);
  // With time to spare they get somebody else off a raft, too.
  const spare = reachesAt(w, me.z) - t > 1700;
  if (isPlace(w, me.x, me.z) && !(spare && s.rng.int(40) === 0)) return null;
  const cost = (k: Tile): number => far(me, k) + (on(k) ? 2 : 0) + (reachesAt(w, k.z) - t < far(me, k) * 180 ? 50 : 0);
  const [to] = placesOf(w).filter((k) => far(me, k)).sort((a, b) => cost(a) - cost(b));
  const ways = to ? WAYS.flatMap((way, d) => (far({ x: me.x + way.x, z: me.z + way.z }, to) < far(me, to) ? [d as Dir] : [])) : [];
  s.next = t + 30;
  return go(ways[s.rng.int(Math.max(1, ways.length))]);
};

/** After so many seconds they do nothing any more, and most games end by that. The others just stop there. */
const SHOWS: Record<string, { maker: GameMaker; plays: Player; stops: number }> = {
  crossfire: { maker: crossfire, plays: dodges, stops: 26 },
  "long-run": { maker: longRun, plays: runs, stops: 60 },
  vault: { maker: vault, plays: sneaks, stops: 34 },
  slide: { maker: slideGame, plays: slides, stops: 34 },
  "hidden-path": { maker: hiddenPath, plays: remembers, stops: 60 },
  "paint-rush": { maker: paintRush, plays: paints, stops: 34 },
  "blend-in": { maker: blendIn, plays: points, stops: 60 },
  skid: { maker: skid, plays: skids, stops: 26 },
  overboard: { maker: overboard, plays: boards, stops: 60 },
};
/** Fewer seconds than this are not worth watching. */
const LEAST = 18;
/** And then nobody waits for the end any more. */
const WAITS = 14;

const ME = "@me";
const TICK_MS = 25;
/** The picture of the end stays for so long. */
const END_MS = 5000;

function play(id: string, seed: string): { ms: number; points: number; ends: boolean; lines: unknown[] } {
  const { maker, plays, stops } = SHOWS[id]!;
  const game = maker.create({ seed, together: false, daily: false, best: null, players: [ME], host: { paint() {}, put() {}, tile: () => null, seat: (t) => t } });
  const s: Sees = { view: null, t: 0, me: { x: 0, z: 0, lands: 0 }, rng: seeded(`${seed}.`), game, next: 0, mind: null };
  const lines: unknown[] = [];
  let was: unknown = null;
  const keep = (at: number): void => {
    const [me] = game.standing();
    const { over } = game;
    const run = JSON.parse(JSON.stringify({
      game: id, mode: "alone", phase: over ? "over" : "go", leftMs: 0,
      players: [{ address: ME, name: "", me: true, out: me!.out, points: me!.points, gained: me!.gained }],
      view: game.view(ME, at),
      ...(over ? { results: { dropped: false, trail: over.trail, record: false, standing: null, rows: over.results.map((r) => ({ ...r, address: ME, name: "", me: true })) } } : {}),
    }));
    if (!was) lines.push([at, run]);
    else {
      const news = newsOf(was, run);
      if (news) lines.push([at, news]);
    }
    was = run;
  };
  game.go(0);
  let version = -1;
  let at = 0;
  for (; !game.over && at < (stops + WAITS) * 1000; at += TICK_MS) {
    game.tick(at);
    if (game.over) break;
    s.t = at;
    s.view = game.view(ME, at);
    const h = unpackHops(s.view.who?.[0]?.h ?? []).at(-1);
    if (h) s.me = { x: h.x, z: h.z, lands: h.at + h.ms };
    const does = at < stops * 1000 ? plays(s) : null;
    if (does) game.act!(ME, "d" in does ? { a: "hop", d: does.d, at } : { ...does.act, at }, at);
    if (game.version !== version || does) {
      version = game.version;
      keep(at);
    }
  }
  const [standing] = game.standing();
  if (game.over) keep(at);
  // Without an end nobody has to see how they stand there.
  const until = game.over ? at + END_MS : stops * 1000;
  while ((lines.at(-1) as [number, unknown])[0] > until) lines.pop();
  lines.push([until, null]);
  return { ms: until, points: standing!.points, ends: !!game.over, lines };
}

const only = process.argv.slice(2);
for (const id of Object.keys(SHOWS)) {
  if (only.length && !only.includes(id)) continue;
  let best: ReturnType<typeof play> | null = null;
  // One with an end is always better than one without.
  const worth = (one: ReturnType<typeof play>): number => (one.ends ? 1e6 : 0) + one.points;
  for (let k = 0; k < 60; k++) {
    const one = play(id, `show ${k}`);
    if (one.ms >= LEAST * 1000 && one.ms < 58_000 && (!best || worth(one) > worth(best))) best = one;
  }
  if (!best) {
    console.log(id, "no run is as long as it should be");
    continue;
  }
  let text = JSON.stringify(best.lines);
  // The road begins in the bright of the day, as the name of the game is written on it.
  if (id === "long-run") text = text.replace(/"sky":\d+/, '"sky":30');
  writeFileSync(fileURLToPath(new URL(`../../client/src/connected/worlds/shows/${id}.json`, import.meta.url)), `${text}\n`);
  console.log(id, `${Math.round(best.ms / 1000)} s, ${best.points} points, ${best.ends ? "with" : "without"} an end, ${best.lines.length} lines, ${Math.round(text.length / 1024)} KB`);
}
