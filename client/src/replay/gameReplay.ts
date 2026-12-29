/**
 * The world of a community game, played again in the game's own frame, over the picture of the room.
 * The game is told what the server said then, by the hall that the player was in. It takes no part in
 * it: nothing it asks for goes anywhere.
 */
import { limitFrames, openFrame, type GameFrame } from "../communityGames/frame.js";
import { pointsText, type AddonListEntry, type PlaceGuest, type PlaceMark, type PlaceState } from "../communityGames/types.js";
import type { Change } from "./api.js";
import { keyOf } from "./people.js";
import type { Scene } from "./scenes.js";
import { lastAt } from "./timeline.js";

type Written<T> = Omit<T, "name"> & { displayName: string };
/** As in `server/src/communityGames/places.ts`. */
type Hall = {
  hall: string;
  addonId: string;
  version: string;
  people: Written<PlaceGuest>[];
  marks: Written<PlaceMark>[];
  game: Record<string, unknown> & { now: number };
  startsAt?: number;
  over?: true;
};
type HallNews = Partial<Hall> & { hall: string };
export type Manifest = { id: string; version: string; icon: string; frontend: string; banner?: AddonListEntry["banner"]; rules: { cloth?: unknown }; strings: Record<string, { title: string }> };

/** Files of the games as they are now. Of older versions nothing is kept. */
const MANIFESTS = import.meta.glob<Manifest>("../../../addons/*/addon.json", { import: "default" });
export const manifestOf = (id: string): Promise<Manifest | null> => MANIFESTS[`../../../addons/${id}/addon.json`]?.().catch(() => null) ?? Promise.resolve(null);

/** A jump in time this far starts over from the last time that all of a hall was written down. */
const JUMP_MS = 2500;
/** The clock of the game is set right when it is off by this much. */
const DRIFT_MS = 60;
const FACE_PX = 160;

const isWhole = (c: Change): boolean => c[1].type === "addonHall";
const isHall = (c: Change): boolean => isWhole(c) || c[1].type === "addonHallNews";
const hallOf = (c: Change): HallNews => c[1] as unknown as HallNews;
const named = <T extends { name: string }>(list: Written<T>[]): T[] => list.map(({ displayName, ...x }) => ({ ...x, name: displayName }) as unknown as T);

export type Stay = { t: number; hall: string | null };

/** From when to when `address` was in which hall. */
export function staysOf(shown: readonly Change[], address: string): Stay[] {
  const out: Stay[] = [];
  const key = keyOf(address);
  let at: string | null = null;
  for (const c of shown) {
    if (!isHall(c)) continue;
    const { hall, people } = hallOf(c);
    if (!people) continue;
    const here = people.some((p) => keyOf(p.address) === key);
    if (here === (at === hall)) continue;
    // Gone from another hall than the one they are in now: they changed.
    if (!here && at !== hall) continue;
    at = here ? hall : null;
    out.push({ t: c[0], hall: at });
  }
  return out;
}

/** All that is known of `hall` at `t`, by index: the last time all of it was written, and what came since. */
export function linesUntil(shown: readonly Change[], hall: string, t: number): { whole: number; news: number[] } | null {
  const news: number[] = [];
  for (let i = lastAt(shown, t, (c) => c[0]); i >= 0; i--) {
    const c = shown[i]!;
    if (!isHall(c) || hallOf(c).hall !== hall) continue;
    if (isWhole(c)) return { whole: i, news: news.reverse() };
    news.push(i);
  }
  return null;
}

/** So many milliseconds a second: how the clock of the game goes. */
type Going = { at: number; since: number; speed: number };

export class GameReplay {
  private frame: GameFrame | null = null;
  /** `id@version` of what is in the frame, or is on its way into it. */
  private opened = "";
  private opening: Promise<boolean> = Promise.resolve(false);
  private changed = false;
  private broken = false;
  private addon: AddonListEntry | null = null;

  private scene: Scene | null = null;
  /** Whose game it is. */
  private subject = "";
  private readonly stays = new Map<string, Stay[]>();
  private hall: string | null = null;
  /** The last line that the game was told. */
  private told = -1;
  /** Counts the times that all of it was told. */
  private telling = 0;
  /** The game is not there yet. Then all of it is told at once. */
  private waiting = false;
  private at = 0;
  /** From the clock of the recording to that of the game. */
  private ahead = 0;
  private going: Going = { at: 0, since: 0, speed: 0 };
  private now: { people: PlaceGuest[]; startsAt?: number; over: boolean } | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly picture: (address: string) => Promise<string | null>,
    /** How much of the top is under what the page says. In pixels. */
    private readonly top: () => number
  ) {
    window.addEventListener("resize", () => this.frame?.resize());
  }

  /** Draws `t` as the first of `who` that is in a game saw it, or anybody else there. `speed`: 0 while it stands still. */
  show(scene: Scene, t: number, speed: number, who: readonly string[]): void {
    if (scene !== this.scene) {
      this.scene = scene;
      this.stays.clear();
      this.hall = null;
    }
    const seen = this.seenBy(who, t);
    this.root.hidden = seen === null;
    if (!seen) {
      this.hall = this.now = null;
      return;
    }
    const { hall, address } = seen;
    const jumped = t < this.at || t - this.at > JUMP_MS * Math.max(1, speed / 8);
    const other = hall !== this.hall || address !== this.subject;
    this.subject = address;
    if (other || jumped) this.tellAll(hall, t);
    else this.tellNews(hall, t);
    this.at = t;
    this.tick(t, speed);
  }

  hide(): void {
    this.root.hidden = true;
    this.hall = this.now = null;
  }

  private seenBy(who: readonly string[], t: number): { address: string; hall: string } | null {
    if (!this.scene?.recorded) return null;
    // With nobody in particular to watch, they stay with who they were with.
    const all = who.some(Boolean) ? who : [this.subject, ...this.scene.people.keys()];
    for (const address of all) {
      if (!address) continue;
      let stays = this.stays.get(address);
      if (!stays) this.stays.set(address, (stays = staysOf(this.scene.shown, address)));
      const hall = stays[lastAt(stays, t, (s) => s.t)]?.hall;
      if (hall) return { address, hall };
    }
    return null;
  }

  private tellAll(hall: string, t: number): void {
    const { shown } = this.scene!;
    const found = linesUntil(shown, hall, t);
    if (!found) return;
    this.hall = hall;
    const [wroteAt, line] = shown[found.whole]!;
    const whole = line as unknown as Hall;
    this.ahead = whole.game.now - wroteAt;
    this.now = { people: named<PlaceGuest>(whole.people), startsAt: whole.startsAt, over: !!whole.over };
    // Everything after a jump is drawn as of now.
    this.going = { at: t + this.ahead, since: performance.now(), speed: this.going.speed };
    this.told = found.whole;
    const mine = ++this.telling;
    this.waiting = true;
    void this.open(whole).then((ready) => {
      if (!ready || mine !== this.telling) return;
      this.waiting = false;
      this.sendTime();
      this.frame!.place(this.stateOf(whole));
      for (const i of found.news) this.tell(i);
    });
  }

  private tellNews(hall: string, t: number): void {
    const { shown } = this.scene!;
    if (this.waiting) return;
    const until = lastAt(shown, t, (c) => c[0]);
    for (let i = this.told + 1; i <= until; i++) {
      const c = shown[i]!;
      if (c[1].type === "addonHallNews" && hallOf(c).hall === hall) this.tell(i);
      else this.told = i;
    }
  }

  private tell(i: number): void {
    const { people, marks, game, over } = hallOf(this.scene!.shown[i]!);
    this.told = i;
    if (this.now && people) this.now.people = named<PlaceGuest>(people);
    if (this.now && over) this.now.over = true;
    this.frame?.news({ gameId: "", ...(game ? { game } : {}), ...(people ? { people: named<PlaceGuest>(people) } : {}), ...(marks ? { marks: named<PlaceMark>(marks) } : {}) });
  }

  private stateOf(h: Hall): PlaceState {
    const people = named<PlaceGuest>(h.people);
    const key = keyOf(this.subject);
    const me = people.find((p) => keyOf(p.address) === key)?.ref ?? this.refLater() ?? "p1";
    return { gameId: "", addonId: h.addonId, version: h.version, me, people, game: h.game, marks: named<PlaceMark>(h.marks), earlier: [], best: { ever: 0, today: 0 }, visitors: 0 };
  }

  /** They came in after all of the hall was last written down. */
  private refLater(): PlaceGuest["ref"] | undefined {
    const key = keyOf(this.subject);
    for (const c of this.scene!.shown) {
      const { hall, people } = isHall(c) ? hallOf(c) : { hall: "", people: undefined };
      const ref = hall === this.hall && people?.find((p) => keyOf(p.address) === key)?.ref;
      if (ref) return ref;
    }
    return undefined;
  }

  private tick(t: number, speed: number): void {
    const real = performance.now();
    const at = t + this.ahead;
    const { going } = this;
    const off = going.at + (real - going.since) * going.speed - at;
    if (speed === going.speed && Math.abs(off) < DRIFT_MS * Math.max(1, speed)) return;
    this.going = { at, since: real, speed };
    this.sendTime();
  }

  private sendTime(): void {
    const { at, since, speed } = this.going;
    this.frame?.time(at + (performance.now() - since) * speed, speed);
  }

  /** Resolves once the game of `h` is in the frame, to false when it cannot be or another one was asked for. */
  private open(h: Hall): Promise<boolean> {
    const key = `${h.addonId}@${h.version}`;
    if (this.opened !== key) {
      this.opened = key;
      this.frame?.close();
      this.frame = null;
      this.broken = this.changed = false;
      this.opening = this.load(h, () => this.opened === key).then((frame) => {
        if (this.opened !== key) {
          frame?.close();
          return false;
        }
        this.frame = frame;
        this.broken = !frame;
        return !!frame;
      });
    }
    return this.opening;
  }

  private async load(h: Hall, wanted: () => boolean): Promise<GameFrame | null> {
    const m = await manifestOf(h.addonId);
    if (!m || !wanted()) return null;
    this.changed = m.version !== h.version;
    this.addon = { id: m.id, version: m.version, icon: m.icon, frontend: m.frontend, titles: { en: m.strings.en!.title }, ...(m.rules.cloth ? { tenths: true as const } : {}) };
    limitFrames();
    let loaded: (ok: boolean) => void;
    const ready = new Promise<boolean>((done) => (loaded = done));
    const opened = await openFrame(this.addon, "en", {
      me: null,
      replay: true,
      title: m.strings.en!.title,
      maxHeight: () => 0,
      world: () => ({ inset: { top: this.top(), right: 0, bottom: 0, left: 0 }, volume: 0 }),
      face: (address) => this.face(address),
      onCall: () => Promise.resolve("not-now"),
      onReady: () => loaded(true),
      onBroken: () => {
        loaded(false);
        if (wanted()) this.broken = true;
      },
    });
    if (!opened || !wanted()) return null;
    // It loads once it is in the page.
    this.root.replaceChildren(opened.frame.el);
    if (!(await ready)) return null;
    opened.frame.view(true);
    return opened.frame;
  }

  private async face(address: string): Promise<ImageBitmap | null> {
    const url = await this.picture(address);
    if (!url) return null;
    const img = new Image();
    img.src = url;
    await img.decode();
    return createImageBitmap(img, { resizeWidth: FACE_PX, resizeHeight: FACE_PX });
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  /** What a player read around the game: who is in it, how far they got, and when it begins. */
  board(t: number): string {
    const { now, addon } = this;
    if (!this.visible || !now || !addon) return "";
    const waits = now.startsAt !== undefined && t < now.startsAt ? `begins in ${Math.ceil((now.startsAt - t) / 1000)} s` : now.over ? "over" : "";
    const people = [...now.people].sort((a, b) => b.points - a.points).slice(0, 4).map((p) => `${p.name} ${pointsText(p.points, addon)}`);
    return [`${addon.icon} ${addon.titles.en!}`, waits, ...people].filter(Boolean).join(" · ");
  }

  note(): string {
    if (!this.visible) return "";
    if (this.broken) return "This game is not there any more, or did not load.";
    return this.changed ? "The game was changed since: this is how it looks now." : "";
  }
}
