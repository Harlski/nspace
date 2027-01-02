/**
 * Rusty on the ice, against somebody who plays alone (`hallTable.ts`). He looks for the way out like anybody else, and
 * now and then takes the wrong one. He stays near them: when he is ahead he gets careless, when he is behind he hurries.
 */
import { WAYS, keyOf, unpackHops, type Dir, type Tile } from "../../../server/src/hall/shared/hops.js";
import { iceMap, roomAt, slide, slideMs, type IceRoom } from "../../../server/src/hall/shared/ice.js";
import type { WorldLook } from "../../../server/src/hall/world.js";
import type { Rival } from "../post/solo.js";
import { ROBOT } from "./robot.js";

type Look = WorldLook & { rooms: IceRoom[] };
/** He looks at the first room as long as they do. */
const FIRST_MS = 1600;
/** So long he thinks before a push, and so often it is a wrong one. */
const PACE = { ahead: { ms: 2100, wrong: 0.65 }, even: { ms: 1100, wrong: 0.42 }, behind: { ms: 550, wrong: 0.15 } } as const;
/** In the last seconds he gets tired, and whoever is beside him can still win. */
const TIRED_MS = 40_000;

export class SlideRobot implements Rival {
  readonly address = ROBOT.address;
  readonly name = ROBOT.name;
  private next = 0;

  constructor(private readonly chance: () => number) {}

  begins(): void {
    this.next = FIRST_MS;
  }

  moves(view: object, t: number): object | null {
    if (t < this.next) return null;
    const { who, rooms } = view as Look;
    const at = (robot: boolean): Tile | undefined => unpackHops(who.find((w) => (w.a === this.address) === robot)?.h ?? []).at(-1);
    const [on, they] = [at(true), at(false)];
    if (!on || !they) return null;
    const by = roomAt(on.z) - roomAt(they.z);
    const { ms, wrong } = PACE[by > 0 || (by === 0 && t > TIRED_MS) ? "ahead" : by < 0 ? "behind" : "even"];
    const open = iceMap(rooms);
    const any = WAYS.map((_, d) => d as Dir).filter((d) => slide(open, on, d).tiles);
    const d = this.chance() < wrong ? any[Math.floor(this.chance() * any.length)] : wayOut(open, on);
    if (d === undefined) return null;
    this.next = t + slideMs(slide(open, on, d).tiles) + ms * (0.7 + this.chance() * 0.8);
    return { a: "hop", d, at: t };
  }
}

/** The first push of the shortest way into the next room. */
function wayOut(open: (x: number, z: number) => boolean, from: Tile): Dir | undefined {
  const seen = new Set([keyOf(from.x, from.z)]);
  const queue: Array<{ on: Tile; first?: Dir }> = [{ on: from }];
  for (const { on, first } of queue) {
    for (const d of [0, 1, 2, 3] as const) {
      const to = slide(open, on, d);
      if (roomAt(to.z) > roomAt(from.z)) return first ?? d;
      if (seen.has(keyOf(to.x, to.z))) continue;
      seen.add(keyOf(to.x, to.z));
      queue.push({ on: to, first: first ?? d });
    }
  }
  return undefined;
}
