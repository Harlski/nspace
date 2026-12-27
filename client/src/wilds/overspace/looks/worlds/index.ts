import type { OverspaceLook } from "../types.js";
import { ember } from "./ember.js";
import { frost } from "./frost.js";
import { hollow } from "./hollow.js";
import { meadow } from "./meadow.js";
import { mire } from "./mire.js";
import { storm } from "./storm.js";

/** One for each zone of the Wilds, by index - 1. */
export const WORLD_LOOKS: readonly OverspaceLook[] = [meadow, mire, hollow, ember, frost, storm];
