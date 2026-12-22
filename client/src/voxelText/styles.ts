/** One-tap looks and the colors offered in the editor. */
import type { VoxelTextFields } from "./spec.js";

export type VoxelTextStyle = Pick<
  VoxelTextFields,
  "fill" | "color" | "color2" | "emissive" | "emissiveIntensity"
>;

const look = (
  fill: VoxelTextStyle["fill"],
  color: number,
  color2: number,
  emissiveIntensity: number,
  emissive = color
): VoxelTextStyle => ({ fill, color, color2, emissive, emissiveIntensity });

export const VOXEL_TEXT_LOOKS = [
  { id: "plain", style: look("solid", 0xf1f5f9, 0xf1f5f9, 0.25) },
  { id: "neon", style: look("solid", 0xe2f3ff, 0xe2f3ff, 2, 0x3b82f6) },
  { id: "gold", style: look("gradient", 0xffe08a, 0xd97706, 0.3) },
  { id: "fire", style: look("gradient", 0xffd34d, 0xdc2626, 0.5) },
  { id: "ice", style: look("gradient", 0xffffff, 0x38a3ff, 0.3) },
  { id: "candy", style: look("gradient", 0xff9bd6, 0x7c5cff, 0.35) },
  { id: "mint", style: look("gradient", 0xc4ff8a, 0x12a150, 0.3) },
  { id: "rainbow", style: look("rainbow", 0xffffff, 0xffffff, 0.35) },
] as const satisfies readonly { id: string; style: VoxelTextStyle }[];

export const VOXEL_TEXT_SWATCHES = [
  0xffffff, 0x94a3b8, 0x1f2937, 0xef4444, 0xf97316, 0xfbbf24, 0x84cc16, 0x22c55e, 0x14b8a6,
  0x38bdf8, 0x3b82f6, 0x8b5cf6, 0xec4899, 0x8b5a2b, 0xf5deb3,
] as const;

export const cssHex = (rgb: number): string => `#${(rgb & 0xffffff).toString(16).padStart(6, "0")}`;

/** CSS background that stands for a style (chips, list rows). */
export function styleCssBackground(s: Pick<VoxelTextStyle, "fill" | "color" | "color2">): string {
  if (s.fill === "rainbow") {
    return "linear-gradient(90deg,#ff6b6b,#fbbf24,#4ade80,#38bdf8,#a78bfa,#f472b6)";
  }
  if (s.fill === "gradient") return `linear-gradient(180deg,${cssHex(s.color)},${cssHex(s.color2)})`;
  return cssHex(s.color);
}
