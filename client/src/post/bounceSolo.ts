/**
 * Big Bounce for one player in this page alone: the great cloth of the server (`kinds/bounce.ts`) with nobody else
 * on it. It answers the frame of the game as the server would. Nothing is sent anywhere.
 */
import manifest from "../../../addons/big-bounce/addon.json";
import type { PlaceMark, PlaceNews, PlaceState } from "../communityGames/types.js";
import { bounceKind } from "../../../server/src/communityGames/kinds/bounce.js";
import { endless } from "../../../server/src/communityGames/kinds/bounceEndless.js";
import { standard } from "../../../server/src/communityGames/kinds/bounceRules.js";
import type { Place } from "../../../server/src/communityGames/kinds/types.js";
import { seeded } from "../../../server/src/hall/random.js";
import { postSeed, type Dare } from "../../../server/src/hall/postLink.js";

export type Way = "standard" | "infinite";
const WAYS: readonly Way[] = ["standard", "infinite"];
const LAWS = { standard, infinite: endless };
/** So much higher than the first jump, there is something to lose. As for the button of the game that changes the way to play. */
const LOW = 6;
const ME = "p1";
const THEM = "p2";
/** Somebody made up who jumps beside them. */
export type Company = {
  address: string;
  name: string;
  thrown(jump: { n: number; at: number; v: number; from: number; x: number }): void;
  rests(): void;
  step(now: number, move: (fn: string, args: unknown) => unknown): void;
};
/** Whom the points to beat are from. Only for the picture of them. */
export const RIVAL = "rival";

export class BounceSolo {
  way: Way;
  readonly best: Record<Way, number> = { standard: 0, infinite: 0 };
  /** They are at the beginning of a run, so something else may be in view as well. */
  low = true;
  /** What they have on their head. The page knows the picture of it. */
  hat: string | undefined;
  private place!: Place;
  /** They want to begin, and nobody looks. */
  private asked: (() => void) | null = null;
  private seen = true;
  private opened = 0;
  private stepping = false;

  /** `seed`: where the lights hang. */
  constructor(
    private readonly me: string,
    readonly seed: string,
    private readonly dare: Dare | null,
    private readonly now: () => number,
    private readonly rival: string,
    private readonly tell: { state(s: PlaceState): void; news(n: PlaceNews): void },
    private readonly company: Company | null = null
  ) {
    this.way = dare?.infinite ? "infinite" : "standard";
    this.open(this.way);
  }

  private open(way: Way): void {
    this.way = way;
    this.low = true;
    this.place = bounceKind.open(manifest.rules, { now: this.now(), random: seeded(postSeed("big-bounce", this.seed)).next, mode: way });
    this.opened = this.now();
    this.place.enter(ME, this.opened);
    if (this.company) this.place.enter(THEM, this.opened);
    this.place.news();
  }
  /** Whoever keeps them company goes on, for every picture. */
  step(): void {
    if (!this.company || !this.seen || this.stepping) return;
    this.stepping = true;
    this.company.step(this.now() - this.opened, (fn, args) => this.place.move(THEM, fn, args, this.now()));
    this.stepping = false;
    this.tick();
  }

  private people(): PlaceState["people"] {
    const me: PlaceState["people"][number] = { ref: ME, address: this.me, name: "", here: true, points: this.best[this.way], ...(this.hat ? { hat: this.hat } : {}) };
    return this.company ? [me, { ref: THEM, address: this.company.address, name: this.company.name, here: true, points: 0 }] : [me];
  }
  private marks(way: Way): PlaceMark[] {
    return this.dare && way === (this.dare.infinite ? "infinite" : "standard") ? [{ address: RIVAL, name: this.rival, points: this.dare.points, ever: false }] : [];
  }
  state(): PlaceState {
    const best = this.best[this.way];
    return {
      gameId: "post", addonId: manifest.id, version: manifest.version, me: ME, people: this.people(), game: this.place.view(this.now()), marks: this.marks(this.way), earlier: [], best: { ever: best, today: best }, visitors: 1,
      modes: WAYS.map((id) => ({ id, mine: id === this.way, people: id === this.way ? [{ address: this.me, name: "" }] : [], best: this.marks(id)[0] ?? null })),
    };
  }
  /** They got higher than whoever sent them this. */
  get beaten(): boolean {
    return !!this.dare && this.best[this.dare.infinite ? "infinite" : "standard"] > this.dare.points;
  }

  /** What the game asks for. Resolves to why not, or null. */
  async call(fn: string, args: unknown): Promise<string | null> {
    if (fn === "place.mode") {
      const way = WAYS.find((w) => w === (args as { mode?: unknown } | null)?.mode);
      if (!way) return "not-allowed";
      if (way === this.way) return null;
      this.open(way);
      this.tell.state(this.state());
      return null;
    }
    if (!this.seen && fn === "bounce.rest" && (args as { on?: unknown } | null)?.on === 0) await new Promise<void>((go) => (this.asked = go));
    const refused = this.place.move(ME, fn, args, this.now());
    // They begin together.
    if (this.company && fn === "bounce.rest" && !refused) this.place.move(THEM, fn, args, this.now());
    this.tick();
    return refused;
  }

  /** Nobody jumps where nobody looks. Once they look again, they begin anew. */
  look(seen: boolean): void {
    if (seen === this.seen) return;
    this.seen = seen;
    if (!seen) {
      this.place.away(ME, this.now());
      if (this.company) this.place.away(THEM, this.now());
      this.tick();
    } else {
      this.asked?.();
      this.asked = null;
    }
  }

  tick(): void {
    this.place.tick(this.now());
    for (const run of this.place.runs()) if (run.ref === ME) this.best[this.way] = Math.max(this.best[this.way], run.points);
    this.place.hops();
    const game = this.place.news();
    if (!game) return;
    const law = LAWS[this.way];
    for (const w of game.what as Array<{ k: string; ref: string; v?: number }>) {
      if (w.ref === THEM) {
        if (w.k === "up") this.company?.thrown(w as never);
        else if (w.k === "rest") this.company?.rests();
      } else if (w.k === "rest") this.low = true;
      else if (w.k === "up") this.low = law.top(w.v!) <= law.top(law.first) + LOW;
    }
    this.tell.news({ gameId: "post", game, people: this.people() });
  }
}
