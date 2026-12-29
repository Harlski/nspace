/**
 * Take back my last building steps. This file keeps them: the last 20 of each player in the room
 * they are in, in memory only. `rooms.ts` writes a step down when a block changes and checks
 * everything again when it is taken back.
 *
 * Set live in `/admin/settings`. Until it has been set there, deploy env `BUILD_UNDO_ENABLED`
 * decides: `1` = everyone, `admin` = system admins only, anything else = off. While off nothing is
 * kept and nothing is sent.
 */
import { getBuildUndoModeSetting, type BuildUndoModeSetting } from "./adminRuntimeSettingsStore.js";
import { isAdmin } from "./config.js";
import type { TerrainProps } from "./grid.js";
import { compactWalletKey } from "./walletAddresses.js";
import type { TerrainShapeKind } from "./worldcraftAchievementEvaluator.js";

export const UNDO_STEPS = 20;
/** Somebody whose connection broke finds their steps again for this long. */
export const UNDO_KEEP_MS = 2 * 60_000;

export function buildUndoModeFromEnv(): BuildUndoModeSetting {
  const v = String(process.env.BUILD_UNDO_ENABLED ?? "").trim().toLowerCase();
  if (v === "admin") return "admin";
  return v === "1" || v === "on" || v === "true" ? "on" : "off";
}

export function buildUndoMode(): BuildUndoModeSetting {
  return getBuildUndoModeSetting() ?? buildUndoModeFromEnv();
}

export function buildUndoOpenTo(address: string): boolean {
  const mode = buildUndoMode();
  return mode === "on" || (mode === "admin" && isAdmin(address));
}

/** The blocks of one tile from the floor up. */
export type Levels = readonly (TerrainProps | null)[];

/**
 * A tile the step changed. A changed block is always a new object, so "still exactly as I left it"
 * means: the very objects in `after`.
 */
export type UndoTile = { x: number; z: number; before: Levels; after: Levels };

export type UndoKind = "place" | "remove" | "move" | "restyle" | "prefab";

/** What a placed block added to its builder's achievements. `first`: this shape or hue was new. */
export type PlacedCredit = {
  inOwnRoom: boolean;
  shape: { key: TerrainShapeKind; first: boolean };
  hue: { key: number; first: boolean };
};

export type UndoStep = {
  id: number;
  kind: UndoKind;
  tiles: UndoTile[];
  /** Tiles that also changed but never come back, because of what was or is on them. */
  leftOut: number;
  credit?: PlacedCredit;
};

type Kept = { roomId: string; steps: UndoStep[]; gone: ReturnType<typeof setTimeout> | null };

const kept = new Map<string, Kept>();
let lastId = 0;

export function undoSteps(address: string, roomId: string): readonly UndoStep[] {
  const k = kept.get(compactWalletKey(address));
  return k?.roomId === roomId ? k.steps : [];
}

/** Returns the number the player asks for it back with. */
export function addUndoStep(address: string, roomId: string, step: Omit<UndoStep, "id">): number {
  const key = compactWalletKey(address);
  let k = kept.get(key);
  if (k?.roomId !== roomId) {
    forgetUndoSteps(address);
    kept.set(key, (k = { roomId, steps: [], gone: null }));
  }
  lastId += 1;
  k.steps.push({ ...step, id: lastId });
  if (k.steps.length > UNDO_STEPS) endUndoStep(address, k.steps[0]!, false);
  return lastId;
}

/**
 * The step leaves the list. With `undone` its block is gone, and what comes back is the credit to
 * take away again; without, the block stays and so does what it counted for.
 */
export function endUndoStep(address: string, step: UndoStep, undone: boolean): PlacedCredit | null {
  const key = compactWalletKey(address);
  const k = kept.get(key);
  if (!k?.steps.includes(step)) return null;
  k.steps = k.steps.filter((s) => s !== step);
  const credit = step.credit ? settleCredit(k.steps, step.credit, undone) : null;
  if (k.steps.length === 0 && !k.gone) kept.delete(key);
  return credit;
}

/** A block counted that is on no list, or stays for good. */
export function keepPlacedCredit(address: string, roomId: string, credit: PlacedCredit): void {
  settleCredit(undoSteps(address, roomId), credit, false);
}

/** Two blocks of the same shape: only when both are taken back was the shape never placed. */
function settleCredit(others: readonly UndoStep[], credit: PlacedCredit, undone: boolean): PlacedCredit | null {
  for (const part of ["shape", "hue"] as const) {
    const same = others.filter((s) => s.credit?.[part].key === credit[part].key).map((s) => s.credit![part]);
    if (!undone) for (const s of same) s.first = false;
    else if (credit[part].first && same[0]) {
      same[0].first = true;
      credit[part].first = false;
    }
  }
  return undone ? credit : null;
}

/** The player is in this room now. Steps of another room are gone. */
export function undoStepsOnArrival(address: string, roomId: string): number[] {
  const k = kept.get(compactWalletKey(address));
  if (!k) return [];
  if (k.roomId !== roomId) {
    forgetUndoSteps(address);
    return [];
  }
  if (k.gone) clearTimeout(k.gone);
  k.gone = null;
  return k.steps.map((s) => s.id);
}

/** The connection is gone, maybe only for a moment. */
export function undoStepsOnDisconnect(address: string): void {
  const k = kept.get(compactWalletKey(address));
  if (!k) return;
  if (k.gone) clearTimeout(k.gone);
  k.gone = setTimeout(() => forgetUndoSteps(address), UNDO_KEEP_MS);
  k.gone.unref?.();
}

export function forgetUndoSteps(address: string): void {
  const key = compactWalletKey(address);
  const k = kept.get(key);
  if (k?.gone) clearTimeout(k.gone);
  kept.delete(key);
}

/** After the setting changed: whoever may still undo starts from here. */
export function forgetAllUndoSteps(): void {
  for (const address of [...kept.keys()]) forgetUndoSteps(address);
}

/** How many players have steps kept for them. */
export function undoStepsKept(): number {
  return kept.size;
}
