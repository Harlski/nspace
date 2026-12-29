/**
 * Games of the Experience Hall that can be behind a banner, beside the community games. They are played in a
 * room of Space instead of a world of their own. The server knows them by the same id (`server/src/hall/catalog.ts`).
 */
import { t } from "@nspace/i18n";
import colorCall from "../connected/colorCallBanner.webp";
import type { AddonListEntry } from "./types.js";

/** What a banner shows of the game behind it. `sheet`: where its pictures are, "" without any. */
export type BannerGame = Pick<AddonListEntry, "id" | "icon" | "banner" | "tenths"> & { sheet: string };

const ALL: readonly BannerGame[] = [{ id: "hall:color-call", icon: "🎨", banner: { fps: 6, floor: 0.9 }, sheet: colorCall }];

export const isHallBanner = (id: string): boolean => id.startsWith("hall:");
export const hallBanner = (id: string): BannerGame | undefined => ALL.find((g) => g.id === id);
export const hallBannerId = (game: string): string => `hall:${game}`;
export const hallTitle = (id: string): string => t(`hall.game.${id.slice("hall:".length)}`);

export function addonBanner(a: AddonListEntry): BannerGame {
  return { ...a, sheet: a.banner ? `/addons/${a.id}/${a.version}/banner.webp` : "" };
}
