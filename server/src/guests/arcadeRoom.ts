/**
 * The Arcade: where people without an account play. At its top is the gateway to the Hub, which needs an account,
 * and from there a way leads down between the banners of all games that are open.
 * It is laid by the server and never saved, like the Experience Hall (`hall/rooms.ts`).
 */
import type { Bounds, HallBlock, HallLayout, Painted, Tile } from "../hall/rooms.js";

export const ARCADE_ROOM_ID = "arcade";
/** When the first one is full, the next one opens. All of them look the same. */
export const ARCADE_ROOM_IDS: readonly string[] = [ARCADE_ROOM_ID, "arcade-2", "arcade-3", "arcade-4"];
export const isArcadeRoomId = (roomId: string): boolean => ARCADE_ROOM_IDS.includes(roomId);

/** `yawSteps` and `anchor` are those of a billboard: it extends to the right of its anchor, seen from the front. */
export type ArcadeBanner = { gameId: string; anchor: Tile; yawSteps: 0 | 1 };
export type ArcadePlan = { layout: HallLayout; banners: ArcadeBanner[]; /** Under the gateway. */ gateway: Tile[] };

/**
 * The way leads down the screen, and at every step of it stands one banner on the right and one on the left. So a
 * phone held upright shows two games side by side, and the next ones below them.
 */
const STEP = 6;
/** From the way to the banners, how wide those are, and how far the first ones stand from the corner. */
const ASIDE = 4;
const BANNER = 4;
const FIRST = 3;
/** Never less than so many steps. */
const STEPS_MIN = 2;
/** The gateway goes across the corner, so it faces whoever looks. Its feet stand so far along both sides. */
const GATE = 5;
/** So many tiles in front of a banner are lit. */
const LIT = 3;

const FLOOR = [0x5d6cc4, 0x6777d2] as const;
const WAY = [0x8f7bff, 0x9d8bff] as const;
const WALL = 0x5a5fc0;
const WALL_TOP = 0x8389f0;
const LAMP = 0xffeaa0;
const TRUNK = 0xa9744a;
const LEAVES = [0x5fe3b0, 0xff9ad5] as const;
const CRYSTAL = [0x5ce8ff, 0xffd35c] as const;

/** `rgb`: the light in front of the banner of a game. */
export function arcadeWith(games: ReadonlyArray<{ id: string; rgb: number }>): ArcadePlan {
  const steps = Math.max(STEPS_MIN, Math.ceil(games.length / 2));
  const stepAt = (n: number): number => FIRST + n * STEP;
  const last = stepAt(steps - 1);
  /** People arrive on the first step, with the gateway above them and games all around. (0, 0) is there, as in every room. */
  const middle = stepAt(0) + 3;
  const at = (x: number, z: number): Tile => ({ x: x - middle, z: z - middle });
  /** Both sides are the same: everything on the right stands on the left too, with x and z changed over. */
  const both = (x: number, z: number): [Tile, Tile] => [at(x, z), at(z, x)];

  const floor = new Map<string, Painted>();
  const paint = ({ x, z }: Tile, rgb: number, anew = false): void => void ((anew || floor.has(`${x},${z}`)) && floor.set(`${x},${z}`, { x, z, rgb }));
  const blocks: HallBlock[] = [];
  const block = (t: Tile, y: number, rgb: number, more: Partial<HallBlock> = {}): void => void blocks.push({ ...t, y, rgb, ...more });

  // The floor reaches as far to one side as the step that it belongs to, and ends straight across the screen.
  const width = ASIDE + BANNER;
  const reach = (v: number): number => (v < FIRST ? FIRST : stepAt(Math.min(steps - 1, Math.floor((v - FIRST) / STEP)))) + width;
  const end = last + width;
  for (let x = 0; x <= end; x++) {
    for (let z = 0; z <= end; z++) {
      if (x > reach(z) || z > reach(x) || x + z < GATE || x + z > 2 * last + width + 5) continue;
      const way = Math.abs(x - z) <= 1 && x + z > GATE;
      paint(at(x, z), (way ? WAY : FLOOR)[(x + z) & 1]!, true);
    }
  }

  // The gateway: what stands across the corner looks like a straight front on the screen. Here are only the tiles and
  // a piece of wall at either end; the client draws the rest (`client/src/guest/gateway.ts`).
  const gateway = Array.from({ length: GATE - 1 }, (_, i) => at(i + 1, GATE - 1 - i));
  for (const t of both(0, GATE)) {
    block(t, 0, WALL);
    block(t, 1, WALL_TOP);
  }

  const banners: ArcadeBanner[] = [];
  for (let n = 0; n < steps; n++) {
    const c = stepAt(n);
    for (const [side, game] of [games[n * 2], games[n * 2 + 1]].entries()) {
      const here = (x: number, z: number): Tile => both(x, z)[side]!;
      const rgb = game?.rgb ?? FLOOR[0];
      // Behind a banner is a wall, and at both of its ends a lamp.
      for (let k = ASIDE - 1; k <= width; k++) {
        paint(here(c + k, c - 1), WALL, true);
        block(here(c + k, c - 1), 0, WALL);
        block(here(c + k, c - 1), 1, WALL_TOP);
      }
      for (const k of [ASIDE - 1, width]) {
        block(here(c + k, c), 0, WALL_TOP, { shape: "hex", size: 0.35 });
        block(here(c + k, c), 1, LAMP, { shape: "sphere", size: 0.6 });
      }
      for (let k = 0; game && k < BANNER; k++) {
        block(here(c + ASIDE + k, c), 0, rgb, { slab: true });
        if (k > 0 && k < BANNER - 1) for (let i = 1; i <= LIT; i++) paint(here(c + ASIDE + k, c + i), glow(rgb, 0.85 - i * 0.17));
      }
      // A billboard on the left counts from its far end.
      if (game) banners.push(side === 0 ? { gameId: game.id, anchor: here(c + ASIDE, c), yawSteps: 0 } : { gameId: game.id, anchor: here(c + ASIDE + BANNER - 1, c), yawSteps: 1 });
      // Something green on the outside of every step, and further out islands that nobody gets to.
      grow(here(c + width, c + STEP - 2), n + side);
      for (const [out, down] of [[ASIDE + 11, -3], [ASIDE + 17, 1]] as const) {
        for (let i = 0; i < 9; i++) paint(here(c + out + (i % 3), c + down + Math.floor(i / 3)), FLOOR[i & 1]!, true);
        grow(here(c + out + 1, c + down + 1), n + side + out);
      }
    }
  }
  function grow(t: Tile, n: number): void {
    if (n % 2) {
      block(t, 0, TRUNK, { shape: "hex", size: 0.4 });
      block(t, 1, LEAVES[(n >> 1) & 1]!, { shape: "sphere", size: 1.2 });
    } else block(t, 0, CRYSTAL[(n >> 1) & 1]!, { shape: "pyramid", size: 0.8 });
  }

  // The square around where people arrive is whole; the rest is laid tile by tile.
  const half = 3;
  const bounds: Bounds = { minX: -half, maxX: half, minZ: -half, maxZ: half };
  const inside = (t: Tile): boolean => Math.abs(t.x) <= half && Math.abs(t.z) <= half;
  const tiles = [...floor.values()];
  return { layout: { bounds, background: "#141a3d", spawn: { x: 0, z: 0 }, base: tiles.filter(inside), floor: tiles.filter((t) => !inside(t)), blocks }, banners, gateway };
}

let laid = arcadeWith([]);
let laidFor = "";
/** As it stands now. */
export const arcadePlan = (): ArcadePlan => laid;
/** False when these games have their banners already. */
export function planArcade(games: ReadonlyArray<{ id: string; rgb: number }>): boolean {
  const wanted = games.map((g) => g.id).join(" ");
  if (wanted === laidFor) return false;
  laidFor = wanted;
  laid = arcadeWith(games);
  return true;
}

/** So much of a color, and the rest is floor. */
function glow(rgb: number, much: number): number {
  return [16, 8, 0].reduce((out, s) => out | (Math.round(((rgb >> s) & 255) * much + ((FLOOR[0] >> s) & 255) * (1 - much)) << s), 0);
}
