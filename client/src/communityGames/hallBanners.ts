/**
 * Games of the Experience Hall that can be behind a banner, beside the community games. They belong to the server. The server knows them by the same id (`server/src/hall/catalog.ts`).
 */
import { t } from "@nspace/i18n";
import colorCall from "../connected/colorCallBanner.webp";
import { pictureOf } from "../connected/worlds/pictures.js";
import type { AddonListEntry } from "./types.js";

/** What a banner shows of the game behind it. `sheet`: where its pictures are, "" without any. */
export type BannerGame = Pick<AddonListEntry, "id" | "icon" | "banner" | "tenths"> & { sheet: string };

const banner = { fps: 6, floor: 0.9 };
const ALL: readonly BannerGame[] = [
  { id: "hall:color-call", icon: "🎨", banner, sheet: colorCall },
  { id: "hall:crossfire", icon: "⚡", banner, sheet: pictureOf("crossfire") },
  { id: "hall:long-run", icon: "🏃", banner, sheet: pictureOf("long-run") },
  { id: "hall:vault", icon: "💎", banner, sheet: pictureOf("vault") },
  { id: "hall:slide", icon: "🧊", banner, sheet: pictureOf("slide") },
  { id: "hall:hidden-path", icon: "🏮", banner, sheet: pictureOf("hidden-path") },
  { id: "hall:paint-rush", icon: "🖌️", banner, sheet: pictureOf("paint-rush") },
  { id: "hall:blend-in", icon: "🎩", banner, sheet: pictureOf("blend-in") },
  { id: "hall:skid", icon: "⭐", banner, sheet: pictureOf("skid") },
  { id: "hall:overboard", icon: "🌊", banner, sheet: pictureOf("overboard") },
];

export const isHallBanner = (id: string): boolean => id.startsWith("hall:");
export const hallBanner = (id: string): BannerGame | undefined => ALL.find((g) => g.id === id);
export const hallBannerId = (game: string): string => `hall:${game}`;
export const hallGame = (id: string): string => id.slice("hall:".length);
export const hallTitle = (id: string): string => t(`hall.game.${id.slice("hall:".length)}`);

export function addonBanner(a: AddonListEntry): BannerGame {
  return { ...a, sheet: a.banner ? `/addons/${a.id}/${a.version}/banner.webp` : "" };
}
