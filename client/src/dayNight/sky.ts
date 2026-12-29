/** Time of day: the wire shape, the four looks and how they blend. No drawing here. */

/** `phase` is 0..1 through the day when it was sent; `cycleMs` null = time stands still. */
export type DayNightState = {
  phase: number;
  cycleMs: number | null;
  /** Other colors than those of the day, for a room with a sky of its own. */
  look?: "violet" | "dusk";
};

export type SkyLook = {
  /** Sky at the top and the bottom of the screen. */
  top: number;
  low: number;
  /** Tops and sides of the clouds. */
  cloud: number;
  cloudSide: number;
  /** Everything in the room is multiplied by this. */
  tint: number;
  /** 0..1 */
  stars: number;
};

const DAY: SkyLook = { top: 0x4fa9e6, low: 0xc4e8f7, cloud: 0xffffff, cloudSide: 0xd3e6f3, tint: 0xffffff, stars: 0 };
const SUNSET: SkyLook = { top: 0x5a4a8c, low: 0xffa66b, cloud: 0xffd9b8, cloudSide: 0xc9788a, tint: 0xffdcc0, stars: 0.12 };
const NIGHT: SkyLook = { top: 0x0b1026, low: 0x26305e, cloud: 0x4a5686, cloudSide: 0x2a3462, tint: 0x9aa6dc, stars: 1 };
const SUNRISE: SkyLook = { top: 0x7fa6dc, low: 0xffd3b0, cloud: 0xfff0e2, cloudSide: 0xe3b0b4, tint: 0xffeadb, stars: 0.05 };

const VIOLET: SkyLook = { top: 0x1a0f42, low: 0x6236b0, cloud: 0xa884f7, cloudSide: 0x6a43c6, tint: 0xffffff, stars: 1 };
const ORCHID: SkyLook = { top: 0x2a1258, low: 0x9a4cc4, cloud: 0xd6a0f5, cloudSide: 0x8f52cc, tint: 0xffffff, stars: 0.8 };

/** Behind a game: hardly brighter than no sky at all, and nothing in it has a color of the floor. */
const DUSK: SkyLook = { top: 0x0d0e20, low: 0x211a42, cloud: 0x2f2857, cloudSide: 0x231d45, tint: 0xffffff, stars: 0.35 };

type Timeline = readonly (readonly [phase: number, look: SkyLook])[];
/** Where in the day each look is reached; between two of them the sky blends. */
const TIMELINE: Timeline = [
  [0, DAY],
  [0.52, DAY],
  [0.6, SUNSET],
  [0.68, NIGHT],
  [0.88, NIGHT],
  [0.95, SUNRISE],
  [1, DAY],
];
const LOOKS: Record<NonNullable<DayNightState["look"]>, Timeline> = {
  violet: [
    [0, VIOLET],
    [0.5, ORCHID],
    [1, VIOLET],
  ],
  dusk: [
    [0, DUSK],
    [1, DUSK],
  ],
};

function mixHex(a: number, b: number, k: number): number {
  const ch = (shift: number): number => {
    const x = (a >> shift) & 255;
    return Math.round(x + (((b >> shift) & 255) - x) * k) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}

export function skyAt(phase: number, look?: DayNightState["look"]): SkyLook {
  const timeline = look ? LOOKS[look] : TIMELINE;
  const p = ((phase % 1) + 1) % 1;
  const i = Math.max(1, timeline.findIndex(([at]) => at > p));
  const [from, a] = timeline[i - 1]!;
  const [to, b] = timeline[i]!;
  return mixLooks(a, b, (p - from) / (to - from));
}

/** From one look to another, softly at both ends. */
export function mixLooks(a: SkyLook, b: SkyLook, k: number): SkyLook {
  if (a === b || k <= 0) return a;
  if (k >= 1) return b;
  const s = k * k * (3 - 2 * k);
  return {
    top: mixHex(a.top, b.top, s),
    low: mixHex(a.low, b.low, s),
    cloud: mixHex(a.cloud, b.cloud, s),
    cloudSide: mixHex(a.cloudSide, b.cloudSide, s),
    tint: mixHex(a.tint, b.tint, s),
    stars: a.stars + (b.stars - a.stars) * s,
  };
}

export function phaseAfter(state: DayNightState, elapsedMs: number): number {
  return state.cycleMs ? (state.phase + elapsedMs / state.cycleMs) % 1 : state.phase;
}

/**
 * `?sky=day | sunset | night | sunrise | fast | off` in this browser only, whatever the server
 * says. Undefined when the address has no such request.
 */
export function skyPreviewOverride(search: string): DayNightState | null | undefined {
  switch (new URLSearchParams(search).get("sky")) {
    case "day":
      return { phase: 0.25, cycleMs: null };
    case "sunset":
      return { phase: 0.6, cycleMs: null };
    case "night":
      return { phase: 0.77, cycleMs: null };
    case "sunrise":
      return { phase: 0.95, cycleMs: null };
    case "fast":
      return { phase: 0.4, cycleMs: 60_000 };
    case "off":
      return null;
    default:
      return undefined;
  }
}
