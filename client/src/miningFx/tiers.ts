/** Sent by the server with every mined gold block; see `server/src/mineTier.ts` for the floors. */
export type MineTier = "small" | "good" | "great" | "jackpot";

export const MINE_TIERS: readonly MineTier[] = ["small", "good", "great", "jackpot"];

export function isMineTier(v: unknown): v is MineTier {
  return MINE_TIERS.includes(v as MineTier);
}

export type MineLook = {
  /** NIM hexagons thrown out, and how big. */
  icons: number;
  iconSize: number;
  /** Bits of the block itself. */
  crumbs: number;
  /** How far the burst reaches, in tiles. */
  reach: number;
  /** Flash of light; 0 = none. */
  glow: number;
  /** Shockwave on the floor; 0 = none. */
  ring: number;
  /** Turning light rays; 0 = none. */
  rays: number;
  /** Payout text over the miner, compared with the normal size. */
  labelScale: number;
  labelMs: number;
};

export const MINE_LOOKS: Record<MineTier, MineLook> = {
  small: { icons: 3, iconSize: 0.27, crumbs: 5, reach: 0.75, glow: 0, ring: 0, rays: 0, labelScale: 1, labelMs: 3000 },
  good: { icons: 11, iconSize: 0.34, crumbs: 9, reach: 1.25, glow: 2.6, ring: 0, rays: 0, labelScale: 1.1, labelMs: 3000 },
  great: { icons: 26, iconSize: 0.4, crumbs: 14, reach: 1.9, glow: 5, ring: 1.9, rays: 0, labelScale: 1.35, labelMs: 3300 },
  jackpot: { icons: 58, iconSize: 0.48, crumbs: 24, reach: 2.8, glow: 8, ring: 3.1, rays: 10, labelScale: 1.75, labelMs: 4200 },
};
