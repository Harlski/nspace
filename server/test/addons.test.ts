import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test, { mock } from "node:test";
import express from "express";
import { registerAddonRoutes } from "../src/addons/index.js";
import {
  addonSnapshot,
  addonState,
  enableAddons,
  observed,
  observeMessageIn,
  observeMessageOut,
  observeWork,
  registerAddon,
  resetAddon,
  setAddonEnabled,
} from "../src/addons/host.js";
import { createMeasureAddon, MAX_ROWS } from "../src/addons/measure.js";
import { recordGameWsInbound, recordGameWsOutbound } from "../src/gameWsMetrics.js";

type Snapshot = {
  work: Record<string, { count: number; p50Ms: number; p99Ms: number; maxMs: number; totalMs: number }>;
  messagesIn: Record<string, { messages: number; bytes: number }>;
  messagesOut: Record<string, { messages: number; bytes: number }>;
};
const snapshot = (): Snapshot => addonSnapshot("measure") as Snapshot;

registerAddon(createMeasureAddon());

test("measure is off by default, collects only while on, and starts empty again", () => {
  mock.method(console, "log", () => {});
  assert.equal(addonState("measure"), "off");
  observeWork("before", 1);
  assert.equal(addonSnapshot("measure"), undefined);

  assert.equal(setAddonEnabled("measure", true), "on");
  observeWork("tick", 2);
  assert.deepEqual(Object.keys(snapshot().work), ["tick"]);
  resetAddon("measure");
  assert.deepEqual(snapshot().work, {});

  observeWork("tick", 2);
  assert.equal(setAddonEnabled("measure", false), "off");
  observeWork("while off", 1);
  setAddonEnabled("measure", true);
  assert.deepEqual(snapshot().work, {});
  setAddonEnabled("measure", false);
});

test("a list switches addons on by name and ignores unknown names", () => {
  const warn = mock.method(console, "warn", () => {});
  enableAddons(undefined);
  enableAddons("");
  assert.equal(addonState("measure"), "off");
  enableAddons("nope, measure,");
  assert.equal(addonState("measure"), "on");
  assert.equal(addonState("nope"), null);
  assert.equal(setAddonEnabled("nope", true), null);
  assert.equal(warn.mock.callCount(), 1);
  setAddonEnabled("measure", false);
  warn.mock.restore();
});

test("an addon that throws is logged once and switched off; the caller and other addons go on", () => {
  const error = mock.method(console, "error", () => {});
  let stopped = 0;
  registerAddon({
    name: "broken",
    description: "",
    stop: () => { stopped++; throw new Error("stop too"); },
    onWork: () => { throw new Error("boom"); },
  });
  registerAddon({ name: "broken-start", description: "", start: () => { throw new Error("boom"); } });
  setAddonEnabled("broken", true);
  setAddonEnabled("measure", true);

  const double = observed("double", (n: number) => n * 2);
  assert.equal(double(2), 4);
  assert.equal(double(3), 6);
  assert.equal(addonState("broken"), "failed");
  assert.equal(stopped, 1);
  assert.equal(error.mock.callCount(), 1);
  assert.equal(snapshot().work.double!.count, 2);
  assert.throws(observed("throws", () => { throw new Error("the game's own error"); }), /own error/);

  assert.equal(setAddonEnabled("broken-start", true), "failed");
  assert.equal(addonState("measure"), "on");
  setAddonEnabled("measure", false);
  error.mock.restore();
});

test("percentiles are within 10% and traffic is counted per message sent", () => {
  setAddonEnabled("measure", true);
  for (let i = 1; i <= 1000; i++) observeWork("job", i / 10);
  const { p50Ms, p99Ms, maxMs, totalMs } = snapshot().work.job!;
  assert.ok(Math.abs(p50Ms - 50) < 5, String(p50Ms));
  assert.ok(Math.abs(p99Ms - 99) < 10, String(p99Ms));
  assert.equal(maxMs, 100);
  assert.equal(totalMs, 50050);
  for (const odd of [0, 1e9, 1e-9]) observeWork("odd", odd);
  assert.equal(snapshot().work.odd!.maxMs, 1e9);

  recordGameWsOutbound("state", 100, 3);
  recordGameWsInbound("moveTo", 40);
  assert.deepEqual(snapshot().messagesOut, { state: { messages: 3, bytes: 300 } });
  assert.deepEqual(snapshot().messagesIn, { moveTo: { messages: 1, bytes: 40 } });
  setAddonEnabled("measure", false);
});

test("memory is bounded whatever names arrive", () => {
  setAddonEnabled("measure", true);
  const letters = (i: number): string => String(i).replace(/\d/g, (d) => "abcdefghij"[Number(d)]!);
  for (let i = 0; i < 5000; i++) {
    observeWork("w" + i, 1);
    observeMessageIn(letters(i), 1);
    observeMessageOut("o" + i, 1, 1);
  }
  const s = snapshot();
  for (const table of [s.work, s.messagesIn, s.messagesOut]) assert.equal(Object.keys(table).length, MAX_ROWS);
  assert.equal(s.work["(other)"]!.count, 5000 - (MAX_ROWS - 1));
  setAddonEnabled("measure", false);
});

test("text that is not a plain message type never reaches an addon", () => {
  setAddonEnabled("measure", true);
  const wallet = "NQ10 TEST 0000 0000 0000 0000 0000 0000 0001";
  for (const type of [wallet, wallet.replaceAll(" ", ""), "hello there", "x".repeat(41), ""]) {
    recordGameWsInbound(type, 10);
  }
  assert.deepEqual(snapshot().messagesIn, { "(other)": { messages: 5, bytes: 50 } });
  assert.doesNotMatch(JSON.stringify(snapshot()), /NQ10|hello/);
  setAddonEnabled("measure", false);
});

test("every addon route is behind the admin guard", async (t) => {
  const app = express();
  app.use(express.json());
  registerAddonRoutes(app, (req, res, next) => {
    if (req.headers.authorization === "admin") next();
    else res.status(403).json({ error: "forbidden" });
  });
  const server = createServer(app).listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/admin/addons`;
  const call = async (path: string, action?: string, authorization = "admin") => {
    const res = await fetch(base + path, {
      method: action ? "POST" : "GET",
      headers: { authorization, "content-type": "application/json" },
      body: action && JSON.stringify({ action }),
    });
    return { status: res.status, body: await res.json() as any };
  };

  for (const [path, action] of [["", undefined], ["/measure", undefined], ["/measure", "on"]] as const) {
    assert.equal((await call(path, action, "player")).status, 403);
  }
  assert.equal(addonState("measure"), "off");
  assert.equal((await call("")).body.addons[0].name, "measure");
  assert.deepEqual((await call("/measure")).body, { name: "measure", state: "off", data: null });
  assert.deepEqual((await call("/measure", "on")).body, { name: "measure", state: "on" });
  observeWork("tick", 1);
  assert.equal((await call("/measure")).body.data.work.tick.count, 1);
  await call("/measure", "reset");
  assert.deepEqual((await call("/measure")).body.data.work, {});
  assert.equal((await call("/measure", "off")).body.state, "off");
  assert.equal((await call("/measure", "explode")).status, 400);
  assert.equal((await call("/nope")).status, 404);
  assert.equal((await call("/nope", "on")).status, 404);
});
