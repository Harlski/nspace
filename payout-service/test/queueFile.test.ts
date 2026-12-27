import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createFakeChainClient } from "../src/chain/fakeClient.js";
import type { AppConfig } from "../src/config.js";
import {
  drainQueueForTests,
  enqueuePayIntent,
  initPayoutQueue,
  resetQueueForTests,
} from "../src/queue.js";

const recipient = "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y";
const QUEUE = "nim-payout-pending.json";
const IDS = "accepted-claim-ids.jsonl";
const LEGACY_IDS = "accepted-claim-ids.json";
const HISTORY = "nim-payout-sent.jsonl";

function row(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    claimId: `claim-${id}`,
    recipientAddress: recipient,
    amountLuna: "100",
    createdAt: 1,
    attempts: 0,
    nextRetryAt: 1,
    status: "pending",
    roomId: "canvas",
    tileKey: "1,1,0",
    ...extra,
  };
}

function setup(t: test.TestContext, files: Record<string, string>) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "payout-file-"));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(files)) {
    fs.writeFileSync(path.join(dataDir, name), body);
  }
  const chain = createFakeChainClient();
  return {
    dataDir,
    chain,
    read: (name: string) => fs.readFileSync(path.join(dataDir, name), "utf8"),
    start: () => {
      resetQueueForTests();
      initPayoutQueue(
        {
          dataDir,
          maxBackoffMs: 1000,
          deadLetterAfterAttempts: 50,
          autoBulkAfterMs: 0,
        } as AppConfig,
        chain
      );
    },
  };
}

function enqueue(claimId: string): boolean {
  return enqueuePayIntent({
    claimId,
    recipientAddress: recipient,
    amountLuna: "100",
    roomId: "canvas",
    tileKey: "1,1,0",
  }).duplicate;
}

const good = JSON.stringify([row("a"), row("b")]);
const unreadable: [string, string, string][] = [
  ["empty queue file", QUEUE, ""],
  ["truncated queue file", QUEUE, good.slice(0, -20)],
  ["queue file filled with zero bytes", QUEUE, "\0".repeat(64)],
  ["invalid JSON", QUEUE, "not json"],
  ["not an array", QUEUE, JSON.stringify({ jobs: [row("a")] })],
  ["null", QUEUE, "null"],
  ["one bad amount", QUEUE, JSON.stringify([row("a"), row("b", { amountLuna: "1.5" })])],
  ["one empty amount", QUEUE, JSON.stringify([row("a"), row("b", { amountLuna: "" })])],
  ["one row without claim id", QUEUE, JSON.stringify([row("a", { claimId: undefined })])],
  ["one unknown status", QUEUE, JSON.stringify([row("a", { status: "paid" }), row("b")])],
  ["one null row", QUEUE, JSON.stringify([row("a"), null])],
  ["truncated legacy claim ids", LEGACY_IDS, '["claim-x","clai'],
  ["legacy claim ids that are not an array", LEGACY_IDS, "{}"],
];

for (const [name, file, body] of unreadable) {
  test(`start refused, nothing changed: ${name}`, (t) => {
    const svc = setup(t, { [QUEUE]: good, [IDS]: "claim-old\n", [file]: body });
    const before = fs
      .readdirSync(svc.dataDir)
      .map((f) => [f, svc.read(f)]);
    assert.throws(svc.start, (e: Error) => {
      assert.match(e.message, /Refusing to start/);
      assert.ok(e.message.includes(path.join(svc.dataDir, file)), "names the file");
      return true;
    });
    assert.deepEqual(
      fs.readdirSync(svc.dataDir).map((f) => [f, svc.read(f)]),
      before
    );
    assert.equal(svc.chain.sends.length, 0);
  });
}

for (const file of [QUEUE, IDS, LEGACY_IDS]) {
  for (const code of ["EACCES", "EIO"]) {
    test(`start refused on ${code} for ${file}`, (t) => {
      const svc = setup(t, { [QUEUE]: good, [IDS]: "claim-old\n", [LEGACY_IDS]: "[]" });
      const readFile = fs.readFileSync;
      t.mock.method(fs, "readFileSync", ((p: string, ...rest: []) => {
        if (path.basename(String(p)) === file) {
          throw Object.assign(new Error(`${code}: cannot read`), { code });
        }
        return readFile(p, ...rest);
      }) as typeof fs.readFileSync);
      assert.throws(svc.start, /Refusing to start/);
    });
  }
}

test("start refused when the data directory may not be searched", (t) => {
  if (process.getuid?.() === 0) return t.skip("root ignores permissions");
  const svc = setup(t, { [QUEUE]: good });
  fs.chmodSync(svc.dataDir, 0o000);
  try {
    // Not the same as a missing file.
    assert.throws(svc.start, /Refusing to start/);
  } finally {
    fs.chmodSync(svc.dataDir, 0o700);
  }
});

test("the service process ends with a clear message and keeps the file", (t) => {
  const body = good.slice(0, -20);
  const svc = setup(t, { [QUEUE]: body });
  const root = fileURLToPath(new URL("..", import.meta.url));
  const res = spawnSync(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: root,
    encoding: "utf8",
    timeout: 15_000,
    env: {
      PATH: process.env.PATH,
      HOST: "127.0.0.1",
      PORT: String(20_000 + Math.floor(Math.random() * 20_000)),
      NIM_PAYOUT_DATA_DIR: svc.dataDir,
      PAYOUT_SERVICE_API_SECRET: "unit-test-secret",
      NIM_PAYOUT_PRIVATE_KEY: "",
      GAME_SERVER_INTERNAL_URL: "",
    },
  });
  assert.equal(res.status, 1, `signal ${res.signal}`);
  assert.match(res.stderr, /Refusing to start: .*nim-payout-pending\.json/);
  assert.doesNotMatch(res.stdout, /listening/);
  assert.equal(svc.read(QUEUE), body);
});

test("a first start has no files and no warning", async (t) => {
  const svc = setup(t, {});
  const errors = t.mock.method(console, "error", () => {});
  svc.start();
  assert.equal(errors.mock.callCount(), 0);
  assert.equal(enqueue("c1"), false);
  await drainQueueForTests();
  assert.equal(svc.chain.sends.length, 1);
  svc.start();
  assert.equal(errors.mock.callCount(), 0);
});

test("a file that is missing next to the others is reported", (t) => {
  const errors = t.mock.method(console, "error", () => {});
  const reported = (files: Record<string, string>): string[] => {
    errors.mock.resetCalls();
    setup(t, files).start();
    return errors.mock.calls.map((c) => String(c.arguments[0]));
  };
  const noQueue = reported({ [IDS]: "claim-old\n" });
  assert.equal(noQueue.length, 1);
  assert.match(noQueue[0]!, /nim-payout-pending\.json is MISSING/);
  const onlyHistory = reported({ [HISTORY]: "{}\n" });
  assert.equal(onlyHistory.length, 2);
  const noIds = reported({ [QUEUE]: "[]" });
  assert.match(noIds[0]!, /accepted-claim-ids\.jsonl is MISSING/);
});

test("a leftover .tmp file is ignored", async (t) => {
  const svc = setup(t, { [QUEUE]: good, [`${QUEUE}.1.tmp`]: "[{" });
  svc.start();
  await drainQueueForTests();
  assert.equal(svc.chain.sends.length, 2);
});

test("an older queue file next to the current history does not pay again", async (t) => {
  const svc = setup(t, { [QUEUE]: good });
  svc.start();
  await drainQueueForTests();
  fs.writeFileSync(path.join(svc.dataDir, QUEUE), JSON.stringify([row("a"), row("c")]));
  svc.start();
  await drainQueueForTests();
  assert.deepEqual(
    svc.chain.sends.map((s) => s.claimId).sort(),
    ["claim-a", "claim-b", "claim-c"]
  );
});

test("a cut-off last claim id does not block the start or swallow the next id", async (t) => {
  const svc = setup(t, { [QUEUE]: "[]", [IDS]: "claim-1\nclaim-2\nclai" });
  svc.start();
  assert.equal(enqueue("claim-3"), false);
  await drainQueueForTests();
  svc.start();
  for (const id of ["claim-1", "claim-2", "claim-3"]) assert.equal(enqueue(id), true, id);
});

test("a claim is refused when its payout cannot be stored, and accepted later", async (t) => {
  const svc = setup(t, {});
  svc.start();
  const broken = t.mock.method(fs, "fsyncSync", () => {
    throw new Error("disk full");
  });
  assert.throws(() => enqueue("c1"), /disk full/);
  broken.mock.restore();
  assert.equal(enqueue("c1"), false);
  await drainQueueForTests();
  assert.equal(svc.chain.sends.length, 1);
});

test("a stop between storing the job and its claim id loses nothing", async (t) => {
  const svc = setup(t, {});
  svc.start();
  const append = t.mock.method(fs, "appendFileSync", () => {
    throw new Error("stopped here");
  });
  t.mock.method(console, "error", () => {});
  enqueue("c1");
  append.mock.restore();
  svc.start();
  assert.equal(enqueue("c1"), true, "known from the queue");
  await drainQueueForTests();
  assert.equal(svc.chain.sends.length, 1);
  svc.start();
  assert.equal(enqueue("c1"), true, "still known after it was paid");
});

test("every queue write syncs the new file before it replaces the old one", (t) => {
  const svc = setup(t, {});
  svc.start();
  const calls: string[] = [];
  for (const name of ["writeFileSync", "fsyncSync", "renameSync"] as const) {
    const real = fs[name] as (...args: unknown[]) => unknown;
    t.mock.method(fs, name, (...args: unknown[]) => {
      calls.push(name);
      return real(...args);
    });
  }
  enqueue("c1");
  // The claim id append that follows is not part of this.
  assert.deepEqual(calls.slice(0, 4), ["writeFileSync", "fsyncSync", "renameSync", "fsyncSync"]);
});
