import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BlockStyleProps } from "./blockStyle.js";
import { blockKey } from "./grid.js";
import { OwnEdits, type OwnEdit } from "./ownEdits.js";

const block = (colorRgb: number): BlockStyleProps => ({
  passable: false,
  half: false,
  quarter: false,
  hex: false,
  pyramid: false,
  sphere: false,
  ramp: false,
  rampDir: 0,
  colorRgb,
});
const RED = 0xff0000;
const BLUE = 0x0000ff;
const GREEN = 0x00ff00;

/** The blocks of a room, with the way the client draws them and the way the server keeps them. */
function world() {
  const shown = new Map<string, BlockStyleProps>();
  const sent: Record<string, unknown>[] = [];
  let online = true;
  const apply = (add: readonly (BlockStyleProps & { x: number; z: number; y?: number })[], remove: readonly string[]) => {
    for (const k of remove) shown.delete(k);
    for (const { x, z, y, ...b } of add) shown.set(blockKey(x, z, y ?? 0), b);
  };
  const show = vi.fn(apply);
  const edits = new OwnEdits({
    blockAt: (x, z, y) => shown.get(blockKey(x, z, y)) ?? null,
    show,
    send: (body) => {
      if (online) sent.push(body);
      return online;
    },
  });
  const levelOn = (x: number, z: number): number =>
    [0, 1, 2].find((y) => !shown.has(blockKey(x, z, y))) ?? 0;
  return {
    edits,
    shown,
    sent,
    show,
    setOnline: (on: boolean) => (online = on),
    place: (x: number, z: number, colorRgb: number) =>
      edits.do({
        body: { type: "placeBlock", x, z, colorRgb },
        tiles: [{ x, z }],
        shows: { add: [{ ...block(colorRgb), x, z, y: levelOn(x, z) }], remove: [] },
      }),
    paint: (x: number, z: number, y: number, colorRgb: number) =>
      edits.do({
        body: { type: "setObstacleProps", x, z, y, colorRgb },
        tiles: [{ x, z }],
        key: blockKey(x, z, y),
        shows: { add: [{ ...block(colorRgb), x, z, y }], remove: [] },
      }),
    move: (from: number, to: number, colorRgb: number) =>
      edits.do({
        body: { type: "moveObstacle", fromX: from, toX: to },
        tiles: [{ x: from, z: 0 }, { x: to, z: 0 }],
        shows: { add: [{ ...block(colorRgb), x: to, z: 0, y: 0 }], remove: [blockKey(from, 0, 0)] },
      }),
    /** A change the server tells everybody. */
    server: (add: [x: number, z: number, y: number, colorRgb: number][], remove: string[] = []) => {
      const news = edits.take(add.map(([x, z, y, c]) => ({ ...block(c), locked: false, x, z, y })), remove);
      if (news.add.length || news.remove.length) apply(news.add, news.remove);
    },
    last: () => Number(sent[sent.length - 1]!.editSeq),
    color: (x: number, z: number, y = 0) => shown.get(blockKey(x, z, y))?.colorRgb,
  };
}

describe("own edits", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("shows a block at once and draws nothing again when the server agrees", () => {
    const w = world();
    w.place(1, 1, RED);
    expect(w.color(1, 1)).toBe(RED);
    w.server([[1, 1, 0, RED]]);
    w.edits.answered(w.last());
    expect(w.color(1, 1)).toBe(RED);
    expect(w.show).toHaveBeenCalledTimes(1);
  });

  it("takes a refused block back, and lets others through again after that", () => {
    const w = world();
    w.place(1, 1, RED);
    w.edits.answered(w.last());
    expect(w.color(1, 1)).toBeUndefined();
    w.server([[1, 1, 0, GREEN]]);
    expect(w.color(1, 1)).toBe(GREEN);
  });

  it("restores the old colour, the removed block and both ends of a move when refused", () => {
    const w = world();
    w.server([[1, 0, 0, RED], [2, 0, 0, RED], [3, 0, 0, RED]]);
    w.paint(1, 0, 0, BLUE);
    w.edits.answered(w.last());
    w.edits.do({ body: {}, tiles: [{ x: 2, z: 0 }], shows: { add: [], remove: ["2,0,0"] } });
    w.edits.answered(w.last());
    w.move(3, 4, RED);
    expect([w.color(3, 0), w.color(4, 0)]).toEqual([undefined, RED]);
    w.edits.answered(w.last());
    expect([1, 2, 3, 4].map((x) => w.color(x, 0))).toEqual([RED, RED, RED, undefined]);
  });

  it("puts my block on top when another player was quicker on the same tile", () => {
    const w = world();
    w.place(1, 1, RED);
    w.server([[1, 1, 0, GREEN]]);
    expect(w.color(1, 1)).toBe(RED);
    w.server([[1, 1, 1, RED]]);
    w.edits.answered(w.last());
    expect([w.color(1, 1, 0), w.color(1, 1, 1)]).toEqual([GREEN, RED]);
  });

  it("waits with an edit on top of an unanswered one, and sends it after a yes", () => {
    const w = world();
    w.place(1, 1, RED);
    w.place(1, 1, BLUE);
    w.place(2, 2, GREEN);
    expect(w.sent.map((b) => [b.x, b.colorRgb])).toEqual([[1, RED], [2, GREEN]]);
    w.server([[1, 1, 0, RED]]);
    w.edits.answered(1);
    expect(w.sent.map((b) => b.colorRgb)).toEqual([RED, GREEN, BLUE]);
    expect([w.color(1, 1, 0), w.color(1, 1, 1)]).toEqual([RED, BLUE]);
  });

  it("drops what was built on a refused block, so that it never changes another one", () => {
    const w = world();
    w.place(1, 0, RED);
    w.paint(1, 0, 0, BLUE);
    w.move(1, 2, BLUE);
    w.paint(2, 0, 0, GREEN);
    // Another player got the tile: ours went on top.
    w.server([[1, 0, 0, GREEN], [1, 0, 1, RED]]);
    w.edits.answered(1);
    vi.advanceTimersByTime(5000);
    expect(w.sent).toHaveLength(1);
    expect([w.color(1, 0, 0), w.color(1, 0, 1), w.color(2, 0)]).toEqual([GREEN, RED, undefined]);
  });

  it("keeps showing the later edit when the answer to the first one comes in", () => {
    const w = world();
    w.server([[1, 0, 0, RED]]);
    w.paint(1, 0, 0, BLUE);
    w.paint(1, 0, 0, GREEN);
    w.server([[1, 0, 0, BLUE]]);
    w.edits.answered(1);
    expect(w.color(1, 0)).toBe(GREEN);
    w.edits.answered(2);
    expect(w.color(1, 0)).toBe(BLUE);
  });

  it("sends 4 at once, then one per 215 ms, and loses none", () => {
    const w = world();
    for (let x = 0; x < 20; x++) w.place(x, 0, RED);
    expect(w.sent).toHaveLength(4);
    vi.advanceTimersByTime(1080);
    expect(w.sent).toHaveLength(9);
    vi.advanceTimersByTime(11 * 216);
    expect(w.sent.map((b) => b.x)).toEqual([...Array(20).keys()]);
  });

  it("sends only the last colour of a drag", () => {
    const w = world();
    w.server([[1, 0, 0, RED]]);
    for (let c = 1; c <= 30; c++) w.paint(1, 0, 0, c);
    w.server([[1, 0, 0, 1]]);
    w.edits.answered(1);
    expect(w.sent.map((b) => b.colorRgb)).toEqual([1, 30]);
  });

  it("does not let a later colour jump over what came in between", () => {
    const w = world();
    w.server([[1, 0, 0, RED]]);
    w.paint(1, 0, 0, BLUE);
    w.paint(1, 0, 0, GREEN);
    w.edits.do({ body: { type: "removeObstacle", x: 1 }, tiles: [{ x: 1, z: 0 }], shows: { add: [], remove: ["1,0,0"] } });
    w.place(1, 0, RED);
    w.paint(1, 0, 0, BLUE);
    w.server([[1, 0, 0, BLUE]]);
    w.edits.answered(1);
    w.server([[1, 0, 0, GREEN]]);
    w.edits.answered(2);
    w.server([], ["1,0,0"]);
    w.edits.answered(3);
    w.server([[1, 0, 0, RED]]);
    w.edits.answered(4);
    vi.advanceTimersByTime(1000);
    expect(w.sent.map((b) => b.type)).toEqual([
      "setObstacleProps", "setObstacleProps", "removeObstacle", "placeBlock", "setObstacleProps",
    ]);
    expect(w.color(1, 0)).toBe(BLUE);
  });

  it("sends an edit again that came too soon", () => {
    const w = world();
    w.place(1, 0, RED);
    w.edits.answered(1, true);
    expect(w.color(1, 0)).toBe(RED);
    expect(w.sent).toHaveLength(1);
    vi.advanceTimersByTime(300);
    expect(w.sent.map((b) => b.editSeq)).toEqual([1, 2]);
    w.edits.answered(2);
    expect(w.color(1, 0)).toBeUndefined();
  });

  it("does again after a lost connection what the server has not got, and nothing twice", () => {
    const w = world();
    w.place(1, 0, RED);
    w.place(2, 0, RED);
    w.place(2, 0, BLUE);
    w.setOnline(false);
    w.place(3, 0, RED);
    // Back: the first block of tile 2 had arrived, the one on tile 1 had not.
    w.shown.clear();
    w.shown.set("2,0,0", block(RED));
    w.setOnline(true);
    w.sent.length = 0;
    w.edits.again();
    vi.advanceTimersByTime(1000);
    expect(w.sent.map((b) => [b.x, b.colorRgb])).toEqual([[1, RED], [2, BLUE], [3, RED]]);
    expect([w.color(1, 0), w.color(2, 0), w.color(2, 0, 1), w.color(3, 0)]).toEqual([RED, RED, BLUE, RED]);
  });

  it("forgets everything in another room, also answers that are still on their way", () => {
    const w = world();
    for (let x = 0; x < 8; x++) w.place(x, 0, RED);
    w.edits.clear();
    w.shown.clear();
    w.edits.answered(1);
    vi.advanceTimersByTime(5000);
    expect(w.sent).toHaveLength(4);
    expect(w.shown.size).toBe(0);
  });

  it("does not draw what only the server can judge, and shows it with the answer", () => {
    const w = world();
    w.server([[1, 0, 0, RED]]);
    const edit: OwnEdit = { body: { type: "removeObstacle", x: 1 }, tiles: [{ x: 1, z: 0 }] };
    w.edits.do(edit);
    expect(w.color(1, 0)).toBe(RED);
    w.server([], ["1,0,0"]);
    w.edits.answered(1);
    expect(w.color(1, 0)).toBeUndefined();
  });
});
