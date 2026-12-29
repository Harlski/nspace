import { describe, expect, it } from "vitest";
import { bigMessageMs, ConnectionWatch, type ConnectionHealth } from "./connectionWatch.js";

const BIG_MESSAGE_MS = 60_000;

/** A watch with its own clock, a check every second, and a server that behaves as told. */
function setup() {
  let now = 1000;
  const log: { ms: number; health: ConnectionHealth }[] = [];
  const net = { answersHere: true, answersElsewhere: true, roomPending: false, active: true, asked: 0, probed: 0 };
  /** Questions waiting in a server that stands still. */
  let waiting: (() => void)[] | null = null;
  const watch = new ConnectionWatch({
    now: () => now,
    ask: () => {
      net.asked += 1;
      if (waiting) waiting.push(() => watch.heard());
      else if (net.answersHere) watch.heard();
    },
    probe: () => {
      net.probed += 1;
      if (waiting) return new Promise((resolve) => waiting!.push(() => resolve(true)));
      return Promise.resolve(net.answersElsewhere);
    },
  });
  return {
    watch,
    net,
    now: () => now,
    skip: (ms: number) => (now += ms),
    /** Runs the checks for this long; the last answer, or the time it took to call it dead. */
    async run(ms: number): Promise<{ health: ConnectionHealth; deadAfterMs: number | null; told: boolean }> {
      let health: ConnectionHealth = "ok";
      let told = false;
      for (let t = 0; t < ms; t += 1000) {
        now += 1000;
        health = watch.check({ roomChangePending: net.roomPending, playerActive: net.active });
        log.push({ ms: now, health });
        await Promise.resolve();
        await Promise.resolve();
        told ||= health === "silent";
        if (health === "dead") return { health, deadAfterMs: t + 1000, told };
      }
      return { health, deadAfterMs: null, told };
    },
    freezeServer: () => (waiting = []),
    thawServer: async () => {
      const w = waiting ?? [];
      waiting = null;
      // The new connections first: the worst order for us.
      for (const answer of w.reverse()) answer();
      await Promise.resolve();
    },
  };
}

describe("connection watch", () => {
  it("leaves a quiet room alone as long as the server answers", async () => {
    const s = setup();
    expect(await s.run(10 * 60_000)).toEqual({ health: "ok", deadAfterMs: null, told: false });
    expect(s.net.probed).toBe(0);
    expect(s.net.asked).toBeLessThanOrEqual(200);
  });

  it("asks an idle player's connection only now and then, and at once when they do something", async () => {
    const s = setup();
    s.net.active = false;
    await s.run(10 * 60_000);
    expect(s.net.asked).toBeLessThanOrEqual(30);
    s.net.answersHere = false;
    expect((await s.run(10_000)).health).toBe("ok");
    s.net.active = true;
    expect((await s.run(10_000)).deadAfterMs).toBeLessThanOrEqual(6000);
  });

  it("says so within 6 s and gives up a connection that only this window has lost", async () => {
    const s = setup();
    s.net.answersHere = false;
    const r = await s.run(30_000);
    expect(r.told).toBe(true);
    expect(r.deadAfterMs).toBeLessThanOrEqual(9000);
    expect(s.net.probed).toBe(1);
  });

  it("waits for a server that stands still for 12 s, however its answers arrive", async () => {
    for (let quietMs = 0; quietMs <= 4000; quietMs += 1000) {
      const s = setup();
      await s.run(quietMs);
      s.freezeServer();
      const during = await s.run(12_000);
      expect(during).toEqual({ health: "silent", deadAfterMs: null, told: true });
      await s.thawServer();
      expect(await s.run(60_000)).toEqual({ health: "ok", deadAfterMs: null, told: false });
    }
  });

  it("does not give up while there is no network, only offers a way out after a while", async () => {
    const s = setup();
    s.net.answersHere = s.net.answersElsewhere = false;
    expect((await s.run(25_000)).health).toBe("silent");
    expect(await s.run(60_000)).toMatchObject({ health: "unreachable", deadAfterMs: null });
    expect(s.net.probed).toBeLessThanOrEqual(43);
    // The network is back, for new connections only.
    s.net.answersElsewhere = true;
    expect((await s.run(20_000)).deadAfterMs).toBeLessThanOrEqual(6000);
  });

  it("goes on as before when a server wakes up after a very long time", async () => {
    const s = setup();
    s.freezeServer();
    expect((await s.run(5 * 60_000)).health).toBe("unreachable");
    await s.thawServer();
    expect(await s.run(60_000)).toEqual({ health: "ok", deadAfterMs: null, told: false });
  });

  it("waits for a big message on a slow line, and judges again after it", async () => {
    const s = setup();
    s.net.answersHere = false;
    s.watch.bigMessageNext(BIG_MESSAGE_MS);
    expect(await s.run(BIG_MESSAGE_MS - 1000)).toEqual({ health: "ok", deadAfterMs: null, told: false });
    expect(s.net.probed).toBe(0);
    s.watch.heard();
    expect((await s.run(30_000)).deadAfterMs).toBeLessThanOrEqual(9000);
  });

  it("leaves a room of several MB enough time at 100 kbit/s, and a small one not much", () => {
    const at100kbits = (bytes: number): number => bytes / 12.5;
    expect(bigMessageMs(5_000_000, true)).toBeGreaterThan(2 * at100kbits(5_000_000 / 10));
    expect(bigMessageMs(5_000_000, false)).toBeGreaterThan(1.2 * at100kbits(5_000_000));
    expect(bigMessageMs(100_000, true)).toBeLessThanOrEqual(11_000);
  });

  it("does not take a page that was too busy for a dead connection", async () => {
    const s = setup();
    s.net.answersHere = false;
    // Told, and the server has answered elsewhere a moment ago: now the page stands still.
    expect((await s.run(5000)).health).toBe("silent");
    for (const busyMs of [3000, 4000, 20_000]) {
      s.skip(busyMs);
      expect(s.watch.check({ roomChangePending: false, playerActive: true })).not.toBe("dead");
    }
  });

  it("does not wait for ever for a big message", async () => {
    const s = setup();
    s.net.answersHere = false;
    s.watch.bigMessageNext(BIG_MESSAGE_MS);
    expect((await s.run(2 * BIG_MESSAGE_MS)).deadAfterMs).toBeLessThanOrEqual(BIG_MESSAGE_MS + 9000);
  });

  it("lets a server that does not announce big messages take its time with the next room", async () => {
    const s = setup();
    s.net.answersHere = false;
    s.net.roomPending = true;
    expect((await s.run(60_000)).health).toBe("ok");
    // One that does announce them would have done so.
    s.watch.bigMessageNext(BIG_MESSAGE_MS);
    s.watch.heard();
    expect((await s.run(30_000)).health).toBe("dead");
    // A new connection may lead to another version again.
    s.watch.opened();
    expect((await s.run(60_000)).health).toBe("ok");
  });

  it("asks at once after sleep and never judges by the time slept", async () => {
    const s = setup();
    s.skip(60 * 60_000);
    s.net.answersHere = false;
    const r = await s.run(30_000);
    expect(r.deadAfterMs).toBeGreaterThan(3000);
    expect(r.deadAfterMs).toBeLessThanOrEqual(6000);

    const t = setup();
    t.skip(60 * 60_000);
    expect(await t.run(30_000)).toEqual({ health: "ok", deadAfterMs: null, told: false });
  });

  it("asks when woken, unless something just arrived", () => {
    const s = setup();
    s.watch.wake();
    expect(s.net.asked).toBe(0);
    s.skip(3000);
    s.watch.wake();
    expect(s.net.asked).toBe(1);
  });

  it("ignores a probe that answers for an older question", async () => {
    const s = setup();
    const active = { roomChangePending: false, playerActive: true };
    let answer: (v: boolean) => void = () => {};
    const slow = new ConnectionWatch({
      now: s.now,
      ask: () => {},
      probe: () => new Promise((resolve) => (answer = resolve)),
    });
    const check = (): ConnectionHealth => (s.skip(1000), slow.check(active));
    for (let i = 0; i < 4; i += 1) check();
    slow.heard();
    answer(true);
    await Promise.resolve();
    const seen = Array.from({ length: 8 }, check);
    expect(seen.at(-1)).toBe("silent");
    expect(seen).not.toContain("dead");
  });
});
