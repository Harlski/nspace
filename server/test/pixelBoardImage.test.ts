import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PIXEL_BOARD_PNG_MIN_RENDER_INTERVAL_MS,
  getPixelBoardPngCached,
  invalidatePixelBoardPngCache,
  setPixelBoardColorSource,
} from "../src/pixelBoardImage.js";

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
