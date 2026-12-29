import { describe, expect, it } from "vitest";
import { BallKicks, CueLimiter, TRACK_SECONDS, distanceGain, isNight, trackForRoom } from "./rules.js";
import { DEFAULT_SOUND_SETTINGS, channelGain, parseSoundSettings } from "./settings.js";

describe("trackForRoom", () => {
  it("gives each kind of room its track", () => {
    expect(trackForRoom("hub", false)).toBe("commons");
    expect(trackForRoom("chamber", false)).toBe("commons");
    expect(trackForRoom("chamber", true)).toBe("night");
    expect(trackForRoom("pixel", true)).toBe("pixel");
    expect(trackForRoom("canvas", false)).toBe("pixel");
    expect(trackForRoom("field", false)).toBe("field");
    expect(trackForRoom("wc-match-abc", false)).toBe("field");
    expect(trackForRoom("dev-wilds", false)).toBe("wilds");
    expect(trackForRoom("dev-wilds-3", false)).toBe("wilds");
    expect(trackForRoom("dev-wilds-overspace", false)).toBe("night");
  });

  it("only has loops of whole 25.6 s cycles, so the chords line up", () => {
    for (const s of Object.values(TRACK_SECONDS)) expect(s / 25.6).toBeCloseTo(Math.round(s / 25.6), 9);
  });
});

describe("isNight", () => {
  it("follows the clock of the room", () => {
    expect(isNight({ phase: 0.77, cycleMs: null }, 1e9)).toBe(true);
    expect(isNight({ phase: 0.77, cycleMs: null, look: "violet" }, 0)).toBe(false);
    expect(isNight({ phase: 0.25, cycleMs: null }, 0)).toBe(false);
    expect(isNight({ phase: 0.6, cycleMs: 60_000 }, 0)).toBe(false);
    expect(isNight({ phase: 0.6, cycleMs: 60_000 }, 6_000)).toBe(true);
    expect(isNight({ phase: 0.6, cycleMs: 60_000 }, 30_000)).toBe(false);
  });
});

describe("BallKicks", () => {
  const ball = (vx: number) => [{ id: "b", x: 0, z: 0, vx, vz: 0 }];

  it("hears a ball that got faster, not one that rolls out or bounces", () => {
    const k = new BallKicks();
    expect(k.update(ball(9))).toHaveLength(0); // first sight, e.g. entering the room
    expect(k.update(ball(8.4))).toHaveLength(0);
    expect(k.update(ball(-5))).toHaveLength(0);
    expect(k.update(ball(12))).toHaveLength(1);
    expect(k.update(ball(0))).toHaveLength(0); // reset after a goal
    expect(k.update(ball(5.5))).toHaveLength(1);
  });

  it("knows a nudge from a real kick", () => {
    const hard = (before: number, after: number): number => {
      const k = new BallKicks();
      k.update(ball(before));
      return k.update(ball(after))[0]!.hard;
    };
    expect(hard(10, 12)).toBe(0); // running along with it
    expect(hard(0, 12)).toBeGreaterThan(0.5);
    expect(hard(-8, 12)).toBe(1); // sent back
  });
});

describe("limits", () => {
  it("holds a sound back until the gap has passed", () => {
    const l = new CueLimiter();
    expect(l.allow("a", 200, 0)).toBe(true);
    expect(l.allow("a", 200, 199)).toBe(false);
    expect(l.allow("b", 200, 199)).toBe(true);
    expect(l.allow("a", 200, 200)).toBe(true);
  });

  it("gets quieter with distance", () => {
    expect(distanceGain(0)).toBe(1);
    expect(distanceGain(9)).toBeLessThan(distanceGain(4));
    expect(distanceGain(20)).toBe(0);
  });
});

describe("sound settings", () => {
  it("falls back to the defaults for anything missing or broken", () => {
    expect(parseSoundSettings(null)).toEqual(DEFAULT_SOUND_SETTINGS);
    expect(parseSoundSettings("{oops")).toEqual(DEFAULT_SOUND_SETTINGS);
    expect(parseSoundSettings("null")).toEqual(DEFAULT_SOUND_SETTINGS);
    expect(parseSoundSettings('{"music":{"on":false,"volume":900}}')).toEqual({
      music: { on: false, volume: 100 },
      effects: DEFAULT_SOUND_SETTINGS.effects,
    });
  });

  it("is silent when switched off", () => {
    expect(channelGain({ on: false, volume: 80 })).toBe(0);
    expect(channelGain({ on: true, volume: 80 })).toBeGreaterThan(0);
  });
});
