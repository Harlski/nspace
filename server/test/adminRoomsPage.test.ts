import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { adminLandPageHtml } from "../src/adminLandPage.js";
import { adminRoomsPageHtml } from "../src/adminRoomsPage.js";
import { adminSettingsPageHtml } from "../src/adminSettingsPage.js";

/** Page scripts live in template strings, so the type-check never sees a stray line break in one. */
for (const [name, html] of Object.entries({ rooms: adminRoomsPageHtml, settings: adminSettingsPageHtml, land: adminLandPageHtml })) {
  test(`admin ${name} page scripts parse`, () => {
    const scripts = [...html().matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length > 0);
    for (const [, code] of scripts) assert.doesNotThrow(() => new vm.Script(code!));
  });
}
