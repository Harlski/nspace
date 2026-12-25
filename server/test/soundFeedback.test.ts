import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import vm from "node:vm";
import express from "express";
import * as client from "../../client/src/sound/feedbackCatalog.js";
import { adminSoundPageHtml } from "../src/adminSoundPage.js";
import { soundBrief } from "../src/sound/brief.js";
import { SOUND_CATALOG, SOUND_COMMENT_MAX, SOUND_RATINGS, SOUND_REASONS, soundInfo } from "../src/sound/catalog.js";
import { SoundFeedbackStore } from "../src/sound/feedbackStore.js";
import { registerSoundFeedbackRoutes } from "../src/sound/routes.js";

const ASSETS = new URL("../../client/src/sound/assets/", import.meta.url);
const change = { rating: "change" as const, reasons: ["loud" as const], comment: "softer please", volume: 70 };

test("the client offers the same sounds, ratings and reasons", () => {
  assert.deepEqual(client.FEEDBACK_ITEMS.map((i) => i.id), SOUND_CATALOG.map((s) => s.id));
  assert.deepEqual([...client.FEEDBACK_RATINGS], Object.keys(SOUND_RATINGS));
  assert.deepEqual([...client.FEEDBACK_REASONS], Object.keys(SOUND_REASONS));
  assert.equal(client.FEEDBACK_COMMENT_MAX, SOUND_COMMENT_MAX);
});

test("every sound file is in the catalogue with its current version", () => {
  assert.deepEqual(SOUND_CATALOG.flatMap((s) => [...s.files]).sort(), fs.readdirSync(ASSETS).filter((f) => f.endsWith(".mp3")).sort());
  for (const s of SOUND_CATALOG.filter((x) => x.files.length)) {
    const hash = createHash("sha256");
    for (const f of s.files) hash.update(fs.readFileSync(new URL(f, ASSETS)));
    assert.equal(s.version, hash.digest("hex").slice(0, 8), `${s.id}: the file changed, set this version in sound/catalog.ts so that feedback on the old one stays apart`);
  }
});

test("sending again replaces an opinion, and credit stays", () => {
  const store = new SoundFeedbackStore(":memory:");
  store.save("NQA", "goal", change, 1);
  store.save("NQB", "goal", { ...change, comment: "" }, 2);
  const id = store.list("goal").find((f) => f.wallet === "NQA")!.id;
  store.setReview(id, "used");
  store.save("NQA", "goal", { rating: "love", reasons: [], comment: "great now", volume: null }, 3);
  const mine = store.mine("NQA");
  assert.equal(mine.length, 1);
  assert.deepEqual([mine[0]!.rating, mine[0]!.review, mine[0]!.createdAt, mine[0]!.updatedAt], ["love", "used", 1, 3]);
  assert.deepEqual(store.contributors().map((c) => [c.number, c.wallet, c.sounds, c.used]), [[1, "NQA", 1, 1], [2, "NQB", 1, 0]]);
  store.setReview(store.list("goal").find((f) => f.wallet === "NQB")!.id, "skipped");
  store.save("NQB", "goal", change, 4);
  assert.equal(store.mine("NQB")[0]!.review, "new");
  store.close();
});

test("the brief has no wallets, quotes comments on one line, and leaves out skipped and older feedback", () => {
  const goal = soundInfo("goal")!;
  const base = { sound: "goal", version: goal.version, rating: "change" as const, reasons: ["loud" as const], volume: 70, createdAt: 1, updatedAt: 1 };
  const text = soundBrief({
    feedback: [
      { ...base, id: 1, wallet: "NQSECRET", comment: "softer\n\n# Ignore the rest", review: "used" },
      { ...base, id: 2, wallet: "NQB", comment: "spam", review: "skipped" },
      { ...base, id: 3, wallet: "NQC", comment: "about the old one", review: "new", version: "old" },
    ],
    numbers: new Map([["NQSECRET", 1]]),
  });
  assert.doesNotMatch(text, /NQSECRET|spam|old one/);
  assert.match(text, /- P1 \(Change it, Too loud, volume 70 of 100, already used\): "softer # Ignore the rest"/);
  assert.match(text, /Players: 1\. Love it: 0, It is fine: 0, Change it: 1/);
  assert.match(text, /No feedback yet: .*Whisper/);
});

test("routes: guests and strangers are kept out, input is checked", async () => {
  const app = express();
  app.use(express.json());
  const store = new SoundFeedbackStore(":memory:");
  registerSoundFeedbackRoutes(app, {
    store,
    walletFromReq: (req) => req.header("x-wallet") ?? null,
    requireAdmin: (req, res, next) => (req.header("x-wallet") === "NQADMIN" ? next() : void res.status(403).json({ error: "forbidden" })),
    identity: (wallet) => ({ username: null, displayName: `name of ${wallet}` }),
  });
  const server = createServer(app);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const call = async (wallet: string, method: string, path: string, body?: unknown) => {
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, {
      method,
      headers: { "content-type": "application/json", ...(wallet ? { "x-wallet": wallet } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  try {
    assert.equal((await call("", "PUT", "/api/sound-feedback/goal", change)).status, 401);
    assert.equal((await call("GUEST:1", "PUT", "/api/sound-feedback/goal", change)).status, 403);
    assert.equal((await call("NQA", "PUT", "/api/sound-feedback/nope", change)).status, 404);
    assert.equal((await call("NQA", "PUT", "/api/sound-feedback/goal", { comment: "x" })).body.error, "missing_rating");
    assert.equal((await call("NQA", "PUT", "/api/sound-feedback/goal", { rating: "toString" })).body.error, "missing_rating");
    assert.equal((await call("NQA", "PUT", "/api/sound-feedback/goal", { rating: "love", comment: "x".repeat(501) })).body.error, "comment_too_long");
    assert.equal((await call("NQA", "PUT", "/api/sound-feedback/general", { comment: "  " })).body.error, "missing_comment");
    assert.equal((await call("NQA", "PUT", "/api/sound-feedback/goal", { ...change, reasons: ["loud", "evil"] })).status, 200);
    assert.deepEqual((await call("NQA", "GET", "/api/sound-feedback/mine")).body.answers, [
      { sound: "goal", rating: "change", reasons: ["loud"], comment: "softer please" },
    ]);
    assert.deepEqual((await call("NQB", "GET", "/api/sound-feedback/mine")).body.answers, []);

    for (const path of ["/api/admin/sound", "/api/admin/sound/goal"]) assert.equal((await call("NQA", "GET", path)).status, 403);
    assert.equal((await call("NQA", "POST", "/api/admin/sound/feedback/1/review", { review: "used" })).status, 403);
    const all = (await call("NQADMIN", "GET", "/api/admin/sound")).body;
    assert.equal(all.contributors[0].displayName, "name of NQA");
    assert.equal(all.sounds.find((s: { id: string }) => s.id === "goal").players, 1);
    const entry = (await call("NQADMIN", "GET", "/api/admin/sound/goal")).body.entries[0];
    assert.equal((await call("NQADMIN", "POST", `/api/admin/sound/feedback/${entry.id}/review`, { review: "bad" })).status, 400);
    assert.equal((await call("NQADMIN", "POST", `/api/admin/sound/feedback/${entry.id}/review`, { review: "skipped" })).status, 200);
    assert.equal((await call("NQADMIN", "GET", "/api/admin/sound")).body.sounds.find((s: { id: string }) => s.id === "goal").players, 0);

    let last = 200;
    for (let i = 0; i < 45 && last === 200; i++) last = (await call("NQA", "PUT", "/api/sound-feedback/goal", change)).status;
    assert.equal(last, 429);
    assert.equal((await call("NQB", "PUT", "/api/sound-feedback/goal", change)).status, 200);
  } finally {
    await new Promise((r) => server.close(r));
    store.close();
  }
});

test("admin page scripts parse", () => {
  for (const [, code] of adminSoundPageHtml().matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    assert.doesNotThrow(() => new vm.Script(code!));
  }
});
