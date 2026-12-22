import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-day-joins-"));
process.env.EVENT_LOG_DIR = dir;
const { ambientCastJoinsForDay } = await import("../src/ambientCast/dayJoins.js");
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const DAY = "2026-08-21";
const TS = Date.UTC(2026, 7, 21, 12);
const file = path.join(dir, `events-${DAY}.jsonl`);

function line(kind: string, address: string, roomId = "hub", payload?: unknown): string {
  return `${JSON.stringify({ ts: TS, kind, sessionId: "s", address, roomId, payload })}\n`;
}
async function wallets(day = DAY): Promise<string[]> {
  return (await ambientCastJoinsForDay(day)).map((r) => r.address);
}

test("reads joins as the day file grows", async () => {
  assert.deepEqual(await wallets(), [], "no file yet");

  fs.writeFileSync(
    file,
    line("session_start", "NQ01 AAAA") +
      line("chat", "NQ09 CHAT", "hub", { text: '"kind":"session_start"' }) +
      line("session_start", "NQ02 PLAY", "invite-lobby-AB12CD") +
      line("session_start", "NQ01AAAA") +
      "not json\n"
  );
  assert.deepEqual(await wallets(), ["NQ01 AAAA"], "one row per wallet, public rooms only");

  // Same wallet later joins a public room.
  fs.appendFileSync(file, line("session_start", "NQ02 PLAY", "commons"));
  assert.deepEqual(await wallets(), ["NQ01 AAAA", "NQ02 PLAY"]);
});

test("waits for a half-written line", async () => {
  const next = line("session_start", "NQ03 HALF");
  fs.appendFileSync(file, next.slice(0, 30));
  assert.equal((await wallets()).length, 2);
  fs.appendFileSync(file, next.slice(30));
  assert.deepEqual((await wallets()).slice(2), ["NQ03 HALF"]);
});

test("handles lines longer than one read, and concurrent requests", async () => {
  fs.appendFileSync(
    file,
    line("chat_backlog_delivered", "NQ09", "hub", { lines: "é".repeat(400_000) }) +
      line("session_start", "NQ04 AFTER")
  );
  const [a, b] = await Promise.all([wallets(), wallets()]);
  assert.deepEqual(a.slice(3), ["NQ04 AFTER"]);
  assert.deepEqual(a, b);
});

test("starts over when the file is replaced or the day changes", async () => {
  fs.writeFileSync(file, line("session_start", "NQ05 NEW"));
  assert.deepEqual(await wallets(), ["NQ05 NEW"]);
  assert.deepEqual(await wallets("2026-08-22"), []);
});
