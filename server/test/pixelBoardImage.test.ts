import { test } from "node:test";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { pixelImplicitFloorColorRgb } from "../src/blockColors.js";
import {
  PIXEL_BOARD_PNG_SCALE,
  PIXEL_BOARD_PNG_MIN_RENDER_INTERVAL_MS,
  getPixelBoardPngCached,
  getPixelBoardPngDimensions,
  invalidatePixelBoardPngCache,
  setPixelBoardColorSource,
} from "../src/pixelBoardImage.js";
import { PIXEL_ROOM_ID, getRoomBaseBounds } from "../src/roomLayouts.js";

test("pixels.png re-encodes at most once per throttle window after paints", async () => {
  const painted = new Map<string, number>();
  setPixelBoardColorSource(() => painted);
  const t0 = 1_000_000;
  const initial = getPixelBoardPngCached(t0);
  const concurrent = getPixelBoardPngCached(t0);
  painted.set("0,0", 0xff0000);
  invalidatePixelBoardPngCache();
  const first = await initial;
  assert.equal((await concurrent).body, first.body);

  // A paint inside the window keeps serving the cached image (same ETag).
  const stale = await getPixelBoardPngCached(t0 + 1_000);
  assert.equal(stale.etag, first.etag);
  assert.equal(stale.body, first.body);

  // Past the window the change shows up with a new ETag.
  const fresh = await getPixelBoardPngCached(t0 + PIXEL_BOARD_PNG_MIN_RENDER_INTERVAL_MS);
  assert.notEqual(fresh.etag, first.etag);
  assert.ok(!fresh.body.equals(first.body));

  // Unchanged board: cached image, no re-encode, whenever asked.
  const again = await getPixelBoardPngCached(t0 + 10 * PIXEL_BOARD_PNG_MIN_RENDER_INTERVAL_MS);
  assert.equal(again.body, fresh.body);
});

const bounds = getRoomBaseBounds(PIXEL_ROOM_ID);

function paintAll(colorAt: (tile: number) => number): Map<string, number> {
  const painted = new Map<string, number>();
  for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) painted.set(`${x},${z}`, colorAt(painted.size));
  }
  return painted;
}

/** Spread-out colors, every one different for i < 2^24. */
const color = (i: number): number => (i * 0x9e3779 + 0x123456) & 0xffffff;

const PALETTE = 3;
const RGB = 2;
const boards: [name: string, colorType: number, painted: Map<string, number>][] = [
  ["empty board", PALETTE, new Map()],
  ...[1, 2, 16, 17, 255, 256, 257].map((n): [string, number, Map<string, number>] =>
    [`${n} colors`, n <= 256 ? PALETTE : RGB, paintAll(i => color(i % n))]),
  ["256 colors, last one on the last tile", PALETTE, paintAll(i => color(i === 249_999 ? 255 : i % 255))],
  ["257 colors, last one on the last tile", RGB, paintAll(i => color(i === 249_999 ? 256 : i % 256))],
  ["every tile a different color", RGB, paintAll(color)],
];

let now = 1_000_000_000;
for (const [name, colorType, painted] of boards) {
  test(`pixels.png shows every tile exactly: ${name}`, async () => {
    setPixelBoardColorSource(() => painted);
    invalidatePixelBoardPngCache();
    now += PIXEL_BOARD_PNG_MIN_RENDER_INTERVAL_MS;
    const { body } = await getPixelBoardPngCached(now);
    assert.equal(body[25], colorType);

    const { width, height } = getPixelBoardPngDimensions();
    const png = PNG.sync.read(body);
    assert.deepEqual([png.width, png.height], [width, height]);
    const expected = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let px = 0; px < width; px++) {
        const x = bounds.minX + Math.floor(px / PIXEL_BOARD_PNG_SCALE);
        const z = bounds.minZ + Math.floor(y / PIXEL_BOARD_PNG_SCALE);
        const rgb = painted.get(`${x},${z}`) ?? pixelImplicitFloorColorRgb(x, z);
        expected.writeUInt32BE(rgb * 256 + 255, (y * width + px) * 4);
      }
    }
    assert.ok(png.data.equals(expected));
  });
}
