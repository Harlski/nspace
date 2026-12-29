import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SoundEngine } from "./engine.js";
import { MUSIC_PLAY_MS, MUSIC_REST_MS } from "./rules.js";
import { DEFAULT_SOUND_SETTINGS } from "./settings.js";

/** What the music is heading for: the last value its gain was sent to. */
let gains: { target: number }[] = [];

class FakeContext {
  state = "running";
  sampleRate = 48_000;
  destination = {};
  get currentTime(): number {
    return performance.now() / 1000;
  }
  private node = (): object => {
    const n: Record<string, unknown> = { connect: (to: unknown) => to, disconnect: () => {} };
    return n;
  };
  createGain(): object {
    const gain = {
      value: 1,
      target: 1,
      setTargetAtTime(v: number) {
        this.target = v;
      },
      setValueCurveAtTime: () => {},
    };
    gains.push(gain);
    return { ...this.node(), gain };
  }
  createBiquadFilter(): object {
    return { ...this.node(), frequency: { value: 0, setTargetAtTime: () => {} } };
  }
  createDynamicsCompressor(): object {
    const p = (): object => ({ value: 0 });
    return { ...this.node(), threshold: p(), knee: p(), ratio: p(), attack: p(), release: p() };
  }
  createBufferSource(): object {
    return { ...this.node(), playbackRate: { value: 1 }, start: () => {}, stop: () => {} };
  }
  resume = async (): Promise<void> => {};
  close = async (): Promise<void> => {};
  decodeAudioData = async (): Promise<object> => ({ sampleRate: 48_000, getChannelData: () => new Float32Array(8) });
}

describe("the music rests", () => {
  let engine: SoundEngine;
  const heard = (): boolean => gains[0]!.target > 0;
  const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

  beforeEach(async () => {
    vi.useFakeTimers();
    gains = [];
    vi.stubGlobal("AudioContext", FakeContext);
    vi.stubGlobal("OfflineAudioContext", FakeContext);
    vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
    engine = new SoundEngine(DEFAULT_SOUND_SETTINGS);
    engine.setTrack("commons", 1, true);
    engine.unlock();
    await pass(100);
  });
  afterEach(() => {
    engine.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("plays for a while, rests for a while, and comes back in step", async () => {
    expect(heard()).toBe(true);
    const at = engine.musicAt()!;
    await pass(MUSIC_PLAY_MS);
    expect(heard()).toBe(false);
    expect(engine.musicAt()).toBeNull();
    await pass(MUSIC_REST_MS);
    expect(heard()).toBe(true);
    expect(engine.musicAt()).toBeCloseTo(at + (MUSIC_PLAY_MS + MUSIC_REST_MS) / 1000, 3);
  });

  it("greets a player who comes to another place", async () => {
    await pass(MUSIC_PLAY_MS);
    engine.setTrack("pixel", 1, true);
    await pass(100);
    expect(heard()).toBe(true);
    await pass(MUSIC_PLAY_MS - 1000);
    expect(heard()).toBe(true);
  });

  it("rests on when only night falls", async () => {
    await pass(MUSIC_PLAY_MS);
    engine.setTrack("night", 6);
    await pass(100);
    expect(heard()).toBe(false);
  });

  it("draws back, falls silent and comes back in step at the end of a round", async () => {
    const full = gains[0]!.target;
    const at = engine.musicAt()!;
    engine.hold("thin");
    expect(gains[0]!.target).toBeCloseTo(full / 2);
    engine.hold("silent");
    expect(heard()).toBe(false);
    await pass(5000);
    engine.hold("full");
    expect(gains[0]!.target).toBe(full);
    expect(engine.musicAt()).toBeCloseTo(at + 5, 3);
  });

  it("is there at once for somebody who sets the music", async () => {
    await pass(MUSIC_PLAY_MS);
    engine.applySettings({ ...DEFAULT_SOUND_SETTINGS, music: { on: true, volume: 80 } });
    expect(heard()).toBe(true);
    await pass(MUSIC_PLAY_MS);
    engine.applySettings({ ...DEFAULT_SOUND_SETTINGS, music: { on: true, volume: 80 }, effects: { on: true, volume: 10 } });
    expect(heard()).toBe(false);
  });

  it("stays off when it is switched off, and starts with music when switched on", async () => {
    engine.applySettings({ ...DEFAULT_SOUND_SETTINGS, music: { on: false, volume: 40 } });
    await pass(MUSIC_PLAY_MS + MUSIC_REST_MS + 1000);
    expect(heard()).toBe(false);
    engine.applySettings(DEFAULT_SOUND_SETTINGS);
    await pass(100);
    expect(heard()).toBe(true);
  });
});
