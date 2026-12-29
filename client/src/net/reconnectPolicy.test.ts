import { describe, expect, it } from "vitest";
import {
  AUTO_RECONNECT_OPEN_DEADLINE_MS,
  AUTO_RECONNECT_WINDOW_MS,
  autoReconnectWelcomeDeadlineMs,
  nextAutoReconnectDelayMs,
  quietReconnectDelayMs,
} from "./reconnectPolicy.js";

describe("reconnect policy", () => {
  it("leaves time to download a 200 kB room at 400 kbit/s on the first attempt", () => {
    const downloadMs = (200_000 * 8) / 400;
    expect(autoReconnectWelcomeDeadlineMs(0)).toBeGreaterThan(downloadMs * 1.5);
  });

  it("cuts a welcome short only when another attempt can still start", () => {
    for (let openedAt = 0; openedAt <= AUTO_RECONNECT_WINDOW_MS + 4000; openedAt += 250) {
      const wait = autoReconnectWelcomeDeadlineMs(openedAt);
      if (openedAt + wait >= AUTO_RECONNECT_WINDOW_MS) {
        expect(wait).toBe(autoReconnectWelcomeDeadlineMs(AUTO_RECONNECT_WINDOW_MS));
      }
    }
    expect(autoReconnectWelcomeDeadlineMs(AUTO_RECONNECT_WINDOW_MS)).toBeGreaterThan(
      autoReconnectWelcomeDeadlineMs(0)
    );
  });

  it("has time for more than one attempt when sockets do not open", () => {
    expect(AUTO_RECONNECT_OPEN_DEADLINE_MS * 2).toBeLessThan(AUTO_RECONNECT_WINDOW_MS);
  });

  it("pauses after a refused or closed socket, not after a timeout", () => {
    expect(nextAutoReconnectDelayMs("closed", false)).toBeGreaterThanOrEqual(1000);
    expect(nextAutoReconnectDelayMs("timedOut", false)).toBe(0);
  });

  it("gives up once the window is over", () => {
    expect(nextAutoReconnectDelayMs("closed", true)).toBeNull();
    expect(nextAutoReconnectDelayMs("timedOut", true)).toBeNull();
  });

  it("does not let everybody back in at once after a restart", () => {
    const inOneSecond = (waits: number[]): number =>
      Math.max(...waits.map((a) => waits.filter((b) => b >= a && b < a + 1000).length));
    for (const wait of [() => nextAutoReconnectDelayMs("closed", false)!, () => quietReconnectDelayMs(0)]) {
      expect(inOneSecond(Array.from({ length: 1000 }, wait))).toBeLessThan(450);
    }
  });

  it("keeps trying behind the Reconnect offer, at most 12 s apart", () => {
    for (let n = 0; n < 1000; n += 1) {
      expect(quietReconnectDelayMs(n)).toBeGreaterThanOrEqual(1000);
      expect(quietReconnectDelayMs(n)).toBeLessThanOrEqual(12_000);
    }
  });
});
