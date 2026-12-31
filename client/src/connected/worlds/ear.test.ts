import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Ear, type Desk } from "./ear.js";

/** Remembers when each sound begins, and what it is connected to. */
function desk() {
  const begun: number[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime(this: { value: number }, v: number) { this.value = v; } });
  const node = () => ({ gain: param(), frequency: param(), pan: param(), Q: param(), to: null as unknown, connect(to: unknown) { return (this.to = to); }, disconnect() { this.to = null; }, start: (at = 0) => void begun.push(at), stop() {} });
  const ctx = {
    state: "suspended", currentTime: 0, sampleRate: 8, createBuffer: () => ({ getChannelData: () => new Float32Array(8) }),
    createGain: node, createBiquadFilter: node, createStereoPanner: node, createOscillator: node, createBufferSource: node,
  };
  return { begun, ctx, is: { ctx, out: node() } as unknown as Desk };
}

describe("the ear of a game", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("hears nothing while a replay stands still, and all of it later when it goes faster", () => {
    const d = desk();
    d.ctx.state = "running";
    const ear = new Ear(() => d.is);
    ear.hears(false, 1);
    ear.pluck(440);
    ear.swell(440, 400);
    expect(d.begun).toEqual([]);
    ear.hears(true, 1);
    ear.pluck(440, { in: 400 });
    ear.hears(true, 4);
    ear.pluck(440, { in: 400 });
    expect(d.begun.map((at) => Math.round(at * 10) / 10)).toEqual([0.4, 0.1]);
  });

  it("has room for new sounds when a replay goes on from another moment", () => {
    const d = desk();
    d.ctx.state = "running";
    const ear = new Ear(() => d.is);
    for (let i = 0; i < 40; i++) ear.pluck(440);
    const most = d.begun.length;
    expect(most).toBeLessThan(40);
    ear.cut();
    ear.pluck(440);
    expect(d.begun.length).toBe(most + 1);
  });

  it("hears what goes on for a while as soon as there is sound, and not any more after its end", () => {
    const d = desk();
    const ear = new Ear(() => d.is);
    const [hum, wind] = [ear.hum(200), ear.wind(500)];
    hum.gain(1);
    expect(d.begun.length).toBe(0);
    d.ctx.state = "running";
    hum.gain(1);
    expect(d.begun.length).toBe(2);
    ear.reset();
    wind.gain(1);
    expect(d.begun.length).toBe(2);
  });
});
