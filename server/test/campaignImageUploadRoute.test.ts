import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { signSession } from "../src/auth.js";
import {
  CAMPAIGN_IMAGE_UPLOADS_PER_WINDOW,
  CAMPAIGN_IMAGE_UPLOAD_MAX_BYTES,
} from "../src/campaignImageUpload.js";

// The real server in a copy of its folder: the order of the checks is in its route.
const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.join(serverDir, "..");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "campaign-upload-"));
const secret = "campaign-upload-test-secret";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
let child: ChildProcess;
let port = 0;

before(async () => {
  const free = net.createServer().listen(0, "127.0.0.1");
  await new Promise((r) => free.once("listening", r));
  port = (free.address() as net.AddressInfo).port;
  await new Promise((r) => free.close(r));
  fs.cpSync(path.join(serverDir, "src"), path.join(root, "server", "src"), { recursive: true });
  fs.copyFileSync(path.join(serverDir, "package.json"), path.join(root, "server", "package.json"));
  for (const dir of ["node_modules", "packages", "addons"]) {
    fs.symlinkSync(fs.realpathSync(path.join(repo, dir)), path.join(root, dir));
  }
  child = spawn(process.execPath, ["--import", import.meta.resolve("tsx"), "src/index.ts"], {
    cwd: path.join(root, "server"),
    env: { PATH: process.env.PATH, HOME: root, HOST: "127.0.0.1", PORT: String(port), JWT_SECRET: secret },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  await new Promise<void>((resolve, reject) => {
    const onData = (d: Buffer): void => {
      log += d;
      if (log.includes("server listening on")) resolve();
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

/** `picture` null: the headers announce a large picture that is never sent. */
function upload(sub: string | null, picture: Buffer | null): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const req = http.request({
      port,
      host: "127.0.0.1",
      method: "POST",
      path: "/api/advertise/campaigns/upload-image",
      headers: {
        "content-type": "image/png",
        "content-length": picture?.length ?? CAMPAIGN_IMAGE_UPLOAD_MAX_BYTES,
        ...(sub ? { authorization: `Bearer ${signSession(sub, secret)}` } : {}),
      },
    });
    const late = setTimeout(() => {
      req.destroy();
      reject(new Error("no answer before the picture"));
    }, 3_000);
    req.on("response", (res) => {
      clearTimeout(late);
      let text = "";
      res.on("data", (d) => (text += d));
      res.on("end", () => {
        req.destroy();
        resolve({ status: res.statusCode!, body: JSON.parse(text) });
      });
    });
    req.on("error", reject);
    if (picture) req.end(picture);
    else req.flushHeaders();
  });
}

const WALLET = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000";
const OTHER = "NQ97 0000 0000 0000 0000 0000 0000 0000 0001";

test("without a wallet session the answer comes before the picture", async () => {
  assert.equal((await upload(null, null)).status, 401);
  assert.equal((await upload("guest:tester", null)).status, 401);
});

test("a wallet uploads pictures up to its limit, then the answer comes before the picture", async () => {
  for (let i = 0; i < CAMPAIGN_IMAGE_UPLOADS_PER_WINDOW; i++) {
    const { status, body } = await upload(WALLET, PNG);
    assert.equal(status, 201);
    assert.match(body.imageUrl, /^\/advertise\/uploads\/[0-9a-f-]{36}\.png$/);
  }
  const refused = await upload(WALLET, null);
  assert.equal(refused.status, 429);
  assert.equal(refused.body.error, "rate_limited");
  assert.ok(refused.body.retryAfterMs > 0);
  // A client that sends all of it at once reads the same answer.
  assert.equal((await upload(WALLET, Buffer.alloc(CAMPAIGN_IMAGE_UPLOAD_MAX_BYTES))).status, 429);
  assert.equal((await upload(OTHER, PNG)).status, 201);
});
