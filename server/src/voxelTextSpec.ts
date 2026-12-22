/**
 * Voxel text: shape, limits and normalization. Mirrored by
 * `client/src/voxelText/spec.ts` (the client clamps for a smooth UI, the server decides).
 */

export const VOXEL_TEXT_MOTIONS = [
  "none",
  "float",
  "wave",
  "sway",
  "spin",
  "pulse",
] as const;
export type VoxelTextMotion = (typeof VOXEL_TEXT_MOTIONS)[number];

export const VOXEL_TEXT_FILLS = ["solid", "gradient", "rainbow"] as const;
export type VoxelTextFill = (typeof VOXEL_TEXT_FILLS)[number];

/** `fixed` keeps `yawDeg`, `camera` turns toward each viewer, `flat` lies on the ground. */
export const VOXEL_TEXT_FACINGS = ["fixed", "camera", "flat"] as const;
export type VoxelTextFacing = (typeof VOXEL_TEXT_FACINGS)[number];

export type VoxelTextSpec = {
  id: string;
  text: string;
  roomId: string;
  /** World position: center of the text; `y` is the center of its lowest voxel row. */
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  /** World size of one voxel. */
  unit: number;
  /** Empty voxel columns between letters. */
  letterSpacing: number;
  color: number;
  /** Second color for `gradient` (bottom of the letters). */
  color2: number;
  fill: VoxelTextFill;
  emissive: number;
  emissiveIntensity: number;
  motion: VoxelTextMotion;
  motionAmp: number;
  motionSpeed: number;
  facing: VoxelTextFacing;
  /** Compact wallet / guest id of the author; empty for text made before authors were kept. */
  ownerAddress: string;
  ownerName: string;
  createdAt: number;
  updatedAt: number;
};

/** Fields a client may set. Everything else is decided by the server. */
export const VOXEL_TEXT_EDITABLE_KEYS = [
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
] as const;

export const VOXEL_TEXT_MAX_LINES = 3;
export const VOXEL_TEXT_MAX_LINE_CHARS = 24;
export const VOXEL_TEXT_MAX_CHARS = 48;
export const VOXEL_TEXT_MIN_UNIT = 0.03;
export const VOXEL_TEXT_MAX_UNIT = 0.25;
export const VOXEL_TEXT_MAX_UNIT_ADMIN = 0.6;
export const VOXEL_TEXT_MAX_Y = 10;
/** Longest text a player may make, in tiles. Admins are not limited. */
export const VOXEL_TEXT_MAX_WIDTH = 16;
/** Texts in one room, for everyone. */
export const VOXEL_TEXT_ROOM_CAP = 200;
/** Texts one player may have in a room they don't own. */
export const VOXEL_TEXT_PLAYER_CAP_SHARED = 10;

const GLYPH_W = 5;
const GLYPH_H = 7;
const LINE_GAP = 2;

/** Characters the voxel font can draw. */
const ALLOWED_CHARS = /[^A-Z0-9 !?.,'"\-+:;/&#@()*<>=%$_~♥★←→↑↓\n]/gu;

/** Upper-cases and swaps or drops what the font can't draw. Keeps length and spacing. */
function toVoxelFontChars(raw: unknown): string {
  return String(raw ?? "")
    .slice(0, 400)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2764\u2665]\ufe0f?/g, "♥")
    .replace(/[\u2b50\u2605]\ufe0f?/g, "★")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(ALLOWED_CHARS, "");
}

/** Player input: font characters only, tidy spacing, within the line and length limits. */
export function sanitizeVoxelTextContent(raw: unknown): string {
  const lines = toVoxelFontChars(raw)
    .split("\n")
    .map((l) => [...l.replace(/ +/g, " ").trim()].slice(0, VOXEL_TEXT_MAX_LINE_CHARS).join(""))
    .filter((l) => l.trim().length > 0)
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

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return v !== null && v !== "" && Number.isFinite(n) ? n : fallback;
}

function clampNum(v: unknown, lo: number, hi: number, fallback: number): number {
  return Math.max(lo, Math.min(hi, num(v, fallback)));
}

function clampRgb(v: unknown, fallback: number): number {
  return Math.floor(clampNum(v, 0, 0xffffff, fallback));
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

/**
 * Accepts current specs and the older ones (`zTween*`, no author), which keep
 * their exact look. Returns null when the essentials are missing.
 */
export function normalizeVoxelTextSpec(raw: unknown): VoxelTextSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id ?? "").trim().slice(0, 64);
  const roomId = String(r.roomId ?? "").trim().toLowerCase();
  // Stored text is never cut to the current limits: older texts may be longer.
  const text = toVoxelFontChars(r.text).trim();
  if (!id || !roomId || !text) return null;
  const x = num(r.x, NaN);
  const y = num(r.y, NaN);
  const z = num(r.z, NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  const color = clampRgb(r.color, 0xe2f3ff);
  const legacySway = r.motion === undefined && Boolean(r.zTween);
  return {
    id,
    text,
    roomId,
    x,
    y,
    z,
    yawDeg: ((num(r.yawDeg, 0) % 360) + 360) % 360,
    unit: clampNum(r.unit, VOXEL_TEXT_MIN_UNIT, VOXEL_TEXT_MAX_UNIT_ADMIN, 0.1),
    letterSpacing: clampNum(r.letterSpacing, 0, 6, 1),
    color,
    color2: clampRgb(r.color2, color),
    fill: oneOf(r.fill, VOXEL_TEXT_FILLS, "solid"),
    emissive: clampRgb(r.emissive, color),
    emissiveIntensity: clampNum(r.emissiveIntensity, 0, 3, 0.1),
    motion: legacySway ? "sway" : oneOf(r.motion, VOXEL_TEXT_MOTIONS, "none"),
    motionAmp: clampNum(r.motionAmp ?? r.zTweenAmp, 0, 1, 0.18),
    motionSpeed: clampNum(r.motionSpeed ?? r.zTweenSpeed, 0, 6, 1.4),
    facing: oneOf(r.facing, VOXEL_TEXT_FACINGS, "fixed"),
    ownerAddress: String(r.ownerAddress ?? "").replace(/\s+/g, "").slice(0, 80),
    ownerName: String(r.ownerName ?? "").trim().slice(0, 64),
    createdAt: Math.max(0, Math.floor(num(r.createdAt, 0))),
    updatedAt: Math.max(0, Math.floor(num(r.updatedAt, 0))),
  };
}
