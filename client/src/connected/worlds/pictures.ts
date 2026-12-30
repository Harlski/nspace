/**
 * Sixteen pictures of how each game goes, four in a row, taken in the game itself. They are on its banner, on its
 * card and on the ways to play it. How to take them again: docs/experience-hall.md.
 */
import type { HallGameId } from "../hallTypes.js";

const SHEETS = import.meta.glob<string>("./pictures/*.webp", { eager: true, query: "?url", import: "default" });

/** "" while there is none. */
export const pictureOf = (id: HallGameId, together = false): string => (together && SHEETS[`./pictures/${id}-together.webp`]) || SHEETS[`./pictures/${id}.webp`] || "";
