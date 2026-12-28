import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { campaignSqlitePath } from "./advertiseConfig.js";

/** Max decoded image size (2.5 MiB). */
export const CAMPAIGN_IMAGE_UPLOAD_MAX_BYTES = 2_621_440;

/** Uploads per wallet in {@link UPLOAD_WINDOW_MS}. Enough to try out pictures for a few campaigns. */
export const CAMPAIGN_IMAGE_UPLOADS_PER_WINDOW = 10;
const UPLOAD_WINDOW_MS = 10 * 60_000;
const recentUploads = new Map<string, number[]>();

/** 0: this wallet may upload now, and it counts. Otherwise the ms until it may again. */
export function takeCampaignImageUploadTurn(wallet: string, now: number): number {
  const times = (recentUploads.get(wallet) ?? []).filter((at) => now - at < UPLOAD_WINDOW_MS);
  if (times.length >= CAMPAIGN_IMAGE_UPLOADS_PER_WINDOW) return times[0]! + UPLOAD_WINDOW_MS - now;
  if (recentUploads.size >= 500 && !recentUploads.has(wallet)) {
    for (const [w, at] of recentUploads) if (now - at.at(-1)! >= UPLOAD_WINDOW_MS) recentUploads.delete(w);
  }
  recentUploads.set(wallet, [...times, now]);
  return 0;
}

export type CampaignImageFormat = "png" | "jpeg" | "webp";

const DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp);base64,([a-z0-9+/=\r\n]+)$/i;

export function campaignUploadsDir(): string {
  const custom = process.env.CAMPAIGN_UPLOAD_DIR?.trim();
  if (custom) return path.resolve(custom);
  const sqlite = path.resolve(campaignSqlitePath());
  return path.join(path.dirname(sqlite), "advertise-uploads");
}

export function ensureCampaignUploadsDir(): void {
  fs.mkdirSync(campaignUploadsDir(), { recursive: true });
}

export function detectCampaignImageFormat(
  buffer: Buffer
): CampaignImageFormat | null {
  if (buffer.length < 12) return null;
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "png";
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }
  if (
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export function parseCampaignImageBuffer(
  buffer: Buffer
): { buffer: Buffer; format: CampaignImageFormat } | { error: string } {
  if (!buffer.length) return { error: "invalid_image_data" };
  if (buffer.length > CAMPAIGN_IMAGE_UPLOAD_MAX_BYTES) {
    return { error: "image_too_large" };
  }
  const format = detectCampaignImageFormat(buffer);
  if (!format) return { error: "invalid_image_format" };
  return { buffer, format };
}

export function isCampaignImageUploadContentType(contentType: string): boolean {
  const ct = String(contentType ?? "").split(";")[0]!.trim().toLowerCase();
  return (
    ct === "image/png" ||
    ct === "image/jpeg" ||
    ct === "image/jpg" ||
    ct === "image/webp" ||
    ct === "application/octet-stream"
  );
}

export function parseCampaignImageDataUrl(
  dataUrl: string
): { buffer: Buffer; format: CampaignImageFormat } | { error: string } {
  const raw = String(dataUrl ?? "").trim();
  const m = DATA_URL_RE.exec(raw);
  if (!m) return { error: "invalid_image_data" };
  const declared = m[1]!.toLowerCase();
  let buffer: Buffer;
  try {
    buffer = Buffer.from(m[2]!.replace(/\s+/g, ""), "base64");
  } catch {
    return { error: "invalid_image_data" };
  }
  if (!buffer.length) return { error: "invalid_image_data" };
  if (buffer.length > CAMPAIGN_IMAGE_UPLOAD_MAX_BYTES) {
    return { error: "image_too_large" };
  }
  const detected = detectCampaignImageFormat(buffer);
  if (!detected) return { error: "invalid_image_format" };
  const declaredFormat: CampaignImageFormat =
    declared === "jpg" || declared === "jpeg" ? "jpeg" : (declared as CampaignImageFormat);
  if (declaredFormat !== detected) {
    return { error: "invalid_image_format" };
  }
  return { buffer, format: detected };
}

export function fileExtensionForFormat(format: CampaignImageFormat): string {
  if (format === "jpeg") return "jpg";
  return format;
}

const CAMPAIGN_CREATIVE_UPLOAD_PATH_RE =
  /^\/advertise\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/i;

/** Same-origin path written by {@link saveCampaignImageUpload}. */
export function isCampaignCreativeUploadUrl(url: string): boolean {
  return CAMPAIGN_CREATIVE_UPLOAD_PATH_RE.test(String(url ?? "").trim());
}

/**
 * Persist an uploaded campaign image and return a same-origin URL path
 * accepted by {@link isCampaignCreativeUploadUrl}.
 */
export function saveCampaignImageUpload(
  buffer: Buffer,
  format: CampaignImageFormat
): string {
  ensureCampaignUploadsDir();
  const ext = fileExtensionForFormat(format);
  const filename = `${randomUUID()}.${ext}`;
  const fullPath = path.join(campaignUploadsDir(), filename);
  fs.writeFileSync(fullPath, buffer);
  return `/advertise/uploads/${filename}`;
}
