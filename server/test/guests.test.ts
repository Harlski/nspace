/** People without an account: what they may do, how their session starts, their names, and how the Arcade is laid. */
import "./openGuests.js";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test, { after } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { ACTION_WHEEL_EMOTES } from "../../client/src/ui/emoteWheelEmotes.js";
import { patchAdminRuntimeSettings } from "../src/adminRuntimeSettingsStore.js";
import { readOldSession, signGuestSession, signSession, verifySession } from "../src/auth.js";
import { ADMIN_ADDRESSES } from "../src/config.js";
import { ARCADE_ROOM_ID, arcadeWith } from "../src/guests/arcadeRoom.js";
import { arcadeGuestId, isArcadeGuest, isArcadeGuestId, isPreviewGuest } from "../src/guests/ids.js";
import { guestNameFor } from "../src/guests/names.js";
import { GUEST_EMOJIS, guestMay, guestMayBeIn } from "../src/guests/rules.js";
import { GUESTS_MAX, forgetGuestLogin, registerGuestRoutes } from "../src/guests/sessions.js";
import { TERMS_PRIVACY_DOCS_VERSION } from "../src/termsPrivacyVersion.js";

const SECRET = "for the tests";
const [ADMIN] = [...ADMIN_ADDRESSES] as [string];
let playing = 0;
let games = true;
const app = express();
app.use((req, _res, next) => (forgetGuestLogin(req), next()));
app.use(express.json());
registerGuestRoutes(app, { jwtSecret: SECRET, counts: () => ({ all: playing, fromIp: () => 0 }), hasGames: () => games, firstGames: () => (games ? ["slide", "vault"] : []) });
app.get("/api/login", (req, res) => void res.json({ login: req.headers.authorization ?? null }));
const server = app.listen(0);
const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => void server.close());

type Said = { status: number; [k: string]: any };
const status = async (q = "", login?: string): Promise<Said> => {
  const r = await fetch(`${at}/api/guest/status${q}`, { headers: login ? { authorization: `Bearer ${login}` } : {} });
  return { ...((await r.json()) as object), status: r.status };
};
const start = async (body: object, login?: string): Promise<Said> => {
  const r = await fetch(`${at}/api/guest/start`, { method: "POST", headers: { "content-type": "application/json", ...(login ? { authorization: `Bearer ${login}` } : {}) }, body: JSON.stringify(body) });
  return { ...((await r.json()) as object), status: r.status };
};
const terms = TERMS_PRIVACY_DOCS_VERSION;

test("guests say the emojis of the wheel and nothing else", () => {
  assert.deepEqual([...GUEST_EMOJIS], [...ACTION_WHEEL_EMOTES]);
  assert.equal(guestMay({ type: "chat", text: "🎉" }, false), "yes");
  for (const text of ["hello", "🎉🎉", "🎉 nimiq.space", "", 7]) assert.equal(guestMay({ type: "chat", text }, false), "signIn");
});

test("what is not on the list is refused, also when it is new", () => {
  for (const type of ["moveTo", "wave", "hall", "blockPlayer"]) assert.equal(guestMay({ type }, false), "yes");
  for (const type of ["placeBlock", "removeObstacle", "createRoom", "beginBlockClaim", "goldBrickClaim", "somethingNew", "friendsAdd", ""]) assert.equal(guestMay({ type }, false), "signIn", type);
  assert.equal(guestMay({}, false), "signIn");
  assert.equal(guestMay({ type: "listOnlinePlayers" }, false), "quiet");
  assert.equal(guestMay({ type: "addonCall", fn: "banner.enter" }, false), "yes");
  assert.equal(guestMay({ type: "addonCall", fn: "place.create" }, false), "signIn");
  assert.equal(guestMay({ type: "addonCall", fn: "place.create" }, true), "yes", "the game they are in looks after itself");
  assert.deepEqual([ARCADE_ROOM_ID, "arcade-2", "xp-1", "chamber", "hub", "arcade-99"].map(guestMayBeIn), [true, true, true, false, false, false]);
});

test("ids and names: made here, and the same one stays the same", () => {
  const id = arcadeGuestId("0123456789abcdef01234567", false);
  assert.deepEqual([isArcadeGuestId(id), isArcadeGuest(`guest:${id}`), isPreviewGuest(`guest:${id}`)], [true, true, false]);
  assert.equal(isPreviewGuest(`guest:${arcadeGuestId("0123456789abcdef01234567", true)}`), true);
  assert.deepEqual(["arcade-xyz", "0123456789abcdef01234567", `${id}0`, null].map(isArcadeGuestId), [false, false, false, false]);
  assert.equal(guestNameFor(id), guestNameFor(id));
  assert.match(guestNameFor(id), /^[A-Z][a-z]+ [A-Z][a-z]+$/);
});

test("the front page says who they would be, and that is no login yet", async () => {
  const { you, open, full, terms: now } = await status("?new=1");
  assert.deepEqual([open, full, now], [true, false, terms]);
  assert.equal(isArcadeGuest(you.address), true);
  assert.throws(() => verifySession(you.token, SECRET));
  assert.equal((await status()).you, undefined);

  const begun = await start({ terms, before: you.token });
  assert.deepEqual([begun.status, begun.address, begun.name], [200, you.address, you.name]);
  const session = verifySession(begun.token, SECRET);
  assert.deepEqual([session.sub, session.guest, session.terms], [you.address, true, terms]);
});

test("nobody starts without the terms as they are now", async () => {
  for (const body of [{}, { terms: "older" }, { terms: true }]) {
    const r = await start(body);
    assert.deepEqual([r.status, r.error, r.terms, r.token], [428, "terms", terms, undefined]);
  }
});

test("whoever comes back is the same guest, and nobody can say that they are somebody else", async () => {
  const id = arcadeGuestId("a".repeat(24), false);
  const old = signGuestSession(id, "Old Name", SECRET, { ttlSec: -9999 });
  assert.equal(readOldSession(old, SECRET)!.guestId, id);
  assert.equal((await start({ terms, before: old })).address, `guest:${id}`);
  const others = [signGuestSession(id, "Any", "another secret"), jwt.sign({ sub: `guest:${id}` }, SECRET), signGuestSession("feedbeef", "Play Space", SECRET), signSession(ADMIN, SECRET), "nonsense", 7];
  for (const before of others) {
    const { address } = await start({ terms, before });
    assert.equal(isArcadeGuest(address), true);
    assert.notEqual(address, `guest:${id}`);
  }
});

test("full, closed, for admins only, and without games", async () => {
  playing = GUESTS_MAX;
  assert.deepEqual([(await status()).full, (await start({ terms })).status], [true, 503]);
  playing = 0;
  games = false;
  assert.deepEqual([(await status()).open, (await start({ terms })).status], [false, 403]);
  games = true;
  patchAdminRuntimeSettings({ guestMode: "off" });
  assert.deepEqual([(await status("?new=1")).you, (await start({ terms })).status], [undefined, 403]);
  patchAdminRuntimeSettings({ guestMode: "admin" });
  const admin = signSession(ADMIN, SECRET);
  assert.deepEqual([(await status()).open, (await status("", admin)).open, (await start({ terms })).status], [false, true, 403]);
  const tried = await start({ terms }, admin);
  assert.equal(isPreviewGuest(tried.address), true);
  assert.equal((await start({ terms, before: tried.token })).address, tried.address, "also without the admin session");
  patchAdminRuntimeSettings({ guestMode: "on" });
  assert.notEqual((await start({ terms, before: tried.token })).address, tried.address, "open to everybody, that is nobody special");
});

test("to everything else a guest has not signed in, however they write it", async () => {
  const { token } = await start({ terms });
  const login = async (authorization: string): Promise<unknown> => ((await (await fetch(`${at}/api/login`, { headers: { authorization } })).json()) as { login: unknown }).login;
  for (const how of [`Bearer ${token}`, `bearer ${token}`, `BEARER   ${token}`, `Bearer\t${token}`]) assert.equal(await login(how), null, how.slice(0, 9));
  const wallet = `Bearer ${signSession(ADMIN, SECRET)}`;
  assert.equal(await login(wallet), wallet);
  const playSpace = `Bearer ${signGuestSession("feedbeef", "Play Space", SECRET)}`;
  assert.equal(await login(playSpace), playSpace, "guests of a Play Space are as before");
});

test("the Arcade has a banner for every game, room in front of it, and a way to all of them", () => {
  for (const n of [0, 1, 2, 3, 8, 11]) {
    const all = Array.from({ length: n }, (_, i) => ({ id: `g${i}`, rgb: 0xff0000 + i }));
    const { layout, banners, gateway } = arcadeWith(all);
    assert.deepEqual(banners.map((b) => b.gameId), all.map((g) => g.id));
    const key = (t: { x: number; z: number }): string => `${t.x},${t.z}`;
    const blocked = new Set(layout.blocks.map(key));
    const free = new Set([...layout.base, ...layout.floor].map(key).filter((k) => !blocked.has(k)));
    for (const k of ["0,0", "1,0", "0,1"]) assert.ok(free.has(k), "where people arrive");
    const seen = new Set(["0,0"]);
    for (const k of seen) {
      const [x, z] = k.split(",").map(Number) as [number, number];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (free.has(`${x + dx},${z + dz}`)) seen.add(`${x + dx},${z + dz}`);
    }
    for (const t of gateway) assert.ok(seen.has(key(t)), "to the gateway");
    for (const { anchor, yawSteps } of banners) {
      const front = yawSteps === 0 ? { x: anchor.x + 1, z: anchor.z + 1 } : { x: anchor.x + 1, z: anchor.z - 1 };
      assert.ok(seen.has(key(front)), `in front of ${JSON.stringify(anchor)}`);
    }
  }
});
