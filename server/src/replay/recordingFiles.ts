/**
 * Where recordings lie on disk. They sit under the Event Log folder, because that is the one the
 * Analytics Service can read (mounted read-only in production).
 *
 *   recordings/<day>/<room>~<start>-<end>.ndjson.gz   a stretch of one Room Recording
 *   recordings/<day>/<room>~<start>.ndjson.gz         the same, still being written (or cut off)
 *   trace/trace-<day>.jsonl                           Pointer Trail, Player View and the like
 *   history/<day>/…                                   old recordings: the world, without the people
 *   moments/<id>/…                                    copies kept for a saved Moment
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export function eventLogDir(): string {
  return process.env.EVENT_LOG_DIR
    ? path.resolve(process.env.EVENT_LOG_DIR)
    : path.join(here, "..", "..", "data", "events");
}

export const recordingsDir = (): string => path.join(eventLogDir(), "recordings");
export const traceDir = (): string => path.join(eventLogDir(), "trace");
export const historyDir = (): string => path.join(eventLogDir(), "history");
export const momentsDir = (): string => path.join(eventLogDir(), "moments");

export function utcDay(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

export type SegmentName = { roomId: string; start: number; end: number | null };

export function segmentFileName({ roomId, start, end }: SegmentName): string {
  return `${encodeURIComponent(roomId)}~${start}${end === null ? "" : `-${end}`}.ndjson.gz`;
}

export function parseSegmentFileName(name: string): SegmentName | null {
  const m = /^(.+)~(\d{12,14})(?:-(\d{12,14}))?\.ndjson\.gz$/.exec(name);
  if (!m) return null;
  try {
    return { roomId: decodeURIComponent(m[1]!), start: Number(m[2]), end: m[3] ? Number(m[3]) : null };
  } catch {
    return null;
  }
}
