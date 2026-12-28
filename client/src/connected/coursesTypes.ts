/** Experiences as the server describes them. Mirrors `server/src/connected/coursesRules.ts` and `courses.ts`. */

export const COURSE_LIMITS = {
  parts: 80, coord: 4096, teams: 4, players: 12, platformLength: 12, wallLength: 40, name: 40, hint: 160,
} as const;

/** `by`: ids of the plates, switches and timers that open it. `open`: a gate that is open until they shut it. */
export type Needs = { by: string[]; any: boolean; open: boolean; score: number };
type At = { id: string; x: number; z: number };
export type CoursePart =
  | (At & { kind: "spawn"; team: number })
  | (At & { kind: "checkpoint"; n: number })
  | (At & { kind: "finish"; needs: Needs })
  | (At & { kind: "coin"; points: number; shared: boolean })
  | (At & { kind: "plate"; people: number; hold: number })
  | (At & { kind: "switch"; flip: boolean })
  | (At & { kind: "timer"; on: number; off: number })
  | (At & { kind: "gate"; needs: Needs })
  /** A line to `dx`,`dz` from here, or the four sides of a room when both are set. Another part in it makes a hole. */
  | (At & { kind: "wall"; dx: number; dz: number })
  | (At & { kind: "platform"; dx: number; dz: number; speed: number; wait: number })
  | (At & { kind: "counter"; show: "score" | "time" | "best" });
export type CoursePartKind = CoursePart["kind"];
export type PartOf<K extends CoursePartKind> = Extract<CoursePart, { kind: K }>;
export type Course = {
  name: string;
  hint: string;
  mode: "race" | "coop" | "teams";
  win: "finish" | "score";
  finishBy: "all" | "one";
  minPlayers: number;
  maxPlayers: number;
  seconds: number;
  target: number;
  parts: CoursePart[];
};
export type CourseProblem = {
  code:
    | "noName" | "noSpawn" | "fewTeams" | "noFinish" | "noScore" | "scoreTooHigh" | "noKey"
    | "tooManyPeople" | "badTile" | "badPlatform";
  part?: string;
};
export type CourseNote =
  | "saveFirst" | "notReady" | "busy" | "full" | "cannotStart" | "waiting" | "runsFull" | "alone"
  | "published" | "unpublished" | "gate" | "order" | "finishNeeds" | "back" | "idle" | "gone" | "slowDown";
export type CourseBest = { name: string; ms: number; score: number; me: boolean };
export type CourseLobby = { names: string[]; need: number; max: number; startsInMs: number; joined: boolean };
export type CourseRunPlayer = { name: string; team: number; score: number; step: number; done: boolean; me: boolean };
export type CourseResult = { names: string[]; team: number; place: number; ms: number | null; score: number; me: boolean };
export type CourseRunState = {
  id: number;
  test: boolean;
  phase: "ready" | "go" | "over";
  elapsedMs: number;
  leftMs: number;
  on: string[];
  score: number;
  step: number;
  taken: string[];
  plates: Record<string, number>;
  done: boolean;
  riding: boolean;
  team: number;
  players: CourseRunPlayer[];
  results?: CourseResult[];
};
export type CourseListing = { roomId: string; room: string; name: string; people: number };

export type CoursesMessage = { type: "courses" } & (
  | {
      kind: "room"; roomId: string; canEdit: boolean; mine: boolean; course: Course | null; version: number;
      by: string; best: CourseBest[]; plays: number;
    }
  | { kind: "lobby"; roomId: string; lobby: CourseLobby | null; runs: number }
  /** `doorOnly`: a private home whose code lets nobody in. */
  | { kind: "draft"; roomId: string; course: Course; rev: number; problems: CourseProblem[]; live: boolean; changed: boolean; doorOnly: boolean }
  | { kind: "run"; roomId: string; run: CourseRunState | null; course?: Course }
  /** Rooms open to everybody that have an experience to play. */
  | { kind: "list"; rooms: CourseListing[] }
  | { kind: "note"; note: CourseNote; n?: number }
);

/** As they are offered: the way through, what is locked and what unlocks it, and the rest. */
export const PART_GROUPS = [
  ["way", ["spawn", "checkpoint", "finish", "wall"]],
  ["doors", ["gate", "switch", "plate", "timer"]],
  ["extras", ["coin", "platform", "counter"]],
] as const satisfies ReadonlyArray<readonly [string, readonly CoursePartKind[]]>;
export const PART_KINDS: readonly CoursePartKind[] = PART_GROUPS.flatMap(([, kinds]) => [...kinds]);
export const KEY_COLORS = ["#ff6b6b", "#4dabf7", "#ffd43b", "#69db7c", "#da77f2", "#ffa94d", "#3bc9db", "#f783ac"] as const;
export const TEAM_COLORS = ["#e8f1ff", "#ff7b6b", "#5bb4ff", "#7ddf7a", "#c98bff"] as const;

export type Tile = { x: number; z: number };
export type KeyPart = PartOf<"plate"> | PartOf<"switch"> | PartOf<"timer">;
export type LockPart = PartOf<"gate"> | PartOf<"finish">;
/** Plates, switches and timers open gates and finishes. */
export const isKey = (p: CoursePart): p is KeyPart => p.kind === "plate" || p.kind === "switch" || p.kind === "timer";
export const isLock = (p: CoursePart): p is LockPart => p.kind === "gate" || p.kind === "finish";

/** The letter and colour that a plate, switch or timer goes by: A, B, C and so on, in the order they were placed. */
export function keyMark(c: Course, id: string): { letter: string; color: string } {
  const i = Math.max(0, c.parts.filter(isKey).findIndex((p) => p.id === id));
  const turn = Math.floor(i / 26);
  return { letter: String.fromCharCode(65 + (i % 26)) + (turn || ""), color: KEY_COLORS[i % KEY_COLORS.length]! };
}

/** The tiles a part takes from others. A wall takes none, because parts can stand in it. */
export function partTiles(p: CoursePart): Tile[] {
  const at = { x: p.x, z: p.z };
  return p.kind === "wall" ? [] : p.kind === "platform" ? [at, { x: p.x + p.dx, z: p.z + p.dz }] : [at];
}

/** Every tile a wall stands on, also where another part makes a hole in it. */
export function wallTiles(p: Pick<PartOf<"wall">, "x" | "z" | "dx" | "dz">): Tile[] {
  const [w, d] = [Math.abs(p.dx), Math.abs(p.dz)];
  const [x0, z0] = [Math.min(p.x, p.x + p.dx), Math.min(p.z, p.z + p.dz)];
  const out: Tile[] = [];
  for (let i = 0; i <= w; i++) {
    for (let j = 0; j <= d; j++) if (i === 0 || j === 0 || i === w || j === d) out.push({ x: x0 + i, z: z0 + j });
  }
  return out;
}

export const tileKey = (t: Tile): string => `${t.x},${t.z}`;
/** Where walls really stand: not where another part makes a hole. */
export function wallKeys(c: Course): Set<string> {
  const walls = new Set(c.parts.flatMap((p) => (p.kind === "wall" ? wallTiles(p).map(tileKey) : [])));
  for (const p of c.parts) for (const t of partTiles(p)) walls.delete(tileKey(t));
  return walls;
}

export function platformAt(p: PartOf<"platform">, ms: number): { docked: 0 | 1 | null; t: number } {
  const wait = p.wait * 1000;
  const travel = (Math.abs(p.dx + p.dz) / p.speed) * 1000;
  const trip = Math.floor(ms / (wait + travel));
  const into = ms - trip * (wait + travel);
  const back = trip % 2 === 1;
  if (into < wait) return { docked: back ? 1 : 0, t: back ? 1 : 0 };
  const f = (into - wait) / travel;
  return { docked: null, t: back ? 1 - f : f };
}

export function meets(n: Needs, on: ReadonlySet<string>, score: number): boolean {
  const met = n.any && n.by.length ? n.by.some((id) => on.has(id)) : n.by.every((id) => on.has(id));
  return n.open ? !(n.by.length && met) : met && score >= n.score;
}

export const points = (c: Course): number => c.parts.reduce((n, p) => n + (p.kind === "coin" ? p.points : 0), 0);
export const lastStep = (c: Course): number => c.parts.reduce((n, p) => (p.kind === "checkpoint" ? Math.max(n, p.n) : n), 0);

/** 1:05, or 1:05.3 with tenths. */
export function clock(ms: number, tenths = false): string {
  const t = Math.max(0, tenths ? Math.floor(ms / 100) : Math.ceil(ms / 1000) * 10);
  const s = Math.floor(t / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}${tenths ? `.${t % 10}` : ""}`;
}
