import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AtlasRoom } from "./atlasTypes.js";

vi.mock("../game/Game.js", () => ({ Game: class { constructor() { throw new Error("no WebGL"); } } }));
import { AtlasPreviews, cutOut, previewVersion } from "./atlasPreviews.js";

const room = (id: string, more: Partial<AtlasRoom> = {}) => ({ id, preview: true, builtAt: null, ...more }) as AtlasRoom;

describe("pictures of rooms", () => {
  let fetches: string[];
  beforeEach(() => {
    vi.useFakeTimers();
    fetches = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const answer = (status: number) =>
    vi.stubGlobal("fetch", async (url: string) => (fetches.push(url), { ok: status === 200, status, json: async () => ({}) }));
  const make = (limit = 10) => new AtlasPreviews({ token: () => "t", limit, ready: vi.fn() });

  it("asks one at a time, never for more than the limit, and not again after a no", async () => {
    answer(403);
    const p = make(3);
    const rooms = ["a", "b", "c", "d"].map((id) => room(id));
    p.want(rooms);
    await vi.advanceTimersByTimeAsync(10);
    expect(fetches).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(120_000);
    p.want(rooms);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetches).toHaveLength(3);
    p.dispose();
  });

  it("does not ask for rooms without a picture, nor after the map was closed", async () => {
    answer(403);
    const p = make();
    p.want([room("x", { preview: false }), room("a"), room("b")]);
    await vi.advanceTimersByTimeAsync(10);
    p.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetches).toEqual([expect.stringContaining("/api/rooms/a/preview")]);
    p.dispose();
  });

  it("gives up on pictures without WebGL instead of trying every room", async () => {
    answer(200);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const p = make();
    p.want([room("a"), room("b"), room("c")]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetches).toHaveLength(1);
    expect(p.get("a")).toBeNull();
    expect(document.body.childElementCount).toBe(0);
    warn.mockRestore();
    p.dispose();
  });

  it("has a new address after somebody built, so the old answer is not used again", () => {
    expect(previewVersion({ builtAt: 1 }, 0)).not.toBe(previewVersion({ builtAt: 2 }, 0));
    expect(previewVersion({ builtAt: 1 }, 0)).toBe(previewVersion({ builtAt: 1 }, 1000));
  });

  it("finds the background between the black and the white picture", () => {
    const [B, W] = [[0x07, 0x0a, 0x0f], [0xd4, 0xdc, 0xe8]];
    const over = (c: number[], a: number, bg: number[]) => [...c.map((v, i) => Math.round(v * a + bg[i]! * (1 - a))), 255];
    const red = [200, 40, 30];
    const black = new Uint8ClampedArray([...over(red, 0, B!), ...over(red, 1, B!), ...over(red, 0.5, B!)]);
    cutOut(black, new Uint8ClampedArray([...over(red, 0, W!), ...over(red, 1, W!), ...over(red, 0.5, W!)]));
    expect(black[3]).toBe(0);
    expect([...black.slice(4, 8)]).toEqual([...red, 255]);
    expect(black[11]).toBeGreaterThan(124);
    expect(black[11]).toBeLessThan(131);
    expect(Math.abs(black[8]! - red[0]!)).toBeLessThan(4);
  });
});
