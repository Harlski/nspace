/** A room can have any color behind it; the three names from before still count. */
import assert from "node:assert/strict";
import test from "node:test";

import { normalizeBackgroundNeutralPatch } from "../src/roomRegistry.js";

test("which fixed backgrounds a room takes", () => {
  for (const neutral of ["black", "white", "gray", "#000000", "#1a2b3c", null]) {
    assert.deepEqual(normalizeBackgroundNeutralPatch(neutral), { ok: true, neutral });
  }
  for (const bad of ["red", "#fff", "#12345", "#1234567", "#12345g", "url(x)", 7, {}]) {
    assert.equal(normalizeBackgroundNeutralPatch(bad).ok, false, String(bad));
  }
});
