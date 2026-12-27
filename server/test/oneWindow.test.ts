import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import type { WebSocket } from "ws";

import { _resetInviteStoreForTests, createInvite, getInviteBySlug } from "../src/directInvite/store.js";
import { CHAMBER_ROOM_ID, HUB_ROOM_ID } from "../src/roomLayouts.js";
import {
  WS_OPENED_ELSEWHERE,
  addClient,
  claimAccountForWindow,
  getWalletCurrentRoomId,
  resolveResumeLogin,
} from "../src/rooms.js";

class FakeSocket extends EventEmitter {
  readyState = 1;
  closedWith: number | null = null;
  sent: { type: string; [k: string]: unknown }[] = [];
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  /** Like a real socket: the close event comes later. */
  close(code?: number): void {
    this.readyState = 2;
    this.closedWith ??= code ?? 1005;
  }
  gone(): void {
    this.readyState = 3;
    this.emit("close");
  }
}

function open(
  address: string,
  windowId: string | null,
  o: { room?: string; attempt?: number; auto?: boolean; stream?: boolean; at?: { x: number; z: number } } = {}
): FakeSocket | null {
  const roomId = o.room ?? CHAMBER_ROOM_ID;
  const ok = claimAccountForWindow(address, {
    windowId, attempt: o.attempt, autoReconnect: o.auto === true, streamObserver: o.stream === true, roomId,
  });
  if (!ok) return null;
  const sock = new FakeSocket();
  addClient(roomId, sock as unknown as WebSocket, address, o.at, { windowId, attempt: o.attempt, streamObserver: o.stream });
  return sock;
}

test("a second window takes over, and closing the first leaves the player in the game", () => {
  const who = "NQ07 ONEWINDOW000000000000000000001";
  const first = open(who, "a", { at: { x: 3, z: 2 } })!;
  const second = open(who, "b", { room: HUB_ROOM_ID })!;
  assert.equal(first.closedWith, WS_OPENED_ELSEWHERE);
  assert.equal(second.closedWith, null);
  assert.equal(getWalletCurrentRoomId(who), HUB_ROOM_ID);
  first.gone();
  assert.equal(getWalletCurrentRoomId(who), HUB_ROOM_ID);
  second.gone();
  assert.equal(getWalletCurrentRoomId(who), null);
});

test("the first window's place is known before the second one resumes", () => {
  const who = "NQ07 ONEWINDOW000000000000000000002";
  open(who, "a", { at: { x: 3, z: 2 } });
  assert.ok(claimAccountForWindow(who, { windowId: "b", autoReconnect: false, streamObserver: false, roomId: CHAMBER_ROOM_ID }));
  const { roomId, spawn } = resolveResumeLogin(who);
  assert.deepEqual([roomId, spawn.x, spawn.z], [CHAMBER_ROOM_ID, 3, 2]);
});

test("messages from the old window no longer reach the player", async () => {
  const who = "NQ07 ONEWINDOW000000000000000000003";
  const first = open(who, "a")!;
  const second = open(who, "b")!;
  const before = second.sent.length;
  const beforeFirst = first.sent.length;
  first.emit("message", JSON.stringify({ type: "chat", text: "hello there" }));
  first.emit("message", JSON.stringify({ type: "clientPing", id: 1 }));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(second.sent.length, before);
  assert.equal(first.sent.length, beforeFirst);
  second.gone();
});

test("reconnecting by itself never pushes another window out, but does replace its own dead socket", () => {
  const who = "NQ07 ONEWINDOW000000000000000000004";
  open(who, "a");
  const second = open(who, "b")!;
  assert.equal(open(who, "a", { auto: true }), null);
  assert.equal(second.closedWith, null);
  const again = open(who, "b", { auto: true });
  assert.ok(again);
  second.gone();
  assert.equal(getWalletCurrentRoomId(who), CHAMBER_ROOM_ID);
  again.gone();
});

test("an attempt that arrives after a newer one of the same window does not replace it", () => {
  const who = "NQ07 ONEWINDOW000000000000000000008";
  const newer = open(who, "a", { attempt: 5, auto: true })!;
  assert.equal(open(who, "a", { attempt: 4, auto: true }), null);
  assert.equal(newer.closedWith, null);
  assert.equal(getWalletCurrentRoomId(who), CHAMBER_ROOM_ID);
  // The next one does, and so does another window, whose own count starts low.
  const next = open(who, "a", { attempt: 6 })!;
  assert.equal(newer.closedWith, WS_OPENED_ELSEWHERE);
  const other = open(who, "b", { attempt: 1 })!;
  assert.equal(next.closedWith, WS_OPENED_ELSEWHERE);
  other.gone();
});

test("a tab from before this existed is told to reload", () => {
  const who = "NQ07 ONEWINDOW000000000000000000005";
  const old = open(who, null)!;
  const now = open(who, "b")!;
  assert.equal(old.closedWith, 4001);
  now.gone();
});

test("a stream window and a game window can be open together", () => {
  const who = "NQ07 ONEWINDOW000000000000000000006";
  const stream = open(who, "a", { room: HUB_ROOM_ID, stream: true })!;
  const play = open(who, "b")!;
  assert.equal(stream.closedWith, null);
  play.gone();
  assert.equal(getWalletCurrentRoomId(who), HUB_ROOM_ID);
  stream.gone();
});

test("going back into your own empty Play Space from another window does not close it", () => {
  _resetInviteStoreForTests();
  const who = "NQ07 ONEWINDOW000000000000000000007";
  const made = createInvite({ hostWallet: who, hostOriginRoomId: CHAMBER_ROOM_ID } as Parameters<typeof createInvite>[0]);
  const invite = ("invite" in made ? made.invite : made) as { slug: string; lobbyRoomId: string };
  open(who, "a", { room: invite.lobbyRoomId });
  const second = open(who, "b", { room: invite.lobbyRoomId })!;
  assert.equal(getInviteBySlug(invite.slug)?.phase, "open");
  assert.equal(getWalletCurrentRoomId(who), invite.lobbyRoomId);
  second.gone();
  assert.notEqual(getInviteBySlug(invite.slug)?.phase, "open");
});

// The world's own timers would keep this file running. The result is already out by then.
test.after(() => setTimeout(() => process.exit(), 100));
