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

/** Long enough for a few server ticks, also on a busy computer. */
const ticks = (): Promise<void> => new Promise((r) => setTimeout(r, 160));
let wallet = 0;

/** A player who walks and another one who watches, in the same room. */
function two(t: TestContext) {
  // Only the clock: the server's own timers keep running.
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const join = () => {
    const sock = new FakeSocket();
    const address = `NQ07 TESTSTOPHERE${String(++wallet).padStart(20, "0")}`;
    addClient(CHAMBER_ROOM_ID, sock as unknown as WebSocket, address);
    t.after(() => sock.close());
    const self = sock.sent.find((m) => m.type === "welcome")!.self as { x: number; z: number };
    return { sock, address, self };
  };
  const me = join();
  const other = join();
  const walkTo = (x: number, z = me.self.z): void => {
    me.sock.emit("message", JSON.stringify({ type: "moveTo", x, z, layer: 0 }));
  };
  /** What the other player hears about me: where each walk ends, and where I was stopped. */
  const heard = (): (number | string)[] => {
    const seen = new Set<string>();
    return other.sock.sent
      .filter((m) => m.address === me.address && (m.type === "moveOrder" || m.type === "moveAbort"))
      .filter((m) => !seen.has(`${m.type}${m.walkId}`) && seen.add(`${m.type}${m.walkId}`))
      .map((m) =>
        m.type === "moveOrder" ? (m.path as { x: number }[]).at(-1)!.x - me.self.x : `stop ${(m.x as number) - me.self.x}`
      );
  };
  /** Where a player who enters now is told that I am. */
  const truth = (): number => {
    const late = join();
    const others = late.sock.sent.find((m) => m.type === "welcome")!.others as { address: string; x: number }[];
    const x = others.find((p) => p.address === me.address)!.x - me.self.x;
    late.sock.close();
    return x;
  };
  return { ...me, other, walkTo, heard, truth };
}

test("a click on the tile being crossed ends the walk in its middle, for everybody", async (t) => {
  const p = two(t);
  p.walkTo(p.self.x + 5);
  t.mock.timers.tick(330); // 1.65 tiles on the way
  p.walkTo(p.self.x + 2);
  assert.deepEqual(p.heard(), [5, 2]);
  t.mock.timers.tick(400);
  await ticks();
  assert.equal(p.truth(), 2);
});

test("standing in the middle of the clicked tile, nothing is sent", async (t) => {
  const p = two(t);
  p.walkTo(p.self.x);
  await ticks();
  assert.deepEqual(p.heard(), []);
});

test("a walk that has not left the middle yet is stopped there, for everybody", (t) => {
  const p = two(t);
  p.walkTo(p.self.x + 5);
  p.walkTo(p.self.x);
  assert.deepEqual(p.heard(), [5, "stop 0"]);
});

test("three quick clicks count, then one per 120 ms, whatever is refused in between", (t) => {
  const p = two(t);
  const goals = [2, 3, 1, 4, 5];
  for (const g of goals) p.walkTo(p.self.x + g);
  assert.deepEqual(p.heard(), [2, 3, 1]);
  // Ten more clicks within 100 ms do not bring the next one any closer.
  for (let i = 0; i < 10; i++) {
    t.mock.timers.tick(10);
    p.walkTo(p.self.x + 6);
  }
  assert.deepEqual(p.heard(), [2, 3, 1]);
  t.mock.timers.tick(20);
  p.walkTo(p.self.x + 4);
  assert.deepEqual(p.heard(), [2, 3, 1, 4]);
});

// The rooms module keeps timers running.
test.after(() => setTimeout(() => process.exit(), 100));
