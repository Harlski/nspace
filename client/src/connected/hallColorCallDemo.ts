/** How Color Call goes, without words: colors to remember, tiles to remember, cracks, and who is left. */
import { CELL_PX, colorOf, css, drawCell, drawMark } from "./hallColorCallDraw.js";
import { part, type DemoPen, type DemoScene } from "./hallDemo.js";

export const DEMO_SIDE = 5;
const HALF = (DEMO_SIDE - 1) / 2;
/** Slower than in the game, to follow it. */
const STEP_MS = 270;
const APPEARS = 300;
const TAP_MS = 550;

type Spot = readonly [x: number, z: number];
/** `turn`: how many steps they take before they think again, and `wait`: for how long. */
type Someone = { who: 0 | 1 | 2; at: Spot; walk?: readonly Spot[]; from?: number; turn?: number; wait?: number };
type Act = {
  /** The floor and the mark in the bar, from when on. The last one holds until the floor falls. */
  floors: ReadonlyArray<readonly [from: number, cells: string, mark: string]>;
  /** What is left of it: every tile that is not a dot. */
  holds: string;
  /** When they begin to look for a tile, and the time runs. */
  asked?: number;
  fall: number;
  people: readonly Someone[];
  crown?: boolean;
};

/** Tiles that somebody fell by, after `ms`. */
const fallen = (ms: number): number => (ms <= 0 ? 0 : 0.5 * 14 * (ms / 1000) ** 2);
const cellAt = (cells: string, [x, z]: Spot): string => cells[(z + HALF) * DEMO_SIDE + x + HALF]!;

function whereIs(p: Someone, ms: number): Spot {
  const path = [p.at, ...(p.walk ?? [])];
  const { turn = Infinity, wait = 0 } = p;
  const steps = (ms - (p.from ?? 0)) / STEP_MS;
  const s = Math.min(path.length - 1, Math.max(0, steps <= turn ? steps : Math.max(turn, steps - wait / STEP_MS)));
  const [a, b] = [path[Math.floor(s)]!, path[Math.ceil(s)]!];
  return [a[0] + (b[0] - a[0]) * (s % 1), a[1] + (b[1] - a[1]) * (s % 1)];
}

function scene(a: Act): DemoScene {
  const end = a.fall + (a.crown ? 2400 : 1700);
  const draw = (pen: DemoPen, ms: number): void => {
    const [, cells, mark] = a.floors.filter(([from]) => ms >= from).at(-1) ?? a.floors[0]!;
    const [since] = a.floors.find(([, , m]) => m === mark)!;
    const gone = ms - a.fall;
    // It ends as the next one begins.
    pen.g.globalAlpha = Math.min(part(ms, 0, 200), 1 - part(ms, end - 200, end));
    [...cells].forEach((cell, i) => {
      const [x, z] = [(i % DEMO_SIDE) - HALF, Math.floor(i / DEMO_SIDE) - HALF];
      const falls = a.holds[i] === ".";
      const shown = gone > 0 && !falls ? a.holds[i]! : cell;
      const mine = shown === "n" ? null : (g: CanvasRenderingContext2D) => drawCell(g, shown, i);
      pen.tile(x, z, css(colorOf(shown)), CELL_PX, mine, falls ? fallen(gone - ((i * 37) % 5) * 30) : 0);
    });
    for (const p of a.people) {
      const spot = whereIs(p, ms);
      const last = p.walk?.at(-1);
      if (p.who === 0 && last) pen.tap(...last, part(ms, (p.from ?? 0) - TAP_MS * 0.7, (p.from ?? 0) + TAP_MS * 0.3));
      const holds = cellAt(a.holds, last ?? p.at) !== ".";
      const over = holds && gone > 350 ? (a.crown ? "crown" : "tick") : null;
      pen.face(p.who, ...spot, { down: holds ? 0 : fallen(gone - 120), over, since: part(gone, 350, 650) });
    }
    if (mark && ms >= APPEARS) {
      const asked = a.asked ?? APPEARS;
      const left = gone > 0 ? null : ms < asked ? 1 - part(ms, APPEARS, asked) : 1 - part(ms, asked, a.fall);
      pen.task(CELL_PX, (g) => drawMark(g, mark), part(ms, Math.max(APPEARS, since), Math.max(APPEARS, since) + 260), left);
    }
  };
  return { ms: end, still: a.fall + 420, draw };
}

/** Tiles from the back to the front, as they are counted on the server. */
const COLORED = "11333" + "11300" + "22200" + "33211" + "33211";
const only = (cells: string, c: string): string => cells.replace(new RegExp(`[^${c}]`, "g"), ".");
const MEMORY = "nsnnn" + "nnnnn" + "nsnnn" + "nnnnn" + "nnsns";
const PLAIN = "n".repeat(DEMO_SIDE ** 2);
const CRACKS = "nxxxn" + "xxxnx" + "xnxxx" + "nxxnx" + "xxnxx";

/** The colors go before one of them is asked for. One of them thinks again and follows the viewer. */
const CALL = scene({
  floors: [[0, COLORED, "*"], [1700, PLAIN, "0"], [4500, COLORED, "0"]], holds: only(COLORED, "0"), asked: 1700, fall: 5100,
  people: [
    { who: 0, at: [-1, 0], walk: [[0, 0], [1, 0]], from: 2300 },
    { who: 1, at: [0, 2], walk: [[1, 2], [2, 2], [2, 1], [2, 0]], from: 2100, turn: 2, wait: 750 },
    { who: 2, at: [-2, 2], walk: [[-1, 2]], from: 2600 },
  ],
});
const REMEMBER = scene({
  floors: [[0, PLAIN, "s"], [APPEARS, MEMORY, "s"], [1700, PLAIN, "?"]], holds: only(MEMORY, "s"), asked: 1700, fall: 3900,
  people: [
    { who: 0, at: [1, -1], walk: [[0, -1], [-1, -1], [-1, 0]], from: 2350 },
    { who: 1, at: [2, 1], walk: [[2, 2]], from: 2700 },
    { who: 2, at: [-2, 2], walk: [[-1, 2]], from: 2600 },
  ],
});
const CRACKED = scene({
  floors: [[0, PLAIN, "x"], [1200, CRACKS, "x"]], holds: only(CRACKS, "n"), fall: 3000,
  people: [
    { who: 0, at: [0, 0], walk: [[0, 1], [1, 1]], from: 1900 },
    { who: 1, at: [-2, 1] },
    { who: 2, at: [1, -2], walk: [[0, -2]], from: 2100 },
  ],
});
const LAST = scene({
  floors: [[0, PLAIN, "2"], [1700, COLORED, "2"]], holds: only(COLORED, "2"), fall: 2300, crown: true,
  people: [{ who: 0, at: [-1, 0] }, { who: 2, at: [1, 0], walk: [[1, 1]], from: 900 }],
});

export const colorCallScenes = (together: boolean): readonly DemoScene[] => (together ? [CALL, REMEMBER, CRACKED, LAST] : [CALL, REMEMBER, CRACKED]);
