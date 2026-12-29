import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { WebSocket } from "ws";
import { signSession } from "../src/auth.js";
import { startRealServer, type RealServer } from "./realServer.js";

// The socket a player opens before their game is ready waits, and lets nobody in, until `enter` arrives.
let server: RealServer;
before(async () => {
  server = await startRealServer("entry-socket");
});
after(() => server?.stop());

type Msg = { type: string; [k: string]: unknown };
type Client = { ws: WebSocket; got: Msg[]; closed: Promise<number>; saw: (type: string) => Promise<Msg> };

function connect(path: string): Client {
  const ws = new WebSocket(`ws://${server.host}${path}`);
  const got: Msg[] = [];
  const waiting: { type: string; done: (m: Msg) => void }[] = [];
  ws.on("message", (raw) => {
    const msg = JSON.parse(String(raw)) as Msg;
    got.push(msg);
    for (const w of waiting) if (w.type === msg.type) w.done(msg);
  });
  ws.on("error", () => {});
  return {
    ws,
    got,
    closed: new Promise((resolve) => ws.on("close", resolve)),
    saw: (type) => new Promise((done) => {
      const before = got.find((m) => m.type === type);
      if (before) done(before);
      else waiting.push({ type, done });
    }),
  };
}

const wallet = (n: number): string => `NQ07 0000 0000 0000 0000 0000 0000 0000 000${n}`;

async function tokenFor(n: number, named = true): Promise<string> {
  const token = signSession(wallet(n), server.secret);
  if (named) {
    const res = await fetch(`http://${server.host}/api/player-profile/username`, {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ username: `tester${n}` }),
    });
    assert.equal(res.status, 200);
  }
  return token;
}

const opened = (c: Client): Promise<void> => new Promise((r) => c.ws.once("open", r));
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const enter = (c: Client, query = "room=chamber&resume=1&win=w&try=1"): void =>
  c.ws.send(JSON.stringify({ type: "enter", query }));
const joinsOf = (c: Client, n: number): number =>
  c.got.filter((m) => m.type === "playerJoined" && (m.player as { address: string }).address === wallet(n)).length;

test("the player is nowhere until they enter, and then in the game once", async () => {
  const watcher = connect(`/ws?token=${await tokenFor(1)}`);
  await watcher.saw("welcome");
  const token = await tokenFor(2);
  const me = connect(`/ws/enter?token=${token}`);
  await opened(me);
  await pause(300);
  assert.deepEqual(me.got, []);
  assert.equal(joinsOf(watcher, 2), 0);

  enter(me);
  me.ws.send(JSON.stringify({ type: "clientPing", id: 7 }));
  const welcome = await me.saw("welcome");
  assert.equal((welcome.self as { address: string }).address, wallet(2));
  assert.equal(welcome.roomId, "chamber");
  // What follows in the same breath is not lost.
  assert.equal((await me.saw("clientPong")).id, 7);
  await pause(100);
  assert.equal(joinsOf(watcher, 2), 1);
  assert.deepEqual(me.got.slice(0, 2).map((m) => m.type), ["bigMessageNext", "welcome"]);
  me.ws.terminate();
  watcher.ws.terminate();
});

test("the player's other window plays on until this one goes in", async () => {
  const token = await tokenFor(3);
  const first = connect(`/ws?token=${token}&win=a`);
  await first.saw("welcome");
  const second = connect(`/ws/enter?token=${token}`);
  await opened(second);
  await pause(200);
  assert.equal(first.ws.readyState, WebSocket.OPEN);
  enter(second, "room=chamber&win=b&try=1");
  assert.equal(await first.closed, 4010);
  await second.saw("welcome");
  second.ws.terminate();
});

test("a wallet without a name is refused as it enters, and a bad session at once", async () => {
  const nameless = connect(`/ws/enter?token=${await tokenFor(4, false)}`);
  await opened(nameless);
  enter(nameless);
  assert.equal(await nameless.closed, 4009);
  // The query cannot bring another session along.
  const swapped = connect(`/ws/enter?token=${await tokenFor(4, false)}`);
  await opened(swapped);
  enter(swapped, `room=chamber&token=${await tokenFor(5)}`);
  assert.equal(await swapped.closed, 4009);
  assert.equal(await connect("/ws/enter?token=nonsense").closed, 4001);
});

test("one socket waits for each account, and one that was given up lets nobody in", async () => {
  const watcher = connect(`/ws?token=${await tokenFor(1)}`);
  await watcher.saw("welcome");
  const token = await tokenFor(6);
  const first = connect(`/ws/enter?token=${token}`);
  await opened(first);
  // Not reading: the client has not heard yet that the server gave it up.
  first.ws.pause();
  const second = connect(`/ws/enter?token=${token}`);
  await opened(second);
  await pause(100);
  enter(first);
  await pause(300);
  assert.equal(joinsOf(watcher, 6), 0);
  first.ws.resume();
  assert.equal(await first.closed, 4011);

  second.ws.send(JSON.stringify({ type: "chat", text: "hello" }));
  assert.equal(await second.closed, 4011);
  assert.equal(joinsOf(watcher, 6), 0);
  watcher.ws.terminate();
});
