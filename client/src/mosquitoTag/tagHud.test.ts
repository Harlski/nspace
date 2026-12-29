// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTranslator, setSharedTranslator } from "@nspace/i18n";

vi.mock("../game/identiconTexture.js", () => ({ identiconDataUrl: async () => "" }));

import type { MosquitoTagWire } from "../net/ws.js";
import { MosquitoTagHud } from "./tagHud.js";

const snap = (over: Partial<MosquitoTagWire>): MosquitoTagWire => ({
  phase: "playing",
  caller: "NQ01",
  joiners: [],
  participants: ["NQ01", "NQ02"],
  holder: "NQ01",
  outcome: null,
  countdownRemainingMs: 0,
  roundRemainingMs: 300,
  resultRemainingMs: 0,
  boostPads: [],
  holderBoostUntilMs: 0,
  stungPlayerId: null,
  stungRemainingMs: 0,
  ...over,
});
const text = (): string => document.querySelector(".hud-tag-stack")!.textContent!;

describe("MosquitoTagHud", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setSharedTranslator(createTranslator("en"));
    document.body.innerHTML = "";
  });
  afterEach(() => vi.useRealTimers());

  it("says in one panel that the Mosquito is on you", () => {
    const hud = new MosquitoTagHud();
    hud.sync(snap({}), "NQ01");
    hud.announceYouAreHolder();
    expect(document.querySelector(".hud-tag-stack")!.children).toHaveLength(1);
    expect(text().match(/Mosquito is on you/g)).toHaveLength(1);
    expect(document.querySelector(".hud-tag-timer--holder")).not.toBeNull();
    hud.sync(snap({ holder: "NQ02" }), "NQ01");
    expect(document.querySelector(".hud-tag-timer--holder")).toBeNull();
  });

  it("takes a breath before it says who lost", () => {
    const hud = new MosquitoTagHud();
    hud.sync(snap({}), "NQ01", () => "Ada");
    vi.advanceTimersByTime(300);
    hud.sync(snap({ phase: "result", outcome: { type: "stung", playerId: "NQ01" }, resultRemainingMs: 5000 }), "NQ01", () => "Ada");
    expect(text()).toContain("0s");
    expect(text()).not.toContain("Ada");
    vi.advanceTimersByTime(1000);
    expect(text()).toContain("Ada got bit");
    hud.hide();
  });
});
