/**
 * Help for who builds an experience, worked out from the plan alone: what players could not reach or
 * walk around, examples to begin with, and the next step of the guided tour. No drawing in here.
 */
import {
  choices, isKey, partTiles, tileKey, wallKeys, wallTiles,
  type Course, type CoursePart, type PartOf, type Tile,
} from "./coursesTypes.js";

/** Floor to stand on with nothing built there. */
export type Free = (t: Tile) => boolean;

const REACH_MAX = 20_000;
const around = (t: Tile): Tile[] => [{ x: t.x + 1, z: t.z }, { x: t.x - 1, z: t.z }, { x: t.x, z: t.z + 1 }, { x: t.x, z: t.z - 1 }];
const far = (a: Tile, b: Tile): number => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
const same = (a: Tile, b: Tile): boolean => a.x === b.x && a.z === b.z;

/** Everything on foot, and by platform, from `from`. `shut`: tiles nobody gets past. */
function reach(c: Course, free: Free, from: readonly Tile[], shut: ReadonlySet<string>, platforms = true): Set<string> {
  const ride = new Map<string, Tile>();
  for (const p of c.parts) {
    if (p.kind !== "platform" || !platforms) continue;
    const [a, b] = partTiles(p) as [Tile, Tile];
    ride.set(tileKey(a), b).set(tileKey(b), a);
  }
  const seen = new Set<string>();
  const todo: Tile[] = [];
  const go = (t: Tile): void => {
    const k = tileKey(t);
    if (seen.has(k) || shut.has(k) || seen.size >= REACH_MAX || !free(t)) return;
    seen.add(k);
    todo.push(t);
  };
  from.forEach(go);
  for (let t = todo.pop(); t; t = todo.pop()) {
    around(t).forEach(go);
    const over = ride.get(tileKey(t));
    if (over) go(over);
  }
  return seen;
}

const gates = (c: Course): PartOf<"gate">[] => c.parts.filter((p): p is PartOf<"gate"> => p.kind === "gate");
const starts = (c: Course): Tile[] => c.parts.filter((p) => p.kind === "spawn");

/** What players can reach when they open whatever they can on the way. `never`: a gate that stays shut. */
function reachable(c: Course, free: Free, never?: string): Set<string> {
  const walls = wallKeys(c);
  const open = new Set(gates(c).filter((g) => g.needs.open).map((g) => g.id));
  for (;;) {
    const got = reach(c, free, starts(c), new Set([...walls, ...gates(c).filter((g) => !open.has(g.id)).map(tileKey)]));
    const keys = new Set(c.parts.filter((p) => isKey(p) && (p.kind === "timer" || got.has(tileKey(p)))).map((p) => p.id));
    const score = c.parts.reduce((n, p) => n + (p.kind === "coin" && got.has(tileKey(p)) ? p.points : 0), 0);
    const next = gates(c).filter(({ id, needs: n }) =>
      id !== never && !open.has(id) && (n.by.length || n.score) && score >= n.score && (n.any && n.by.length ? n.by.some((k) => keys.has(k)) : n.by.every((k) => keys.has(k))));
    if (!next.length) return got;
    for (const g of next) open.add(g.id);
  }
}

export type Tip = { code: "wayAround" | "notNeeded" | "noWay" | "opensNothing" | "allShown"; part: string };

const VARIANTS = 12;
/** What walls can be there in a run, as random areas choose. Not every combination when there are many. */
function variants(c: Course): Course[] {
  let sets: string[][] = [[]];
  for (const [area, inside] of choices(c)) {
    const hides = inside.length - area.show;
    const walls = inside.filter((p) => p.kind === "wall").map((p) => p.id);
    if (hides <= 0 || !walls.length) continue;
    // Something else may be hidden instead of a wall, and each wall gets its turn.
    const others = inside.length - walls.length;
    const ways = walls.flatMap((_, i) => [Math.max(0, hides - others), Math.min(hides, walls.length)].map((n) => Array.from({ length: n }, (_, k) => walls[(i + k) % walls.length]!)));
    const distinct = [...new Map(ways.map((w) => [[...w].sort().join(), w])).values()];
    sets = sets.flatMap((s) => distinct.map((w) => [...s, ...w])).slice(0, VARIANTS);
  }
  return sets.map((gone) => (gone.length ? { ...c, parts: c.parts.filter((p) => !gone.includes(p.id)) } : c));
}

/** Things that may well be a mistake. They do not keep anybody from publishing. */
export function courseTips(c: Course, free: Free): Tip[] {
  const all = variants(c).map((v) => variantTips(v, free));
  const found = new Map(all.flat().map((tip) => [`${tip.code} ${tip.part}`, tip]));
  // Where the walls are different every time, a gate may not matter in some runs.
  for (const [k, tip] of found) if (tip.code === "notNeeded" && !all.every((tips) => tips.some((q) => q.code === tip.code && q.part === tip.part))) found.delete(k);
  const pointless = [...choices(c)].filter(([area, inside]) => inside.length <= area.show).map(([area]): Tip => ({ code: "allShown", part: area.id }));
  return [...found.values(), ...pointless];
}

function variantTips(c: Course, free: Free): Tip[] {
  const tips: Tip[] = [];
  const used = new Set(c.parts.flatMap((p) => (p.kind === "gate" || p.kind === "finish" ? p.needs.by : [])));
  for (const p of c.parts) if (isKey(p) && !used.has(p.id)) tips.push({ code: "opensNothing", part: p.id });
  if (!starts(c).length) return tips;
  const got = reachable(c, free);
  for (const p of c.parts) {
    if (p.kind === "wall" || p.kind === "random" || p.kind === "counter" || p.kind === "timer" || p.kind === "gate" || p.kind === "spawn") continue;
    if (!partTiles(p).some((t) => got.has(tileKey(t)))) tips.push({ code: "noWay", part: p.id });
  }
  // With every gate shut, are both sides of this one still the same place?
  const shut = new Set([...wallKeys(c), ...gates(c).map(tileKey)]);
  const areas: Set<string>[] = [];
  const area = (t: Tile): Set<string> | null => {
    if (shut.has(tileKey(t)) || !free(t)) return null;
    const known = areas.find((a) => a.has(tileKey(t)));
    if (known) return known;
    areas.push(reach(c, free, [t], shut, false));
    return areas.at(-1)!;
  };
  for (const g of gates(c)) {
    const [e, w, s, n] = around(g).map(area);
    if ((e && e === w) || (s && s === n)) tips.push({ code: "wayAround", part: g.id });
    // Together, one may need a gate that another could do without.
    else if (c.mode === "race" && !g.needs.open && got.has(tileKey(g))) {
      const without = reachable(c, free, g.id);
      if (!c.parts.some((p) => p.kind !== "wall" && p.kind !== "gate" && partTiles(p).some((t) => got.has(tileKey(t)) && !without.has(tileKey(t))))) tips.push({ code: "notNeeded", part: g.id });
    }
  }
  return tips;
}

/** The way past a gate that players can walk around: every tile from one side of it to the other. */
export function wayAround(c: Course, free: Free, gate: Tile): Tile[] {
  const shut = new Set([...wallKeys(c), ...gates(c).map(tileKey)]);
  const open = (t: Tile): boolean => !shut.has(tileKey(t)) && free(t);
  const path = (from: Tile, to: Tile): Tile[] => {
    if (!open(from) || !open(to)) return [];
    const came = new Map<string, Tile | null>([[tileKey(from), null]]);
    const todo = [from];
    for (let i = 0; i < todo.length && came.size < REACH_MAX && !came.has(tileKey(to)); i++) {
      for (const t of around(todo[i]!)) {
        if (came.has(tileKey(t)) || !open(t)) continue;
        came.set(tileKey(t), todo[i]!);
        todo.push(t);
      }
    }
    if (!came.has(tileKey(to))) return [];
    const way: Tile[] = [];
    for (let t: Tile | null | undefined = to; t; t = came.get(tileKey(t))) way.push(t);
    return way;
  };
  const [e, w, s, n] = around(gate) as [Tile, Tile, Tile, Tile];
  return [path(e, w), path(s, n)].filter((p) => p.length).sort((a, b) => a.length - b.length)[0] ?? [];
}

/* ---------------- examples ---------------- */

export type ExampleId = "door" | "race" | "treasure" | "together";
type Example = { w: number; d: number; rules: Partial<Course>; parts: ReadonlyArray<Record<string, unknown> & { kind: CoursePart["kind"]; at: readonly [number, number] }> };
const gate = (...by: string[]): object => ({ by, any: false, open: false, score: 0 });

export const EXAMPLES: Record<ExampleId, Example> = {
  door: {
    w: 10, d: 7, rules: { mode: "race", win: "finish", minPlayers: 1 },
    parts: [
      { kind: "wall", at: [0, 0], dx: 9, dz: 6 },
      { kind: "wall", at: [5, 1], dx: 0, dz: 4 },
      { kind: "spawn", at: [1, 1], team: 0 },
      { id: "a", kind: "switch", at: [2, 4], flip: false },
      { kind: "gate", at: [5, 3], needs: gate("a") },
      { kind: "finish", at: [7, 3], needs: gate() },
    ],
  },
  race: {
    w: 13, d: 7, rules: { mode: "race", win: "finish", minPlayers: 1 },
    parts: [
      { kind: "wall", at: [0, 0], dx: 12, dz: 6 },
      { kind: "wall", at: [4, 1], dx: 0, dz: 3 },
      { kind: "wall", at: [8, 2], dx: 0, dz: 3 },
      { kind: "spawn", at: [1, 2], team: 0 },
      { kind: "spawn", at: [1, 4], team: 0 },
      { kind: "checkpoint", at: [6, 3], n: 1 },
      { kind: "finish", at: [10, 3], needs: gate() },
    ],
  },
  treasure: {
    w: 9, d: 7, rules: { mode: "race", win: "score", minPlayers: 1, seconds: 60, target: 0 },
    parts: [
      { kind: "spawn", at: [4, 3], team: 0 },
      ...([[0, 0, 1], [8, 0, 1], [0, 6, 1], [8, 6, 1], [4, 0, 2]] as const).map(([x, z, points]) => ({ kind: "coin" as const, at: [x, z] as const, points, shared: false })),
      { kind: "counter", at: [4, 6], show: "score" },
    ],
  },
  together: {
    w: 11, d: 7, rules: { mode: "coop", win: "finish", finishBy: "all", minPlayers: 2 },
    parts: [
      { kind: "wall", at: [0, 0], dx: 10, dz: 6 },
      { kind: "wall", at: [5, 1], dx: 0, dz: 4 },
      { kind: "spawn", at: [2, 2], team: 0 },
      { kind: "spawn", at: [2, 4], team: 0 },
      { id: "a", kind: "plate", at: [3, 1], people: 1, hold: 1 },
      { id: "b", kind: "switch", at: [7, 1], flip: false },
      { kind: "gate", at: [5, 2], needs: gate("a") },
      { kind: "gate", at: [5, 4], needs: gate("b") },
      { kind: "finish", at: [8, 4], needs: gate() },
    ],
  },
};

/** The nearest spot where `ok` holds, nearest first within `r` tiles of `near`. */
function nearest(near: Tile, r: number, ok: (t: Tile) => boolean): Tile | null {
  const all: Tile[] = [];
  for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) all.push({ x: near.x + x, z: near.z + z });
  return all.sort((a, b) => far(a, near) - far(b, near)).find(ok) ?? null;
}

/** An example on free floor near the player, or null when there is no room for it. */
export function placeExample(id: ExampleId, near: Tile, free: Free): { rules: Partial<Course>; parts: CoursePart[] } | null {
  const e = EXAMPLES[id];
  const corner = nearest({ x: near.x - (e.w >> 1), z: near.z - (e.d >> 1) }, 20, (t) => {
    for (let x = 0; x < e.w; x++) for (let z = 0; z < e.d; z++) if (!free({ x: t.x + x, z: t.z + z })) return false;
    return true;
  });
  if (!corner) return null;
  const parts = e.parts.map(({ at: [x, z], ...p }, i) => ({ id: `e${i}`, ...structuredClone(p), x: corner.x + x, z: corner.z + z }) as CoursePart);
  return { rules: e.rules, parts };
}

/* ---------------- the guided tour ---------------- */

export const TOUR = ["start", "finish", "wall", "gate", "switch", "test", "publish"] as const;
export type TourStep = (typeof TOUR)[number];

/** The first step that is not done yet. It only looks at what is there, so building ahead or undoing is fine. */
export function tourStep(c: Course, free: Free, done: { tested: boolean; live: boolean }): TourStep | null {
  const has = (kind: CoursePart["kind"]): boolean => c.parts.some((p) => p.kind === kind);
  if (!has("spawn")) return "start";
  // A game about points does without a finish, and what leads up to it.
  if (c.win === "finish") {
    const ends = c.parts.filter((p) => p.kind === "finish");
    const gets = (seen: Set<string>): boolean => ends.some((p) => seen.has(tileKey(p)));
    if (!ends.length) return "finish";
    const walls = wallKeys(c);
    if (gets(reach(c, free, starts(c), new Set([...walls, ...gates(c).map(tileKey)])))) return "wall";
    if (!gets(reach(c, free, starts(c), walls))) return "gate";
    if (!gets(reachable(c, free))) return "switch";
  }
  return !done.tested ? "test" : !done.live ? "publish" : null;
}

const box = (f: Tile, r: number): Tile[] => wallTiles({ x: f.x - r, z: f.z - r, dx: 2 * r, dz: 2 * r });

/** Floor to show for a step. Null when nothing fits, and then the words have to do. `seen`: tiles in sight right now. */
export function tourSpots(step: TourStep, c: Course, all: Free, me: Tile, seen: Free = () => true): Tile[] | null {
  const taken = new Set(c.parts.flatMap(partTiles).map(tileKey));
  const walls = wallKeys(c);
  const free: Free = (t) => all(t) && !taken.has(tileKey(t)) && !walls.has(tileKey(t));
  const roomFor = (t: Tile): boolean => {
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (!free({ x: t.x + x, z: t.z + z })) return false;
    return true;
  };
  const finishFrom = (s: Tile): Tile | null =>
    [6, 5, 7, 4].flatMap((n) => around({ x: 0, z: 0 }).map((d) => ({ x: s.x + d.x * n, z: s.z + d.z * n }))).find((t) => roomFor(t) && box(t, 2).every(seen)) ?? null;
  const [start] = starts(c);
  const end = c.parts.find((p) => p.kind === "finish");
  switch (step) {
    case "start": {
      const spot = nearest(me, 12, (t) => !same(t, me) && free(t) && seen(t) && !!finishFrom(t));
      return spot && [spot];
    }
    case "finish": {
      const spot = start && (finishFrom(start) ?? nearest(start, 12, (t) => far(t, start) > 3 && roomFor(t) && seen(t)));
      return spot ? [spot] : null;
    }
    case "wall": {
      if (!end) return null;
      const corners = [2, 1].filter((n) => box(end, n).every((t) => all(t) && !taken.has(tileKey(t))))
        .flatMap((n) => [n, -n].map((m) => [{ x: end.x - n, z: end.z - m }, { x: end.x + n, z: end.z + m }]));
      return corners.find((two) => two.every(seen)) ?? corners[0] ?? null;
    }
    case "gate": {
      if (!start || !end) return null;
      const shut = new Set([...walls, ...gates(c).map(tileKey)]);
      const outside = reach(c, all, [start], shut);
      const inside = reach(c, all, [end], shut);
      const spots = [...walls].map((k) => k.split(",").map(Number)).map(([x, z]) => ({ x: x!, z: z! }))
        .filter((t) => around(t).some((q) => outside.has(tileKey(q))) && around(t).some((q) => inside.has(tileKey(q))));
      const spot = spots.filter(seen).sort((a, b) => far(a, start) + far(a, end) * 1.1 - far(b, start) - far(b, end) * 1.1)[0];
      return spot ? [spot] : null;
    }
    case "switch": {
      if (!start) return null;
      const got = reachable(c, all);
      const spot = nearest(start, 6, (t) => far(t, start) > 2 && got.has(tileKey(t)) && free(t) && seen(t) && gates(c).every((g) => far(g, t) > 2));
      return spot && [spot];
    }
    default: return null;
  }
}
