import { t } from "@nspace/i18n";
import { describe, expect, it } from "vitest";
import { goldSub } from "./bar.js";
import { takeGoldLink } from "./link.js";
import { goldView, rectPath } from "./mapView.js";
import { clock, nim } from "./style.js";
import { isGoldServerMsg } from "./types.js";

describe("gold rooms", () => {
  it("shows time and NIM short", () => {
    expect(clock(247_000)).toBe("4:07");
    expect(clock(-5)).toBe("0:00");
    expect(clock(72 * 60_000)).toBe("1 h 12 min");
    expect(nim(30_303_333)).toBe("303 NIM");
    expect(nim(1_818_200_000)).toBe("18,182 NIM");
  });

  it("says what a block is worth, or what to wait for", () => {
    const v = { phase: "gold" as const, inside: false, by: "Ada", place: "Tea Garden", msLeft: 90_000, totalMs: 600_000, nextWaveMs: 30_000, lit: 10, perBlockLuna: 30_303_333, mined: false, canGo: true };
    expect(goldSub(v)).toBe("303 NIM per block");
    expect(goldSub({ ...v, inside: true })).toBe("10 lit · 303 NIM per block");
    expect(goldSub({ ...v, inside: true, mined: true })).toBe("Next gold in 0:30");
    expect(goldSub({ ...v, inside: true, lit: 0, nextWaveMs: 0 })).toBe("That was the last gold");
    expect(goldSub({ ...v, phase: "soon" })).toBe("Gold in 1:30 · from Ada");
  });

  it("draws a tile as a diamond, the way up the game shows it", () => {
    expect(rectPath({ minX: 0, minZ: 0, maxX: 0, maxZ: 0 })).toBe("M0 -0.54L1 0L0 0.54L-1 0Z");
  });

  it("points the stream camera at the middle of all parts", () => {
    const v = goldView([{ minX: 10, minZ: -6, maxX: 23, maxZ: 5 }, { minX: 24, minZ: -6, maxX: 27, maxZ: 5 }]);
    expect([v.x, v.z]).toEqual([18.5, -0.5]);
    expect(v.size).toBeGreaterThan(18);
  });

  it("knows its own messages", () => {
    expect(isGoldServerMsg({ type: "goldRoom" })).toBe(true);
    expect(isGoldServerMsg({ type: "landState" })).toBe(false);
  });

  it("survives without a link or storage", () => {
    expect(takeGoldLink()).toBeNull();
  });

  it("has words for everything the server can refuse", () => {
    for (const k of ["guest", "closed", "gone", "off", "small", "badName", "priceChanged", "tooMany", "payFailed", "walletFailed", "inMatch"]) {
      expect(t(`gold.notice.${k}`)).not.toBe(`gold.notice.${k}`);
    }
    expect(t("gold.pay", { usd: 3, nim: "18,182 NIM" })).toBe("Pay $3 · 18,182 NIM");
  });
});
