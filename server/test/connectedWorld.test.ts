import assert from "node:assert/strict";
import test from "node:test";
import type { WebSocket } from "ws";
import { getAs, join, server } from "./isolatedServer.js";
import type { FriendsMessage } from "../src/connected/friends.js";
import type { HomesMessage } from "../src/connected/homes.js";
import type { CoursesMessage } from "../src/connected/courses.js";

type Wire = FriendsMessage | HomesMessage | CoursesMessage
  | { type: "welcome"; roomId: string }
  | { type: "joinRoomFailed"; reason: string }
  | { type: "onlinePlayers"; visitsLeft?: number; players: { address: string }[] };

/** Listen first, so messages on the second player's socket cannot race the assertion. */
function next<T extends Wire["type"]>(ws: WebSocket, type: T, variant?: string, accept?: (msg: Extract<Wire, { type: T }>) => boolean) {
  return new Promise<Extract<Wire, { type: T }>>((resolve, reject) => {
    const seen: string[] = [];
    const timer = setTimeout(() => {
      ws.off("message", read);
      reject(new Error(`Expected ${type} ${variant ?? ""}. Got ${seen.slice(-15).join(", ")}`));
    }, 8000);
    function read(raw: Buffer) {
      const msg = JSON.parse(String(raw));
      if (!["tick", "stateDelta"].includes(msg.type)) seen.push([msg.type, msg.op ?? msg.kind, msg.key ?? msg.note].filter(Boolean).join("/"));
      if (msg.type !== type || (accept && !accept(msg)) || (variant && (msg.op ?? msg.kind) !== variant)) return;
      clearTimeout(timer);
      ws.off("message", read);
      resolve(msg);
    }
    ws.on("message", read);
  });
}

const host = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000";
const visitor = "NQ17 1111 1111 1111 1111 1111 1111 1111 1111";

test("friends can meet voluntarily and a private home needs its own permission", async (t) => {
  const a = await join(host, "Maker");
  t.after(() => a.terminate());
  const b = await join(visitor, "Walker");
  t.after(() => b.terminate());
  const send = (ws: WebSocket, type: string, data: object = {}) => ws.send(JSON.stringify({ type, ...data }));

  const asked = next(b, "friendsRequest");
  send(a, "friendsAdd", { address: visitor });
  assert.equal((await asked).from.address, host);
  const mutual = next(a, "friendsState");
  send(b, "friendsAccept", { address: host });
  assert.equal((await mutual).friends[0]?.address, visitor);
  const invited = next(b, "friendsState", undefined, s => s.invites.length === 1);
  send(a, "friendsInvite", { address: visitor });
  const [invite] = (await invited).invites;
  assert.ok(invite);
  const party = next(a, "friendsState", undefined, s => s.party?.members.length === 2);
  send(b, "friendsInviteAccept", { id: invite.id });
  assert.equal((await party).party?.members.length, 2);

  const moved = next(a, "welcome");
  send(a, "joinRoom", { roomId: "hub" });
  assert.equal((await moved).roomId, "hub");
  const meet = next(b, "friendsMeet");
  send(a, "friendsMeet");
  const offer = await meet;
  const arrived = next(b, "welcome");
  send(b, "friendsTravel", { place: offer.place, destination: offer.destination });
  assert.equal((await arrived).roomId, "hub");

  const allowance = async () => {
    const response = await getAs(host, "/api/membership/me");
    assert.equal(response.status, 200);
    const info = await response.json() as { rooms: { owned: number; limit: number } };
    return info.rooms;
  };
  const original = await allowance();
  const home = next(a, "welcome");
  send(a, "homes", { a: "create", layout: "cabin", palette: "sea", name: "Blue cabin" });
  const { roomId } = await home;
  assert.ok(roomId && !["chamber", "hub"].includes(roomId));
  assert.deepEqual(await allowance(), { owned: original.owned + 1, limit: original.limit + 1 });
  for (const attempt of [{ type: "joinPlayer", address: host }, { type: "friendsTravel", place: offer.place, destination: offer.destination }, { type: "joinRoom", roomId }]) {
    const denied = next(b, "joinRoomFailed");
    b.send(JSON.stringify(attempt));
    await denied;
  }

  const knocking = next(a, "homes", "knock");
  send(b, "homes", { a: "knock", address: host });
  await knocking;
  const permission = next(b, "homes", "answer");
  send(a, "homes", { a: "answer", address: visitor, open: true });
  const reply = await permission;
  assert.ok(reply.op === "answer" && reply.open);
  const inside = next(b, "welcome");
  send(b, "homes", { a: "enter", address: host });
  assert.equal((await inside).roomId, roomId);
  const book = next(b, "homes", "book");
  send(b, "homes", { a: "sign", address: host, text: "Thanks for the visit!" });
  const page = await book;
  assert.ok(page.op === "book" && page.notes[0]?.text === "Thanks for the visit!");

  // The owner publishes a short walk across the rug. A visitor cannot replace the draft.
  const course = {
    name: "Cross the rug", minPlayers: 1, maxPlayers: 1, win: "finish",
    parts: [
      { kind: "spawn", id: "start", x: -2, z: 3 },
      { kind: "coin", id: "coin", x: -1, z: 3, points: 7 },
      { kind: "finish", id: "end", x: 0, z: 3, needs: { score: 7 } },
    ],
  };
  send(a, "courses", { op: "save", roomId: "stale", rev: 0, course: {} });
  const draft = next(a, "courses", "draft");
  send(a, "courses", { op: "save", roomId, rev: 0, course });
  const savedDraft = await draft;
  assert.ok(savedDraft.kind === "draft");
  assert.deepEqual(savedDraft.problems, []);
  const readOnly = next(b, "courses", "room");
  send(b, "courses", { op: "save", rev: savedDraft.rev, course: {} });
  send(b, "courses", { op: "look" });
  const view = await readOnly;
  assert.ok(view.kind === "room" && !view.canEdit && !view.course);
  const live = next(b, "courses", "room");
  send(a, "courses", { op: "publish", rev: savedDraft.rev });
  const published = await live;
  assert.ok(published.kind === "room" && published.course?.name === course.name);
  const start = next(b, "courses", "run", m => m.kind === "run" && m.run?.phase === "go");
  send(b, "courses", { op: "join" });
  await start;
  const result = next(a, "courses", "room", m => m.kind === "room" && m.best.length > 0);
  send(b, "moveTo", { x: 0, z: 3 });
  const board = await result;
  assert.ok(board.kind === "room");
  assert.equal(board.best[0]?.score, 7);

  // Restart the real server, including SQLite and the independent room registry.
  await server.restart();
  const returning = await join(visitor, "Walker");
  t.after(() => returning.terminate());
  const links = next(returning, "friendsState");
  send(returning, "friendsList");
  const restored = await links;
  assert.equal(restored.friends[0]?.address, host);
  assert.equal(restored.party, null);
  const expiredPass = next(returning, "joinRoomFailed");
  send(returning, "joinRoom", { roomId });
  await expiredPass;
  const owner = await join(host, "Maker");
  t.after(() => owner.terminate());
  const restoredHome = next(owner, "homes", "state");
  send(owner, "homes", { a: "state" });
  const details = await restoredHome;
  assert.ok(details.op === "state" && details.me.home?.roomId === roomId);
  assert.equal(details.me.home.notes, 1);
  assert.ok(details.me.home.photo);
  const restoredCourse = next(owner, "courses", "room");
  send(owner, "homes", { a: "go" });
  const game = await restoredCourse;
  assert.ok(game.kind === "room" && game.course?.name === course.name);
  assert.equal(game.best[0]?.score, 7);
});
