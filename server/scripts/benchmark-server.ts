/**
 * Load test of the real server with the `measure` addon on. Prints one JSON object, so two runs
 * can be compared. The built server runs from a temporary folder on synthetic data and without
 * outside HTTP: it never reads or writes `server/data`.
 *
 *   npm run build -w server && npm run bench:server -w server -- --players 50 > after.json
 *
 * --players N (20)  --seconds N (15)  --warmup N (5)  --walk-every ms (2500, 0 = stand still)
 * --blocks N (3000)  --floor N (60, half the width of the Commons floor)
 * --checkout DIR     another built checkout of this repository, to compare against
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import jwt from "jsonwebtoken";
import WebSocket from "ws";
import { ADMIN_ADDRESSES } from "../src/config.ts";

const { values: args } = parseArgs({
  options: {
    players: { type: "string", default: "20" },
    seconds: { type: "string", default: "15" },
    warmup: { type: "string", default: "5" },
    "walk-every": { type: "string", default: "2500" },
    blocks: { type: "string", default: "3000" },
    floor: { type: "string", default: "60" },
    checkout: { type: "string", default: path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..") },
  },
});
const players = Number(args.players);
const walkEveryMs = Number(args["walk-every"]);
const floorHalf = Number(args.floor);
const checkout = path.resolve(args.checkout);

const SECRET = "local-benchmark-secret-not-used-anywhere-else";
const port = 20_000 + Math.floor(Math.random() * 30_000);
const root = fs.mkdtempSync(path.join(os.tmpdir(), "nspace-bench-"));
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const token = (wallet: string): string => jwt.sign({ sub: wallet }, SECRET, { expiresIn: "1h" });
const wallet = (i: number): string => `NQ${10 + (i % 89)}TEST${String(i).padStart(28, "0")}`;

/** Same numbers every run (mulberry32), so every run has the same world and walks. */
let seed = 12345;
function randomInt(min: number, max: number): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return min + Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * (max - min + 1));
}

/** The server finds its data next to `dist`, so it gets its own copy of `dist`. */
function prepareServerFolder(): void {
  if (!fs.existsSync(path.join(checkout, "server/dist/index.js"))) {
    throw new Error("server/dist is missing: run `npm run build -w server` first");
  }
  fs.mkdirSync(path.join(root, "server/data/rooms"), { recursive: true });
  fs.cpSync(path.join(checkout, "addons"), path.join(root, "addons"), { recursive: true });
  fs.cpSync(path.join(checkout, "server/dist"), path.join(root, "server/dist"), { recursive: true });
  fs.copyFileSync(path.join(checkout, "server/package.json"), path.join(root, "server/package.json"));
  for (const modules of ["node_modules", "server/node_modules"]) {
    if (fs.existsSync(path.join(checkout, modules))) fs.symlinkSync(path.join(checkout, modules), path.join(root, modules));
  }

  const extraFloor = [];
  for (let x = -floorHalf; x <= floorHalf; x++) {
    for (let z = -floorHalf; z <= floorHalf; z++) {
      if (Math.max(Math.abs(x), Math.abs(z)) > 12) extraFloor.push({ x, z, colorRgb: 0x808080 });
    }
  }
  const blocks = new Set<string>();
  for (let i = 0; i < Number(args.blocks); i++) {
    blocks.add([randomInt(-floorHalf, floorHalf), randomInt(-floorHalf, floorHalf), randomInt(0, 2)].join(","));
  }
  const obstacles = [...blocks].map((tile) => ({
    tile,
    props: { passable: false, half: false, quarter: false, hex: false, ramp: false, rampDir: 0, colorRgb: randomInt(0, 0xffffff) },
  }));
  const profiles = Object.fromEntries(
    Array.from({ length: players }, (_, i) => [wallet(i), { message: "", updatedAt: 1, customUsername: `tester${i}` }])
  );
  const write = (file: string, data: unknown): void =>
    fs.writeFileSync(path.join(root, "server/data", file), JSON.stringify(data));
  write("rooms/hub.json", { version: 1, roomId: "hub", obstacles, extraFloor });
  write("player-profiles.json", { profiles });
}

async function admin(method: "GET" | "POST", body?: object): Promise<any> {
  const res = await fetch(`http://127.0.0.1:${port}/api/admin/addons/measure`, {
    method,
    headers: { Authorization: `Bearer ${token([...ADMIN_ADDRESSES][0]!)}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`measure addon answered ${res.status}`);
  return res.json();
}

/** Resolves with the time to `welcome`. */
function join(i: number): Promise<{ ws: WebSocket; joinMs: number }> {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const at = `sx=${randomInt(-12, 12)}&sz=${randomInt(-12, 12)}`;
    const login = token(wallet(i));
    // In the address as well, for an older `--checkout`.
    const url = `ws://127.0.0.1:${port}/ws?token=${login}&room=hub&${at}&win=bench${i}`;
    const ws = new WebSocket(url, [`login.${login}`, "nspace"]);
    ws.on("message", (data) => {
      if (String(data).startsWith('{"type":"welcome"')) resolve({ ws, joinMs: performance.now() - started });
    });
    ws.on("error", reject);
    ws.on("close", (code) => reject(new Error(`client closed with ${code}`)));
  });
}

prepareServerFolder();
const server = spawn(
  process.execPath,
  ["--import", "data:text/javascript,globalThis.fetch=async()=>{throw new Error('offline')}", "dist/index.js"],
  {
    cwd: path.join(root, "server"),
    env: {
      PATH: process.env.PATH,
      NODE_ENV: "development",
      HOST: "127.0.0.1",
      PORT: String(port),
      JWT_SECRET: SECRET,
      SERVER_ADDONS: "measure",
    },
    stdio: ["ignore", "pipe", "pipe"],
  }
);
let log = "";
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));
process.once("exit", () => {
  server.kill("SIGKILL");
  fs.rmSync(root, { recursive: true, force: true });
});
process.once("SIGINT", () => process.exit(130));

for (let i = 0; !log.includes("listening on"); i++) {
  if (server.exitCode !== null || i > 300) throw new Error(`server did not start\n${log.slice(-2000)}`);
  await sleep(100);
}

const clients = [];
for (let i = 0; i < players; i++) clients.push(await join(i));
if (walkEveryMs > 0) {
  for (const [i, { ws }] of clients.entries()) {
    const walk = (): void => {
      const goal = { x: randomInt(-floorHalf, floorHalf), z: randomInt(-floorHalf, floorHalf) };
      ws.send(JSON.stringify({ type: "moveTo", ...goal, layer: 0 }));
    };
    setTimeout(() => setInterval(walk, walkEveryMs), (i / players) * walkEveryMs);
  }
}

const joins = (await admin("GET")).data.work.welcome;
await sleep(Number(args.warmup) * 1000);
await admin("POST", { action: "reset" });
await sleep(Number(args.seconds) * 1000);
const { data } = await admin("GET");

const joinMs = clients.map((c) => c.joinMs).sort((a, b) => a - b);
const { checkout: _, ...config } = args;
console.log(
  JSON.stringify(
    {
      config,
      machine: { node: process.version, cpu: os.cpus()[0]?.model, cores: os.availableParallelism() },
      joins: {
        toWelcomeMs: { p50: Math.round(joinMs[joinMs.length >> 1] ?? 0), max: Math.round(joinMs.at(-1) ?? 0) },
        serverWelcome: joins,
      },
      measure: data,
    },
    null,
    2
  )
);
process.exit(0);
