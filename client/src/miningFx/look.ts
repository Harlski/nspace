/**
 * The show of a mined gold block: the same for every amount, because the amount is drawn at random
 * and a bigger show for more money is how a slot machine talks. The number says the rest.
 */
export const MINE_LOOK = {
  /** NIM hexagons thrown out, and how big. */
  icons: 11,
  iconSize: 0.34,
  /** Bits of the block itself. */
  crumbs: 9,
  /** How far the burst reaches, in tiles. */
  reach: 1.25,
  /** Size of the flash of light. */
  glow: 2.6,
} as const;
