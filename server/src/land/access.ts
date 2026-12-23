/**
 * Who can use land: the Land map, and every official room an admin lets sell land. `public` = everyone; `admin` = system admins only, for trying it on
 * the live site; `off`. Players see the last two exactly alike: the map is not there.
 *
 * Set live in `/admin/settings`. Until it has been set there, deploy env `LAND_ENABLED` decides:
 * `1` = public, `admin` = admin, `0` = off, and unset = off in production, public elsewhere.
 */
import fs from "node:fs";
import { getLandModeSetting } from "../adminRuntimeSettingsStore.js";
import { isAdmin } from "../config.js";
import { LandStore } from "./store.js";

export type LandMode = "public" | "admin" | "off";

export function landModeFromEnv(): LandMode {
  const v = String(process.env.LAND_ENABLED ?? "").trim().toLowerCase();
  if (v === "admin") return "admin";
  if (!v) return process.env.NODE_ENV === "production" ? "off" : "public";
  return v === "1" || v === "on" || v === "true" ? "public" : "off";
}

export function landMode(): LandMode {
  const setting = getLandModeSetting();
  return setting === "on" ? "public" : (setting ?? landModeFromEnv());
}

let exists = false;
let savedBefore: boolean | null = null;

/**
 * Whether the Land map is there at all. Once used it stays, also while switched off: nobody can enter
 * then, but a payment already under way is still looked after.
 */
export function landExists(): boolean {
  if (exists) return true;
  savedBefore ??= fs.existsSync(LandStore.defaultPath());
  return (exists = savedBefore || landMode() !== "off");
}

export function canEnterLand(address: string | null | undefined): boolean {
  const mode = landMode();
  return mode === "public" || (mode === "admin" && Boolean(address) && isAdmin(String(address)));
}
