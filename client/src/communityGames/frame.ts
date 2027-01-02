/**
 * The closed frame that holds a community game, and the only way in or out of it.
 * Nothing that comes from the frame is trusted: it can ask for a move and for a height.
 */
import { localized, type AddonListEntry, type GameState, type GuestRef, type PlaceMode, type PlaceNews, type PlaceState } from "./types.js";

/** Colors of Space for the frame. The names become CSS variables, see `addons/sdk/1/space.css`. */
export const FRAME_THEME: Readonly<Record<string, string>> = {
  p1: "#f6ae2d",
  p2: "#38b6ff",
  text: "#eef1f6",
  muted: "rgba(226, 232, 240, 0.7)",
  surface: "rgba(255, 255, 255, 0.07)",
  edge: "rgba(255, 255, 255, 0.14)",
  radius: "10px",
  font: "system-ui, sans-serif",
};

/** A game that has not answered by then did not load. */
const READY_MS = 10_000;
const MIN_HEIGHT = 40;

/** What the frame is told: no addresses, which would let a game follow a player around. */
export function frameState(s: GameState): Record<string, unknown> {
  return {
    phase: s.phase,
    players: s.seats.map(({ ref, name, here }) => ({ ref, name, here })),
    active: s.active,
    msLeft: s.msLeft,
    scores: s.scores,
    game: s.game,
    you: s.you,
    result: s.result,
  };
}

/** People in the world of a game. `face` finds their picture, and says nothing about who they are. */
export class Faces {
  private readonly ids = new Map<string, string>();
  constructor(private readonly draw: (id: string, address: string) => void) {}
  of(address: string): string {
    let id = this.ids.get(address);
    if (!id) {
      this.ids.set(address, (id = `f${this.ids.size + 1}`));
      this.draw(id, address);
    }
    return id;
  }
}

const FACE_PX = 160;
/** The picture of a player in pixels, which is all that a game gets of them. */
export async function faceBitmap(url: string): Promise<ImageBitmap> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FACE_PX;
  canvas.getContext("2d")!.drawImage(img, 0, 0, FACE_PX, FACE_PX);
  return createImageBitmap(canvas);
}

const framePeople = (people: PlaceState["people"], faces: Faces) => people.map(({ ref, name, here, points, address, hat }) => ({ ref, name, here, points, face: faces.of(address), ...(hat ? { hat: faces.of(hat) } : {}) }));
const frameModes = (modes: PlaceMode[], faces: Faces) =>
  modes.map(({ people, best, ...m }) => ({
    ...m,
    people: people.map(({ address, name }) => ({ name, face: faces.of(address) })),
    best: best && frameMarks([best], faces)[0],
  }));
const frameMarks = (marks: PlaceState["marks"], faces: Faces) => marks.map(({ address, ...m }) => ({ ...m, id: faces.of(address) }));

/** The same for a game in a world of its own. */
export function framePlace(p: PlaceState, faces: Faces): Record<string, unknown> {
  return {
    phase: "playing",
    players: framePeople(p.people, faces),
    game: p.game,
    marks: frameMarks(p.marks, faces),
    earlier: p.earlier.map(({ address, ...r }) => ({ ...r, id: faces.of(address) })),
    best: p.best,
    visitors: p.visitors,
    ...(p.modes ? { modes: frameModes(p.modes, faces), choose: !!p.choose } : {}),
  };
}

export function frameNews(n: PlaceNews, faces: Faces): Record<string, unknown> {
  return { ...(n.game ? { game: n.game } : {}), ...(n.people ? { players: framePeople(n.people, faces) } : {}), ...(n.marks ? { marks: frameMarks(n.marks, faces) } : {}), ...(n.modes ? { modes: frameModes(n.modes, faces) } : {}) };
}

/** A message from the frame, or null for anything it may not say. */
export function readFrameMessage(
  data: unknown
): { type: "ready" } | { type: "back" } | { type: "height"; height: number } | { type: "call"; id: number; fn: string; args: unknown } | null {
  if (!data || typeof data !== "object") return null;
  const m = data as Record<string, unknown>;
  if (m.type === "ready" || m.type === "back") return { type: m.type };
  if (m.type === "height" && typeof m.height === "number" && Number.isFinite(m.height)) return { type: "height", height: m.height };
  if (m.type === "call" && Number.isSafeInteger(m.id) && typeof m.fn === "string" && /^[a-z]+\.[a-zA-Z]{1,32}$/.test(m.fn)) {
    // Space's own functions, such as leaving the game, are not for the frame. How to play in a place is up to its page.
    if (/^(invite|game|banner|place)\./.test(m.fn) && m.fn !== "place.mode") return null;
    try {
      const args = JSON.parse(JSON.stringify(m.args ?? null)) as unknown;
      if (JSON.stringify(args).length <= 500) return { type: "call", id: m.id as number, fn: m.fn, args };
    } catch {
      // Not plain data.
    }
  }
  return null;
}

/**
 * Frames in the game page may show addons, the wallet and the sign-in check, nothing else. The
 * sandbox does not stop a frame from sending itself to another address with data in it; this does.
 */
export function limitFrames(others: readonly string[] = []): void {
  if (document.querySelector("meta[data-frames]")) return;
  const meta = document.createElement("meta");
  meta.httpEquiv = "Content-Security-Policy";
  meta.content = `frame-src ${[`${location.origin}/addons/`, ...others].join(" ")}`;
  meta.dataset.frames = "";
  document.head.append(meta);
}

/** What else this page shows in a frame: the wallet and the check for robots. */
export const frameOrigins = (): string[] => [new URL(import.meta.env.VITE_HUB_URL || "https://hub.nimiq.com").origin, "https://challenges.cloudflare.com"];

/** How much of each side is taken: by the bars of Space, or by the edge of the screen. In pixels. */
export type Inset = { top: number; right: number; bottom: number; left: number };

export type GameFrameOptions = {
  src: string;
  title: string;
  /** `replay`: it only shows what `me` did then, see {@link GameFrame.time}. */
  open: { me: GuestRef | null; lang: string; strings: Record<string, string>; replay?: true };
  maxHeight: () => number;
  /** Only when the frame fills the window: a game in a world of its own. `volume` is from 0 to 1. */
  world?: () => { inset: Inset; volume: number };
  /** The picture of a player, for the frame to draw. Only in a world. */
  face?: (address: string) => Promise<ImageBitmap | null>;
  onReady?: () => void;
  /** Escape was pressed inside. */
  onBack?: () => void;
  /** Resolves to why the move was refused, or null. */
  onCall: (fn: string, args: unknown) => Promise<string | null>;
  /** It did not load, or it went somewhere else. The bridge is closed by then. */
  onBroken: () => void;
};

export class GameFrame {
  readonly el: HTMLIFrameElement;
  private port: MessagePort | null = null;
  private ready = false;
  private inView = false;
  private loads = 0;
  private last: Record<string, unknown> | null = null;
  private clock: Record<string, unknown> | null = null;
  /** Pictures that came before the frame was ready. */
  private readonly pictures = new Map<string, ImageBitmap>();
  private readonly faces = new Faces((id, address) => void this.sendFace(id, address));
  private readonly timer: ReturnType<typeof setTimeout>;

  constructor(private readonly o: GameFrameOptions) {
    const el = document.createElement("iframe");
    el.className = o.world ? "game-world__frame" : "game-panel__frame";
    el.title = o.title;
    el.setAttribute("sandbox", "allow-scripts");
    // Its sounds start with the first tap on the game, or at once where the page may play already.
    el.setAttribute("allow", o.world ? "autoplay" : "");
    el.referrerPolicy = "no-referrer";
    el.addEventListener("load", () => this.onLoad());
    el.src = o.src;
    this.el = el;
    this.timer = setTimeout(() => this.ready || this.fail(), READY_MS);
  }

  private onLoad(): void {
    // A second page in the same frame is not the one that was opened.
    if (++this.loads > 1) return this.fail();
    const channel = new MessageChannel();
    this.port = channel.port1;
    this.port.onmessage = (e) => this.receive(e.data);
    // The frame has no origin, so there is none to name here.
    this.el.contentWindow?.postMessage({ type: "space" }, "*", [channel.port2]);
  }

  private receive(data: unknown): void {
    const m = readFrameMessage(data);
    if (!m) return;
    if (m.type === "ready") {
      if (this.ready) return;
      this.ready = true;
      this.port?.postMessage({ type: "open", apiVersion: "1", theme: FRAME_THEME, maxHeight: this.o.maxHeight(), ...this.o.world?.(), ...this.o.open });
      if (this.clock) this.port?.postMessage(this.clock);
      if (this.last) this.port?.postMessage(this.last);
      for (const [id, picture] of this.pictures) this.port?.postMessage({ type: "face", id, picture });
      this.pictures.clear();
      if (this.inView) this.view(true);
      this.o.onReady?.();
    } else if (m.type === "back") {
      this.o.onBack?.();
    } else if (m.type === "height") {
      if (this.o.world) return;
      this.el.style.height = `${Math.min(this.o.maxHeight(), Math.max(MIN_HEIGHT, Math.ceil(m.height)))}px`;
    } else {
      const port = this.port;
      void this.o.onCall(m.fn, m.args).then((reason) => port?.postMessage({ type: "result", id: m.id, reason }));
    }
  }

  private sendState(msg: Record<string, unknown>): void {
    this.last = msg;
    if (this.ready) this.port?.postMessage(msg);
  }
  show(s: GameState): void {
    this.sendState({ type: "state", state: frameState(s) });
  }
  /** All of the world of a game. They are somebody else in it once they went to another hall. */
  place(p: PlaceState): void {
    this.sendState({ type: "state", me: p.me, state: framePlace(p, this.faces) });
  }

  /** Only for a replay: its clock is at `at` now, and goes on `speed` times as fast as a real one. */
  time(at: number, speed: number): void {
    this.clock = { type: "time", at, speed };
    if (this.ready) this.port?.postMessage(this.clock);
  }

  /** What has happened in the world of the game. */
  news(n: PlaceNews): void {
    if (this.ready) this.port?.postMessage({ type: "news", news: frameNews(n, this.faces) });
  }

  /** Nothing covers the game any more, or it is on its way out. Before that nothing has to happen in it. */
  view(yes: boolean): void {
    this.inView = yes;
    if (this.ready) this.port?.postMessage({ type: "view", inView: yes });
  }

  private async sendFace(id: string, address: string): Promise<void> {
    const picture = await this.o.face?.(address).catch(() => null);
    if (!picture) return;
    if (this.ready) this.port?.postMessage({ type: "face", id, picture });
    else this.pictures.set(id, picture);
  }

  resize(): void {
    if (this.ready) this.port?.postMessage({ type: "resize", maxHeight: this.o.maxHeight(), ...this.o.world?.() });
  }

  private fail(): void {
    this.close();
    this.o.onBroken();
  }

  close(): void {
    clearTimeout(this.timer);
    this.port?.postMessage({ type: "close" });
    this.port?.close();
    this.port = null;
    this.ready = false;
    this.el.remove();
  }
}

/** Reads the texts of the addon and makes its frame. Null when it cannot be loaded. */
export async function openFrame(
  addon: AddonListEntry,
  lang: string,
  o: Omit<GameFrameOptions, "src" | "open"> & { me: GuestRef | null; replay?: true }
): Promise<{ frame: GameFrame; strings: Record<string, string> } | null> {
  const base = `/addons/${addon.id}/${addon.version}/`;
  try {
    const res = await fetch(`${base}addon.json`);
    if (!res.ok) return null;
    const all = ((await res.json()) as { strings: Record<string, Record<string, string>> }).strings;
    const strings = { ...all.en, ...localized(all, lang) };
    const { me, replay, ...rest } = o;
    return { frame: new GameFrame({ ...rest, src: base + addon.frontend, open: { me, lang, strings, ...(replay ? { replay } : {}) } }), strings };
  } catch {
    return null;
  }
}
