import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
// @ts-expect-error Plain script without types.
import { checkFolder } from "../../scripts/addon-check.mjs";
import { ADDONS_DIR } from "../src/communityGames/manifest.js";

const check = checkFolder as (dir: string, name: string) => Promise<string[]>;

test("the games of this repository pass the check", async () => {
  for (const e of fs.readdirSync(ADDONS_DIR, { withFileTypes: true })) {
    if (e.isDirectory() && e.name !== "sdk") assert.deepEqual(await check(path.join(ADDONS_DIR, e.name), e.name), [], e.name);
  }
});

test("each thing a frame may not do is found", async () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "addon-")), "my-game");
  fs.cpSync(path.join(ADDONS_DIR, "template"), dir, { recursive: true });
  const file = path.join(dir, "addon.json");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace('"id": "template"', '"id": "my-game"'));
  assert.deepEqual(await check(dir, "my-game"), []);
  const js = path.join(dir, "frontend/game.js");
  const clean = fs.readFileSync(js, "utf8");
  for (const [code, expected] of [
    ["fetch('/x')", /SEC-04/],
    ["new RTCPeerConnection()", /SEC-04/],
    ["img.src = 'https://example.com/a.png'", /SEC-04/],
    ["eval('1')", /SEC-09/],
    ["import('./x.js')", /SEC-09/],
    ["el.innerHTML = name", /SEC-09/],
    ["localStorage.x = 1", /SEC-03/],
    ["parent.postMessage(1, '*')", /SEC-03/],
    ["location.href = '/x'", /SEC-03/],
    ["// ‮ hidden", /SEC-09/],
    [`const a = "${"x".repeat(500)}"`, /generated/],
  ] as const) {
    fs.writeFileSync(js, `${clean}\n${code}\n`);
    assert.match((await check(dir, "my-game")).join("\n"), expected, code);
  }
  fs.writeFileSync(js, `${clean}\n// Plain words such as fetch or https://example.com in a comment are fine.\n`);
  assert.deepEqual(await check(dir, "my-game"), []);
  fs.writeFileSync(path.join(dir, "frontend/tool.wasm"), "x");
  assert.match((await check(dir, "my-game")).join("\n"), /not served/);
});
