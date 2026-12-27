/** The colours of each zone of the Wilds, by index - 1 (see `server/src/wilds/layout.ts`). */
export type ZoneLook = {
  /** Its floor, and the floor beside its water: the palette of the server (compared in overspace.test.ts). */
  floor: number;
  bank: number;
  soil: number;
  /** From far above: the ground, what stands on it, and how tall that is. */
  ground: number;
  props: number;
  tall: number;
};

export const ZONE_LOOKS: readonly ZoneLook[] = [
  { floor: 0x5f9e4a, bank: 0xd8c38a, soil: 0x7a5a3a, ground: 0x6fb257, props: 0x2f7d3a, tall: 0.5 },
  { floor: 0x5d6b3c, bank: 0x6e5c3c, soil: 0x4a3f2c, ground: 0x6d7c45, props: 0xa7a457, tall: 0.3 },
  { floor: 0x5d5a6e, bank: 0x6f6a80, soil: 0x413d55, ground: 0x6f6b86, props: 0xb58cff, tall: 0.6 },
  { floor: 0x4a3c36, bank: 0x6b4a3a, soil: 0x2f2320, ground: 0x5a4740, props: 0xff7a2f, tall: 0.35 },
  { floor: 0xc9d6df, bank: 0xe6eef3, soil: 0x8fa6b8, ground: 0xdfeaf2, props: 0x9fd4ee, tall: 0.5 },
  { floor: 0x4b5160, bank: 0x5d6475, soil: 0x30364a, ground: 0x59627a, props: 0xffe066, tall: 0.7 },
];
