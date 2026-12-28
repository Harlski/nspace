import assert from "node:assert/strict";
import test from "node:test";
import type { WebSocket } from "ws";
import { join, server } from "./isolatedServer.js";

/** Valid JSON that `String()` cannot turn into text. */
const NOT_TEXT = { toString: 1 };

async function stillUp(): Promise<void> {
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(server.child.exitCode, null, "the server stopped");
  assert.equal((await fetch(`http://${server.host}/api/login-scene`)).status, 200);
}

test("an async route that fails answers 500 and the server goes on", async () => {
  const query = await fetch(`http://${server.host}/api/admin/rooms/x/thumbnail.png?token[toString]=1`);
  assert.equal(query.status, 500);
  const body = await fetch(`http://${server.host}/api/auth/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nonce: NOT_TEXT }),
  });
  assert.equal(body.status, 500);
  await stillUp();
});

test("a game message that fails is dropped and the player stays connected", async () => {
  const ws = await join();
  ws.send(JSON.stringify({ type: "chat", text: NOT_TEXT }));
  ws.send(JSON.stringify({ type: "whisper", text: NOT_TEXT, toName: NOT_TEXT }));
  ws.send(JSON.stringify({ type: "removeSignboard", signboardId: NOT_TEXT }));
  const pong = new Promise((resolve) =>
    ws.on("message", (raw) => JSON.parse(String(raw)).type === "clientPong" && resolve(true))
  );
  ws.send(JSON.stringify({ type: "clientPing", id: 1 }));
  assert.equal(await Promise.race([pong, new Promise((r) => setTimeout(r, 3_000, false))]), true);
  await stillUp();
  ws.terminate();
});

/** A `clientPing` of exactly `bytes`. The server answers it with `clientPong`. */
function pingOf(bytes: number): string {
  const ping = JSON.stringify({ type: "clientPing", id: 1, fill: "" });
  return ping.replace('""', `"${"x".repeat(bytes - ping.length)}"`);
}

/** What comes first: the answer to the ping, or the close code. */
function answerOrClose(ws: WebSocket): Promise<unknown> {
  return new Promise((resolve) => {
    ws.on("message", (raw) => JSON.parse(String(raw)).type === "clientPong" && resolve("answered"));
    ws.on("close", resolve);
  });
}

const LIMIT = 64 * 1024;

test("a message of the largest size is answered, packed or not", async () => {
  const ws = await join();
  for (const compress of [false, true]) {
    const outcome = answerOrClose(ws);
    ws.send(pingOf(LIMIT), { compress });
    assert.equal(await outcome, "answered");
  }
  ws.terminate();
});

test("a message over the largest size closes only its own connection", async () => {
  const other = await join("NQ17 1111 1111 1111 1111 1111 1111 1111 1111", "other");
  const send: Record<string, (ws: WebSocket) => void> = {
    whole: (ws) => ws.send(pingOf(LIMIT + 1), { compress: false }),
    packed: (ws) => ws.send(pingOf(LIMIT + 1), { compress: true }),
    "in pieces": (ws) => {
      const text = pingOf(LIMIT + 1);
      ws.send(text.slice(0, 40_000), { fin: false, compress: false });
      ws.send(text.slice(40_000), { fin: true, compress: false });
    },
  };
  for (const [how, go] of Object.entries(send)) {
    const ws = await join();
    const outcome = answerOrClose(ws);
    go(ws);
    assert.equal(await outcome, 1009, how);
  }
  const outcome = answerOrClose(other);
  other.send(pingOf(100));
  assert.equal(await outcome, "answered");
  other.terminate();
  // The same player can come straight back.
  (await join()).terminate();
  await stillUp();
});

test("data that is not WebSocket traffic closes only that connection", async () => {
  const ws = await join();
  const closed = new Promise((resolve) => ws.on("close", resolve));
  (ws as unknown as { _socket: { write(b: Buffer): void } })._socket.write(Buffer.from([0xff, 0xff, 0xff, 0xff]));
  await closed;
  await stillUp();
});
