/**
 * Rules for placing, changing and removing voxel text. Pure decisions over the store:
 * `rooms.ts` supplies the room facts, then broadcasts and logs the outcome.
 */
import { randomUUID } from "node:crypto";
import { isProfaneSignText } from "./profanityFilter.js";
import {
  countVoxelTextsByOwner,
  countVoxelTextsForRoom,
  getVoxelText,
  removeVoxelText,
  saveVoxelText,
} from "./voxelTexts.js";
import {
  VOXEL_TEXT_EDITABLE_KEYS,
  VOXEL_TEXT_MAX_UNIT,
  VOXEL_TEXT_MAX_WIDTH,
  VOXEL_TEXT_MAX_Y,
  VOXEL_TEXT_PLAYER_CAP_SHARED,
  VOXEL_TEXT_ROOM_CAP,
  normalizeVoxelTextSpec,
  sanitizeVoxelTextContent,
  voxelTextSizeInVoxels,
  type VoxelTextSpec,
} from "./voxelTextSpec.js";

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

export type VoxelTextResult =
  | { ok: true; spec: VoxelTextSpec }
  | { ok: false; code: VoxelTextErrorCode; blockedText?: string };

export type VoxelTextActor = {
  roomId: string;
  /** Compact wallet or guest id. */
  address: string;
  name: string;
  isAdmin: boolean;
  /** Same right as placing blocks in this room. */
  canBuild: boolean;
  /** May change other players' text here (admins, the room's owner). */
  managesRoom: boolean;
  muted: boolean;
  /** Shared rooms limit how many texts one player may have. */
  isSharedRoom: boolean;
  /** Whether text may stand over this tile (floor nearby, outside protected areas). */
  spotAllowed: (tileX: number, tileZ: number) => boolean;
};

function fail(code: VoxelTextErrorCode, blockedText?: string): VoxelTextResult {
  return blockedText === undefined ? { ok: false, code } : { ok: false, code, blockedText };
}

export function canEditVoxelText(actor: VoxelTextActor, spec: VoxelTextSpec): boolean {
  if (!actor.canBuild) return false;
  if (actor.isAdmin || actor.managesRoom) return true;
  return spec.ownerAddress !== "" && spec.ownerAddress === actor.address;
}

/** How many texts this player may have in the room; null when only the room's cap applies. */
export function voxelTextOwnLimit(
  actor: Pick<VoxelTextActor, "isSharedRoom" | "isAdmin">
): number | null {
  return actor.isSharedRoom && !actor.isAdmin ? VOXEL_TEXT_PLAYER_CAP_SHARED : null;
}

/** Tiles under the text (a camera-facing or spinning text can point any way: center only). */
export function voxelTextTiles(spec: VoxelTextSpec): Array<{ x: number; z: number }> {
  const at = (x: number, z: number) => ({ x: Math.round(x), z: Math.round(z) });
  if (spec.facing === "camera" || spec.motion === "spin") return [at(spec.x, spec.z)];
  const size = voxelTextSizeInVoxels(spec.text, spec.letterSpacing);
  const halfW = (size.cols * spec.unit) / 2;
  const halfD = spec.facing === "flat" ? (size.rows * spec.unit) / 2 : 0;
  const yaw = (spec.yawDeg * Math.PI) / 180;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const nW = Math.min(64, Math.max(1, Math.ceil(halfW)));
  const nD = Math.min(64, Math.ceil(halfD));
  const tiles = new Map<string, { x: number; z: number }>();
  for (let i = -nW; i <= nW; i++) {
    for (let j = -nD; j <= nD; j++) {
      const u = (halfW * i) / nW;
      const v = nD ? (halfD * j) / nD : 0;
      const t = at(spec.x + cos * u + sin * v, spec.z - sin * u + cos * v);
      tiles.set(`${t.x},${t.z}`, t);
    }
  }
  return [...tiles.values()];
}

function pickEditable(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of VOXEL_TEXT_EDITABLE_KEYS) if (raw[k] !== undefined) out[k] = raw[k];
  return out;
}

/** Checks a new or changed text. `prev` skips what didn't change, so older texts stay editable. */
function validate(
  actor: VoxelTextActor,
  next: VoxelTextSpec,
  prev: VoxelTextSpec | null
): VoxelTextResult | null {
  if ((!prev || prev.text !== next.text) && isProfaneSignText(next.text)) {
    return fail("profanity", next.text);
  }
  if (next.y > VOXEL_TEXT_MAX_Y || next.y < 0) {
    next.y = Math.max(0, Math.min(VOXEL_TEXT_MAX_Y, next.y));
  }
  if (actor.isAdmin) return null;
  const width = (s: VoxelTextSpec): number =>
    voxelTextSizeInVoxels(s.text, s.letterSpacing).cols * s.unit;
  const grew = !prev || width(next) > width(prev) + 1e-6 || next.unit > prev.unit + 1e-6;
  if (grew && (next.unit > VOXEL_TEXT_MAX_UNIT + 1e-6 || width(next) > VOXEL_TEXT_MAX_WIDTH + 1e-6)) {
    return fail("too_large");
  }
  const moved =
    grew ||
    prev!.x !== next.x ||
    prev!.z !== next.z ||
    prev!.yawDeg !== next.yawDeg ||
    prev!.facing !== next.facing ||
    prev!.motion !== next.motion;
  if (moved) {
    if (!voxelTextTiles(next).every((t) => actor.spotAllowed(t.x, t.z))) return fail("bad_spot");
  }
  return null;
}

export function placeVoxelText(
  actor: VoxelTextActor,
  raw: Record<string, unknown>,
  now: number = Date.now()
): VoxelTextResult {
  if (!actor.canBuild) return fail("not_allowed");
  if (actor.muted) return fail("muted");
  const text = sanitizeVoxelTextContent(raw.text);
  if (!text) return fail("empty");
  if (countVoxelTextsForRoom(actor.roomId) >= VOXEL_TEXT_ROOM_CAP) return fail("room_full");
  const ownLimit = voxelTextOwnLimit(actor);
  if (ownLimit !== null && countVoxelTextsByOwner(actor.roomId, actor.address) >= ownLimit) {
    return fail("player_limit");
  }
  const spec = normalizeVoxelTextSpec({
    ...pickEditable(raw),
    text,
    id: `vt-${randomUUID().slice(0, 13)}`,
    roomId: actor.roomId,
    ownerAddress: actor.address,
    ownerName: actor.name,
    createdAt: now,
    updatedAt: now,
  });
  if (!spec) return fail("invalid");
  const bad = validate(actor, spec, null);
  if (bad) return bad;
  saveVoxelText(spec);
  return { ok: true, spec };
}

export function updateVoxelText(
  actor: VoxelTextActor,
  id: string,
  raw: Record<string, unknown>,
  now: number = Date.now()
): VoxelTextResult {
  const prev = getVoxelText(actor.roomId, id);
  if (!prev) return fail("not_found");
  if (!canEditVoxelText(actor, prev)) return fail("not_allowed");
  const patch = pickEditable(raw);
  if (patch.text !== undefined) {
    const text = sanitizeVoxelTextContent(patch.text);
    if (!text) return fail("empty");
    // Re-sending an older, longer text unchanged must not cut it.
    if (text === sanitizeVoxelTextContent(prev.text)) delete patch.text;
    else if (actor.muted) return fail("muted");
    else patch.text = text;
  }
  const next = normalizeVoxelTextSpec({ ...prev, ...patch, updatedAt: now });
  if (!next) return fail("invalid");
  const bad = validate(actor, next, prev);
  if (bad) return bad;
  saveVoxelText(next);
  return { ok: true, spec: next };
}

export function deleteVoxelText(actor: VoxelTextActor, id: string): VoxelTextResult {
  const prev = getVoxelText(actor.roomId, id);
  if (!prev) return fail("not_found");
  if (!canEditVoxelText(actor, prev)) return fail("not_allowed");
  removeVoxelText(actor.roomId, id);
  return { ok: true, spec: prev };
}
