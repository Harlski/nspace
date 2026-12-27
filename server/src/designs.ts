/**
 * Player-authored design catalog (object prefabs and room regions).
 * Persisted as JSON until consolidated into SQLite.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  captureDesignSnapshot,
  designCapsForKind,
  footprintFromBbox,
  validateBboxForKind,
  type DesignBbox,
  type DesignKind,
  type DesignSnapshotV1,
  type RoomBaseFloorColorMap,
  type RoomExtraFloorMap,
  type RoomPlacedMap,
} from "./designSnapshot.js";
import { normalizeWalletKey } from "./grid.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const DESIGNS_FILE = path.join(DATA_DIR, "designs.json");

export type DesignVisibility = "private" | "public";

/** Max length for object prefab display names (UI + publish). */
export const DESIGN_OBJECT_NAME_MAX_LENGTH = 12;

function normalizeDesignVisibility(raw: string | undefined): DesignVisibility {
  return raw === "public" ? "public" : "private";
}

export type DesignRecord = {
  id: string;
  kind: DesignKind;
  creatorWallet: string;
  name: string;
  description: string;
  tags: string[];
  version: number;
  footprintW: number;
  footprintD: number;
  priceLuna: string;
  hubStampAllowed: boolean;
  visibility: DesignVisibility;
  contentHash: string;
  createdAt: number;
  updatedAt: number;
};

export type DesignSnapshotRecord = {
  designId: string;
  version: number;
  payload: DesignSnapshotV1;
  obstacleCount: number;
};

export type DesignEntitlement = {
  wallet: string;
  designId: string;
  versionMax: number;
  hubStampAllowed: boolean;
  purchasedAt: number;
  intentId?: string;
};

type DesignsData = {
  designs: DesignRecord[];
  snapshots: DesignSnapshotRecord[];
  entitlements: DesignEntitlement[];
};

let designs: DesignRecord[] = [];
let snapshots: DesignSnapshotRecord[] = [];
let entitlements: DesignEntitlement[] = [];
let dirty = false;
/** The file exists but could not be read: it holds what players own, so never write over it. */
let unreadable = false;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

/** Throws unless the whole file is there: a part of it must not pass for the catalog. */
function parseDesigns(raw: string): DesignsData {
  const data = JSON.parse(raw) as DesignsData;
  for (const key of ["designs", "snapshots", "entitlements"] as const) {
    const rows: unknown = data?.[key];
    if (!Array.isArray(rows) || rows.some((row) => !row || typeof row !== "object")) {
      throw new Error(`"${key}" is missing or damaged`);
    }
  }
  return data;
}

export function loadDesigns(): void {
  ensureDataDir();
  designs = [];
  snapshots = [];
  entitlements = [];
  dirty = false;
  unreadable = false;
  try {
    const data = parseDesigns(fs.readFileSync(DESIGNS_FILE, "utf-8"));
    designs = data.designs;
    snapshots = data.snapshots;
    entitlements = data.entitlements;
    for (const d of designs) {
      if ((d.visibility as string) === "unlisted") {
        d.visibility = "private";
        dirty = true;
      } else {
        d.visibility = normalizeDesignVisibility(d.visibility);
      }
    }
    console.log(`[designs] Loaded ${designs.length} designs`);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return;
    unreadable = true;
    console.error(
      `[designs] CANNOT READ ${DESIGNS_FILE}. The file is left as it is, and prefabs are ` +
        "off until it is repaired or restored from a backup and the server is restarted.",
      err
    );
  }
}

/** False while `designs.json` exists but could not be read; nothing may be changed then. */
export function designsAvailable(): boolean {
  return !unreadable;
}

function saveDesigns(): void {
  ensureDataDir();
  const data: DesignsData = { designs, snapshots, entitlements };
  const tmp = `${DESIGNS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data), "utf-8");
  fs.renameSync(tmp, DESIGNS_FILE);
  dirty = false;
}

export function flushDesignsSync(): void {
  if (dirty && !unreadable) saveDesigns();
}

function hashPayload(payload: DesignSnapshotV1): string {
  return Buffer.from(JSON.stringify(payload)).toString("base64url").slice(0, 32);
}

export function getDesignById(id: string): DesignRecord | undefined {
  return designs.find((d) => d.id === id);
}

export function getSnapshot(
  designId: string,
  version: number
): DesignSnapshotRecord | undefined {
  return snapshots.find((s) => s.designId === designId && s.version === version);
}

export function listDesignsForCreator(wallet: string): DesignRecord[] {
  const w = normalizeWalletKey(wallet);
  return designs.filter((d) => d.creatorWallet === w);
}

export function listPublicDesigns(opts: {
  kind?: DesignKind;
  limit?: number;
}): DesignRecord[] {
  const limit = Math.min(200, Math.max(1, opts.limit ?? 50));
  let out = designs.filter((d) => d.visibility === "public");
  if (opts.kind) out = out.filter((d) => d.kind === opts.kind);
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out.slice(0, limit);
}

/** Designs the wallet may stamp (own, free public, or licensed). */
export function listPlaceableDesigns(
  wallet: string,
  opts: { kind?: DesignKind; limit?: number } = {}
): DesignRecord[] {
  const w = normalizeWalletKey(wallet);
  const limit = Math.min(200, Math.max(1, opts.limit ?? 80));
  const seen = new Set<string>();
  const out: DesignRecord[] = [];
  const push = (d: DesignRecord): void => {
    if (opts.kind && d.kind !== opts.kind) return;
    if (seen.has(d.id)) return;
    if (!hasEntitlement(w, d.id)) return;
    seen.add(d.id);
    out.push(d);
  };
  for (const d of designs) {
    if (d.creatorWallet === w) push(d);
  }
  for (const d of designs) {
    if (d.visibility === "public" && d.priceLuna === "0") push(d);
  }
  for (const e of entitlements) {
    if (e.wallet !== w) continue;
    const d = getDesignById(e.designId);
    if (d) push(d);
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out.slice(0, limit);
}

/** Latest snapshot payload when the wallet may place the design. */
export function getDesignSnapshotForWallet(
  wallet: string,
  designId: string
): DesignSnapshotV1 | null {
  if (!hasEntitlement(wallet, designId)) return null;
  const d = getDesignById(designId);
  if (!d) return null;
  const row = getSnapshot(d.id, d.version);
  return row?.payload ?? null;
}

export function hasEntitlement(wallet: string, designId: string): boolean {
  const w = normalizeWalletKey(wallet);
  const d = getDesignById(designId);
  if (!d) return false;
  if (d.creatorWallet === w) return true;
  if (d.visibility === "public" && d.priceLuna === "0") return true;
  return entitlements.some(
    (e) => e.wallet === w && e.designId === designId
  );
}

export function designToWire(d: DesignRecord) {
  return {
    id: d.id,
    kind: d.kind,
    creatorWallet: d.creatorWallet,
    name: d.name,
    description: d.description,
    tags: d.tags,
    version: d.version,
    footprintW: d.footprintW,
    footprintD: d.footprintD,
    priceLuna: d.priceLuna,
    hubStampAllowed: d.hubStampAllowed,
    visibility: d.visibility,
    updatedAt: d.updatedAt,
  };
}

export type PublishDesignInput = {
  kind: DesignKind;
  creatorWallet: string;
  sourceRoomId: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  name: string;
  description?: string;
  tags?: string[];
  visibility?: DesignVisibility;
  priceLuna?: bigint;
  hubStampAllowed?: boolean;
  placed: RoomPlacedMap;
  extraFloor?: RoomExtraFloorMap;
  baseFloorColors?: RoomBaseFloorColorMap;
};

export type PublishDesignResult =
  | { ok: true; design: DesignRecord }
  | { ok: false; code: string };

export function publishDesign(input: PublishDesignInput): PublishDesignResult {
  if (unreadable) return { ok: false, code: "designs_unavailable" };
  const bbox: DesignBbox = {
    minX: Math.floor(input.minX),
    maxX: Math.floor(input.maxX),
    minZ: Math.floor(input.minZ),
    maxZ: Math.floor(input.maxZ),
  };
  const bboxErr = validateBboxForKind(bbox, input.kind);
  if (bboxErr) return { ok: false, code: bboxErr };

  const captured = captureDesignSnapshot(
    input.placed,
    input.extraFloor,
    input.baseFloorColors,
    bbox
  );
  if ("error" in captured) return { ok: false, code: captured.error };

  const caps = designCapsForKind(input.kind);
  if (captured.obstacleCount > caps.maxObstacles) {
    return { ok: false, code: "too_many_obstacles" };
  }
  if (captured.obstacleCount === 0) {
    return { ok: false, code: "empty_selection" };
  }

  const { w, d } = footprintFromBbox(bbox);
  const nameRaw = String(input.name ?? "").trim();
  if (!nameRaw) return { ok: false, code: "name_required" };
  if (nameRaw.length > DESIGN_OBJECT_NAME_MAX_LENGTH) {
    return { ok: false, code: "name_too_long" };
  }
  const name = nameRaw;

  const visibility = normalizeDesignVisibility(input.visibility);
  const priceLuna = (input.priceLuna ?? 0n).toString();
  const now = Date.now();
  const id = randomUUID();
  const payload = captured.snapshot;
  const version = 1;

  const design: DesignRecord = {
    id,
    kind: input.kind,
    creatorWallet: normalizeWalletKey(input.creatorWallet),
    name,
    description: String(input.description ?? "").trim().slice(0, 256),
    tags: (input.tags ?? []).map((t) => String(t).trim().slice(0, 32)).filter(Boolean).slice(0, 8),
    version,
    footprintW: w,
    footprintD: d,
    priceLuna,
    hubStampAllowed: Boolean(input.hubStampAllowed),
    visibility,
    contentHash: hashPayload(payload),
    createdAt: now,
    updatedAt: now,
  };

  designs.push(design);
  snapshots.push({
    designId: id,
    version,
    payload,
    obstacleCount: captured.obstacleCount,
  });
  dirty = true;
  saveDesigns();
  return { ok: true, design };
}

export type DeleteDesignResult =
  | { ok: true }
  | { ok: false; code: "not_found" | "forbidden" | "designs_unavailable" };

export function deleteDesign(
  wallet: string,
  designId: string
): DeleteDesignResult {
  if (unreadable) return { ok: false, code: "designs_unavailable" };
  const w = normalizeWalletKey(wallet);
  const idx = designs.findIndex((d) => d.id === designId);
  if (idx < 0) return { ok: false, code: "not_found" };
  if (designs[idx]!.creatorWallet !== w) return { ok: false, code: "forbidden" };
  designs.splice(idx, 1);
  snapshots = snapshots.filter((s) => s.designId !== designId);
  entitlements = entitlements.filter((e) => e.designId !== designId);
  dirty = true;
  saveDesigns();
  return { ok: true };
}

export type UpdateDesignVisibilityResult =
  | { ok: true; design: DesignRecord }
  | { ok: false; code: "not_found" | "forbidden" | "designs_unavailable" };

export function updateDesignVisibility(
  wallet: string,
  designId: string,
  visibility: DesignVisibility
): UpdateDesignVisibilityResult {
  if (unreadable) return { ok: false, code: "designs_unavailable" };
  const w = normalizeWalletKey(wallet);
  const d = getDesignById(designId);
  if (!d) return { ok: false, code: "not_found" };
  if (d.creatorWallet !== w) return { ok: false, code: "forbidden" };
  d.visibility = normalizeDesignVisibility(visibility);
  d.updatedAt = Date.now();
  dirty = true;
  saveDesigns();
  return { ok: true, design: d };
}

/** False when the entitlement could not be stored; a caller must not charge for it then. */
export function grantEntitlement(e: Omit<DesignEntitlement, "purchasedAt">): boolean {
  if (unreadable) return false;
  const wallet = normalizeWalletKey(e.wallet);
  const existing = entitlements.findIndex(
    (x) => x.wallet === wallet && x.designId === e.designId
  );
  const row: DesignEntitlement = { ...e, wallet, purchasedAt: Date.now() };
  if (existing >= 0) entitlements[existing] = row;
  else entitlements.push(row);
  dirty = true;
  saveDesigns();
  return true;
}
