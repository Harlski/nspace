/**
 * Through the banner of a game that is played in a room of Space. The hexagon opens and closes just as for
 * a game in a world of its own (`gameWorld.ts`), but behind it is another room, so it covers the window only
 * while the rooms change. On the way in it holds the way there (`passage.ts`), on the way out a still of what was there.
 */
import "./gameWorld.css";
import { FLY_MS, GONE_MS, GROW_MS, HexWindow, POP_MS, type Point } from "./hexWindow.js";
import type { WayIn } from "./gameWorld.js";
import { el } from "./panel.js";
import { Passage, type Spot } from "./passage.js";

/** Two frames more, so that the last bit of it is on the screen. */
const FRAMES_MS = 34;
/** The same as in `gameWorld.css`. */
const FADE_MS = 260;
/** The world of a game can take a moment more than its room. Then they do without it. */
const WORLD_MS = 2500;
const HANDS_OVER_MS = 90;
/** No room comes: the connection was lost on the way. */
const GIVE_UP_MS = 12_000;

export type DoorHost = {
  /** Where in the window the way out ends. */
  home: () => Point;
  /** They are on the floor of the game, and not to be seen there yet. */
  arrived: () => void;
  /** Where they are in the picture of the game. Undefined until that has been drawn. */
  spot: () => Spot | null | undefined;
  /** There they are. */
  down: () => void;
  /** The room they came from shows from now on, around the hexagon. */
  shown: () => void;
  /** The hexagon has got there. */
  landed: () => void;
  done: () => void;
};
export type Way = { in: WayIn; title: string; face: Promise<string> } | { still: HTMLElement };

export class HallDoor {
  readonly root = el("section", "game-world game-world--door");
  private readonly view = el("div", "game-world__view");
  private readonly hex: HexWindow;
  private readonly passage: Passage | null = null;
  private waits = 0;
  private readonly timeouts = new Set<ReturnType<typeof setTimeout>>();
  private closedAt = 0;
  private begun = false;
  private ends = false;
  private gone = false;

  constructor(parent: HTMLElement, private readonly host: DoorHost, private readonly way: Way) {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.hex = new HexWindow(this.view, () => ({ width: this.root.clientWidth, height: this.root.clientHeight }), calm);
    this.root.setAttribute("aria-hidden", "true");
    this.root.append(el("div", "game-world__behind"), ...this.hex.parts);
    parent.append(this.root);
    this.after(GIVE_UP_MS, () => this.reveal());
    if ("still" in way) {
      this.view.append(way.still);
      this.begun = true;
      this.root.dataset.curtain = "out";
      this.closedAt = performance.now() + FRAMES_MS;
      this.hex.drawBack();
      return;
    }
    this.passage = new Passage({ title: way.title, face: way.face, seen: way.in.seen, from: way.in.from, calm });
    this.view.append(this.passage.el);
    const full = way.in.inMs + POP_MS + GROW_MS + FRAMES_MS;
    this.closedAt = performance.now() + full;
    this.root.dataset.curtain = "closing";
    this.hex.shut();
    this.after(way.in.inMs, () => {
      this.begun = true;
      this.hex.open(way.in.from());
      this.passage!.start();
    });
    this.after(full, () => {
      if (this.ends) return;
      this.root.dataset.curtain = "shut";
      this.hex.full();
    });
  }

  private after(ms: number, run: () => void): void {
    const id = setTimeout(() => {
      this.timeouts.delete(id);
      if (!this.gone) run();
    }, ms);
    this.timeouts.add(id);
  }

  /** They are on the way in, and not there yet. */
  get comesIn(): boolean {
    return "in" in this.way && !this.ends;
  }

  /** Something of the room is not to be seen for so long. 0: it can change now. */
  msUntilClosed(): number {
    return Math.max(0, this.closedAt - performance.now());
  }

  /** A room is there, under all this: that of the game (`own`), or another one. */
  roomShown(own: boolean): void {
    if (!own) return this.reveal();
    if (this.ends || this.waits) return;
    if (!this.passage) {
      this.ends = true;
      this.root.dataset.curtain = "through";
      return this.after(FADE_MS, () => this.host.done());
    }
    this.host.arrived();
    const since = performance.now();
    const look = (): void => {
      if (this.ends) return;
      const there = this.host.spot();
      if (there === undefined && performance.now() - since < WORLD_MS) return void (this.waits = requestAnimationFrame(look));
      this.ends = true;
      this.root.dataset.curtain = "lands";
      this.passage!.land(this.host.spot, () => {
        this.host.down();
        // Until the game has drawn them itself.
        this.after(HANDS_OVER_MS, () => this.host.done());
      });
    };
    this.waits = requestAnimationFrame(look);
  }

  /** The hexagon goes back to the banner. */
  reveal(): void {
    if (this.ends) return;
    this.ends = true;
    // Nothing covers the room yet.
    if (!this.begun) {
      this.host.landed();
      return this.host.done();
    }
    this.root.dataset.curtain = "away";
    this.host.shown();
    this.hex.flyTo(this.host.home);
    this.after(FLY_MS, () => this.host.landed());
    this.after(FLY_MS + GONE_MS, () => this.host.done());
  }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    for (const id of this.timeouts) clearTimeout(id);
    cancelAnimationFrame(this.waits);
    this.passage?.destroy();
    this.hex.destroy();
    this.root.remove();
  }
}
