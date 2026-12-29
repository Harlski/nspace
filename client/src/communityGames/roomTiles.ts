/**
 * The halls of a game that begin on the clock: when each of them begins, and who waits in it. One press
 * goes into another one. The same tiles are at the top while somebody waits, and in the card at the end.
 */
import { t } from "@nspace/i18n";
import { button, el } from "./panel.js";
import type { PlaceRoom } from "./types.js";

type Tile = { root: HTMLButtonElement; clock: HTMLElement; faces: HTMLElement; startsAt: number; beginsAt: number; people: number; drawn: string };

export const clockText = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export class RoomTiles {
  readonly el = el("div", "game-rooms");
  private readonly tiles: Tile[] = [];

  constructor(
    private readonly most: number,
    private readonly face: (address: string) => HTMLElement,
    private readonly pick: (startsAt: number) => Promise<unknown>
  ) {
    this.el.setAttribute("role", "group");
  }

  draw(rooms: PlaceRoom[]): void {
    const now = performance.now();
    while (this.tiles.length > rooms.length) this.tiles.pop()!.root.remove();
    rooms.forEach((room, i) => {
      const x = (this.tiles[i] ??= this.tile());
      Object.assign(x, { startsAt: room.startsAt, beginsAt: now + room.inMs, people: room.people.length });
      x.root.classList.toggle("is-mine", room.mine);
      x.root.setAttribute("aria-pressed", String(room.mine));
      const drawn = room.people.map((p) => p.address).join();
      if (drawn === x.drawn) return;
      x.drawn = drawn;
      const free = Array.from({ length: Math.max(0, this.most - room.people.length) }, () => el("i", "game-rooms__free"));
      x.faces.replaceChildren(...room.people.map((p) => this.face(p.address)), ...free);
    });
    this.tick();
  }

  private tile(): Tile {
    const root = button("game-rooms__room", "", () => {
      if (root.getAttribute("aria-pressed") === "true") return;
      root.disabled = true;
      void this.pick(x.startsAt).then(() => (root.disabled = false));
    });
    const x: Tile = { root, clock: el("b", "game-rooms__clock"), faces: el("span", "game-rooms__faces"), startsAt: 0, beginsAt: 0, people: 0, drawn: "none" };
    root.append(x.clock, x.faces);
    this.el.append(root);
    return x;
  }

  tick(): void {
    const now = performance.now();
    for (const x of this.tiles) {
      const time = clockText(x.beginsAt - now);
      if (x.clock.textContent !== time) x.clock.textContent = time;
      const label = t("games.room", { time, count: x.people, most: this.most });
      if (x.root.getAttribute("aria-label") !== label) x.root.setAttribute("aria-label", label);
      x.root.classList.toggle("is-soon", x.beginsAt - now < 10_000);
    }
  }
}
