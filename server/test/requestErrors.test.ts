import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";
import { signSession } from "../src/auth.js";

// The real server in a copy of its folder: an error that ends the process only shows there.
const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.join(serverDir, "..");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "request-errors-"));
const secret = "request-errors-test-secret";
/** Valid JSON that `String()` cannot turn into text. */
const NOT_TEXT = { toString: 1 };
let child: ChildProcess;
let base = "";

before(async () => {
  fs.cpSync(path.join(serverDir, "src"), path.join(root, "server", "src"), { recursive: true });
  fs.copyFileSync(path.join(serverDir, "package.json"), path.join(root, "server", "package.json"));
  for (const dir of ["node_modules", "packages", "addons"]) {
    fs.symlinkSync(fs.realpathSync(path.join(repo, dir)), path.join(root, dir));
  }
  child = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), "src/index.ts"], {
    cwd: path.join(root, "server"),
    env: { PATH: process.env.PATH, HOME: root, HOST: "127.0.0.1", PORT: "0", JWT_SECRET: secret },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  base = await new Promise<string>((resolve, reject) => {
    const onData = (d: Buffer): void => {
      log += d;
      const port = /listening on \S*?:(\d+)/.exec(log)?.[1];
      if (port) resolve(`127.0.0.1:${port}`);
    };
    child.stdout!.on("data", onData);
    child.stderr!.on("data", onData);
    child.on("exit", () => reject(new Error(`server did not start:\n${log}`)));
  });
});

after(() => {
  child?.kill("SIGKILL");
  fs.rmSync(root, { recursive: true, force: true });
});

async function stillUp(): Promise<void> {
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(child.exitCode, null, "the server stopped");
  assert.equal((await fetch(`http://${base}/api/login-scene`)).status, 200);
}

async function join(
  wallet = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000",
  username = "tester"
): Promise<WebSocket> {
  const token = signSession(wallet, secret);
  await fetch(`http://${base}/api/player-profile/username`, {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ username }),
  });
  const ws = new WebSocket(`ws://${base}/ws?token=${token}`);
  return new Promise((resolve, reject) => {
    ws.on("message", (raw) => JSON.parse(String(raw)).type === "welcome" && resolve(ws));
    ws.on("close", (code, why) => reject(new Error(`closed ${code} ${why}`)));
    ws.on("error", reject);
  });
}

test("an async route that fails answers 500 and the server goes on", async () => {
  const query = await fetch(`http://${base}/api/admin/rooms/x/thumbnail.png?token[toString]=1`);
  assert.equal(query.status, 500);
  const body = await fetch(`http://${base}/api/auth/verify`, {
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
