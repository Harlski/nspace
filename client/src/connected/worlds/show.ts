/**
 * What goes on behind the title of a game: one run of it, played before (`server/scripts/hall-shows.ts`), in the
 * world of the game itself and with the face of whoever looks at it. When it is over it begins again.
 */
import type { HallGameId, HallRun } from "../hallTypes.js";
import { withNews, type News } from "./shared/news.js";
import type { Idle } from "./shell.js";
import type { Insets } from "./stage.js";

/** The first line is a run, then what is new, and null when it is over. */
type Line = [at: number, is: Omit<HallRun, "id"> | News | null];
/** Whoever looks at it, in a recording. */
const ME = "@me";
/** Dark for a moment before it begins again. The same as in `world.css`. */
const TURN_MS = 380;

const LOADS: Partial<Record<HallGameId, () => Promise<{ default: unknown }>>> = {
  crossfire: () => import("./shows/crossfire.json"),
  "long-run": () => import("./shows/long-run.json"),
  vault: () => import("./shows/vault.json"),
  slide: () => import("./shows/slide.json"),
  "hidden-path": () => import("./shows/hidden-path.json"),
  "paint-rush": () => import("./shows/paint-rush.json"),
  "blend-in": () => import("./shows/blend-in.json"),
  skid: () => import("./shows/skid.json"),
  overboard: () => import("./shows/overboard.json"),
};

/** Runs of a show have numbers of their own, so none is taken for one of the server. */
let numbers = -1;

export class Show implements Idle {
  private from: number | null = null;
  private i = 0;
  private is: unknown = null;
  private id = 0;

  constructor(private readonly lines: readonly Line[], readonly insets: () => Insets) {}

  /** So that it is there when somebody gets to the title. */
  static async fetch(game: HallGameId): Promise<void> {
    await LOADS[game]?.().catch(() => {});
  }

  static async load(game: HallGameId, me: string, insets: () => Insets): Promise<Show | null> {
    const said = await LOADS[game]?.();
    if (!said) return null;
    return new Show(JSON.parse(JSON.stringify(said.default).replaceAll(JSON.stringify(ME), JSON.stringify(me || ME))) as Line[], insets);
  }

  feed(now: number, take: (run: HallRun, now: number) => void): { turning: boolean } {
    const end = this.lines.at(-1)![0];
    if (this.from === null || now - this.from >= end + TURN_MS) {
      this.from = now;
      this.i = 0;
      this.id = numbers--;
    }
    const t = now - this.from;
    for (let line = this.lines[this.i]; line && line[0] <= t; line = this.lines[++this.i]) {
      if (line[1] === null) continue;
      this.is = this.i ? withNews(this.is, line[1] as News) : line[1];
      take({ ...(this.is as Omit<HallRun, "id">), id: this.id, watching: true }, this.from + line[0]);
    }
    return { turning: t >= end };
  }
}
