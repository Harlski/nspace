/** Undo in the client: which step goes back, what shows at once, and what waits for the server. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BlockStyleProps } from "./blockStyle.js";
import { blockKey } from "./grid.js";
import { OwnEdits, type ShownBlock } from "./ownEdits.js";

type Blocks = Map<string, BlockStyleProps>;
type Body = Record<string, any>;
type News = { add?: ShownBlock[]; remove?: string[]; undoResult?: Body; done?: Body };
type Column = (BlockStyleProps | undefined)[];

const LEVELS = [0, 1, 2];
const cube = (colorRgb: number, more: Partial<BlockStyleProps> = {}): BlockStyleProps => ({
  passable: false, half: false, quarter: false, hex: false, pyramid: false, sphere: false, ramp: false, rampDir: 0, colorRgb, ...more,
});
const sorted = (m: Blocks): string[] => [...m].map(([k, b]) => `${k} ${b.colorRgb}${b.locked ? " locked" : ""}`).sort();

/**
 * A client and a server with a line between them. Nothing moves until `up` (the server gets the next
 * message) and `down` (the client gets everything one message led to).
 */
function game({ undo = true } = {}) {
  const shown: Blocks = new Map();
  const real: Blocks = new Map();
  const toServer: Body[] = [];
  const toClient: News[] = [];
  let steps: { id: number; tiles: { tile: string; before: Column; after: Column }[]; paint?: boolean }[] = [];
  let ids = 0;
  let online = true;
  const taken = new Set<string>();
  const refused = new Set<string>();
  const never = vi.fn();
  const column = (tile: string): Column => LEVELS.map((y) => real.get(`${tile},${y}`));
  const apply = (add: readonly ShownBlock[], remove: readonly string[]): void => {
    for (const k of remove) shown.delete(k);
    for (const { x, z, y, ...b } of add) shown.set(blockKey(x, z, y), b);
  };
  const edits = new OwnEdits({
    blockAt: (x, z, y) => shown.get(blockKey(x, z, y)) ?? null,
    show: apply,
    send: (body) => {
      if (online) toServer.push(JSON.parse(JSON.stringify(body)));
      return online;
    },
    occupied: (x, z) => taken.has(`${x},${z}`),
    undoNever: never,
  });
  edits.enter(undo ? [] : undefined);

  /** Changes the room and returns what everybody is told. */
  const set = (changes: Record<string, BlockStyleProps | undefined>): News => {
    const news = { add: [] as ShownBlock[], remove: [] as string[] };
    for (const [k, b] of Object.entries(changes)) {
      const [x, z, y] = k.split(",").map(Number);
      if (b) {
        real.set(k, b);
        news.add.push({ ...b, x: x!, z: z!, y: y! });
      } else {
        real.delete(k);
        news.remove.push(k);
      }
    }
    return news;
  };
  const step = (tiles: string[], changes: Parameters<typeof set>[0], paint?: Body): [News, number] => {
    const before = tiles.map(column);
    const news = set(changes);
    const all = tiles.map((tile, i) => ({ tile, before: before[i]!, after: column(tile) }));
    const begun = paint?.sameStep
      ? steps.find((s) => s.paint && s.tiles[0]!.tile === tiles[0] && LEVELS.every((y) => s.tiles[0]!.after[y] === before[0]![y]))
      : undefined;
    if (begun) begun.tiles[0]!.after = all[0]!.after;
    else steps.push({ id: ++ids, tiles: all, paint: Boolean(paint) });
    if (steps.length > 20) steps.shift();
    return [news, begun?.id ?? ids];
  };
  const work = (m: Body): News => {
    const done: Body = { editSeq: m.editSeq };
    const tile = `${m.x},${m.z}`;
    const [x, z] = [Number(m.x), Number(m.z)];
    let news: News = {};
    const did = ([n, id]: [News, number]): void => {
      news = n;
      if (undo) done.undoStep = id;
    };
    if (refused.has(tile)) return { done };
    if (m.type === "placeBlock") {
      const y = LEVELS.find((l) => !real.has(blockKey(x, z, l)));
      if (y !== undefined) did(step([tile], { [blockKey(x, z, y)]: cube(m.colorRgb) }));
    } else if (m.type === "setObstacleProps") {
      const k = blockKey(x, z, m.y);
      if (real.has(k)) did(step([tile], { [k]: cube(m.colorRgb) }, m));
    } else if (m.type === "removeObstacle") {
      const k = blockKey(x, z, m.y);
      const special = real.get(k)?.gate;
      if (real.has(k)) did(step([tile], { [k]: undefined }));
      if (special) {
        steps.pop();
        done.undoStep = 0;
      }
    } else if (m.type === "moveObstacle") {
      const [from, to] = [`${m.fromX},0`, `${m.toX},0`];
      const b = real.get(`${from},0`);
      if (b && !real.has(`${to},0`)) did(step([from, to], { [`${from},0`]: undefined, [`${to},0`]: { ...b } }));
    } else if (m.type === "placeDesignInRoom") {
      const tiles = (m.tiles as [number, number][]).map(([a, b]) => `${a},${b}`);
      did(step(tiles, Object.fromEntries(tiles.flatMap((t) => LEVELS.map((y) => [`${t},${y}`, y === 0 ? cube(0xffffff) : undefined])))));
    } else if (m.type === "undoBuild") {
      const s = steps.find((o) => o.id === m.step);
      if (!s) return { undoResult: { ok: false, step: m.step }, done };
      if (s.tiles.some((t) => taken.has(t.tile) && t.before.some((b, y) => b && !t.after[y]))) {
        return { undoResult: { ok: false, step: m.step, kept: true }, done };
      }
      steps = steps.filter((o) => o !== s);
      const same = s.tiles.filter((t) => LEVELS.every((y) => real.get(`${t.tile},${y}`) === t.after[y]));
      const whole = s.tiles.length !== 2 || same.length === 2;
      const back = whole ? same : [];
      const changes: Record<string, BlockStyleProps | undefined> = {};
      for (const t of back) for (const y of LEVELS) if (t.before[y] !== t.after[y]) changes[`${t.tile},${y}`] = t.before[y];
      news = set(changes);
      news.undoResult = { ok: back.length > 0, step: m.step, restored: back.length, skipped: s.tiles.length - back.length };
    }
    return { ...news, done };
  };
  const tell = (n: News): void => {
    const { add, remove } = edits.take(n.add ?? [], n.remove ?? []);
    apply(add, remove);
    if (n.undoResult?.kept) edits.undoKept(n.undoResult.step);
    if (n.done) edits.answered(n.done.editSeq, n.done.tooSoon, n.done.undoStep);
  };
  const up = (n = 1): void => {
    for (let i = 0; i < n && toServer.length > 0; i++) toClient.push(work(toServer.shift()!));
  };
  const down = (n = 1): void => {
    for (let i = 0; i < n && toClient.length > 0; i++) tell(toClient.shift()!);
  };
  return {
    edits, shown, real, toServer, toClient, taken, refused, never, up, down,
    /** Everything arrives, also what is sent because of it. */
    settle: () => {
      for (let i = 0; i < 400; i++) {
        up(99);
        down(99);
        vi.advanceTimersByTime(50);
      }
    },
    /** Somebody else. */
    other: (changes: Parameters<typeof set>[0]) => toClient.push(set(changes)),
    place: (x: number, z: number, colorRgb: number) => {
      const y = LEVELS.find((l) => !shown.has(blockKey(x, z, l)));
      if (y === undefined) return;
      edits.do({ body: { type: "placeBlock", x, z, colorRgb }, tiles: [{ x, z }], shows: { add: [{ ...cube(colorRgb), x, z, y }], remove: [] } });
    },
    paint: (x: number, z: number, colorRgb: number, y = 0) =>
      edits.do({ body: { type: "setObstacleProps", x, z, y, colorRgb }, tiles: [{ x, z }], key: `props ${blockKey(x, z, y)}`, shows: { add: [{ ...cube(colorRgb), x, z, y }], remove: [] } }),
    remove: (x: number, z: number, y = 0) =>
      edits.do({ body: { type: "removeObstacle", x, z, y }, tiles: [{ x, z }], shows: shown.get(blockKey(x, z, y))?.gate ? undefined : { add: [], remove: [blockKey(x, z, y)] } }),
    move: (from: number, to: number) =>
      edits.do({
        body: { type: "moveObstacle", fromX: from, toX: to },
        tiles: [{ x: from, z: 0 }, { x: to, z: 0 }],
        shows: { add: [{ ...shown.get(blockKey(from, 0, 0))!, x: to, z: 0, y: 0 }], remove: [blockKey(from, 0, 0)] },
      }),
    prefab: (...tiles: [number, number][]) =>
      edits.do({ body: { type: "placeDesignInRoom", tiles }, tiles: tiles.map(([x, z]) => ({ x, z })) }),
    color: (x: number, z: number, y = 0) => shown.get(blockKey(x, z, y))?.colorRgb,
    cut: () => {
      online = false;
      toServer.length = 0;
      toClient.length = 0;
    },
    back: () => {
      online = true;
      shown.clear();
      for (const [k, b] of real) shown.set(k, { ...b });
      edits.again(undo ? steps.map((s) => s.id) : undefined);
    },
    serverSteps: () => steps.map((s) => s.id),
  };
}

const RED = 0xff0000;
const BLUE = 0x0000ff;
const GREEN = 0x00ff00;

describe("undo of own edits", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("shows at once, and the server agrees", () => {
    const g = game();
    g.place(1, 1, RED);
    g.up(), g.down();
    g.paint(1, 1, BLUE);
    g.up(), g.down();
    expect(g.edits.undo()).toBe("asked");
    expect(g.color(1, 1)).toBe(RED);
    expect(g.edits.undo()).toBe("asked");
    expect(g.color(1, 1)).toBeUndefined();
    expect(g.real.get("1,1,0")!.colorRgb, "nothing has reached the server").toBe(BLUE);
    expect(g.edits.canUndo).toBe(false);
    g.settle();
    expect(g.real.size).toBe(0);
    expect(g.shown.size).toBe(0);
  });

  it("the edit is still on its way: that one goes back, with its number once it is known", () => {
    const g = game();
    g.place(1, 1, RED);
    g.place(2, 1, BLUE);
    g.edits.undo();
    expect([g.color(1, 1), g.color(2, 1)]).toEqual([RED, undefined]);
    expect(g.toServer.map((m) => m.type), "it waits for the number").toEqual(["placeBlock", "placeBlock"]);
    g.up(2), g.down(2);
    expect(g.toServer).toEqual([{ type: "undoBuild", step: 2, editSeq: 3 }]);
    expect(g.color(2, 1), "the answer of the edit does not flash up").toBeUndefined();
    g.settle();
    expect(sorted(g.real)).toEqual(["1,1,0 16711680"]);
    expect(sorted(g.shown)).toEqual(sorted(g.real));
  });

  it("the edit has not even left: nothing is sent for it", () => {
    const g = game();
    for (let x = 0; x < 6; x++) g.place(x, 1, RED);
    expect(g.toServer).toHaveLength(4);
    g.edits.undo();
    g.edits.undo();
    expect([4, 5].map((x) => g.color(x, 1))).toEqual([undefined, undefined]);
    g.settle();
    expect(g.real.size).toBe(4);
    expect(g.serverSteps()).toHaveLength(4);
    expect(g.edits.canUndo).toBe(true);
  });

  it("somebody changed it: nothing false is shown, and their work stays", () => {
    const g = game();
    g.place(1, 1, RED);
    g.up(), g.down();
    g.other({ "1,1,0": cube(GREEN) });
    g.down();
    g.edits.undo();
    expect(g.color(1, 1)).toBe(GREEN);
    g.settle();
    expect(g.color(1, 1)).toBe(GREEN);
    expect(g.edits.canUndo).toBe(false);
  });

  it("somebody was quicker than my undo: it shows, and then theirs stays", () => {
    const g = game();
    g.place(1, 1, RED);
    g.up(), g.down();
    g.other({ "1,1,0": cube(GREEN) });
    g.edits.undo();
    expect(g.color(1, 1)).toBeUndefined();
    g.settle();
    expect(g.color(1, 1)).toBe(GREEN);
  });

  it("somebody built on the tile first: my block above theirs goes, theirs stays", () => {
    const g = game();
    g.other({ "1,1,0": cube(GREEN) });
    g.place(1, 1, RED);
    g.edits.undo();
    g.settle();
    expect(sorted(g.real)).toEqual([`1,1,0 ${GREEN}`]);
    expect(sorted(g.shown)).toEqual(sorted(g.real));
  });

  it("somebody stands there: nothing shows, and the step can be taken back later", () => {
    const g = game();
    g.place(1, 1, RED);
    g.up(), g.down();
    g.remove(1, 1);
    g.up(), g.down();
    g.place(5, 5, BLUE);
    g.up(), g.down();
    g.edits.undo();
    g.up(), g.down();
    g.taken.add("1,1");
    g.edits.undo();
    g.place(6, 6, GREEN);
    expect(g.color(1, 1)).toBeUndefined();
    g.settle();
    expect(g.color(1, 1)).toBeUndefined();
    g.taken.clear();
    g.edits.undo();
    g.settle();
    expect(g.color(6, 6), "the newer step first").toBeUndefined();
    g.edits.undo();
    expect(g.color(1, 1)).toBe(RED);
    g.settle();
    expect(g.color(1, 1)).toBe(RED);
  });

  it("a prefab goes back in one step and at once, but nothing is shown before it was there", () => {
    const g = game();
    g.other({ "1,1,0": cube(RED), "1,1,1": cube(BLUE) });
    g.down();
    g.prefab([1, 1], [2, 1], [3, 1]);
    g.edits.undo();
    expect(sorted(g.shown)).toEqual([`1,1,0 ${RED}`, `1,1,1 ${BLUE}`]);
    g.settle();
    expect(sorted(g.shown)).toEqual([`1,1,0 ${RED}`, `1,1,1 ${BLUE}`]);
    g.prefab([1, 1], [2, 1], [3, 1]);
    g.up(), g.down();
    expect(g.color(3, 1)).toBe(0xffffff);
    g.edits.undo();
    expect(sorted(g.shown)).toEqual([`1,1,0 ${RED}`, `1,1,1 ${BLUE}`]);
    g.settle();
    expect(sorted(g.shown)).toEqual(sorted(g.real));
  });

  it("a prefab waits for the blocks under it that are still on their way", () => {
    const g = game();
    for (let x = 0; x < 6; x++) g.place(x, 1, RED);
    g.prefab([4, 1], [5, 1]);
    g.settle();
    expect([4, 5].map((x) => g.color(x, 1))).toEqual([0xffffff, 0xffffff]);
    g.edits.undo();
    g.settle();
    expect(sorted(g.real)).toEqual([0, 1, 2, 3, 4, 5].map((x) => `${x},1,0 ${RED}`));
  });

  it("a gate that comes back is not promised", () => {
    const g = game();
    g.other({ "1,1,0": cube(RED, { gate: { exitX: 1, exitZ: 2 } as never }), "2,1,0": cube(RED) });
    g.down();
    g.prefab([1, 1], [2, 1]);
    g.up(), g.down();
    g.edits.undo();
    expect([g.color(1, 1), g.color(2, 1)], "the plain tile at once, the gate when the server says so").toEqual([0xffffff, RED]);
  });

  it("a thing that never comes back is said so, before older steps go", () => {
    const g = game();
    g.other({ "1,1,0": cube(RED, { gate: {} as never }), "2,1,0": cube(RED, { gate: {} as never }) });
    g.down();
    g.place(4, 4, BLUE);
    g.remove(1, 1);
    g.settle();
    expect(g.edits.undo()).toBe("never");
    expect(g.color(4, 4)).toBe(BLUE);
    // Also when the server has not answered yet.
    g.remove(2, 1);
    expect(g.edits.undo()).toBe("asked");
    g.settle();
    expect(g.never).toHaveBeenCalledTimes(1);
    expect(g.color(4, 4)).toBe(BLUE);
    expect(g.edits.undo()).toBe("asked");
    g.settle();
    expect(g.real.size).toBe(0);
    expect(g.edits.undo()).toBe("nothing");
  });

  it("only things that never come back: no button", () => {
    const g = game();
    g.other({ "1,1,0": cube(RED, { gate: {} as never }) });
    g.down();
    g.remove(1, 1);
    g.settle();
    expect(g.edits.canUndo).toBe(false);
  });

  it("a refused edit is no step", () => {
    const g = game();
    g.place(1, 1, RED);
    g.settle();
    g.refused.add("2,2");
    g.place(2, 2, RED);
    g.settle();
    g.edits.undo();
    g.settle();
    expect(g.real.size).toBe(0);
    // Undone before the refusal came: the older step stays.
    g.place(1, 1, RED);
    g.place(2, 2, RED);
    g.edits.undo();
    g.settle();
    expect(sorted(g.shown)).toEqual([`1,1,0 ${RED}`]);
    expect(g.edits.canUndo).toBe(true);
  });

  it("the colours of one drag are one step, a second drag is another", () => {
    const g = game();
    g.place(1, 1, RED);
    g.settle();
    for (let c = 1; c < 12; c++) {
      g.paint(1, 1, c);
      vi.advanceTimersByTime(60);
      if (c % 3 === 0) g.up(), g.down();
    }
    g.settle();
    vi.advanceTimersByTime(2000);
    for (let c = 20; c < 24; c++) g.paint(1, 1, c);
    g.edits.undo();
    expect(g.color(1, 1)).toBe(11);
    g.edits.undo();
    expect(g.color(1, 1)).toBe(RED);
    g.settle();
    expect(g.color(1, 1)).toBe(RED);
    expect(g.serverSteps()).toHaveLength(1);
  });

  it("a drag that something else interrupts goes back in the right order", () => {
    const g = game();
    g.place(1, 1, RED);
    g.settle();
    for (let x = 3; x < 7; x++) g.place(x, 1, RED);
    g.paint(1, 1, BLUE);
    g.place(7, 1, RED);
    g.paint(1, 1, GREEN);
    g.edits.undo();
    expect([g.color(1, 1), g.color(7, 1)]).toEqual([BLUE, RED]);
    g.edits.undo();
    expect([g.color(1, 1), g.color(7, 1)]).toEqual([BLUE, undefined]);
    g.settle();
    expect([g.color(1, 1), g.color(7, 1)]).toEqual([BLUE, undefined]);
  });

  it("too soon: it goes out again", () => {
    const g = game();
    g.place(1, 1, RED);
    g.settle();
    g.edits.undo();
    const { editSeq } = g.toServer.shift()!;
    g.edits.answered(editSeq, true);
    expect(g.color(1, 1)).toBeUndefined();
    g.settle();
    expect(g.real.size).toBe(0);
  });

  it("after a lost connection the steps are still there", () => {
    const g = game();
    g.place(1, 1, RED);
    g.settle();
    g.place(2, 1, BLUE);
    g.up();
    g.cut(); // the answer never came
    g.back();
    expect(g.edits.canUndo).toBe(true);
    g.edits.undo();
    g.settle();
    expect(sorted(g.shown)).toEqual([`1,1,0 ${RED}`]);
    g.edits.undo();
    expect(g.shown.size, "this one we know: at once").toBe(0);
    g.settle();
    expect(g.real.size).toBe(0);
  });

  it("an undo that got lost is done again, one that arrived is not", () => {
    for (const arrives of [false, true]) {
      const g = game();
      g.place(1, 1, RED);
      g.place(2, 1, RED);
      g.settle();
      g.edits.undo();
      if (arrives) g.up();
      g.cut();
      g.back();
      expect(g.color(2, 1)).toBeUndefined();
      g.settle();
      expect(sorted(g.shown)).toEqual([`1,1,0 ${RED}`]);
      expect(sorted(g.shown)).toEqual(sorted(g.real));
    }
  });

  it("an edit that was taken back before the cut is not done again", () => {
    const g = game();
    g.place(1, 1, RED);
    g.edits.undo();
    g.cut();
    g.back();
    g.settle();
    expect(g.real.size).toBe(0);
    expect(g.edits.canUndo).toBe(false);
  });

  it("another room, or undo switched off: nothing to take back", () => {
    const g = game();
    g.place(1, 1, RED);
    g.settle();
    g.edits.enter([]);
    expect(g.edits.canUndo).toBe(false);
    expect(g.edits.undo()).toBe("nothing");
    const off = game({ undo: false });
    off.place(1, 1, RED);
    off.paint(1, 1, BLUE);
    off.paint(1, 1, GREEN);
    off.settle();
    expect(off.edits.canUndo).toBe(false);
    expect(off.edits.undo()).toBe("nothing");
    expect(off.toServer).toEqual([]);
  });

  it("whatever happens in between, the picture ends up as the server has it", () => {
    let seed = 7;
    const random = (n: number): number => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    for (let round = 0; round < 400; round++) {
      const g = game();
      // Of a long row only the last 20 can be taken back.
      const short = round % 2 === 0;
      const alone = round % 4 === 0;
      for (let i = 0; i < (short ? 20 : 60); i++) {
        const [x, z, c] = [random(3), random(2), random(0xffffff)];
        const top = LEVELS.filter((y) => g.shown.has(blockKey(x, z, y))).at(-1);
        const what = random(12);
        if (what < 3) g.place(x, z, c);
        else if (what === 3 && top !== undefined) g.paint(x, z, c, top);
        else if (what === 4 && top !== undefined) g.remove(x, z, top);
        else if (what === 5 && g.shown.has(blockKey(x, 0, 0)) && !g.shown.has(blockKey((x + 1) % 3, 0, 0))) g.move(x, (x + 1) % 3);
        else if (what === 6) g.prefab([0, 0], [1, 0], [2, 0], [0, 1]);
        else if (what < 9) g.edits.undo();
        else if (what === 9 && !alone) g.other({ [blockKey(x, z, 0)]: random(3) ? cube(c) : undefined });
        else if (what === 10 && random(4) === 0) g.cut(), g.back();
        if (random(2)) g.up(random(3));
        if (random(2)) g.down(random(3));
        vi.advanceTimersByTime(random(300));
      }
      g.settle();
      expect(sorted(g.shown), `round ${round}`).toEqual(sorted(g.real));
      // Taking everything back never gets stuck.
      let n = 0;
      while (g.edits.undo() !== "nothing") {
        expect(++n).toBeLessThan(50);
        g.settle();
      }
      expect(sorted(g.shown), `round ${round}, all back`).toEqual(sorted(g.real));
      if (short) expect(g.serverSteps(), `round ${round}`).toEqual([]);
      if (alone) expect(g.real.size, `round ${round}, an empty room again`).toBe(0);
    }
  });
});
