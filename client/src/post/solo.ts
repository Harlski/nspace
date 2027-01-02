/**
 * A game of the hall that runs in this page alone, for a post on X (docs/games-in-posts.md). It has the same rules
 * as on the server, because it is the same code, and tells the window of the game the same as the server would.
 * Nothing is sent anywhere.
 */
import { t } from "@nspace/i18n";
import type { GameHost, GameMaker, HallGame } from "../../../server/src/hall/game.js";
import type { HallRules } from "../../../server/src/hall/shared/rules.js";
import type { HallGameId, HallResultRow, HallRun } from "../connected/hallTypes.js";

/** So long a run is there before it begins, as on the server. */
const READY_MS = 700;
/** They are nowhere in a room, so there is nothing to do in one. */
const NOWHERE: GameHost = { paint: () => {}, put: () => {}, tile: () => null, seat: (near) => near };

/** Somebody who is none, to race against. `moves`: what they do now, or null. `view`: the game as they see it. */
export type Rival = { readonly address: string; readonly name: string; moves(view: HallRun["view"], t: number): object | null; begins(): void };

export class Solo {
  private game: HallGame | null = null;
  private phase: HallRun["phase"] = "over";
  private id = 0;
  private told = -1;
  private beginsAt = Infinity;
  /** The most points in this visit. */
  best = 0;
  private record = false;
  private beat = 0;
  private began = 0;

  /** `dare`: points of somebody else on the same layout, or 0. */
  constructor(private readonly id_: HallGameId, private readonly maker: Pick<GameMaker, "create">, private readonly me: string, readonly dare = 0, private readonly rival?: Rival, private readonly rules: HallRules = {}) {}

  /** Another run. It waits for `go`, unless it is told when to begin. */
  start(seed: string, now: number, waits: boolean): void {
    this.beat = this.dare || this.best;
    this.game = this.maker.create({ host: NOWHERE, seed, together: !!this.rival, rules: this.rules, daily: false, best: this.best || null, players: [this.me, ...(this.rival ? [this.rival.address] : [])] });
    this.rival?.begins();
    this.phase = "ready";
    this.id++;
    this.told = -1;
    this.record = false;
    this.beginsAt = waits ? Infinity : now + READY_MS;
  }
  get waits(): boolean {
    return this.phase === "ready" && this.beginsAt === Infinity;
  }
  get goes(): boolean {
    return this.phase === "go";
  }
  go(now: number): void {
    if (this.phase !== "ready") return;
    this.phase = "go";
    this.told = -1;
    this.game!.go(now);
    this.began = now;
  }
  act(msg: object, now: number): void {
    if (this.phase === "go") this.game!.act?.(this.me, msg as Record<string, unknown>, now);
  }

  /** What is new, or null. */
  tick(now: number): HallRun | null {
    const { game } = this;
    if (!game) return null;
    if (now >= this.beginsAt) {
      this.beginsAt = Infinity;
      this.go(now);
    }
    if (this.phase === "go") {
      const { rival } = this;
      const move = rival?.moves(game.view(rival.address, now) as HallRun["view"], now - this.began);
      if (move) game.act?.(rival!.address, move as Record<string, unknown>, now);
      game.tick(now);
    }
    if (this.phase === "go" && game.over) {
      this.phase = "over";
      const points = game.over.results.find((r) => r.address === this.me)?.points ?? 0;
      this.record = this.best > 0 && points > this.best;
      this.best = Math.max(this.best, points);
    } else if (game.version === this.told) return null;
    this.told = game.version;
    return this.state(now);
  }

  private state(now: number): HallRun {
    const { over } = this.game!;
    const who = (address: string): { name: string; me: boolean } => (address === this.me ? { name: this.rival ? t("hall.you") : "", me: true } : { name: this.rival!.name, me: false });
    const run = {
      id: this.id, game: this.id_, mode: this.rival ? "together" : "alone", phase: this.phase, leftMs: this.phase === "ready" ? READY_MS : 0,
      players: this.game!.standing().map((p) => ({ ...p, ...who(p.address) })),
      view: this.game!.view(this.me, now),
      beat: { own: this.beat || null, top: null },
      ...(over ? { results: { dropped: false, trail: over.trail, record: this.record, standing: null, rows: over.results.map((r): HallResultRow => ({ ...r, ...who(r.address) })) } } : {}),
    };
    // As if it had come from the server: what the game does next must not change what has been shown already.
    return JSON.parse(JSON.stringify(run)) as HallRun;
  }
}

/** Letters and digits that `readDare` takes. */
export function newSeed(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(7)), (n) => (n % 36).toString(36)).join("");
}
