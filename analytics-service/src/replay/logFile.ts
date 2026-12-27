/**
 * Event Log lines with their place in the file, so a visit can be read back without
 * reading the rest of the day again.
 */
import fs from "node:fs";

const CHUNK_BYTES = 1 << 20;
const NEWLINE = 10;

/**
 * Calls `visit` for every complete line in `[start, end)`. Returns the offset after the last
 * complete line: today's file may end in a line that is still being written.
 */
export async function readLines(
  filePath: string,
  start: number,
  end: number,
  visit: (line: Buffer, offset: number) => void
): Promise<number> {
  if (end <= start) return start;
  const fh = await fs.promises.open(filePath, "r");
  try {
    let carry = Buffer.alloc(0);
    let carryAt = start;
    let readAt = start;
    while (readAt < end) {
      const chunk = Buffer.allocUnsafe(Math.min(CHUNK_BYTES, end - readAt));
      const { bytesRead } = await fh.read(chunk, 0, chunk.length, readAt);
      if (bytesRead === 0) break;
      readAt += bytesRead;
      const fresh = chunk.subarray(0, bytesRead);
      const buf = carry.length > 0 ? Buffer.concat([carry, fresh]) : fresh;
      let from = 0;
      for (let nl = buf.indexOf(NEWLINE, from); nl !== -1; nl = buf.indexOf(NEWLINE, from)) {
        if (nl > from) visit(buf.subarray(from, nl), carryAt + from);
        from = nl + 1;
      }
      carry = buf.subarray(from);
      carryAt += from;
    }
    return carryAt;
  } finally {
    await fh.close();
  }
}

const PROBE_BYTES = 16 * 1024;

/** `ts` of the first complete line at or after `offset`, or null when there is none nearby. */
async function timeNear(fh: fs.promises.FileHandle, offset: number, size: number): Promise<number | null> {
  const buf = Buffer.allocUnsafe(Math.min(PROBE_BYTES, size - offset));
  const { bytesRead } = await fh.read(buf, 0, buf.length, offset);
  const start = offset === 0 ? 0 : buf.indexOf(NEWLINE) + 1;
  if (offset > 0 && start === 0) return null;
  const hit = /^\{"ts":(\d+)/.exec(buf.toString("latin1", start, Math.min(bytesRead, start + 40)));
  return hit ? Number(hit[1]) : null;
}

/**
 * An offset whose lines are all from before `ts`, and close to it. Lines are appended as they
 * happen, so their times go up through the file.
 */
export async function offsetBefore(filePath: string, size: number, ts: number): Promise<number> {
  const fh = await fs.promises.open(filePath, "r");
  try {
    let lo = 0;
    let hi = size;
    while (hi - lo > PROBE_BYTES) {
      const mid = Math.floor((lo + hi) / 2);
      const at = await timeNear(fh, mid, size);
      // No whole line in the probe: look earlier, which is always safe.
      if (at === null || at >= ts) hi = mid;
      else lo = mid;
    }
    return lo;
  } finally {
    await fh.close();
  }
}
