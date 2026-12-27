import { describe, expect, it } from "vitest";
import {
  ENGAGED_STALE_MS,
  HIDDEN_MS,
  IDLE_MS,
  MAX_WAIT_MS,
  nextRefreshStep,
  parseBuild,
  rememberTried,
  wasTried,
  WARNING_MS,
  type RefreshInput,
} from "./decide.js";

const NOW = 100 * 60_000;
/** In a room, a newer build found a minute ago, playing. */
const state = (patch: Partial<RefreshInput> = {}): RefreshInput => ({
  now: NOW,
  place: "room",
  held: false,
  engaged: false,
  offerOnly: false,
  moment: false,
  pendingSince: NOW - 60_000,
  lastInputAt: NOW - 1_000,
  hiddenSince: null,
  warnedAt: null,
  ...patch,
});
/** Every reason to reload at once. */
const quiet: Partial<RefreshInput> = {
  moment: true,
  pendingSince: 0,
  lastInputAt: 0,
  hiddenSince: 0,
  warnedAt: 0,
};
const step = (patch: Partial<RefreshInput>) => nextRefreshStep(state(patch));

describe("nextRefreshStep", () => {
  it("reloads at the login screen, but not under the player's finger", () => {
    expect(step({ place: "menu", lastInputAt: NOW - 5_000 })).toBe("reload");
    expect(step({ place: "menu", lastInputAt: NOW - 100 })).toBe("wait");
  });

  it("waits for a quiet moment in a room", () => {
    expect(step({})).toBe("wait");
    expect(step({ moment: true })).toBe("reload");
    expect(step({ lastInputAt: NOW - IDLE_MS })).toBe("reload");
    expect(step({ hiddenSince: NOW - HIDDEN_MS })).toBe("reload");
    expect(step({ hiddenSince: NOW - HIDDEN_MS + 1 })).toBe("wait");
  });

  it("never reloads while something is held, on the way in, or when it may only offer", () => {
    for (const place of ["menu", "room"] as const) {
      expect(step({ ...quiet, place, held: true })).toBe("wait");
      expect(step({ ...quiet, place, offerOnly: true })).toBe("wait");
    }
    expect(step({ ...quiet, place: "entering" })).toBe("wait");
  });

  it("leaves a player who is building alone until they stop", () => {
    const building = { ...quiet, engaged: true };
    expect(step({ ...building, lastInputAt: NOW - ENGAGED_STALE_MS + 1 })).toBe("wait");
    expect(step({ ...building, lastInputAt: NOW - ENGAGED_STALE_MS })).toBe("reload");
  });

  it("does not wait forever: it warns, then reloads", () => {
    const late = { pendingSince: NOW - MAX_WAIT_MS };
    expect(step({ pendingSince: NOW - MAX_WAIT_MS + 1 })).toBe("wait");
    expect(step(late)).toBe("warn");
    expect(step({ ...late, warnedAt: NOW - WARNING_MS + 1 })).toBe("warn");
    expect(step({ ...late, warnedAt: NOW - WARNING_MS })).toBe("reload");
  });
});

describe("parseBuild", () => {
  it("only takes a build id", () => {
    expect(parseBuild('{"build":"0123456789ab"}\n')).toBe("0123456789ab");
    for (const bad of ["", "null", "[]", "{", "{}", '{"build":1}', '{"build":""}', "<!DOCTYPE html>"]) {
      expect(parseBuild(bad), bad).toBeNull();
    }
  });
});

describe("one automatic reload for each build", () => {
  const memory = () => {
    const map = new Map<string, string>();
    return () => ({
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
    });
  };

  it("remembers each build that was tried", () => {
    const tab = memory();
    expect(wasTried("a", tab)).toBe(false);
    expect(rememberTried("a", tab)).toBe(true);
    expect(rememberTried("b", tab)).toBe(true);
    expect([wasTried("a", tab), wasTried("b", tab), wasTried("c", tab)]).toEqual([true, true, false]);
  });

  it("counts every build as tried when the tab cannot remember", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    const full = () => ({ getItem: () => null, setItem: blocked });
    const forgets = () => ({ getItem: () => null, setItem: () => {} });
    expect(wasTried("a", blocked)).toBe(true);
    expect(wasTried("a", full)).toBe(true);
    expect(rememberTried("a", blocked)).toBe(false);
    expect(rememberTried("a", full)).toBe(false);
    expect(rememberTried("a", forgets)).toBe(false);
  });
});
