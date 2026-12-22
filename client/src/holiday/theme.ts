/** Holiday Dressing looks. Adding a season = one entry here plus its dates on the server. */

export type HolidayTheme = "christmas" | "new-year";

/** Sent by the server for the Commons; null = no decorations. */
export type HolidayState = { theme: HolidayTheme; fireworks: boolean };

export type HolidayLook = {
  /** Fairy lights on trees, repeated in order. */
  treeLights: readonly number[];
  /** String lights along walls, repeated in order. */
  wallLights: readonly number[];
  star: number;
  /** Box + ribbon pairs under lit trees; empty for none. */
  presents: readonly (readonly [box: number, ribbon: number])[];
  snow: boolean;
};

export const HOLIDAY_LOOKS: Record<HolidayTheme, HolidayLook> = {
  christmas: {
    treeLights: [0xff2d1f, 0xffc861, 0x3aa0ff, 0xffc861],
    wallLights: [0xffc983],
    star: 0xffc83d,
    presents: [
      [0xc8323c, 0xffe2a8],
      [0x1f7a5a, 0xf4f8ff],
      [0xe9b213, 0xc8323c],
    ],
    snow: true,
  },
  "new-year": {
    treeLights: [0xffd27a, 0xfff4dc],
    wallLights: [0xffd27a, 0xfff4dc, 0xbfe0ff],
    star: 0xf4f8ff,
    presents: [],
    snow: true,
  },
};

/**
 * `?holiday=christmas | new-year | fireworks | off` shows a look in this browser only,
 * whatever the server says. Returns undefined when the address has no such request.
 */
export function holidayPreviewOverride(search: string): HolidayState | null | undefined {
  switch (new URLSearchParams(search).get("holiday")) {
    case "christmas":
      return { theme: "christmas", fireworks: false };
    case "new-year":
      return { theme: "new-year", fireworks: false };
    case "fireworks":
      return { theme: "new-year", fireworks: true };
    case "off":
      return null;
    default:
      return undefined;
  }
}
