import { boardKind } from "./board.js";
import { moveKind } from "./move.js";
import { sealedKind } from "./sealed.js";
import type { GameKind } from "./types.js";

export const GAME_KINDS: Readonly<Record<string, GameKind>> = { board: boardKind, sealed: sealedKind, move: moveKind };
