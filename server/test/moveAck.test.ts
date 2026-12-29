import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test, { type TestContext } from "node:test";
import type { WebSocket } from "ws";
import { CHAMBER_ROOM_ID } from "../src/roomLayouts.js";
import { addClient } from "../src/rooms.js";

type Msg = { type: string; [k: string]: unknown };

class FakeSocket extends EventEmitter {
  readyState = 1;
  sent: Msg[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Msg);
  }
  close(): void {
    this.emit("close");
  }
}

let wallet = 0;
function join(t: TestContext) {
  const sock = new FakeSocket();
  addClient(CHAMBER_ROOM_ID, sock as unknown as WebSocket, `NQ07 TESTMOVEACK${String(++wallet).padStart(21, "0")}`);
  t.after(() => sock.close());
  const welcome = sock.sent.find((m) => m.type === "welcome")!;
  const self = welcome.self as { x: number; z: number };
  /** What this player hears back on a click. */
  const click = async (extra: object, dx = 3): Promise<Msg[]> => {
    const from = sock.sent.length;
    sock.emit("message", JSON.stringify({ type: "moveTo", x: self.x + dx, z: self.z, layer: 0, ...extra }));
    await Promise.resolve();
    return sock.sent.slice(from).filter((m) => m.type === "moveOrder" || m.type === "moveAck");
  };
  return { sock, welcome, click };
}

test("a click with a number is answered with the walk it started, right after that walk", async (t) => {
  const p = join(t);
  const other = join(t);
  assert.equal(p.welcome.moveAck, true);
  const [order, ack, ...rest] = await p.click({ seq: 5 });
  assert.equal(order?.type, "moveOrder");
  assert.deepEqual(ack, { type: "moveAck", seq: 5, walkId: order!.walkId });
  assert.deepEqual(rest, []);
  assert.equal(other.sock.sent.some((m) => m.type === "moveAck"), false);
});

test("a click that starts no walk is answered without one", async (t) => {
  const p = join(t);
  assert.deepEqual(await p.click({ seq: 6 }, 9999), [{ type: "moveAck", seq: 6 }]);
});

test("a click without a number is not answered", async (t) => {
  const p = join(t);
  assert.deepEqual((await p.click({})).map((m) => m.type), ["moveOrder"]);
});

// The rooms module keeps timers running.
test.after(() => setTimeout(() => process.exit(), 100));
