/**
 * Experiences ("courses"): what an owner may put on the floor of their room, and the parts of the
 * rules that need no players. Everything here is data. An owner never writes anything that runs.
 * The browser keeps its own copy in `client/src/connected/coursesTypes.ts`.
 */

export const COURSE_LIMITS = {
  parts: 80,
  coord: 4096,
  teams: 4,
  players: 12,
  platformLength: 12,
  /** Longest side of a wall. */
  wallLength: 40,
  name: 40,
  hint: 160,
} as const;

/**
 * What a gate or a finish waits for. `by`: the ids of the plates, switches and timers that open it, all of
 * them or `any` one. `score`: points the player or team needs. `open`: a gate that is open until they shut it.
 */
export type Needs = { by: string[]; any: boolean; open: boolean; score: number };

type At = { id: string; x: number; z: number };
export type CoursePart =
  /** Where players start. `team` 0 is for everyone; only `teams` mode reads it. */
  | (At & { kind: "spawn"; team: number })
  /** Taken in order. Several with the same number are one line: any of them will do. */
  | (At & { kind: "checkpoint"; n: number })
  | (At & { kind: "finish"; needs: Needs })
  /** `shared`: only the first one gets it. Otherwise every player or team has their own. */
  | (At & { kind: "coin"; points: number; shared: boolean })
  /** On while `people` stand on it, and for `hold` seconds after. */
  | (At & { kind: "plate"; people: number; hold: number })
  /** `flip`: every step on it turns it over. Otherwise it stays on. */
  | (At & { kind: "switch"; flip: boolean })
  /** On and off by itself, in seconds. */
  | (At & { kind: "timer"; on: number; off: number })
  | (At & { kind: "gate"; needs: Needs })
  /** A straight line to `dx`,`dz` from here, or the four sides of a room when both are set. Another part in it makes a hole. */
  | (At & { kind: "wall"; dx: number; dz: number })
  /** Moves between its own tile and `dx`,`dz` from there. Whoever stands on it when it leaves goes along. */
  | (At & { kind: "platform"; dx: number; dz: number; speed: number; wait: number })
  /** Falls `after` seconds from when somebody steps on it, with whoever is on it then, and is there again `back` seconds later. */
  | (At & { kind: "drop"; after: number; back: number })
  /** An area to `dx`,`dz` from here. Of the stars, falling tiles and walls in it only `show` are there, others in every run. */
  | (At & { kind: "random"; dx: number; dz: number; show: number })
  | (At & { kind: "counter"; show: "score" | "time" | "best" });
export type CoursePartKind = CoursePart["kind"];
export type PartOf<K extends CoursePartKind> = Extract<CoursePart, { kind: K }>;

/** `race`: everyone for themselves. `coop`: all together. `teams`: two to four teams. */
export type CourseMode = "race" | "coop" | "teams";

export type Course = {
  name: string;
  hint: string;
  mode: CourseMode;
  /** `finish`: first through the finish. `score`: most points when the time is up. */
  win: "finish" | "score";
  /** Whether a whole team has to come through the finish, or one of them. */
  finishBy: "all" | "one";
  minPlayers: number;
  maxPlayers: number;
  seconds: number;
  /** Points that end a `score` run at once. 0 for none. */
  target: number;
  parts: CoursePart[];
};

export type CourseProblemCode =
  | "noName" | "noSpawn" | "fewTeams" | "noFinish" | "noScore" | "scoreTooHigh" | "noKey"
  | "tooManyPeople" | "badTile" | "badPlatform";
export type CourseProblem = { code: CourseProblemCode; part?: string };

export function emptyCourse(): Course {
  return {
    name: "", hint: "", mode: "race", win: "finish", finishBy: "all",
    minPlayers: 1, maxPlayers: 8, seconds: 180, target: 0, parts: [],
  };
}

const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
/** A whole number in range, or `d` when it is not a number at all. */
function int(v: unknown, min: number, max: number, d: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : d;
}
const text = (v: unknown, max: number): string =>
  typeof v === "string"
    ? [...v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim()].slice(0, max).join("")
    : "";
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{1,12}$/.test(v);
function needs(v: unknown, gate: boolean): Needs {
  const o = rec(v);
  const open = gate && o.open === true;
  const by = Array.isArray(o.by) ? [...new Set(o.by.slice(0, COURSE_LIMITS.parts).filter(isId))] : [];
  return { by, any: o.any === true, open, score: open ? 0 : int(o.score, 0, 9999, 0) };
}

function part(raw: unknown): CoursePart | null {
  const o = rec(raw);
  const { x, z, id } = o;
  if (!Number.isInteger(x) || !Number.isInteger(z) || !isId(id)) return null;
  if (Math.abs(x as number) > COURSE_LIMITS.coord || Math.abs(z as number) > COURSE_LIMITS.coord) return null;
  const at = { id, x: x as number, z: z as number };
  switch (o.kind) {
    case "spawn": return { ...at, kind: "spawn", team: int(o.team, 0, COURSE_LIMITS.teams, 0) };
    case "checkpoint": return { ...at, kind: "checkpoint", n: int(o.n, 1, COURSE_LIMITS.parts, 1) };
    case "finish": return { ...at, kind: "finish", needs: needs(o.needs, false) };
    case "coin": return { ...at, kind: "coin", points: int(o.points, 1, 100, 1), shared: o.shared === true };
    case "plate": return { ...at, kind: "plate", people: int(o.people, 1, 4, 1), hold: int(o.hold, 0, 60, 0) };
    case "switch": return { ...at, kind: "switch", flip: o.flip === true };
    case "timer": return { ...at, kind: "timer", on: int(o.on, 1, 60, 5), off: int(o.off, 1, 60, 5) };
    case "gate": return { ...at, kind: "gate", needs: needs(o.needs, true) };
    case "wall": {
      const max = COURSE_LIMITS.wallLength;
      return { ...at, kind: "wall", dx: int(o.dx, -max, max, 0), dz: int(o.dz, -max, max, 0) };
    }
    case "platform": {
      const max = COURSE_LIMITS.platformLength;
      const dx = int(o.dx, -max, max, 0);
      const dz = int(o.dz, -max, max, 0);
      // One straight line, of at least a tile in between.
      if ((dx === 0) === (dz === 0) || Math.abs(dx + dz) < 2) return null;
      return { ...at, kind: "platform", dx, dz, speed: int(o.speed, 1, 4, 2), wait: int(o.wait, 1, 10, 2) };
    }
    case "drop": return { ...at, kind: "drop", after: int(o.after, 1, 5, 1), back: int(o.back, 1, 60, 5) };
    case "random": {
      const max = COURSE_LIMITS.wallLength;
      return { ...at, kind: "random", dx: int(o.dx, -max, max, 0), dz: int(o.dz, -max, max, 0), show: int(o.show, 0, COURSE_LIMITS.parts, 1) };
    }
    case "counter": return { ...at, kind: "counter", show: o.show === "time" || o.show === "best" ? o.show : "score" };
    default: return null;
  }
}

const key = (x: number, z: number): string => `${x},${z}`;

/** The tiles a part takes from others: a platform has two. A wall and an area have none, because parts can stand in them. */
export function partTiles(p: CoursePart): { x: number; z: number }[] {
  const at = { x: p.x, z: p.z };
  return p.kind === "wall" || p.kind === "random" ? [] : p.kind === "platform" ? [at, { x: p.x + p.dx, z: p.z + p.dz }] : [at];
}

/** Every tile a wall stands on, also where another part makes a hole in it. */
export function wallTiles(p: PartOf<"wall">): { x: number; z: number }[] {
  const [w, d] = [Math.abs(p.dx), Math.abs(p.dz)];
  const [x0, z0] = [Math.min(p.x, p.x + p.dx), Math.min(p.z, p.z + p.dz)];
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i <= w; i++) {
    for (let j = 0; j <= d; j++) if (i === 0 || j === 0 || i === w || j === d) out.push({ x: x0 + i, z: z0 + j });
  }
  return out;
}

/** What a random area chooses from, for each area. A part in two of them belongs to the first. */
export function choices(c: Pick<Course, "parts">): Map<PartOf<"random">, CoursePart[]> {
  const out = new Map<PartOf<"random">, CoursePart[]>();
  const taken = new Set<string>();
  for (const area of c.parts) {
    if (area.kind !== "random") continue;
    const [x0, z0] = [Math.min(area.x, area.x + area.dx), Math.min(area.z, area.z + area.dz)];
    const [x1, z1] = [x0 + Math.abs(area.dx), z0 + Math.abs(area.dz)];
    const inside = c.parts.filter((p) => {
      if (taken.has(p.id) || (p.kind !== "coin" && p.kind !== "drop" && p.kind !== "wall")) return false;
      return (p.kind === "wall" ? wallTiles(p) : [p]).every((t) => t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1);
    });
    for (const p of inside) taken.add(p.id);
    out.set(area, inside);
  }
  return out;
}

/** The course of one run: of every random area only as many parts as it shows, and no areas any more. */
export function rollCourse(c: Course, random: () => number = Math.random): Course {
  const gone = new Set<string>();
  for (const [area, inside] of choices(c)) {
    gone.add(area.id);
    const left = [...inside];
    while (left.length > area.show) gone.add(left.splice(Math.floor(random() * left.length), 1)[0]!.id);
  }
  return gone.size ? { ...c, parts: c.parts.filter((p) => !gone.has(p.id)) } : c;
}

/** Points that are there in every run, whatever the areas choose. */
export function surePoints(c: Pick<Course, "parts">): number {
  const worth = (p: CoursePart): number => (p.kind === "coin" ? p.points : 0);
  let n = c.parts.reduce((sum, p) => sum + worth(p), 0);
  for (const [area, inside] of choices(c)) {
    const most = inside.map(worth).sort((a, b) => b - a);
    for (const w of most.slice(0, Math.max(0, inside.length - area.show))) n -= w;
  }
  return n;
}

/** How a falling tile is, so long after somebody stepped on it. */
export const dropAt = (p: PartOf<"drop">, ms: number): "shakes" | "gone" | "back" =>
  ms < p.after * 1000 ? "shakes" : ms < (p.after + p.back) * 1000 ? "gone" : "back";

export const isKey = (p: CoursePart): p is PartOf<"plate"> | PartOf<"switch"> | PartOf<"timer"> =>
  p.kind === "plate" || p.kind === "switch" || p.kind === "timer";

/** Whatever came in, as a course that keeps to the limits. Parts that make no sense are left out. */
export function normalizeCourse(raw: unknown, clean: (s: string) => string = (s) => s): Course {
  const o = rec(raw);
  const parts: CoursePart[] = [];
  const taken = new Set<string>();
  const ids = new Set<string>();
  for (const r of Array.isArray(o.parts) ? o.parts.slice(0, COURSE_LIMITS.parts * 2) : []) {
    const p = part(r);
    if (!p || ids.has(p.id) || parts.length >= COURSE_LIMITS.parts) continue;
    const tiles = partTiles(p).map((t) => key(t.x, t.z));
    if (tiles.some((k) => taken.has(k))) continue;
    for (const k of tiles) taken.add(k);
    ids.add(p.id);
    parts.push(p);
  }
  // Checkpoints count up from 1 without gaps, so one that was taken away leaves no hole.
  const order = [...new Set(parts.flatMap((p) => (p.kind === "checkpoint" ? [p.n] : [])))].sort((a, b) => a - b);
  for (const p of parts) if (p.kind === "checkpoint") p.n = order.indexOf(p.n) + 1;
  // What was connected to a part that is gone goes with it.
  const keys = new Set(parts.filter(isKey).map((p) => p.id));
  for (const p of parts) if (p.kind === "gate" || p.kind === "finish") p.needs.by = p.needs.by.filter((id) => keys.has(id));
  const minPlayers = int(o.minPlayers, 1, 8, 1);
  return {
    name: text(clean(text(o.name, COURSE_LIMITS.name)), COURSE_LIMITS.name),
    hint: text(clean(text(o.hint, COURSE_LIMITS.hint)), COURSE_LIMITS.hint),
    mode: o.mode === "coop" || o.mode === "teams" ? o.mode : "race",
    win: o.win === "score" ? "score" : "finish",
    finishBy: o.finishBy === "one" ? "one" : "all",
    minPlayers,
    maxPlayers: Math.max(minPlayers, int(o.maxPlayers, 1, COURSE_LIMITS.players, 8)),
    seconds: int(o.seconds, 30, 900, 180),
    target: int(o.target, 0, 9999, 0),
    parts,
  };
}

/** Teams that have a start of their own, in order. */
export function teamsOf(c: Course): number[] {
  return [...new Set(c.parts.flatMap((p) => (p.kind === "spawn" && p.team > 0 ? [p.team] : [])))].sort((a, b) => a - b);
}

/** Fewest people that can end up on one side of a run. */
function smallestSide(c: Course): number {
  if (c.mode === "race") return 1;
  return c.mode === "coop" ? c.minPlayers : Math.floor(c.minPlayers / Math.max(1, teamsOf(c).length));
}

/** Everything that keeps a course from being played. `usable`: free floor to stand on. `clear`: nothing built there. */
export function courseProblems(
  c: Course,
  usable: (x: number, z: number) => boolean,
  clear: (x: number, z: number) => boolean
): CourseProblem[] {
  const out: CourseProblem[] = [];
  const has = (kind: CoursePartKind): boolean => c.parts.some((p) => p.kind === kind);
  const points = surePoints(c);
  if (!c.name) out.push({ code: "noName" });
  if (!has("spawn")) out.push({ code: "noSpawn" });
  else if (c.mode === "teams" && (teamsOf(c).length < 2 || c.minPlayers < teamsOf(c).length)) out.push({ code: "fewTeams" });
  if (c.win === "finish" && !has("finish")) out.push({ code: "noFinish" });
  if (c.win === "score" && !points) out.push({ code: "noScore" });
  if (c.win === "score" && c.target > points && points) out.push({ code: "scoreTooHigh" });
  for (const p of c.parts) {
    if (p.kind === "gate" && !p.needs.by.length && !p.needs.score) out.push({ code: "noKey", part: p.id });
    if ((p.kind === "gate" || p.kind === "finish") && p.needs.score > points) out.push({ code: "scoreTooHigh", part: p.id });
    if (p.kind === "plate" && p.people > Math.max(1, smallestSide(c))) out.push({ code: "tooManyPeople", part: p.id });
    if (partTiles(p).some((t) => !usable(t.x, t.z))) out.push({ code: "badTile", part: p.id });
    else if (p.kind === "platform" && !platformTiles(p).every((t) => clear(t.x, t.z))) out.push({ code: "badPlatform", part: p.id });
  }
  return out;
}

export function platformTiles(p: PartOf<"platform">): { x: number; z: number }[] {
  const n = Math.abs(p.dx + p.dz);
  return Array.from({ length: n + 1 }, (_, i) => ({ x: p.x + Math.sign(p.dx) * i, z: p.z + Math.sign(p.dz) * i }));
}

/** Where a platform is `ms` into a run. `trip` counts its departures, `docked` is 0 (home), 1 (far end) or null. */
export function platformAt(p: PartOf<"platform">, ms: number): { trip: number; docked: 0 | 1 | null; t: number; sinceLeft: number } {
  const wait = p.wait * 1000;
  const travel = (Math.abs(p.dx + p.dz) / p.speed) * 1000;
  const trip = Math.floor(ms / (wait + travel));
  const into = ms - trip * (wait + travel);
  const back = trip % 2 === 1;
  if (into < wait) return { trip, docked: back ? 1 : 0, t: back ? 1 : 0, sinceLeft: -1 };
  const f = (into - wait) / travel;
  return { trip, docked: null, t: back ? 1 - f : f, sinceLeft: into - wait };
}

/** Whether it lets somebody through. `on`: the plates, switches and timers that are on. */
export function meets(n: Needs, on: ReadonlySet<string>, score: number): boolean {
  const met = n.any && n.by.length ? n.by.some((id) => on.has(id)) : n.by.every((id) => on.has(id));
  return n.open ? !(n.by.length && met) : met && score >= n.score;
}
