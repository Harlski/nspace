import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  getAdminChatMessageDetail,
  queryAdminChatMessages,
  resetAdminChatIndexForTests,
} from "../src/adminChatLog.js";

function writeEvents(logDir: string, day: string, lines: unknown[]): void {
  fs.mkdirSync(logDir, { recursive: true });
  const file = path.join(logDir, `events-${day}.jsonl`);
  fs.writeFileSync(
    file,
    lines.map((l) => JSON.stringify(l)).join("\n") + "\n",
    "utf8"
  );
}

test("queryAdminChatMessages filters by room and wallet", async () => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
  const at = 1_700_000_000_000;
  writeEvents(logDir, "2023-11-14", [
    {
      ts: at,
      kind: "chat",
      sessionId: "s1",
      address: "NQ1111111111111111111111111111111111",
      roomId: "hub",
      payload: {
        text: "hello",
        at,
        displayName: "Alice",
        audienceLive: ["NQ2222222222222222222222222222222222"],
      },
    },
    {
      ts: at + 1000,
      kind: "chat",
      sessionId: "s2",
      address: "NQ3333333333333333333333333333333333",
      roomId: "pixel",
      payload: { text: "other room", at: at + 1000, audienceLive: [] },
    },
  ]);

  const hubOnly = await queryAdminChatMessages({
    logDir,
    fromTs: at - 1,
    toTs: at + 10_000,
    roomId: "hub",
  });
  assert.equal(hubOnly.messages.length, 1);
  assert.equal(hubOnly.messages[0]?.roomId, "hub");

  const walletOnly = await queryAdminChatMessages({
    logDir,
    fromTs: at - 1,
    toTs: at + 10_000,
    wallet: "NQ1111111111111111111111111111111111",
  });
  assert.equal(walletOnly.messages.length, 1);
  assert.equal(walletOnly.messages[0]?.fromAddress, "NQ1111111111111111111111111111111111");
});

test("getAdminChatMessageDetail splits live and backlog audience", async () => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
  const at = 1_700_000_100_000;
  const sender = "NQ1111111111111111111111111111111111";
  const live = "NQ2222222222222222222222222222222222";
  const backlog = "NQ3333333333333333333333333333333333";
  writeEvents(logDir, "2023-11-14", [
    {
      ts: at,
      kind: "chat",
      sessionId: "s1",
      address: sender,
      roomId: "hub",
      payload: {
        text: "hi",
        textOriginal: "bad hi",
        at,
        displayName: "Alice",
        audienceLive: [live],
      },
    },
    {
      ts: at + 5000,
      kind: "chat_backlog_delivered",
      sessionId: "s3",
      address: backlog,
      roomId: "hub",
      payload: {
        lines: [{ at, fromAddress: sender }],
      },
    },
  ]);

  const detail = await getAdminChatMessageDetail({
    logDir,
    roomId: "hub",
    fromAddress: sender,
    at,
  });
  assert.ok(detail);
  assert.equal(detail.text, "hi");
  assert.equal(detail.textOriginal, "bad hi");
  assert.deepEqual(detail.audienceLive, [live]);
  assert.deepEqual(detail.audienceBacklog, [backlog]);
});

test("queryAdminChatMessages returns empty for out-of-range window", async () => {
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
  const at = 1_700_000_000_000;
  writeEvents(logDir, "2023-11-14", [
    {
      ts: at,
      kind: "chat",
      sessionId: "s1",
      address: "NQ1111111111111111111111111111111111",
      roomId: "hub",
      payload: { text: "hello", at, audienceLive: [] },
    },
  ]);

  const out = await queryAdminChatMessages({
    logDir,
    fromTs: at + 100_000,
    toTs: at + 200_000,
  });
  assert.equal(out.messages.length, 0);
});

const A = "NQ1111111111111111111111111111111111";
const B = "NQ2222222222222222222222222222222222";
const C = "NQ3333333333333333333333333333333333";

function chat(at: number, address: string, roomId: string, text: string, extra: Record<string, unknown> = {}) {
  return { ts: at, kind: "chat", sessionId: "s", address, roomId, payload: { text, at, ...extra } };
}

test("whispers are separate from room chat and match either side for a user filter", async () => {
  resetAdminChatIndexForTests();
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
  const at = 1_700_000_000_000;
  writeEvents(logDir, "2023-11-14", [
    chat(at, A, "hub", "public line"),
    {
      ts: at + 1,
      kind: "whisper",
      sessionId: "s",
      address: A,
      roomId: "hub",
      payload: { text: "psst", at: at + 1, fromName: "Alice", toAddress: B, toName: "Bob" },
    },
  ]);
  const window = { logDir, fromTs: at - 1, toTs: at + 10 };
  const room = await queryAdminChatMessages(window);
  assert.deepEqual(room.messages.map((m) => m.text), ["public line"]);
  const whispers = await queryAdminChatMessages({ ...window, kind: "whisper", wallet: B });
  assert.equal(whispers.messages.length, 1);
  assert.equal(whispers.messages[0]?.toAddress, B);
  assert.equal(whispers.messages[0]?.displayName, "Alice");
  const all = await queryAdminChatMessages({ ...window, kind: "all" });
  assert.equal(all.total, 2);
});

test("text search, filtered-only and facets", async () => {
  resetAdminChatIndexForTests();
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
  const at = 1_700_000_000_000;
  writeEvents(logDir, "2023-11-14", [
    chat(at, A, "hub", "Hello there"),
    chat(at + 1, A, "pixel", "***", { textOriginal: "rude" }),
    chat(at + 2, B, "hub", "bye"),
  ]);
  const window = { logDir, fromTs: at - 1, toTs: at + 10 };
  const hits = await queryAdminChatMessages({ ...window, q: "HELLO" });
  assert.deepEqual(hits.messages.map((m) => m.text), ["Hello there"]);
  const byOriginal = await queryAdminChatMessages({ ...window, q: "rude" });
  assert.equal(byOriginal.messages[0]?.hasOriginal, true);
  const filtered = await queryAdminChatMessages({ ...window, filteredOnly: true });
  assert.equal(filtered.total, 1);

  const hub = await queryAdminChatMessages({ ...window, roomId: "hub" });
  assert.equal(hub.total, 2);
  // Room facet ignores the room filter; sender facet honours it.
  assert.deepEqual(hub.facets.rooms, [
    { roomId: "hub", count: 2 },
    { roomId: "pixel", count: 1 },
  ]);
  assert.deepEqual(hub.facets.senders, [
    { wallet: A, count: 1, displayName: null },
    { wallet: B, count: 1, displayName: null },
  ]);
});

test("pagination walks every line once", async () => {
  resetAdminChatIndexForTests();
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
  const at = 1_700_000_000_000;
  writeEvents(
    logDir,
    "2023-11-14",
    Array.from({ length: 7 }, (_, i) => chat(at + Math.floor(i / 2), i % 2 ? A : B, "hub", `m${i}`))
  );
  const seen: string[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 10; i++) {
    const page = await queryAdminChatMessages({ logDir, fromTs: at - 1, toTs: at + 10, limit: 3, cursor });
    seen.push(...page.messages.map((m) => m.text));
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  assert.equal(seen.length, 7);
  assert.equal(new Set(seen).size, 7);
});

test("appended lines are picked up without re-reading, partial tail waits", async () => {
  resetAdminChatIndexForTests();
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
  const at = 1_700_000_000_000;
  writeEvents(logDir, "2023-11-14", [chat(at, A, "hub", "first")]);
  const window = { logDir, fromTs: at - 1, toTs: at + 10 };
  assert.equal((await queryAdminChatMessages(window)).total, 1);
  const file = path.join(logDir, "events-2023-11-14.jsonl");
  const line = JSON.stringify(chat(at + 1, B, "hub", "second"));
  fs.appendFileSync(file, line.slice(0, 20));
  assert.equal((await queryAdminChatMessages(window)).total, 1);
  fs.appendFileSync(file, line.slice(20) + "\n");
  const out = await queryAdminChatMessages(window);
  assert.deepEqual(out.messages.map((m) => m.text), ["second", "first"]);
});

test("message detail includes surrounding room lines", async () => {
  resetAdminChatIndexForTests();
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
  const at = 1_700_000_000_000;
  writeEvents(logDir, "2023-11-14", [
    chat(at, A, "hub", "before"),
    chat(at + 1, C, "pixel", "elsewhere"),
    chat(at + 2, B, "hub", "target"),
    chat(at + 3, A, "hub", "after"),
  ]);
  const detail = await getAdminChatMessageDetail({ logDir, roomId: "hub", fromAddress: B, at: at + 2 });
  assert.ok(detail);
  assert.deepEqual(detail.context.map((m) => m.text), ["before", "target", "after"]);
});

/** A day several scan slices long: multi-byte chat between filler lines, and one line longer than a slice. */
function writeBigDay(logDir: string, at: number): string[] {
  const texts: string[] = [];
  const records: unknown[] = [];
  const say = (text: string) => {
    records.push(chat(at + texts.length, texts.length % 2 ? A : B, "hub", text));
    texts.push(text);
  };
  for (let i = 0; i < 3000; i++) {
    say(`m${i} ${"é😀漢".repeat(i % 60)}.`);
    records.push({ ts: at, kind: "claim_block", roomId: "hub", address: A, payload: { pad: "漢".repeat(i % 97) } });
    if (i === 1500) say(`long ${"漢".repeat(150_000)}`);
  }
  writeEvents(logDir, "2023-11-14", records);
  return texts;
}

async function allTexts(window: { logDir: string; fromTs: number; toTs: number }): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await queryAdminChatMessages({ ...window, limit: 200, cursor });
    out.push(...page.messages.map((m) => m.text));
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return out.reverse();
}

const turn = () => new Promise<void>((r) => setImmediate(r));

test("a day longer than one scan slice is indexed completely while the event loop keeps turning", async () => {
  resetAdminChatIndexForTests();
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
  const at = 1_700_000_000_000;
  const texts = writeBigDay(logDir, at);
  const file = path.join(logDir, "events-2023-11-14.jsonl");
  const last = JSON.stringify(chat(at + 5000, B, "hub", "last"));
  fs.appendFileSync(file, last.slice(0, -5));
  const window = { logDir, fromTs: at - 1, toTs: at + 9000 };

  let done = false;
  const scan = queryAdminChatMessages(window).finally(() => (done = true));
  // Wait until lines are being indexed, then finish the torn line and start a second reader.
  for (let i = 0; i < 5; i++) await turn();
  assert.equal(done, false, "the scan yields between slices");
  fs.appendFileSync(file, last.slice(-5) + "\n");
  const second = queryAdminChatMessages(window);
  // Neither reader sees a half-built index.
  assert.ok((await scan).total >= texts.length);
  assert.ok((await second).total >= texts.length);
  assert.deepEqual(await allTexts(window), [...texts, "last"]);
});

for (const change of ["cut short", "deleted"]) {
  test(`a day ${change} during its scan ends the scan, and the next query starts over`, async () => {
    resetAdminChatIndexForTests();
    const logDir = fs.mkdtempSync(path.join(os.tmpdir(), "chat-log-"));
    const at = 1_700_000_000_000;
    const texts = writeBigDay(logDir, at);
    const file = path.join(logDir, "events-2023-11-14.jsonl");
    const window = { logDir, fromTs: at - 1, toTs: at + 9000 };
    const scan = queryAdminChatMessages(window);
    for (let i = 0; i < 5; i++) await turn();
    if (change === "deleted") fs.unlinkSync(file);
    else fs.truncateSync(file, 200_000);
    assert.ok((await scan).total <= texts.length);
    writeEvents(logDir, "2023-11-14", [chat(at, A, "hub", "fresh")]);
    assert.deepEqual(await allTexts(window), ["fresh"]);
  });
}
