/**
 * The replay HTTP routes on the real server entry point, with a real Analytics Service.
 * The entry point listens on import and keeps its data beside its source, so it runs as a
 * child process from a copy in a temp dir, with an invented event log.
 */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import type { Server } from "node:http";
import { createServer, type AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { createAnalyticsApp } from "../../analytics-service/src/app.js";
import { signGuestSession, signSession, signUpgradedGuestSession } from "../src/auth.js";
import { ADMIN_ADDRESSES } from "../src/config.js";

const JWT_SECRET = "replay-routes-test-secret";
const ANALYTICS_SECRET = "replay-routes-analytics-secret";
const PLAYER = `NQ11${"A".repeat(32)}`;
const OTHER = `NQ22${"B".repeat(32)}`;
const ADMIN = [...ADMIN_ADDRESSES][0]!;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-replay-routes-"));
const startedAt = Date.parse("2026-03-01T10:00:00Z");
const RANGE = "from=2026-03-01&to=2026-03-01";

const line = (after: number, kind: string, payload?: object) => ({
  ts: startedAt + after, kind, sessionId: "visit1", address: OTHER, roomId: "hub", ...(payload ? { payload } : {}),
});
const EVENTS = [
  line(0, "session_start", { x: 0, z: 0 }),
  line(1000, "move_to", { fromX: 0, fromZ: 0, toX: 2, toZ: 0, route: [0, 0, 0, 2, 0, 0] }),
  line(2000, "whisper", { text: "synthetic secret" }),
  { ...line(3000, "session_start", { x: 1, z: 1 }), sessionId: "visit2", address: PLAYER },
  { ...line(4000, "claim_block", { x: 1, z: 2, y: 0 }), sessionId: "visit2", address: PLAYER },
  line(9000, "session_end"),
];
/** A Room Recording of the same minute. */
const RECORDING = [
  { v: 1, roomId: "hub", t: startedAt, layout: { roomId: "hub", obstacles: [] }, players: [{ address: OTHER, displayName: "Then", x: 0, y: 0, z: 0 }], moveOrders: [] },
  [startedAt + 1000, { type: "chat", from: "Then", fromAddress: OTHER, text: "in the room" }],
  [startedAt + 9000, { type: "end" }],
];

const ROUTES = [
  `/api/admin/replay/sessions?${RANGE}`,
  `/api/admin/replay/rooms?${RANGE}`,
  `/api/admin/replay/heat?${RANGE}&room=hub`,
  "/api/admin/replay/session/visit1?day=2026-03-01",
  "/api/admin/replay/session/visit1/around?day=2026-03-01",
  "/api/admin/replay/session/visit1/trace?day=2026-03-01",
  `/api/admin/replay/recordings?${RANGE}`,
  `/api/admin/replay/recording?room=hub&at=${startedAt + 5000}`,
  `/api/admin/replay/find?player=${OTHER}&at=${startedAt + 5000}`,
  `/api/admin/replay/automation?${RANGE}`,
  `/api/admin/replay/first-steps?${RANGE}`,
  `/api/admin/replay/moment-ideas?${RANGE}`,
];
/** These need no Analytics Service. */
const OWN_ROUTES = ["/api/admin/replay/moments", "/api/admin/replay/filters", "/api/admin/replay/ai"];
/** Everything that changes something or costs something. */
const CHANGES: [string, string][] = [
  ["POST", "/api/admin/replay/moments"],
  ["PUT", "/api/admin/replay/moments/000000000000"],
  ["DELETE", "/api/admin/replay/moments/000000000000"],
  ["PUT", "/api/admin/replay/automation/limits"],
  ["PUT", "/api/admin/replay/automation/decision"],
  ["POST", "/api/admin/replay/filters"],
  ["DELETE", "/api/admin/replay/filters/x"],
  ["POST", "/api/admin/replay/ai/visit"],
  ["POST", "/api/admin/replay/ai/automation"],
  ["POST", "/api/admin/replay/ai/ask"],
];

const CALLERS: { name: string; token: string | null; status: number }[] = [
  { name: "no token", token: null, status: 401 },
  { name: "bad signature", token: signSession(ADMIN, "another-secret"), status: 401 },
  { name: "guest", token: signGuestSession("g1", "Guest", JWT_SECRET), status: 403 },
  { name: "guest with a linked wallet", token: signUpgradedGuestSession("g2", PLAYER, "Guest", JWT_SECRET), status: 403 },
  { name: "the player in the log", token: signSession(OTHER, JWT_SECRET), status: 403 },
  { name: "admin", token: signSession(ADMIN, JWT_SECRET), status: 200 },
];
const ADMIN_TOKEN = CALLERS[CALLERS.length - 1]!.token;

let child: ChildProcess | undefined;
let analytics: Server | undefined;
let base = "";

async function freePort(): Promise<number> {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address() as AddressInfo;
  probe.close();
  await once(probe, "close");
  return port;
}

function get(route: string, token: string | null): Promise<Response> {
  return fetch(base + route, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
}

function send(method: string, route: string, body: object, token: string | null): Promise<Response> {
  return fetch(base + route, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

before(async () => {
  const eventLogDir = path.join(tmp, "events");
  fs.mkdirSync(eventLogDir);
  fs.writeFileSync(path.join(eventLogDir, "events-2026-03-01.jsonl"), EVENTS.map((e) => `${JSON.stringify(e)}\n`).join(""));
  const recordings = path.join(eventLogDir, "recordings", "2026-03-01");
  fs.mkdirSync(recordings, { recursive: true });
  fs.writeFileSync(
    path.join(recordings, `hub~${startedAt}-${startedAt + 9000}.ndjson.gz`),
    gzipSync(RECORDING.map((l) => `${JSON.stringify(l)}\n`).join(""))
  );
  process.env.EVENT_LOG_DIR = eventLogDir;
  const { app } = createAnalyticsApp({ cfg: { host: "127.0.0.1", port: 0, apiSecret: ANALYTICS_SECRET, eventLogDir } });
  analytics = app.listen(0, "127.0.0.1");
  await once(analytics, "listening");

  const server = path.join(tmp, "server");
  fs.cpSync(path.join(repoRoot, "server/src"), path.join(server, "src"), { recursive: true });
  fs.copyFileSync(path.join(repoRoot, "server/package.json"), path.join(server, "package.json"));
  fs.symlinkSync(path.join(repoRoot, "node_modules"), path.join(tmp, "node_modules"), "dir");
  fs.symlinkSync(path.join(repoRoot, "addons"), path.join(tmp, "addons"), "dir");
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  // Only what it needs: nothing from the caller's shell may point it at real data or services.
  child = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: server,
    env: {
      PATH: process.env.PATH,
      HOME: tmp,
      TMPDIR: tmp,
      NODE_ENV: "test",
      HOST: "127.0.0.1",
      PORT: String(port),
      JWT_SECRET,
      EVENT_LOG_DIR: path.join(tmp, "own-events"),
      ANALYTICS_SERVICE_URL: `http://127.0.0.1:${(analytics.address() as AddressInfo).port}`,
      ANALYTICS_SERVICE_API_SECRET: ANALYTICS_SECRET,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout!.on("data", (d) => (output += d));
  child.stderr!.on("data", (d) => (output += d));
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline && child.exitCode === null) {
    if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`server did not start:\n${output.slice(-4_000)}`);
});

after(async () => {
  if (child && child.exitCode === null) {
    const exited = once(child, "exit");
    child.kill("SIGKILL");
    await exited;
  }
  analytics?.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

for (const route of [...ROUTES, ...OWN_ROUTES]) {
  for (const caller of CALLERS) {
    test(`${route.split("?")[0]}: ${caller.name}`, async () => {
      assert.equal((await get(route, caller.token)).status, caller.status);
    });
  }
}

test("only admins may change anything", async () => {
  for (const [method, route] of CHANGES) {
    for (const caller of CALLERS) {
      if (caller.name !== "admin") assert.equal((await send(method, route, {}, caller.token)).status, caller.status, `${method} ${route}: ${caller.name}`);
    }
  }
});

test("the old replay routes, open to every signed-in player, are gone", async () => {
  for (const route of ["players", `sessions?address=${OTHER}`, "session/visit1/events"]) {
    for (const token of [signSession(PLAYER, JWT_SECRET), ADMIN_TOKEN]) {
      assert.equal((await get(`/api/replay/${route}`, token)).status, 404, route);
    }
  }
});

test("a visit comes back with names, and without private messages", async () => {
  const res = await get(ROUTES[3]!, ADMIN_TOKEN);
  const text = await res.text();
  assert.doesNotMatch(text, /synthetic secret/);
  const body = JSON.parse(text);
  assert.equal(body.session.address, OTHER);
  assert.equal(body.player.displayName, "NQ22BBBB");
  assert.equal(body.live, false);
  assert.equal(body.roomNames.hub, "Commons");
  assert.equal(body.playback.walks.length, 1);
});

test("everybody around a visit comes with a name", async () => {
  const body = JSON.parse(await (await get(ROUTES[4]!, ADMIN_TOKEN)).text());
  assert.deepEqual(body.players.map((p: { address: string; displayName: string }) => [p.address, p.displayName]), [[PLAYER, "NQ11AAAA"]]);
  assert.equal(body.around.tracks.length, 1);
  assert.deepEqual(body.around.blocks.hub, [{ x: 1, z: 2, y: 0, spent: [4000, 64_000] }].map((b) => ({ ...b, spent: body.around.blocks.hub[0].spent })));
});

test("a recorded room comes back with names, and shows up in the visit", async () => {
  const visit = JSON.parse(await (await get(ROUTES[3]!, ADMIN_TOKEN)).text());
  assert.deepEqual(visit.playback.recorded, [{ roomId: "hub", t0: startedAt, t1: startedAt + 9000 }]);
  const seg = JSON.parse(await (await get(ROUTES[7]!, ADMIN_TOKEN)).text());
  assert.equal(seg.players[0].displayName, "NQ22BBBB");
  assert.equal(seg.recording.tracks[0].look.displayName, "Then");
  assert.equal(seg.recording.tracks[0].marks[0].text, "in the room");
  assert.equal((await get(`/api/admin/replay/recording?room=hub&at=${startedAt - 5000}`, ADMIN_TOKEN)).status, 404);
  assert.equal((await get("/api/admin/replay/recording?room=hub", ADMIN_TOKEN)).status, 400);
});

test("a moment of a player leads to their visit", async () => {
  const find = async (at: number) => {
    const res = await get(`/api/admin/replay/find?player=${OTHER}&at=${at}`, ADMIN_TOKEN);
    return res.status === 200 ? ((await res.json()) as { sessionId: string }).sessionId : res.status;
  };
  assert.deepEqual([await find(startedAt + 5000), await find(startedAt + 3_600_000), await find(startedAt - 3_600_000)], ["visit1", "visit1", 404]);
});

test("sessions can be looked up by wallet, and unknown names say so", async () => {
  const mine = await get(`/api/admin/replay/sessions?${RANGE}&player=${OTHER}`, ADMIN_TOKEN);
  assert.equal(((await mine.json()) as { total: number }).total, 1);
  const none = await get(`/api/admin/replay/sessions?${RANGE}&player=nobody-here`, ADMIN_TOKEN);
  assert.deepEqual([none.status, await none.json()], [404, { error: "player_not_found" }]);
  assert.equal((await get("/api/admin/replay/sessions?from=x", ADMIN_TOKEN)).status, 400);
  assert.equal((await get("/api/admin/replay/session/nobody", ADMIN_TOKEN)).status, 404);
});

test("the page has no data in it, and its script parses", async () => {
  const html = await (await get("/admin/replay", null)).text();
  assert.doesNotMatch(html, /NQ22|visit1/);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length > 0);
  for (const [, code] of scripts) assert.doesNotThrow(() => new vm.Script(code!));
});

test("a Moment can be saved, watched, changed and deleted", async () => {
  const route = "/api/admin/replay/moments";
  const times = { roomId: "hub", t0: startedAt + 500, t1: startedAt + 5000 };
  assert.equal((await send("POST", route, times, ADMIN_TOKEN)).status, 400, "it needs a title");
  const made = await (await send("POST", route, { ...times, title: "Hello", player: OTHER }, ADMIN_TOKEN)).json() as Record<string, any>;
  // The game server writes its own log folder here, so there is no recording to copy.
  assert.deepEqual([made.roomName, made.recorded, made.who.displayName, made.who.inVideos], ["Commons", false, "NQ22BBBB", false]);
  assert.equal((await (await send("PUT", `${route}/${made.id}`, { note: "x" }, ADMIN_TOKEN)).json() as any).note, "x");
  assert.equal((await (await get(route, ADMIN_TOKEN)).json() as any).moments.length, 1);
  assert.equal((await send("DELETE", `${route}/${made.id}`, {}, ADMIN_TOKEN)).status, 200);
  assert.equal((await get(`${route}/${made.id}`, ADMIN_TOKEN)).status, 404);
  assert.equal((await get(`/api/admin/replay/recording?room=hub&at=${startedAt}&moment=../../x`, ADMIN_TOKEN)).status, 400);
});

test("limits, decisions and saved filters are kept", async () => {
  const api = "/api/admin/replay";
  assert.equal((await send("PUT", `${api}/automation/decision`, { player: OTHER, verdict: "watch", note: "odd" }, ADMIN_TOKEN)).status, 200);
  assert.equal((await send("PUT", `${api}/automation/decision`, { player: OTHER, verdict: "nonsense" }, ADMIN_TOKEN)).status, 400);
  const saved = await send("POST", `${api}/filters`, { name: "Short visits", query: "maxSec=60" }, ADMIN_TOKEN);
  assert.equal(saved.status, 200);
  const { filters } = (await (await get(`${api}/filters`, ADMIN_TOKEN)).json()) as { filters: { id: string; name: string }[] };
  assert.deepEqual(filters.map((f) => f.name), ["Short visits"]);
  assert.equal((await send("DELETE", `${api}/filters/${filters[0]!.id}`, {}, ADMIN_TOKEN)).status, 200);
});

test("the AI is off until somebody turns it on", async () => {
  assert.deepEqual(await (await get("/api/admin/replay/ai", ADMIN_TOKEN)).json(), { state: "off" });
  const res = await send("POST", "/api/admin/replay/ai/visit", { session: "visit1", day: "2026-03-01" }, ADMIN_TOKEN);
  assert.deepEqual([res.status >= 400, ((await res.json()) as { error: string }).error], [true, "ai_off"]);
});

test("players choose for themselves", async () => {
  const route = "/api/player/choices";
  const me = signSession(OTHER, JWT_SECRET);
  assert.equal((await get(route, null)).status, 401);
  assert.deepEqual(await (await get(route, me)).json(), { noAi: false, inVideos: false });
  assert.deepEqual(await (await send("PUT", route, { noAi: true, inVideos: "yes", wallet: PLAYER }, me)).json(), { noAi: true, inVideos: false });
  assert.deepEqual(await (await get(route, signSession(PLAYER, JWT_SECRET))).json(), { noAi: false, inVideos: false });
  assert.deepEqual(await (await get(route, signGuestSession("g1", "Guest", JWT_SECRET))).json(), { noAi: true, inVideos: false });
});

test("without the Analytics Service it answers 503", async () => {
  analytics!.closeAllConnections();
  await new Promise((r) => analytics!.close(r));
  for (const route of ROUTES) assert.equal((await get(route, ADMIN_TOKEN)).status, 503, route);
});
