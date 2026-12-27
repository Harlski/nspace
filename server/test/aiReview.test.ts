/**
 * What leaves the server for an AI service. A stand-in service writes down every request, so
 * these tests look at the bytes that were sent, not at what we meant to send.
 */
import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import http, { type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import test, { after, before, beforeEach } from "node:test";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ai-review-"));
const eventLogDir = path.join(tmp, "events");
Object.assign(process.env, {
  EVENT_LOG_DIR: eventLogDir,
  ADMIN_RUNTIME_SETTINGS_FILE: path.join(tmp, "settings.json"),
  PLAYER_CHOICES_STORE_FILE: path.join(tmp, "choices.json"),
  PLAYER_PROFILE_STORE_FILE: path.join(tmp, "profiles.json"),
  REPLAY_REVIEW_STORE_FILE: path.join(tmp, "review.json"),
  ANALYTICS_SERVICE_API_SECRET: "ai-review-secret",
  ANTHROPIC_API_KEY: "test-key",
});

const wallet = (c: string): string => `NQ11${c.repeat(32)}`;
const [ANN, BOB, CAT] = [wallet("A"), wallet("B"), wallet("C")] as const;
const T = Date.parse("2026-03-01T10:00:00Z");
const RANGE = "from=2026-03-01&to=2026-03-01";

const ev = (sessionId: string, address: string, after: number, kind: string, payload: object = {}, roomId = "hub") => ({
  ts: T + after, kind, sessionId, address, roomId, payload,
});
const GUEST = "guest:4f2aab12";
const EVENTS = [
  ev("g1", GUEST, 200, "session_start", { x: 3, z: 3 }),
  ev("g1", GUEST, 5500, "chat", { text: "words of a guest" }),
  ev("a1", ANN, 5600, "chat", { text: "welcome guest ab12" }),
  ev("g1", GUEST, 21_000, "session_end"),
  ev("a1", ANN, 0, "session_start", { x: 0, z: 0, device: "phone" }),
  ev("b1", BOB, 500, "session_start", { x: 1, z: 1, device: "desktop" }),
  ev("a1", ANN, 1000, "move_to", { fromX: 0, fromZ: 0, toX: 2, toZ: 0, route: [0, 0, 0, 2, 0, 0] }),
  ev("a1", ANN, 5000, "chat", { text: "hey Bob_the Oak99, are you there?" }),
  ev("b1", BOB, 6000, "chat", { text: "my secret plan is waffles" }),
  ev("a1", ANN, 7000, "chat", { text: "ok b.o.b t-h-e oak 99, my wallet is NQ22 AB…C123, write ann@example.com" }),
  ev("a1", ANN, 8000, "whisper", { text: "a private word" }),
  ev("a1", ANN, 9000, "chat", { text: "nobody listens here, oak" }),
  ev("a1", ANN, 9500, "refused", { what: "gate", why: "Only Bob the Oak may pass" }),
  ev("a1", ANN, 20_000, "session_end"),
  ev("b1", BOB, 21_000, "session_end"),
];

const D2 = 24 * 60 * 60_000;
const MINING = [
  ev("c1", CAT, D2, "session_start", { x: 0, z: 0, device: "desktop" }),
  ...Array.from({ length: 60 }, (_, i) => [
    ev("c1", CAT, D2 + 1000 + i * 9000, "claim_block", { x: i % 4, z: 0, claimId: `c${i}`, amountLuna: "123456" }),
    ev("c1", CAT, D2 + 2000 + i * 9000, "move_to", { toX: 1, toZ: 1 }),
  ]).flat(),
];

let analytics: Server;
let claude: Server;
let admin: Server;
let base = "";
let sent: { headers: http.IncomingHttpHeaders; body: string }[] = [];
let answer: (body: { messages: { content: string }[] }) => object = () => ({});
let setOpenAi: (on: boolean) => void;
let choose: (wallet: string, choices: { noAi?: boolean; inVideos?: boolean }) => void;
let reset: () => void;

const port = (s: Server): number => (s.address() as AddressInfo).port;

before(async () => {
  fs.mkdirSync(eventLogDir);
  fs.writeFileSync(path.join(eventLogDir, "events-2026-03-01.jsonl"), [...EVENTS].sort((a, b) => a.ts - b.ts).map((e) => `${JSON.stringify(e)}\n`).join(""));
  fs.writeFileSync(path.join(eventLogDir, "events-2026-03-02.jsonl"), MINING.map((e) => `${JSON.stringify(e)}\n`).join(""));
  const { createAnalyticsApp } = await import("../../analytics-service/src/app.js");
  const { app } = createAnalyticsApp({ cfg: { host: "127.0.0.1", port: 0, apiSecret: "ai-review-secret", eventLogDir } });
  analytics = app.listen(0, "127.0.0.1");
  await once(analytics, "listening");
  process.env.ANALYTICS_SERVICE_URL = `http://127.0.0.1:${port(analytics)}`;

  claude = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      sent.push({ headers: req.headers, body });
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          id: "msg_1", type: "message", role: "assistant", model: "stand-in", stop_reason: "end_turn", stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 1 },
          content: [{ type: "text", text: JSON.stringify(answer(JSON.parse(body))) }],
        })
      );
    });
  });
  claude.listen(0, "127.0.0.1");
  await once(claude, "listening");
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${port(claude)}`;

  const { default: express } = await import("express");
  const { registerAiRoutes } = await import("../src/ai/aiRoutes.js");
  const { setPlayerChoices } = await import("../src/playerChoices.js");
  const { adminSetUsernameOnTarget } = await import("../src/playerProfileStore.js");
  const { patchAdminRuntimeSettings } = await import("../src/adminRuntimeSettingsStore.js");
  const { resetAi } = await import("../src/ai/claude.js");
  choose = setPlayerChoices;
  setOpenAi = (on) => void patchAdminRuntimeSettings({ aiReviewEnabled: on });
  reset = resetAi;
  for (const [who, name] of [[ANN, "Ann"], [BOB, "BobTheOak99"], [CAT, "Waffles"]] as const) {
    adminSetUsernameOnTarget(who, name);
  }
  const web = express();
  web.use(express.json());
  registerAiRoutes(web, { requireSystemAdminWallet: (_req, _res, next) => next(), roomNames: () => ({ hub: "Bob the Oak's Hub" }) });
  admin = web.listen(0, "127.0.0.1");
  await once(admin, "listening");
  base = `http://127.0.0.1:${port(admin)}/api/admin/replay/ai`;
});

after(() => {
  for (const s of [analytics, claude, admin]) s?.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

beforeEach(() => {
  sent = [];
  reset();
  setOpenAi(true);
  for (const w of [ANN, BOB, CAT]) choose(w, { noAi: false, inVideos: false });
  answer = () => ({ summary: "P1 looked for P3.", moments: [{ at: 5, what: "P1 called P2", kind: "notable" }], improve: "" });
});

async function post(what: string, body: object): Promise<{ status: number; body: Record<string, any> }> {
  const res = await fetch(`${base}/${what}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json()) as Record<string, any> };
}

const VISIT = { session: "a1", day: "2026-03-01" };
const told = (): string => JSON.parse(sent[0]!.body).messages[0].content as string;

test("nothing is sent while the switch is off", async () => {
  setOpenAi(false);
  const out = await post("visit", VISIT);
  assert.deepEqual([out.status, out.body.error, sent.length], [409, "ai_off", 0]);
});

test("nobody said no: names and messages go along, wallets and whispers never do", async () => {
  const out = await post("visit", VISIT);
  assert.equal(out.status, 200, JSON.stringify(out.body));
  const text = told();
  assert.match(text, /my secret plan is waffles/);
  assert.match(text, /"name":"Ann"/);
  for (const gone of [ANN, BOB, "NQ22", "NQ11", "ann@example.com", "private word", "a1"]) {
    assert.ok(!sent[0]!.body.includes(gone), gone);
  }
  assert.equal(out.body.summary, "Ann looked for BobTheOak99.", "the names are put back here");
  assert.equal(sent[0]!.headers.authorization, "Bearer test-key");
});

test("a guest has nowhere to say no, so nothing they wrote is sent", async () => {
  await post("visit", VISIT);
  assert.doesNotMatch(told(), /words of a guest|ab12/i);
  assert.match(told(), /"text":"welcome P\d"/);
});

test("a player who said no: name and messages are gone from everything that is sent", async () => {
  choose(BOB, { noAi: true });
  const out = await post("visit", VISIT);
  assert.equal(out.status, 200, JSON.stringify(out.body));
  const body = sent[0]!.body;
  assert.doesNotMatch(body, /b\W*o\W*b\W*t\W*h\W*e|oak\W*99|waffles/i);
  const payload = JSON.parse(told()) as { rooms: string[]; events: { what: string; by?: string; text?: string }[] };
  const bob = /hey (P\d), are you there/.exec(told())![1];
  const bobs = payload.events.filter((e) => e.by === bob);
  assert.deepEqual(bobs.map((e) => [e.what, e.text]), [["chat", undefined]], "that something was said, not what");
  // Named by somebody else, in a reason from the server and in the name of a room.
  assert.ok(payload.events.some((e) => e.text === `Only ${bob} may pass`), told());
  assert.deepEqual(payload.rooms, [`${bob}'s Hub`]);
});

test("the player looked at said no", async () => {
  choose(ANN, { noAi: true });
  await post("visit", VISIT);
  const payload = JSON.parse(told()) as { player: object; events: { what: string; by?: string; text?: string }[] };
  assert.deepEqual(payload.player, { id: "P1" });
  assert.ok(!/\bann\b|are you there|nobody listens/i.test(told()), told());
  assert.ok(payload.events.some((e) => e.text === "my secret plan is waffles"), "the other player did not say no");
});

test("somebody who said no is named although they were not there", async () => {
  choose(CAT, { noAi: true });
  await post("visit", VISIT);
  assert.match(told(), /my secret plan is \[player\]/);
});

test("a question over many visits keeps the same promise, in the question too", async () => {
  choose(BOB, { noAi: true });
  answer = () => ({ answer: "P2 did little.", findings: [{ what: "P1 was refused", visits: ["V1", "V9"] }], notInData: "" });
  const out = await post(`ask?${RANGE}`, { question: "What did bob the oak do?" });
  assert.equal(out.status, 200, JSON.stringify(out.body));
  assert.doesNotMatch(sent[0]!.body, /bob.the.oak|waffles/i);
  assert.match(told(), /What did P\d do\?/);
  assert.equal(out.body.findings[0].visits.length, 1, "a visit that does not exist is dropped");
  const [id] = out.body.findings[0].visits;
  assert.ok(["a1", "b1"].includes(out.body.visits[id].sessionId));
  assert.ok(out.body.visits[id].player.displayName);
});

test("the numbers of a miner go without any name or message, also when nobody said no", async () => {
  const { setReviewLimits } = await import("../src/replay/reviewStore.js");
  setReviewLimits({ minMined: 50, steady: 0.05 });
  answer = () => ({ leaning: "unclear", why: "P1 is steady.", points: [], check: "" });
  const out = await post("automation", { player: "Waffles", from: "2026-03-02", to: "2026-03-02" });
  assert.equal(out.status, 200, JSON.stringify(out.body));
  assert.equal(out.body.why, "Waffles is steady.");
  const payload = JSON.parse(told()) as Record<string, unknown>;
  assert.equal(payload.player, "P1");
  assert.equal(payload.pauseSpread, 0);
  assert.equal(payload.minedBlocks, 60);
  assert.doesNotMatch(sent[0]!.body, /waffles|NQ11|1234|0\.05/i, "no name, wallet, amount, or limit of ours");
});

test("the same question about the same data is asked once", async () => {
  await post("visit", VISIT);
  await post("visit", VISIT);
  assert.equal(sent.length, 1);
  choose(BOB, { noAi: true });
  await post("visit", VISIT);
  assert.equal(sent.length, 2, "a new choice makes it a new question");
});

test("text that nobody looked at stops the hand-off", async () => {
  const { Handoff, HandoffError } = await import("../src/ai/handoff.js");
  const h = new Handoff({ namesOf: () => ["Zoë"], isHidden: () => true, allHidden: () => [ANN] });
  assert.throws(() => h.seal({ a: [{ b: "new field" }] }), HandoffError);
  assert.throws(() => h.seal({ a: h.own(ANN) }), HandoffError);
  const said = ["zoe is here", "z​oë!", "ZOË's", "so z o e", "nothing about them"].map((t) => h.words(t));
  assert.deepEqual(said, ["[player] is here", "[player]!", "[player]'s", "so [player]", "nothing about them"]);
});
