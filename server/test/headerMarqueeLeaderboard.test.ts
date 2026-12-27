import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-marquee-"));
process.env.LOGIN_STREAK_STORE_FILE = path.join(dir, "streaks.json");
process.env.PLAYER_PROFILE_STORE_FILE = path.join(dir, "profiles.json");
const { getMarqueeLeaderboard, MARQUEE_LEADERBOARD_TTL_MS } = await import(
  "../src/headerMarqueeLeaderboard.js"
);
const { nimiqIdenticonDataUrl } = await import("../src/nimiqIdenticonServer.js");
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const A = "NQ3737NM361M3H8A4P7TR2P94JTNRGY771NX";
const B = "NQ0700000000000000000000000000000000";
const C = "NQ8011111111111111111111111111111111";

function writeStreaks(days: Record<string, number>): void {
  const streaks = Object.fromEntries(
    Object.entries(days).map(([w, streakDays]) => [
      w,
      { streakDays, lastLoginDayUtc: "2026-08-21", updatedAt: 1 },
    ])
  );
  fs.writeFileSync(process.env.LOGIN_STREAK_STORE_FILE!, JSON.stringify({ streaks }));
}

test("shares rows until they expire and tells equal names apart", async () => {
  writeStreaks({ [A]: 3, [B]: 9, [C]: 5 });
  const profile = (customUsername: string) => ({ message: "", updatedAt: 1, customUsername });
  fs.writeFileSync(
    process.env.PLAYER_PROFILE_STORE_FILE!,
    JSON.stringify({ profiles: { [A]: profile("Same"), [B]: profile("Same"), [C]: profile("Other") } })
  );

  const [rows, sameBuild] = await Promise.all([getMarqueeLeaderboard(0), getMarqueeLeaderboard(0)]);
  assert.equal(rows, sameBuild);
  assert.deepEqual(rows.map((r) => [r.walletId, r.streakDays]), [[B, 9], [C, 5], [A, 3]]);
  assert.equal(rows[1]!.displayLabel, "Other");
  assert.match(rows[0]!.displayLabel, /^Same \(.+\)$/);
  assert.notEqual(rows[0]!.displayLabel, rows[2]!.displayLabel);
  assert.ok(rows.every((r) => r.identicon.startsWith("data:image/svg+xml;base64,")));

  writeStreaks({ [A]: 30 });
  assert.equal(await getMarqueeLeaderboard(MARQUEE_LEADERBOARD_TTL_MS - 1), rows);
  const fresh = await getMarqueeLeaderboard(MARQUEE_LEADERBOARD_TTL_MS);
  assert.deepEqual(fresh.map((r) => r.streakDays), [30]);
});

test("draws each identicon once and yields between them", async () => {
  assert.equal(await nimiqIdenticonDataUrl(A), await nimiqIdenticonDataUrl(A));

  let turns = 0;
  let counting = true;
  const count = (): void => {
    turns++;
    if (counting) setImmediate(count);
  };
  setImmediate(count);
  const drawn = await Promise.all(["NQ11 X", "NQ12 Y", "NQ13 Z"].map((w) => nimiqIdenticonDataUrl(w)));
  counting = false;
  assert.equal(new Set(drawn).size, 3);
  assert.ok(turns >= 3, `the event loop ran between draws (${turns} turns)`);
});

test("the identicon bytes do not depend on the server process", async () => {
  for (const wallet of [A, B, C]) {
    const svg = Buffer.from((await nimiqIdenticonDataUrl(wallet)).split(",")[1]!, "base64").toString();
    assert.match(svg, /<clipPath id="hexagon-clip-0">/);
    assert.match(svg, /<g clip-path="url\(#hexagon-clip-0\)">/);
  }
});
