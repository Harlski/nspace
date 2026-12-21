import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { PIXEL_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

type ColorSource = () => ReadonlyMap<string, number>;

/** PNG pixels per world tile (2 = 1000×1000 image for a 500×500 board). */
export const PIXEL_BOARD_PNG_SCALE = 2;

const bounds = getRoomBaseBounds(PIXEL_ROOM_ID);
const TILES_X = bounds.maxX - bounds.minX + 1;
const TILES_Z = bounds.maxZ - bounds.minZ + 1;
const WIDTH = TILES_X * PIXEL_BOARD_PNG_SCALE;
const HEIGHT = TILES_Z * PIXEL_BOARD_PNG_SCALE;

/** Coalesce paints and polling clients into at most one render per window. */
export const PIXEL_BOARD_PNG_MIN_RENDER_INTERVAL_MS = 10_000;

let colorSource: ColorSource = () => new Map();
let cachedPng: Buffer | null = null;
let cacheVersion = -1;
let boardVersion = 0;
let lastRenderAt = 0;

export function setPixelBoardColorSource(source: ColorSource): void {
  colorSource = source;
}

/** Marks the board changed; the next request past the throttle window re-encodes. */
export function invalidatePixelBoardPngCache(): void {
  boardVersion++;
}

type BoardImage = { body: Buffer; etag: string };
let rendering: Promise<BoardImage> | undefined;

function renderPixelBoardPng(): Promise<Buffer> {
  const entry = fileURLToPath(import.meta.url).endsWith(".ts")
    ? "./pixelBoardWorker.ts" : "./pixelBoardWorker.js";
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(entry, import.meta.url), {
      workerData: { bounds, width: WIDTH, height: HEIGHT, scale: PIXEL_BOARD_PNG_SCALE, painted: colorSource() },
    });
    worker.once("message", (bytes: Uint8Array) => resolve(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
    worker.once("error", reject);
    worker.once("exit", code => reject(new Error("Pixel renderer exited without an image: " + code)));
  });
}

export async function getPixelBoardPngCached(now: number = Date.now()): Promise<BoardImage> {
  if (cachedPng && (cacheVersion === boardVersion ||
      now - lastRenderAt < PIXEL_BOARD_PNG_MIN_RENDER_INTERVAL_MS)) {
    return { body: cachedPng, etag: `"${cacheVersion}"` };
  }
  if (!rendering) {
    const version = boardVersion;
    rendering = renderPixelBoardPng().then(body => {
      cachedPng = body;
      cacheVersion = version;
      lastRenderAt = now;
      return { body, etag: `"${version}"` };
    }).finally(() => { rendering = undefined; });
  }
  return rendering;
}

export function getPixelBoardPngDimensions(): { width: number; height: number } {
  return { width: WIDTH, height: HEIGHT };
}
