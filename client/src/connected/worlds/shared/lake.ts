/** Hidden Path: stones on a lake. The server and the client have the same file (`hallShared.test.ts`). */
import type { Hop, Tile } from "./hops.js";

export const LAKE_WIDE = 5;
/** From stone to stone. Shorter than the time between two quick presses, so that no press has to wait for long. */
export const STEP_MS = 100;
/** Alone the way gets so much longer each time, until it has this many stones. */
export const MORE_STONES = 2;
export const LAST_STONES = 44;
export const FIRST_STONES = 4;
/** With others it grows faster. */
export const TOGETHER_MORE = 4;
/** Splashes until it is over, alone. */
export const SPLASHES = 3;
/** Stones that are known light up quickly, the new ones slowly and in groups of three. */
export const KNOWN_MS = 210;
export const NEW_MS = 560;
const GROUP_MS = 380;
/** Everything is dark for a moment before the first one. */
export const HUSH_MS = 700;
/** When a stone lights up, from the start of the showing. `pace`: in percent. */
export function lightsAt(i: number, known: number, pace = 100): number {
  const fresh = Math.max(0, i - known);
  return HUSH_MS + ((Math.min(i, known) * KNOWN_MS + (known && fresh ? 200 : 0) + fresh * NEW_MS + Math.floor(fresh / 3) * GROUP_MS) * 100) / pace;
}
/** A long way does not fit into the picture. Then it takes a moment longer until they see where they stand. */
const FITS = 7;
export const showMs = (stones: number, known: number, pace = 100): number => lightsAt(stones - 1, known, pace) + NEW_MS + (stones > FITS ? 700 : 250);
/** A stone answers when the foot is on it, however quickly they go. With others all of them wait a moment for it. */
export const TOLD_MS = 350;
/** After a stone that was wrong: it sinks, and the right one shows itself. Then back on dry ground. */
export const WET_MS = 1250;
export const BACK_MS = 420;
/** All the way across: so long it shines before they go back for the next time. */
export const CROSSED_MS = 1500;
/** Every fourth stone is a large one with a lamp: whoever gets wet later goes back to it, and not to the bank. */
export const RESTS = 4;
export const restBefore = (i: number): number => Math.floor(i / RESTS) * RESTS - 1;

/**
 * What the stones say to these hops. `on`: the last stone that had answered before them. Stones that have answered
 * hold, also when somebody goes back over them, and the next one of the path answers. Every other one sinks, and
 * nothing counts after that.
 */
export function walked(path: readonly Tile[], on: number, hops: readonly Hop[]): { on: number; wrong: Hop | null; answers: Array<{ i: number; at: number }> } {
  const answers: Array<{ i: number; at: number }> = [];
  for (const h of hops) {
    if (h.z > 0) continue;
    const i = path.findIndex((s) => s.x === h.x && s.z === h.z);
    if (i < 0 || i > on + 1) return { on, wrong: h, answers };
    if (i === on + 1) answers.push({ i: ++on, at: h.at + h.ms });
  }
  return { on, wrong: null, answers };
}
