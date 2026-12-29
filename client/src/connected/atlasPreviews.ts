/**
 * Small pictures of rooms for the world map, cut out so that a room looks like an island.
 *
 * One hidden renderer draws them all, one after the other: the same `Game` and the same
 * `/api/rooms/:id/preview` as the Rooms menu. Each room is drawn on black and on white, and the
 * difference between the two says what is background. The renderer goes when the map has been closed
 * for a while; the pictures stay in memory.
 */
import { Game } from "../game/Game.js";
import { apiUrl } from "../net/apiBase.js";
import type { AtlasRoom } from "./atlasTypes.js";

/** A cut-out island. `aspect`: height for a width of 1. */
export type Island = { image: HTMLCanvasElement; aspect: number };

type Layout = Parameters<Game["applyRoomLayoutSnapshot"]>[0] & { spatial?: boolean };
type Entry = { island: Island | null; version: string; at: number; tries: number };

const WIDTH = 384;
const HEIGHT = 272;
/** Thickness of the ground under a room, in picture pixels. */
const GROUND = 13;
/** Between two rooms, so that the map stays smooth and the server gets no burst. */
const PAUSE_MS = 160;
const REDRAW_AFTER_MS = 30_000;
const RETRIES = 2;
const KEEP_RENDERER_MS = 30_000;
const DAY_MS = 86_400_000;

/** `setRoomSceneBackground` colors of "black" and "white". */
const BLACK = [0x07, 0x0a, 0x0f] as const;
const WHITE = [0xd4, 0xdc, 0xe8] as const;

/** Changes when somebody built in the room, and once a day for the changes the map is not told about. */
export const previewVersion = (room: Pick<AtlasRoom, "builtAt">, now: number): string =>
  `${room.builtAt ?? 0}-${Math.floor(now / DAY_MS)}`;

/** How many pictures are kept, and so how many are ever asked for while the view does not move. */
export const previewLimit = (coarse: boolean): number => (coarse ? 48 : 110);

function surface(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no 2d canvas");
  return [canvas, ctx];
}

/** Turns the two pictures into one with a see-through background, in place of `black`. */
export function cutOut(black: Uint8ClampedArray, white: Uint8ClampedArray): void {
  const span = WHITE.reduce((s, w, i) => s + w - BLACK[i]!, 0);
  for (let i = 0; i < black.length; i += 4) {
    const diff = white[i]! - black[i]! + white[i + 1]! - black[i + 1]! + white[i + 2]! - black[i + 2]!;
    const alpha = Math.min(1, Math.max(0, 1 - diff / span));
    if (alpha < 0.02) {
      black[i + 3] = 0;
      continue;
    }
    for (let c = 0; c < 3; c++) black[i + c] = (black[i + c]! - (1 - alpha) * BLACK[c]!) / alpha;
    black[i + 3] = alpha * 255;
  }
}

/** Crops to what is there and puts ground under it. Null when the picture is empty. */
function toIsland(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): Island | null {
  const { width, height } = canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! < 24) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 - x0 < 8 || y1 - y0 < 8) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const [shadow, sctx] = surface(w, h);
  sctx.drawImage(canvas, -x0, -y0);
  sctx.globalCompositeOperation = "source-in";
  sctx.fillStyle = "#152440";
  sctx.fillRect(0, 0, w, h);
  const [image, out] = surface(w, h + GROUND);
  for (let d = GROUND; d > 0; d--) out.drawImage(shadow, 0, d);
  // A lighter rim just under the floor, where the ground meets the light.
  out.globalCompositeOperation = "source-atop";
  const shade = out.createLinearGradient(0, h * 0.4, 0, h + GROUND);
  shade.addColorStop(0, "rgba(90,130,190,.55)");
  shade.addColorStop(1, "rgba(20,34,60,.1)");
  out.fillStyle = shade;
  out.fillRect(0, 0, w, h + GROUND);
  out.globalCompositeOperation = "source-over";
  out.drawImage(canvas, -x0, -y0);
  return { image, aspect: (h + GROUND) / w };
}

/** The diamond a square floor makes in the picture. */
function diamond(ctx: CanvasRenderingContext2D): void {
  const w = WIDTH * 0.96;
  const h = w * 0.64;
  ctx.beginPath();
  ctx.moveTo(WIDTH / 2, HEIGHT / 2 - h / 2);
  ctx.lineTo(WIDTH / 2 + w / 2, HEIGHT / 2);
  ctx.lineTo(WIDTH / 2, HEIGHT / 2 + h / 2);
  ctx.lineTo(WIDTH / 2 - w / 2, HEIGHT / 2);
  ctx.closePath();
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class AtlasPreviews {
  private readonly done = new Map<string, Entry>();
  private queue: AtlasRoom[] = [];
  private running = false;
  private paused = true;
  private disposed = false;
  private abort = new AbortController();
  private stage: { host: HTMLElement; game: Game } | null = null;
  private stageTimer = 0;
  private broken = false;

  constructor(
    private readonly opts: { token: () => string; limit: number; ready: (roomId: string) => void }
  ) {}

  get(roomId: string): Island | null {
    return this.done.get(roomId)?.island ?? null;
  }

  /** What the map shows now, most wanted first. Replaces the last wish, so nothing piles up. */
  want(rooms: readonly AtlasRoom[]): void {
    this.queue = rooms.filter((r) => r.preview).slice(0, this.opts.limit);
    this.paused = false;
    if (this.abort.signal.aborted) this.abort = new AbortController();
    window.clearTimeout(this.stageTimer);
    void this.run();
  }

  /** Rooms that left the map must not stay behind as a picture. */
  keepOnly(ids: ReadonlySet<string>): void {
    for (const id of this.done.keys()) if (!ids.has(id)) this.done.delete(id);
  }

  /** The map was closed. */
  pause(): void {
    this.paused = true;
    this.queue = [];
    this.abort.abort();
    window.clearTimeout(this.stageTimer);
    this.stageTimer = window.setTimeout(() => this.dropStage(), KEEP_RENDERER_MS);
  }

  dispose(): void {
    this.pause();
    this.disposed = true;
    window.clearTimeout(this.stageTimer);
    this.dropStage();
    this.done.clear();
  }

  private due(room: AtlasRoom): boolean {
    const e = this.done.get(room.id);
    if (!e) return true;
    const now = Date.now();
    if (!e.island) return e.tries > 0 && e.tries < RETRIES && now - e.at > REDRAW_AFTER_MS;
    return e.version !== previewVersion(room, now) && now - e.at > REDRAW_AFTER_MS;
  }

  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (!this.paused && !this.broken) {
        const room = this.queue.find((r) => this.due(r));
        if (!room) break;
        const { signal } = this.abort;
        const drawn = await this.draw(room, signal);
        if (signal.aborted) break;
        const old = this.done.get(room.id);
        this.done.delete(room.id);
        this.done.set(room.id, {
          island: drawn === "none" || drawn === "later" ? (old?.island ?? null) : drawn,
          version: previewVersion(room, Date.now()),
          at: Date.now(),
          // 0: do not ask again.
          tries: drawn === "later" ? (old?.tries ?? 0) + 1 : 0,
        });
        this.trim();
        this.opts.ready(room.id);
        await wait(PAUSE_MS);
      }
    } finally {
      this.running = false;
    }
    // Something new was wished for while the last picture was still being drawn.
    if (!this.paused && !this.broken && this.queue.some((r) => this.due(r))) void this.run();
  }

  private trim(): void {
    const wanted = new Set(this.queue.map((r) => r.id));
    for (const id of this.done.keys()) {
      if (this.done.size <= this.opts.limit) return;
      if (!wanted.has(id)) this.done.delete(id);
    }
  }

  private async draw(room: AtlasRoom, signal: AbortSignal): Promise<Island | "none" | "later"> {
    let layout: Layout;
    try {
      const v = encodeURIComponent(previewVersion(room, Date.now()));
      const res = await fetch(apiUrl(`/api/rooms/${encodeURIComponent(room.id)}/preview?v=${v}`), {
        headers: { authorization: `Bearer ${this.opts.token()}` },
        // The version is in the address: an unchanged room does not reach the server a second time.
        cache: "force-cache",
        signal,
      });
      if (!res.ok) return res.status >= 500 || res.status === 429 ? "later" : "none";
      layout = (await res.json()) as Layout;
    } catch {
      return "later";
    }
    try {
      if (layout.spatial) return room.id === "pixel" ? await this.board(signal) : "none";
      const { game } = this.ensureStage();
      game.applyRoomLayoutSnapshot({ ...layout, joinSpawn: undefined }, { catalogPreview: true });
      game.tick(0);
      // Pictures on billboards and fonts arrive a moment later.
      await wait(120);
      if (signal.aborted) return "later";
      game.tick(0.05);
      const [canvas, ctx] = surface(WIDTH, HEIGHT);
      const shot = (neutral: "black" | "white"): ImageData | null => {
        game.setRoomSceneBackground({ neutral });
        const still = game.captureStill();
        if (!still) return null;
        ctx.clearRect(0, 0, WIDTH, HEIGHT);
        ctx.drawImage(still, 0, 0, WIDTH, HEIGHT);
        return ctx.getImageData(0, 0, WIDTH, HEIGHT);
      };
      const black = shot("black");
      const white = shot("white");
      if (!black || !white) return "later";
      cutOut(black.data, white.data);
      ctx.putImageData(black, 0, 0);
      const corner = (x: number, y: number): boolean => black.data[(y * WIDTH + x) * 4 + 3]! > 127;
      const full = corner(2, 2) && corner(WIDTH - 3, 2) && corner(2, HEIGHT - 3) && corner(WIDTH - 3, HEIGHT - 3);
      if (layout.previewWindow?.reach || full) {
        // The room, or the scenery around it, goes on past the picture: show a clean piece of it.
        ctx.globalCompositeOperation = "destination-in";
        diamond(ctx);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
      }
      return toIsland(canvas, ctx) ?? "none";
    } catch (e) {
      console.warn("[atlas] no room pictures", e);
      // Without WebGL the map is drawn with plain islands.
      if (!this.stage) this.broken = true;
      return "none";
    }
  }

  /** The Pixel board has no floor in its layout; its picture lies on the island instead. */
  private async board(signal: AbortSignal): Promise<Island | "later"> {
    const res = await fetch(apiUrl("/pixels.png"), { signal });
    if (!res.ok) return "later";
    const img = await createImageBitmap(await res.blob());
    const [canvas, ctx] = surface(WIDTH, HEIGHT);
    const w = WIDTH * 0.96;
    const h = w * 0.64;
    ctx.setTransform(w / 2 / img.width, h / 2 / img.width, -w / 2 / img.height, h / 2 / img.height, WIDTH / 2, HEIGHT / 2 - h / 2);
    ctx.drawImage(img, 0, 0);
    ctx.resetTransform();
    img.close();
    return toIsland(canvas, ctx) ?? "later";
  }

  private ensureStage(): { host: HTMLElement; game: Game } {
    if (this.stage) return this.stage;
    if (this.disposed) throw new Error("disposed");
    const host = document.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = `position:fixed;left:-${WIDTH * 4}px;top:0;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;visibility:hidden;pointer-events:none;contain:strict`;
    document.body.append(host);
    try {
      this.stage = { host, game: new Game(host) };
    } catch (e) {
      host.remove();
      throw e;
    }
    return this.stage;
  }

  private dropStage(): void {
    this.stage?.game.dispose();
    this.stage?.host.remove();
    this.stage = null;
  }
}
