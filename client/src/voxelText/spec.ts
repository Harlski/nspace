/**
 * Voxel text shape and limits. Mirrors `server/src/voxelTextSpec.ts`: the server
 * decides, these only keep the editor from offering what it would refuse.
 */

export const VOXEL_TEXT_MOTIONS = ["none", "float", "wave", "sway", "spin", "pulse"] as const;
export type VoxelTextMotion = (typeof VOXEL_TEXT_MOTIONS)[number];

export const VOXEL_TEXT_FILLS = ["solid", "gradient", "rainbow"] as const;
export type VoxelTextFill = (typeof VOXEL_TEXT_FILLS)[number];

export const VOXEL_TEXT_FACINGS = ["fixed", "camera", "flat"] as const;
export type VoxelTextFacing = (typeof VOXEL_TEXT_FACINGS)[number];

/** Everything a player chooses about a text. */
export type VoxelTextFields = {
  text: string;
  /** World position: center of the text; `y` is the center of its lowest voxel row. */
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  /** World size of one voxel. */
  unit: number;
  letterSpacing: number;
  color: number;
  color2: number;
  fill: VoxelTextFill;
  emissive: number;
  emissiveIntensity: number;
  motion: VoxelTextMotion;
  motionAmp: number;
  motionSpeed: number;
  facing: VoxelTextFacing;
};

export type VoxelTextSpec = VoxelTextFields & {
  id: string;
  roomId: string;
  /** Compact wallet / guest id; empty for text made before authors were kept. */
  ownerAddress: string;
  ownerName: string;
  createdAt: number;
  updatedAt: number;
};

export type VoxelTextErrorCode =
  | "not_allowed"
  | "not_found"
  | "muted"
  | "empty"
  | "profanity"
  | "too_large"
  | "bad_spot"
  | "room_full"
  | "player_limit"
  | "rate_limited"
  | "invalid";

export const VOXEL_TEXT_FIELD_KEYS = [
  "text",
  "x",
  "y",
  "z",
  "yawDeg",
  "unit",
  "letterSpacing",
  "color",
  "color2",
  "fill",
  "emissive",
  "emissiveIntensity",
  "motion",
  "motionAmp",
  "motionSpeed",
  "facing",
] as const satisfies readonly (keyof VoxelTextFields)[];

export const VOXEL_TEXT_MAX_LINES = 3;
export const VOXEL_TEXT_MAX_LINE_CHARS = 24;
export const VOXEL_TEXT_MAX_CHARS = 48;
export const VOXEL_TEXT_MIN_UNIT = 0.03;
export const VOXEL_TEXT_MAX_UNIT = 0.25;
export const VOXEL_TEXT_MAX_UNIT_ADMIN = 0.6;
export const VOXEL_TEXT_MAX_Y = 10;
export const VOXEL_TEXT_MAX_WIDTH = 16;
export const VOXEL_TEXT_ROOM_CAP = 200;
export const VOXEL_TEXT_PLAYER_CAP_SHARED = 10;

export const GLYPH_W = 5;
export const GLYPH_H = 7;
export const LINE_GAP = 2;

const ALLOWED_CHARS = /[^A-Z0-9 !?.,'"\-+:;/&#@()*<>=%$_~♥★←→↑↓\n]/gu;

/** Upper-cases and swaps or drops what the voxel font can't draw. */
export function toVoxelFontChars(raw: string): string {
  return raw
    .slice(0, 400)
    .replace(/\r\n?/g, "\n")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[❤♥]️?/g, "♥")
    .replace(/[⭐★]️?/g, "★")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(ALLOWED_CHARS, "");
}

/** What the server will store for this input. */
export function sanitizeVoxelTextContent(raw: string): string {
  const lines = toVoxelFontChars(raw)
    .split("\n")
    .map((l) => [...l.replace(/ +/g, " ").trim()].slice(0, VOXEL_TEXT_MAX_LINE_CHARS).join(""))
    .filter((l) => l.length > 0)
    .slice(0, VOXEL_TEXT_MAX_LINES);
  let left = VOXEL_TEXT_MAX_CHARS;
  const out: string[] = [];
  for (const l of lines) {
    const cut = [...l].slice(0, left).join("").trim();
    left -= [...cut].length;
    if (cut) out.push(cut);
  }
  return out.join("\n");
}

/** Size in voxels (multiply by `unit` for tiles). */
export function voxelTextSizeInVoxels(
  text: string,
  letterSpacing: number
): { cols: number; rows: number } {
  const lines = text.split("\n");
  const longest = Math.max(1, ...lines.map((l) => [...l].length));
  return {
    cols: longest * GLYPH_W + (longest - 1) * letterSpacing,
    rows: lines.length * GLYPH_H + (lines.length - 1) * LINE_GAP,
  };
}

/** Largest voxel size this text may use without going over the width limit. */
export function maxUnitFor(text: string, letterSpacing: number, isAdmin: boolean): number {
  if (isAdmin) return VOXEL_TEXT_MAX_UNIT_ADMIN;
  const { cols } = voxelTextSizeInVoxels(text || "A", letterSpacing);
  return Math.max(VOXEL_TEXT_MIN_UNIT, Math.min(VOXEL_TEXT_MAX_UNIT, VOXEL_TEXT_MAX_WIDTH / cols));
}

export function normalizeYawDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Tiles under the text, as the server checks them (camera-facing and spinning: center only). */
export function voxelTextTiles(f: VoxelTextFields): Array<{ x: number; z: number }> {
  const at = (x: number, z: number) => ({ x: Math.round(x), z: Math.round(z) });
  if (f.facing === "camera" || f.motion === "spin") return [at(f.x, f.z)];
  const size = voxelTextSizeInVoxels(f.text || "A", f.letterSpacing);
  const halfW = (size.cols * f.unit) / 2;
  const halfD = f.facing === "flat" ? (size.rows * f.unit) / 2 : 0;
  const yaw = (f.yawDeg * Math.PI) / 180;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const nW = Math.min(64, Math.max(1, Math.ceil(halfW)));
  const nD = Math.min(64, Math.ceil(halfD));
  const tiles = new Map<string, { x: number; z: number }>();
  for (let i = -nW; i <= nW; i++) {
    for (let j = -nD; j <= nD; j++) {
      const u = (halfW * i) / nW;
      const v = nD ? (halfD * j) / nD : 0;
      const t = at(f.x + cos * u + sin * v, f.z - sin * u + cos * v);
      tiles.set(`${t.x},${t.z}`, t);
    }
  }
  return [...tiles.values()];
}
