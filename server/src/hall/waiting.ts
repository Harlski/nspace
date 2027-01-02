/**
 * Where people wait for a game that has a world of its own: on its floor, which they see anyway, with everybody who
 * waits with them. They walk about there until whoever invited starts it. Nothing of the game goes on, and nothing
 * of this is kept.
 */
import type { HallGameInfo } from "./catalog.js";
import type { GameMaker } from "./game.js";
import type { HallRun } from "./wire.js";
import { World } from "./world.js";

/** It is all said again so often, for whoever has missed something. */
const SYNC_EVERY_MS = 3_000;

export class WaitingPlace {
  /** What each of them was told last, and when. */
  private readonly told = new Map<string, { version: number; at: number }>();

  private constructor(readonly id: number, private readonly info: HallGameInfo, private readonly game: World) {}

  /** `key`: something nobody can guess. The floor is not the one of the game that they start. */
  static of(id: number, info: HallGameInfo, maker: GameMaker, key: string, now: number): WaitingPlace | null {
    const nobody = { paint: () => {}, put: () => {}, tile: () => null, seat: (near: { x: number; z: number }) => near };
    const game = maker.create({ host: nobody, seed: key, together: true, daily: false, best: null, players: [] });
    if (!(game instanceof World)) return null;
    game.waits(now);
    return new WaitingPlace(id, info, game);
  }

  has(address: string): boolean {
    return this.told.has(address);
  }
  get people(): Iterable<string> {
    return this.told.keys();
  }

  act(address: string, msg: Record<string, unknown>, now: number): void {
    if (this.has(address)) this.game.act(address, msg, now);
  }

  /** `who`: everybody who waits here now. Whoever went is not told: they see something else already. */
  tick(who: readonly string[], now: number, name: (address: string) => string, tell: (address: string, run: HallRun) => void): void {
    for (const a of [...this.told.keys()]) if (!who.includes(a)) this.told.delete(a);
    this.game.settle(who, now);
    this.game.tick(now);
    const { version } = this.game;
    for (const a of who) {
      const last = this.told.get(a);
      if (last && last.version === version && now - last.at < SYNC_EVERY_MS) continue;
      this.told.set(a, { version, at: now });
      tell(a, {
        id: this.id, game: this.info.id, mode: "together", phase: "wait", leftMs: 0,
        players: who.map((address) => ({ address, name: name(address), me: address === a, out: false, points: 0, gained: 0 })),
        view: this.game.view(a, now),
      });
    }
  }

  /** Their screen has forgotten what it was told. */
  forget(address: string): void {
    if (this.has(address)) this.told.set(address, { version: -1, at: -Infinity });
  }
}
