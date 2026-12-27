import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { askHealth, ServiceHistory } from "../src/serviceHealth.js";

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 20, 10, 0, 0);
const saved = (h: ServiceHistory): unknown => JSON.parse(JSON.stringify(h));

test("counts minutes up and down, and remembers the last time it was down", () => {
  const h = new ServiceHistory(null, T0);
  assert.equal(h.view("payouts", T0).day, null);
  for (let i = 0; i < 90; i++) h.record("payouts", i < 30 || i >= 45, T0 + i * MIN);
  const v = h.view("payouts", T0 + 89 * MIN);
  assert.deepEqual(v.hours.slice(-2), [{ t: T0, up: 45, down: 15 }, { t: T0 + HOUR, up: 30, down: 0 }]);
  assert.equal(v.hours.length, 24);
  assert.equal(Math.round(v.day!), 83);
  assert.deepEqual(v.lastDown, { from: T0 + 30 * MIN, to: T0 + 45 * MIN });
  assert.equal(v.downSince, null);
});

test("after a restart the time away counts against the game server only", () => {
  const a = new ServiceHistory(null, T0);
  for (let i = 0; i <= 10; i++) for (const id of ["game", "payouts"] as const) a.record(id, true, T0 + i * MIN);
  const back = T0 + 25 * MIN + 5_000;
  const b = new ServiceHistory(saved(a), back);
  const game = b.view("game", back);
  assert.deepEqual(game.hours.at(-1), { t: T0, up: 11, down: 15 });
  assert.deepEqual(game.lastDown, { from: T0 + 10 * MIN, to: back });
  assert.deepEqual(b.view("payouts", back).hours.at(-1), { t: T0, up: 11, down: 0 });
  // A quick restart, as in a deploy, is no downtime.
  b.record("game", true, back);
  assert.deepEqual(new ServiceHistory(saved(b), back + 40_000).view("game", back).hours.at(-1), { t: T0, up: 12, down: 15 });
});

test("keeps a week, and starts over with a file that makes no sense", () => {
  const h = new ServiceHistory(null, T0);
  for (let i = 0; i < 9 * 24; i++) h.record("chart", true, T0 + i * HOUR);
  assert.equal(Object.keys((saved(h) as any).services.chart.hours).length, 7 * 24);
  for (const bad of ["x", 5, {}, { lastAt: T0 + HOUR, services: {} }, { lastAt: T0 }]) {
    assert.equal(new ServiceHistory(bad, T0).view("game", T0).day, null);
  }
});

test("askHealth: a good answer, a wrong one, and none", async () => {
  let body = { ok: true, version: "1.2.3", uptimeSec: 7 } as object;
  const server = http.createServer((_q, r) => void r.setHeader("content-type", "application/json").end(JSON.stringify(body)));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const good = await askHealth(url);
  assert.deepEqual([good.ok, good.version, good.uptimeSec, good.error], [true, "1.2.3", 7, undefined]);
  body = { hello: 1 };
  assert.equal((await askHealth(url)).ok, false);
  await new Promise((r) => server.close(r));
  const none = await askHealth(url);
  assert.deepEqual([none.ok, none.error], [false, "Not reachable"]);
});
