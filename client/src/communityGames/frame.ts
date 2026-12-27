/**
 * The closed frame that holds a community game, and the only way in or out of it.
 * Nothing that comes from the frame is trusted: it can ask for a move and for a height.
 */
import type { GameState, Ref } from "./types.js";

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

/** A message from the frame, or null for anything it may not say. */
export function readFrameMessage(
  data: unknown
): { type: "ready" } | { type: "height"; height: number } | { type: "call"; id: number; fn: string; args: unknown } | null {
  if (!data || typeof data !== "object") return null;
  const m = data as Record<string, unknown>;
  if (m.type === "ready") return { type: "ready" };
  if (m.type === "height" && typeof m.height === "number" && Number.isFinite(m.height)) return { type: "height", height: m.height };
  if (m.type === "call" && Number.isSafeInteger(m.id) && typeof m.fn === "string" && /^[a-z]+\.[a-zA-Z]{1,32}$/.test(m.fn)) {
    // Space's own functions, such as leaving the game, are not for the frame.
    if (/^(invite|game)\./.test(m.fn)) return null;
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

export type GameFrameOptions = {
  src: string;
  title: string;
  open: { me: Ref | null; lang: string; strings: Record<string, string> };
  maxHeight: () => number;
  /** Resolves to why the move was refused, or null. */
  onCall: (fn: string, args: unknown) => Promise<string | null>;
  /** It did not load, or it went somewhere else. The bridge is closed by then. */
  onBroken: () => void;
};

export class GameFrame {
  readonly el: HTMLIFrameElement;
  private port: MessagePort | null = null;
  private ready = false;
  private loads = 0;
  private last: GameState | null = null;
  private readonly timer: ReturnType<typeof setTimeout>;

  constructor(private readonly o: GameFrameOptions) {
    const el = document.createElement("iframe");
    el.className = "game-panel__frame";
    el.title = o.title;
    el.setAttribute("sandbox", "allow-scripts");
    el.setAttribute("allow", "");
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
      this.port?.postMessage({ type: "open", apiVersion: "1", theme: FRAME_THEME, maxHeight: this.o.maxHeight(), ...this.o.open });
      if (this.last) this.show(this.last);
    } else if (m.type === "height") {
      this.el.style.height = `${Math.min(this.o.maxHeight(), Math.max(MIN_HEIGHT, Math.ceil(m.height)))}px`;
    } else {
      const port = this.port;
      void this.o.onCall(m.fn, m.args).then((reason) => port?.postMessage({ type: "result", id: m.id, reason }));
    }
  }

  show(s: GameState): void {
    this.last = s;
    if (this.ready) this.port?.postMessage({ type: "state", state: frameState(s) });
  }

  resize(): void {
    if (this.ready) this.port?.postMessage({ type: "resize", maxHeight: this.o.maxHeight() });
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
