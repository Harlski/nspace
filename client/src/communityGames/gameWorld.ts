/**
 * A community game in a world of its own. It covers the whole window: a hexagon opens over the room and
 * grows into it, and closes again on the way back, see `hexWindow.ts`. The game draws its world; Space
 * draws what is the same in all of them: who plays, points, the halls that begin soon, how it ended, and
 * the way out.
 */
import { pressAnyhow } from "../connected/press.js";
import "./gameWorld.css";
import { t } from "@nspace/i18n";
import { CLOSE_ICON, layerOpened } from "../ui/window.js";
import { limitFrames, openFrame, type GameFrame, type Inset } from "./frame.js";
import { FLY_MS, GONE_MS, GROW_MS, HexWindow, POP_MS, type Point } from "./hexWindow.js";
import { button, el, type PanelHost } from "./panel.js";
import { Passage, type Seen } from "./passage.js";
import { RoomTiles } from "./roomTiles.js";
import { localized, pointsText, type AddonListEntry, type PlaceGuest, type PlaceNews, type PlaceState } from "./types.js";

export type WorldHost = PanelHost & {
  /** Sound effects of this player, from 0 to 1. */
  volume: () => number;
  /** Where in the window the way back ends. */
  home: () => Point;
  /** The room shows from now on, around the hexagon. */
  shown: () => void;
  /** The hexagon has got there. */
  landed: () => void;
  /** Everything is gone, and Space is in view. */
  done: () => void;
};
/**
 * How they come in: from this point of the window, after so long. Not given: nothing of a room is to be seen, such as after a reload.
 */
export type WayIn = { from: () => Point; inMs: number; seen: Seen | null };

/** A phone on its side, as in `gameWorld.css`: people at the left, the way out at the right, and all of the height for the game. */
const onItsSide = (r: DOMRect): boolean => r.height <= 480 && r.width >= 560;
/** Two frames more, so that the last bit of it is on the screen. */
const FRAMES_MS = 34;
/** The game shows, also when the new room is not there yet. */
const ARRIVE_MS = 4000;
/** Back in Space, also when no room comes (the connection was lost on the way). */
const GIVE_UP_MS = 12_000;
/** How the game ended is seen before the card lies over it. */
const LAST_LOOK_MS = 2200;

/** So many faces at the top: you, and the best of the others. */
const FACES_SHOWN = 4;
const FACE_PX = 160;

/** The picture of a player in pixels, which is all that a game gets of them. */
async function faceBitmap(url: string): Promise<ImageBitmap> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FACE_PX;
  canvas.getContext("2d")!.drawImage(img, 0, 0, FACE_PX, FACE_PX);
  return createImageBitmap(canvas);
}

/** You first, then whoever got furthest. */
export function placeFaces(people: PlaceGuest[], me: string | null): { shown: PlaceGuest[]; more: number } {
  const all = [...people].sort((a, b) => Number(b.ref === me) - Number(a.ref === me) || b.points - a.points);
  return { shown: all.slice(0, FACES_SHOWN), more: Math.max(0, all.length - FACES_SHOWN) };
}

/** Everybody who played, the most points first. Who left comes last. */
export function ranking(people: PlaceGuest[]): Array<PlaceGuest & { place: number }> {
  const all = [...people].sort((a, b) => Number(b.here) - Number(a.here) || b.points - a.points);
  return all.map((x) => ({ ...x, place: x.here ? 1 + all.filter((o) => o.here && o.points > x.points).length : all.length }));
}

/** The line over how it ended. */
export function resultTitle(people: PlaceGuest[], me: string, addon?: AddonListEntry): string {
  const all = ranking(people);
  const mine = people.find((p) => p.ref === me)?.points ?? 0;
  if (all.length < 2) return addon?.tenths ? pointsText(mine, addon) : t("games.points", { points: mine });
  const first = all.filter((x) => x.place === 1);
  if (first.length > 1) return t("games.draw");
  return first[0]!.ref === me ? t("games.youWin") : t("games.wins", { name: first[0]!.name });
}

export class GameWorld {
  readonly root = el("section", "game-world");
  private readonly stage = el("div", "game-world__stage");
  private readonly bar = el("header", "game-world__bar");
  private readonly people = el("div", "game-world__people");
  private readonly exit: HTMLButtonElement;
  private readonly card = el("div", "game-world__card");
  private readonly rooms: RoomTiles;
  /** What the hexagon shows: the game, and the way there until it has come. */
  private readonly view = el("div", "game-world__view");
  private readonly behind = el("div", "game-world__behind");
  private readonly hex: HexWindow;
  private readonly passage: Passage;
  /** Where nothing covers the screen: no notch, no home bar. */
  private readonly safe = el("div", "game-world__safe");
  private readonly chips = new Map<string, { root: HTMLElement; points: HTMLElement }>();
  private shownPeople = "";
  private readonly title: string;
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly timeouts = new Set<ReturnType<typeof setTimeout>>();
  private readonly layerClosed: () => void;
  private frame: GameFrame | null = null;
  private place: PlaceState;
  private closedAt: number;
  /** The hexagon is there, or was. */
  private begun = false;
  private leaving = false;
  private revealing = false;
  private arrived = false;
  private frameReady = false;
  private opened = false;
  private gone = false;
  private drawnCard = "";
  /** When the card with how it ended comes. */
  private cardAt = 0;

  constructor(
    parent: HTMLElement,
    private readonly addon: AddonListEntry,
    private readonly host: WorldHost,
    first: PlaceState,
    wayIn: WayIn | null
  ) {
    this.place = first;
    this.title = localized(addon.titles, host.lang()) ?? addon.id;
    this.root.setAttribute("aria-label", this.title);
    this.exit = button("game-world__exit", "", () => {});
    pressAnyhow(this.exit, () => this.askToLeave());
    this.exit.innerHTML = CLOSE_ICON;
    this.exit.append(el("span", "", t("games.backToSpace")));
    this.exit.setAttribute("aria-label", t("games.backToSpace"));
    this.rooms = new RoomTiles(addon.most ?? 1, (address) => this.face(address), (startsAt) => host.call("place.room", { startsAt }));
    this.card.hidden = true;
    this.card.tabIndex = -1;
    this.bar.append(this.people, this.exit);
    this.stage.append(this.safe, this.bar, this.card);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.passage = new Passage({ title: this.title, face: host.picture(first.people.find((p) => p.ref === first.me)?.address ?? ""), seen: wayIn?.seen ?? null, from: wayIn?.from ?? null, calm });
    this.view.append(this.stage, this.passage.el);
    this.hex = new HexWindow(this.view, () => ({ width: this.root.clientWidth, height: this.root.clientHeight }), calm);
    this.root.append(this.behind, ...this.hex.parts);
    this.root.classList.toggle("is-calm", calm);
    parent.append(this.root);
    const inMs = wayIn ? wayIn.inMs + POP_MS + GROW_MS + FRAMES_MS : 0;
    this.closedAt = performance.now() + inMs;
    this.root.dataset.curtain = "closing";
    this.hex.shut();
    if (wayIn)
      this.after(wayIn.inMs, () => {
        if (this.leaving) return;
        this.begun = true;
        this.hex.open(wayIn.from());
        this.passage.start();
      });
    else this.passage.start();
    this.after(inMs, () => {
      if (this.leaving) return;
      this.begun = true;
      this.root.dataset.curtain = "shut";
      this.hex.full();
      this.maybeOpen();
    });
    this.after(ARRIVE_MS, () => this.roomShown(true));
    limitFrames(host.frameOrigins);
    this.layerClosed = layerOpened("game-world", () => (this.askToLeave(), true));
    addEventListener("resize", this.onResize);
    addEventListener("keydown", this.onKey);
    this.update(first);
    void this.load();
    this.timer = setInterval(() => this.rooms.tick(), 200);
  }

  private after(ms: number, run: () => void): void {
    const id = setTimeout(() => {
      this.timeouts.delete(id);
      if (!this.gone) run();
    }, ms);
    this.timeouts.add(id);
  }

  // ---- in and out --------------------------------------------------------------------------------

  belongsTo(gameId: string): boolean {
    return this.place.gameId === gameId && !this.leaving;
  }

  /** Something of a room is not to be seen for so long. 0: it can change now. */
  msUntilClosed(): number {
    return Math.max(0, this.closedAt - performance.now());
  }

  /** The room under all this does not have to be drawn. */
  hidesRoom(): boolean {
    return this.opened && !this.leaving;
  }

  /** A room is there, under the curtain: the empty one of the game (`own`), or one of Space. */
  roomShown(own: boolean): void {
    if (this.leaving) {
      if (!own) this.reveal();
      return;
    }
    if (!own) return;
    this.arrived = true;
    this.maybeOpen();
  }

  private maybeOpen(): void {
    if (this.opened || this.leaving || !this.arrived || !this.frameReady || this.root.dataset.curtain !== "shut") return;
    this.opened = true;
    this.root.dataset.curtain = "open";
    // Where they stand in there, only the game knows: they go into the depth of it.
    this.passage.land(null, () => {});
    this.frame?.view(true);
    this.focus();
  }

  /** They want to go. The answer to that is in view at once, also when the room takes a while. */
  drawBack(): void {
    if (!this.begun || this.root.dataset.curtain === "out") return;
    this.root.dataset.curtain = "out";
    this.frame?.view(false);
    this.hex.drawBack();
  }

  /** Back to Space. `comes`: another room is on its way, and shows itself with {@link roomShown}. */
  leave(comes: boolean): void {
    if (this.leaving) return;
    this.leaving = true;
    // Nothing covers the room yet.
    if (!this.begun && !comes) return this.host.done();
    this.begun = true;
    this.drawBack();
    this.closedAt = performance.now() + FRAMES_MS;
    if (!comes) this.after(FRAMES_MS, () => this.reveal());
    this.after(GIVE_UP_MS, () => this.reveal());
  }

  private reveal(): void {
    if (this.revealing) return;
    this.revealing = true;
    this.root.dataset.curtain = "away";
    this.host.shown();
    this.hex.flyTo(this.host.home);
    this.after(FLY_MS, () => this.host.landed());
    this.after(FLY_MS + GONE_MS, () => this.host.done());
  }

  private askToLeave(): void {
    if (!this.leaving) void Promise.resolve(this.host.close()).then(() => this.focus());
  }

  // ---- the frame ---------------------------------------------------------------------------------

  private async load(): Promise<void> {
    this.frame?.close();
    this.frame = null;
    const opened = await openFrame(this.addon, this.host.lang(), {
      me: this.place.me,
      title: this.title,
      maxHeight: () => 0,
      world: () => ({ inset: this.inset(), volume: this.host.volume() }),
      onReady: () => this.showGame(),
      face: async (address: string) => faceBitmap(await this.host.picture(address)),
      onCall: (fn, args) => (this.leaving ? Promise.resolve("not-now") : this.host.call(fn, args)),
      onBack: () => this.askToLeave(),
      onBroken: () => this.broken(),
    });
    if (this.gone || this.leaving) return opened?.frame.close();
    if (!opened) return this.broken();
    this.frame = opened.frame;
    this.stage.prepend(this.frame.el);
    this.frame.place(this.place);
    // It is a second try, and nothing covers the game any more.
    if (this.opened) this.frame.view(true);
    this.drawCard();
    this.focus();
  }

  /** The game goes on without the frame. The way out stays, and so does a second try. */
  private broken(): void {
    if (this.leaving) return;
    this.frame = null;
    this.drawnCard = "broken";
    this.card.replaceChildren(
      el("p", "game-world__how", t("games.broken")),
      button("game-world__btn game-world__btn--go", t("games.openAgain"), () => {
        this.drawnCard = "";
        this.card.hidden = true;
        void this.load();
      })
    );
    this.card.hidden = false;
    this.showGame();
  }

  /** The game is there, and shows in the hexagon however far that has got. */
  private showGame(): void {
    this.frameReady = true;
    this.maybeOpen();
  }

  private inset(): Inset {
    const all = this.root.getBoundingClientRect();
    const safe = this.safe.getBoundingClientRect();
    const out: Inset = {
      top: safe.top - all.top,
      right: all.right - safe.right,
      bottom: all.bottom - safe.bottom,
      left: safe.left - all.left,
    };
    const people = (this.waits() ? this.rooms.el : this.people).getBoundingClientRect();
    const exit = this.exit.getBoundingClientRect();
    if (onItsSide(all)) {
      out.left = Math.max(out.left, people.right - all.left);
      out.right = Math.max(out.right, all.right - exit.left);
    } else out.top = Math.max(out.top, exit.bottom - all.top, people.bottom - all.top);
    for (const k of Object.keys(out) as Array<keyof Inset>) out[k] = Math.max(0, Math.round(out[k]));
    return out;
  }

  /** The keys are for the game, unless a card waits for an answer. */
  private focus(): void {
    if (this.leaving || this.gone) return;
    // Not on a button: who still presses a key of the game would be gone before they see how it ended.
    (this.card.hidden ? this.frame?.el : this.card)?.focus({ preventScroll: true });
  }

  private readonly onResize = (): void => this.frame?.resize();

  /** A key that reached Space while the game should have had it. */
  private readonly onKey = (): void => {
    if (this.card.hidden && !document.querySelector(".gw--ask")) this.focus();
  };

  // ---- what Space draws --------------------------------------------------------------------------

  /** They can still go into another hall, and nothing counts yet. */
  private waits(): boolean {
    return !!this.place.rooms && !this.place.over;
  }

  update(p: PlaceState): void {
    this.place = p;
    this.cardAt = p.over ? performance.now() : Infinity;
    this.draw();
    this.frame?.place(p);
  }

  /** Something happened in the world. */
  news(n: PlaceNews): void {
    const p = this.place;
    if (n.people) p.people = n.people;
    if (n.marks) p.marks = n.marks;
    if (n.rooms !== undefined) p.rooms = n.rooms ?? undefined;
    if (n.modes) p.modes = n.modes;
    if (n.over && !p.over) {
      p.over = true;
      this.cardAt = performance.now() + LAST_LOOK_MS;
      this.after(LAST_LOOK_MS, () => this.drawCard());
    }
    if (n.people || n.rooms !== undefined || n.over) this.draw();
    this.frame?.news(n);
  }

  private draw(): void {
    const { rooms, over } = this.place;
    if (rooms) this.rooms.draw(rooms);
    const waits = this.waits();
    // Whoever waits is in the tiles, and who has yet to choose how to play is with nobody.
    const hides = waits || !!this.place.choose;
    const changes = this.people.hidden !== hides;
    this.people.hidden = hides;
    if (waits !== (this.rooms.el.parentElement === this.bar)) {
      if (waits) this.bar.prepend(this.rooms.el);
      else this.rooms.el.remove();
    }
    if (changes) this.onResize();
    this.root.dataset.part = over ? "over" : waits ? "waits" : "plays";
    this.drawPeople();
    this.drawCard();
  }

  private face(address: string): HTMLElement {
    const face = el("span", "game-world__face");
    const pic = el("img", "");
    pic.alt = "";
    void this.host.picture(address).then((url) => (pic.src = url));
    face.append(pic);
    return face;
  }

  private drawPeople(): void {
    const { people, me } = this.place;
    const { shown, more } = placeFaces(people, me);
    const sig = `${shown.map((x) => x.address).join()} ${more}`;
    if (this.shownPeople !== sig) {
      this.shownPeople = sig;
      for (const [address, chip] of this.chips) {
        if (shown.some((x) => x.address === address)) continue;
        chip.root.remove();
        this.chips.delete(address);
      }
      this.people.querySelector(".game-world__more")?.remove();
      shown.forEach((guest, i) => {
        let chip = this.chips.get(guest.address);
        if (!chip) {
          const root = el("span", "game-world__player");
          root.title = guest.name;
          chip = { root, points: el("b", "", "") };
          root.append(this.face(guest.address), el("span", "game-world__name", guest.name), chip.points);
          this.chips.set(guest.address, chip);
          this.people.append(root);
        }
        // Not moved in the page: their picture would have to be drawn anew.
        chip.root.style.order = String(i);
      });
      if (more) {
        const rest = el("span", "game-world__player game-world__more", `+${more}`);
        rest.style.order = String(shown.length);
        this.people.append(rest);
      }
      this.people.classList.toggle("is-many", shown.length > 2);
      this.onResize();
    }
    for (const guest of shown) {
      const { root, points } = this.chips.get(guest.address)!;
      root.classList.toggle("is-me", guest.ref === me);
      root.classList.toggle("is-away", !guest.here);
      const text = pointsText(guest.points, this.addon);
      if (points.textContent === text) continue;
      const counts = points.textContent !== "" && guest.points > 0;
      points.textContent = text;
      if (counts) points.animate([{ transform: `scale(${text.length > 4 ? 1.12 : 1.5})` }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
    }
  }

  private drawCard(): void {
    if (this.drawnCard === "broken") return;
    const { over, people } = this.place;
    const shows = !!over && performance.now() >= this.cardAt;
    // Drawn again only when something in it changes, so that the focus stays where it is.
    const sig = shows ? JSON.stringify(people.map((x) => [x.address, x.here, x.points])) : "";
    if (sig === this.drawnCard) return;
    this.drawnCard = sig;
    this.card.hidden = sig === "";
    this.card.replaceChildren(...(shows ? this.outcome() : []));
    this.focus();
  }

  /** How it ended, and which halls begin next. */
  private outcome(): HTMLElement[] {
    const { people, me, best } = this.place;
    const mine = people.find((p) => p.ref === me)?.points ?? 0;
    const out: HTMLElement[] = [el("h2", "game-world__title", resultTitle(people, me, this.addon))];
    if (people.length > 1) {
      const list = el("ol", "game-world__ranks");
      for (const x of ranking(people)) {
        const row = el("li", x.here ? "" : "is-away");
        row.append(el("span", "game-world__place", x.here ? String(x.place) : "–"), this.face(x.address), el("span", "game-world__name", x.name), el("b", "", pointsText(x.points, this.addon)));
        if (x.ref === me) row.classList.add("is-me");
        list.append(row);
      }
      out.push(list);
    }
    if (mine > best.ever && best.ever > 0) out.push(el("p", "game-world__best is-new", t("games.newBest")));
    else if (best.ever > 0) out.push(el("p", "game-world__best", t("games.best", { points: pointsText(best.ever, this.addon) })));
    const again = el("div", "game-world__again");
    again.append(el("h3", "", t("games.playAgain")), this.rooms.el);
    out.push(again, button("game-world__btn", t("games.backToSpace"), () => this.askToLeave()));
    return out;
  }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    clearInterval(this.timer);
    for (const id of this.timeouts) clearTimeout(id);
    removeEventListener("resize", this.onResize);
    removeEventListener("keydown", this.onKey);
    this.layerClosed();
    this.passage.destroy();
    this.hex.destroy();
    this.frame?.close();
    this.root.remove();
  }
}
