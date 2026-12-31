import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { closeWindows } from "../ui/oneWindow.js";
import { setSoundChannel } from "../sound/settings.js";
import { SIDE } from "./hallColorCall.js";
import { showReplay } from "./hallReplay.js";
import { walksOf, whereAt } from "./hallReplayFloor.js";
import type { HallReplay, HallResultRow, HallRun } from "./hallTypes.js";

vi.mock("@nspace/i18n", () => ({
  t: (k: string, v?: object) => (v ? `${k} ${JSON.stringify(v)}` : k),
  getSharedTranslator: () => ({ subscribe: () => () => {} }),
}));

describe("where somebody walked", () => {
  const steps = walksOf([
    [1000, { type: "hallWalk", address: "ADA", to: [{ x: 0, z: 0 }], put: true }],
    [2000, { type: "hallWalk", address: "BOB", to: [{ x: 9, z: 9 }] }],
    [3000, { type: "hallWalk", address: "ADA", to: [{ x: 1, z: 0 }, { x: 2, z: 0 }, { x: 3, z: 0 }] }],
    [5000, { type: "hallWalk", address: "ADA", to: [{ x: -4, z: 2 }], put: true }],
    [6000, { type: "hallRun" }],
  ]).get("ADA")!;
  it("is on their way from one tile to the next, and there at once when they are put there", () => {
    expect(steps.map((s) => [s.at, s.x])).toEqual([[1000, 0], [2600, 1], [2800, 2], [3000, 3], [5000, -4]]);
    expect([0, 1000, 2399].map((t) => whereAt(steps, t)!.x)).toEqual([0, 0, 0]);
    expect(whereAt(steps, 2500)!.x).toBeCloseTo(0.5, 1);
    expect(whereAt(steps, 2900)!.x).toBeCloseTo(2.5, 1);
    expect([4999, 5000, 9999].map((t) => whereAt(steps, t)!.x)).toEqual([3, -4, -4]);
    expect(whereAt([], 5)).toBeNull();
  });
});

describe("a replay", () => {
  const row = (address: string, place: number, points: number): HallResultRow => ({ address, name: "", place, points, left: false, me: false, steps: 0, tile: null });
  const run = (more: Partial<HallRun>): HallRun => ({
    id: 1, game: "color-call", mode: "together", phase: "go", leftMs: 0, players: ["ADA", "BOB"].map((address) => ({ address, name: "", me: false, out: false, points: 0, gained: 0 })),
    view: { round: 1, kind: "call", step: "move", leftMs: 3000, totalMs: 3000, call: 1, cells: "1".repeat(SIDE * SIDE), fell: [], again: false }, ...more,
  });
  const lines = [
    [1000, { type: "hallRun", run: run({ phase: "ready", leftMs: 3000 }) }],
    [4000, { type: "hallRun", run: run({}) }],
    [9000, { type: "hallRun", run: run({ phase: "over", results: { rows: [row("ADA", 1, 400), row("BOB", 2, 300)], trail: [], dropped: false, record: false, standing: null } }) }],
  ];
  const said: HallReplay = { kind: "replay", id: 7, game: "color-call", mode: "together", code: "color-call-0123456789ab", at: 0, names: { ADA: "Ada", BOB: "Bob" }, tape: gzipSync(JSON.stringify(lines)).toString("base64") };
  const $ = (s: string): HTMLElement => document.querySelector<HTMLElement>(s)!;
  const to = (max: boolean): void => {
    const bar = $(".cwx-replay__bar") as HTMLInputElement;
    bar.value = max ? bar.max : "0";
    bar.dispatchEvent(new Event("input"));
  };

  beforeEach(() => {
    closeWindows();
    document.body.innerHTML = "";
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });

  it("is of whoever won at first, can be seen with the eyes of the others, and closes once", async () => {
    const closed = vi.fn();
    const is = await showReplay(document.body, said, closed);
    expect($(".cwx-replay__who").textContent).toBe('Adahall.points {"points":"400"}');
    $('[data-id="eye-BOB"]').click();
    expect($(".cwx-replay__who").textContent).toBe('Bobhall.points {"points":"300"}');
    expect($(".cwx-replay__next"), "they are in Space already").toBeNull();
    is.close();
    is.close();
    expect([closed.mock.calls.length, $(".cwx-replay")]).toEqual([1, null]);
  });

  it("counts in and sounds while it goes on, and is silent while it stands still or is moved", async () => {
    const ctx = { state: "suspended" };
    const [countIn, cue] = [vi.fn(), vi.fn()];
    const desk = vi.fn(() => ({ ctx, out: {} }) as never);
    const is = await showReplay(document.body, said, () => {}, { sound: { desk, cue, countIn } });
    const last = (): unknown => countIn.mock.calls.at(-1)?.[1];
    await vi.waitFor(() => expect(last()).toBeLessThanOrEqual(1200));
    expect(last()).toBeGreaterThan(0);
    $('[data-id="go"]').click();
    expect(last(), "it stands still").toBeNull();
    countIn.mockClear();
    to(false);
    await new Promise((r) => setTimeout(r, 60));
    expect(countIn.mock.calls.filter(([, ms]) => ms !== null)).toEqual([]);
    to(true);
    await new Promise((r) => setTimeout(r, 60));
    expect(cue, "how it ended is only seen").not.toHaveBeenCalled();

    const sound = $('[data-id="sound"]');
    expect([sound.getAttribute("aria-pressed"), sound.classList.contains("is-waiting")], "nobody has touched the page yet").toEqual(["false", true]);
    // The press itself switches it on.
    sound.dispatchEvent(new Event("pointerdown"));
    ctx.state = "running";
    await vi.waitFor(() => expect(sound.getAttribute("aria-pressed")).toBe("true"));
    sound.click();
    expect(JSON.parse(localStorage.getItem("nspace_sound")!).effects.on).toBe(true);
    sound.dispatchEvent(new Event("pointerdown"));
    sound.click();
    expect(JSON.parse(localStorage.getItem("nspace_sound")!).effects.on).toBe(false);
    setSoundChannel("effects", { on: true });
    is.close();
  });

  it("can be shared, and is kept from then on", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const shared = vi.fn();
    const is = await showReplay(document.body, said, () => {}, { shared });
    $('[data-id="share-replay"]').click();
    await vi.waitFor(() => expect($(".cwx-replay__says").textContent).toBe("hall.replay.shared"));
    expect([shared.mock.calls.length, writeText.mock.calls[0]![0]]).toEqual([1, `${location.origin}/?replay=color-call-0123456789ab`]);
    is.close();
    vi.unstubAllGlobals();
  });

  it("ends with a way into Space for whoever came with the link, and stays until that is there", async () => {
    let there = (): void => {};
    const play = vi.fn(() => new Promise<void>((r) => (there = r)));
    const closed = vi.fn();
    await showReplay(document.body, said, closed, { play });
    const next = $(".cwx-replay__next");
    expect(next.hidden).toBe(true);
    to(true);
    expect([next.hidden, $(".cwx-replay__go").dataset["how"]]).toEqual([false, "again"]);
    $('[data-id="watch-again"]').click();
    expect([next.hidden, $(".cwx-replay__go").dataset["how"], $(".cwx-replay__time").textContent]).toEqual([true, "pause", expect.stringMatching(/^0:00/)]);
    to(true);
    $('[data-id="play"]').click();
    expect([play.mock.calls.length, !!$(".cwx-replay"), closed.mock.calls.length]).toEqual([1, true, 0]);
    there();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledTimes(1));
    expect($(".cwx-replay")).toBeNull();
  });
});
