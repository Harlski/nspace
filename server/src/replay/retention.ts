/**
 * How long recordings are kept (ADR 0032, and what the Privacy Policy promises):
 *  - Pointer Trails and Player Views: 30 days
 *  - Room Recordings: 90 days, then only how the world changed, without who did it
 *  - Moments: until an admin deletes them; after 90 days without the names and messages of
 *    everybody who did not agree to be shown
 */
import fs from "node:fs";
import path from "node:path";
import { unnameMoments } from "./moments.js";
import { eventLogDir, historyDir, parseSegmentFileName, recordingsDir, segmentFileName, traceDir, utcDay } from "./recordingFiles.js";
import { rewriteRecording } from "./recordingIO.js";
import { worldOnly } from "./scrub.js";

const DAY_MS = 86_400_000;
export const TRACE_DAYS = 30;
export const RECORDING_DAYS = 90;
const EVERY_MS = 6 * 60 * 60_000;
/** Not while the server is still starting. */
const FIRST_MS = 3 * 60_000;
/** With less room than this on the disk, recording stops. The game needs it more. */
const MIN_FREE_BYTES = 2 * 1024 ** 3;
const LOOK_AT_DISK_MS = 5 * 60_000;

const names = (dir: string): Promise<string[]> => fs.promises.readdir(dir).catch(() => []);

export type RetentionResult = { traces: number; recordings: number; moments: number };

export async function runRetention(mayShow: (address: string) => boolean, now = Date.now()): Promise<RetentionResult> {
  const out: RetentionResult = { traces: 0, recordings: 0, moments: 0 };
  const lastTrace = utcDay(now - TRACE_DAYS * DAY_MS);
  for (const name of await names(traceDir())) {
    const day = /^trace-(\d{4}-\d\d-\d\d)\.jsonl/.exec(name)?.[1];
    if (!day || day >= lastTrace) continue;
    await fs.promises.rm(path.join(traceDir(), name), { force: true });
    out.traces += 1;
  }
  const lastRecording = utcDay(now - RECORDING_DAYS * DAY_MS);
  for (const day of await names(recordingsDir())) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || day >= lastRecording) continue;
    const dir = path.join(recordingsDir(), day);
    for (const name of await names(dir)) {
      const file = path.join(dir, name);
      const seg = parseSegmentFileName(name);
      if (seg) {
        const end = seg.end ?? Math.ceil((await fs.promises.stat(file)).mtimeMs);
        await rewriteRecording(file, path.join(historyDir(), day, segmentFileName({ ...seg, end })), worldOnly);
        out.recordings += 1;
      }
      await fs.promises.rm(file, { force: true });
    }
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
  out.moments = await unnameMoments(now - RECORDING_DAYS * DAY_MS, mayShow);
  return out;
}

let diskIsLow = false;

export function isDiskLow(): boolean {
  return diskIsLow;
}

async function lookAtDisk(): Promise<void> {
  const dir = eventLogDir();
  const free = await fs.promises.statfs(dir).then((s) => s.bavail * s.bsize, () => null);
  const low = free !== null && free < MIN_FREE_BYTES;
  if (low !== diskIsLow) console.warn(low ? "[recorder] paused: the disk is nearly full" : "[recorder] the disk has room again");
  diskIsLow = low;
}

export function startRetention(mayShow: (address: string) => boolean): void {
  let running = false;
  const run = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      const { traces, recordings, moments } = await runRetention(mayShow);
      if (traces + recordings + moments > 0) {
        console.log(`[retention] deleted ${traces} trace days, turned ${recordings} recordings into history, unnamed ${moments} moments`);
      }
    } catch (err) {
      console.error("[retention]", err);
    } finally {
      running = false;
    }
  };
  setTimeout(() => void run(), FIRST_MS).unref();
  setInterval(() => void run(), EVERY_MS).unref();
  void lookAtDisk();
  setInterval(() => void lookAtDisk(), LOOK_AT_DISK_MS).unref();
}
