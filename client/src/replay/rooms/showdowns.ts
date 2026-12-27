import type { Game } from "../../game/Game.js";
import { mountShowdown } from "../../rps/mount.js";
import type { RpsShowdown } from "../../rps/showdown.js";
import type { RpsChoice } from "../../rps/voxelModels.js";
import { FINISH_MS, type GameFinish } from "../../communityGames/finish.js";
import { mountFinish } from "../../communityGames/mountFinish.js";
import { FINISHES, type FinishShow, type GameShow } from "../../communityGames/types.js";
import type { Line, RoomPart } from "./part.js";

/** The end of a round is worth drawing for this long. */
const REVEAL_MS = 6000;

type Showing = { view: RpsShowdown; off: () => void; revealed: boolean };

type Ending = { show: FinishShow; view: GameFinish; off: () => void };

/** Rock paper scissors, and who won any other game, over the heads of those who play. */
export class ShowdownsPart implements RoomPart {
  private readonly told = new Map<string, { show: GameShow; at: number }>();
  private readonly views = new Map<string, Showing>();
  private readonly endings = new Map<string, Ending>();
  private changed = false;
  private now = 0;

  constructor(private readonly game: Game) {}

  clear(): void {
    this.told.clear();
    for (const id of [...this.views.keys(), ...this.endings.keys()]) this.drop(id);
  }

  take(m: Line, at: number): void {
    if (m.type !== "addonShow") return;
    const show = m as unknown as GameShow;
    // A new round, or the same one with one more who chose.
    if (show.show) this.told.set(show.gameId, { show, at });
    else this.told.delete(show.gameId);
    this.changed = true;
  }

  draw(t: number): void {
    this.now = t;
    if (!this.changed) return;
    this.changed = false;
    for (const id of [...this.views.keys(), ...this.endings.keys()]) if (!this.told.has(id)) this.drop(id);
    for (const [id, { show, at }] of this.told) {
      const { show: round } = show;
      if (!round) continue;
      if (round.stage === "finish") {
        this.end(id, show.players, round, at - round.msAgo);
        continue;
      }
      if (this.endings.has(id)) this.drop(id);
      let s = this.views.get(id);
      if (!s) {
        if (round.stage !== "choose" && t - at > REVEAL_MS) continue;
        s = { ...mountShowdown(this.game, show.players, () => this.now), revealed: false };
        this.views.set(id, s);
      }
      if (round.stage === "choose") {
        if (s.revealed) s.view.nextRound();
        s.revealed = false;
        round.locked.forEach((yes, i) => yes && s.view.lock(i as 0 | 1, at));
      } else if (!s.revealed) {
        s.revealed = true;
        const [a, b] = round.choices as [RpsChoice | null, RpsChoice | null];
        s.view.reveal(a, b, at - round.msAgo);
      }
    }
  }

  /** Nothing says that an ending is over: it takes as long as it takes. */
  private end(id: string, players: [string, string], show: FinishShow, start: number): void {
    if (this.endings.get(id)?.show === show) return;
    this.drop(id);
    if (this.now - start >= FINISH_MS || !FINISHES.includes(show.finish)) return;
    this.endings.set(id, { show, ...mountFinish(this.game, players, show, start, () => this.now) });
  }

  private drop(id: string): void {
    for (const shown of [this.views, this.endings]) {
      const s = shown.get(id);
      s?.off();
      s?.view.dispose();
      shown.delete(id);
    }
  }
}
