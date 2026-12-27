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
