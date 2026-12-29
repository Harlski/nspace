/** Made-up players for the games lab, so that there is somebody to see in the world of a game. */
import { endless, flight, flown, forgives } from "../../../server/src/communityGames/kinds/bounceEndless.js";
import { angleAt, lean, spinOf, standard, type Law } from "../../../server/src/communityGames/kinds/bounceRules.js";
import type { CommunityGames, GamesMsg } from "../../../server/src/communityGames/engine.js";

type Jump = { n: number; v: number; from: number; at: number; x: number };
type Cell = { x: number; y: number };
type Cave = {
  now: number; size: number; map: string; fire: Cell; crystals: Cell[]; nextAt: number;
  people: Array<Cell & { ref: string; dir: number; carry: number; out: number; near: number }>;
  hunters: Cell[];
};
/** `mode`: the way to play that they choose. `skill`: how far off they are when they let go, in milliseconds. */
type Bot = { me: string; id: string; mode: string | undefined; seq: number; opened: number; skill: number; law: Law; jump: Jump | null; plan: number[]; sent: number; dx: number; cave: Cave | null; dir: number; calledAt: number };

const DX = [0, 0, 1, 0, -1];
const DY = [0, -1, 0, 1, 0];
const chance = (): number => Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(6.283 * Math.random());
const between = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));
/** They land no further than that from the middle of the cloth. */
const SIDE = 15;
/** Until somebody sees that time is slow, and until they see that they let go too early. */
const SEES_MS = 200;
const SEES_AGAIN_MS = 260;

/** When they tuck in and let go in a jump of `standard`: as many turns as fit in. */
function plan({ v, from }: Jump, skill: number): number[] {
  const air = standard.airMs(v);
  const spin = spinOf(v);
  const turns = Math.max(1, Math.floor((((air - 170) / 1000) * spin * 0.85) / 360));
  const on = 80;
  return [on, Math.round(between(on + ((turns * 360 - angleAt(v, from, [], on)) / spin) * 1000 + chance() * skill, on, air))];
}

/** The same in `infinite`: they turn until time is slow, let go when they are upright, and once more when that was too early. */
function endlessPlan({ v, from }: Jump, skill: number): number[] {
  const { air, fly, slow, turn } = flight(v);
  const held = [Math.max(20, 130 + chance() * skill)];
  // Now and then they do not look.
  if (Math.random() < skill / 1500) held.push(fly + Math.random() * slow);
  else {
    let at = fly + SEES_MS;
    for (let i = 0; i < 3 && at < air; i++) {
      const off = lean(flown(v, from, held, at).angle);
      // Too far is once more around: later on only when they would fall.
      const further = off <= 0 ? -off : i === 0 || off > forgives(v) ? 360 - off : 0;
      let until = at + (further / turn) * 1000;
      if (i > 0) {
        if (further < 9 || until > air) break;
        held.push(at);
      } else if (until > air) until = Math.abs(off) < Math.abs(lean(off + (turn * (air - at)) / 1000)) ? at : air;
      held.push(between(until + chance() * skill, held.at(-1)!, air));
      at = held.at(-1)! + SEES_AGAIN_MS;
    }
  }
  return held.map(Math.round);
}

export class LabBots {
  private readonly all = new Map<string, Bot>();
  constructor(private readonly games: () => CommunityGames, private readonly now: () => number) {
    setInterval(() => this.jump(), 16);
    setInterval(() => this.walk(), 160);
  }

  stop(): void {
    for (const a of this.all.keys()) this.games().depart(a, "nowhere");
    this.all.clear();
  }

  start(address: string, addonId: string, mode?: string): void {
    this.games().arrive(address, "lab");
    this.all.set(address, { me: "", id: "", mode, law: standard, seq: 0, opened: 0, skill: [90, 45, 25][this.all.size % 3]!, jump: null, plan: [], sent: 0, dx: 0, cave: null, dir: 0, calledAt: 0 });
    this.games().call(address, "lab", { seq: 0, fn: "place.enter", args: { addonId } });
  }

  private call(a: string, b: Bot, fn: string, args: unknown): void {
    this.games().call(a, this.games().worldOf(a) ?? "lab", { seq: ++b.seq, gameId: b.id, fn, args });
  }

  hear(a: string, msg: GamesMsg): void {
    const b = this.all.get(a);
    if (!b) return;
    if (msg.type === "addonPlace") {
      const game = msg.game as { now: number; mode?: string };
      Object.assign(b, { me: msg.me, id: msg.gameId, opened: this.now() - game.now, cave: "map" in game ? structuredClone(game) : null, law: game.mode === "infinite" ? endless : standard, jump: null });
      if (msg.choose && b.mode) setTimeout(() => this.call(a, b, "place.mode", { mode: b.mode }), 200 + Math.random() * 600);
      else if (!b.cave) this.begin(a, b);
    } else if (msg.type === "addonNews" && msg.game) {
      if (b.cave) return void Object.assign(b.cave, structuredClone(msg.game));
      for (const w of (msg.game as { what: Array<Record<string, number | string>> }).what) {
        if (w.ref !== b.me) continue;
        if (w.k === "up") this.thrown(b, w as unknown as Jump);
        else if (w.k === "rest") this.begin(a, b);
      }
    }
  }

  // ---- Big Bounce --------------------------------------------------------------------------------

  private begin(a: string, b: Bot): void {
    b.jump = null;
    setTimeout(() => this.call(a, b, "bounce.rest", { on: 0 }), 1000 + Math.random() * 1500);
  }

  private thrown(b: Bot, { n, v, from, at, x }: Jump): void {
    b.jump = { n, v, from, at, x };
    b.plan = (b.law === endless ? endlessPlan : plan)(b.jump, b.skill);
    b.sent = 0;
    const seconds = b.law.airMs(v) / 1000;
    b.dx = (between(x + chance() * 1.2 * seconds, -SIDE, SIDE) - x) / seconds;
  }

  private jump(): void {
    for (const [a, b] of this.all) {
      const j = b.jump;
      if (!j) continue;
      const ms = this.now() - b.opened - j.at;
      const air = b.law.airMs(j.v);
      const at = (t: number): number => j.x + (b.dx * t) / 1000;
      while (b.sent < b.plan.length && ms >= b.plan[b.sent]!) {
        this.call(a, b, "bounce.air", { n: j.n, ms: b.plan[b.sent], on: b.sent % 2 ? 0 : 1, x: at(b.plan[b.sent]!), dx: b.dx });
        b.sent++;
      }
      if (ms < air) continue;
      b.jump = null;
      this.call(a, b, "bounce.land", { n: j.n, held: b.plan, x: at(air), lights: [], wave: 0 });
    }
  }

  // ---- Hush: to the next crystal, and home with two of them ----------------------------------------

  private walk(): void {
    for (const [a, b] of this.all) {
      const c = b.cave;
      const p = c?.people.find((x) => x.ref === b.me);
      if (!c || !p || p.out || c.nextAt) continue;
      const t = Math.round(this.now() - b.opened) - 30;
      const n = c.size;
      const from = (p.y + DY[p.dir]!) * n + p.x + DX[p.dir]!;
      const near = (cell: number): boolean => c.hunters.some((h) => Math.abs(h.x - (cell % n)) + Math.abs(h.y - Math.floor(cell / n)) < 3);
      const first = new Map([[from, 0]]);
      const goals = new Set((p.carry >= 2 ? [c.fire] : c.crystals).map((k) => k.y * n + k.x));
      let goal = -1;
      for (const [cell] of first) {
        if (goals.has(cell) || (goals.size === 0 && c.map[cell] === "?")) {
          goal = cell;
          break;
        }
        for (const k of [1, 2, 3, 4]) {
          const next = cell + DX[k]! + DY[k]! * n;
          if (c.map[next] !== "#" && c.map[next] !== undefined && !first.has(next) && !near(next)) first.set(next, first.get(cell) || k);
        }
      }
      if (goal < 0 || goals.size === 0) {
        if (t - b.calledAt > 2500) this.call(a, b, "dark.call", { t: (b.calledAt = t) });
      }
      const dir = goal < 0 ? 0 : first.get(goal)!;
      if (dir !== b.dir || (dir && !p.dir)) this.call(a, b, "dark.walk", { dir: (b.dir = dir), t });
    }
  }
}
