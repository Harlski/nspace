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
  line(9000, "session_end"),
];

const ROUTES = [
  `/api/admin/replay/sessions?${RANGE}`,
  `/api/admin/replay/rooms?${RANGE}`,
  `/api/admin/replay/heat?${RANGE}&room=hub`,
  "/api/admin/replay/session/visit1?day=2026-03-01",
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

before(async () => {
  const eventLogDir = path.join(tmp, "events");
  fs.mkdirSync(eventLogDir);
  fs.writeFileSync(path.join(eventLogDir, "events-2026-03-01.jsonl"), EVENTS.map((e) => `${JSON.stringify(e)}\n`).join(""));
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

for (const route of ROUTES) {
  for (const caller of CALLERS) {
    test(`${route.split("?")[0]}: ${caller.name}`, async () => {
      assert.equal((await get(route, caller.token)).status, caller.status);
    });
  }
}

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

test("without the Analytics Service it answers 503", async () => {
  analytics!.closeAllConnections();
  await new Promise((r) => analytics!.close(r));
  for (const route of ROUTES) assert.equal((await get(route, ADMIN_TOKEN)).status, 503, route);
});
