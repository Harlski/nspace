import fs from "node:fs";

/** Files known to end with a complete line. */
const complete = new Set<string>();

/** True when the file has content and its last line was cut off, as after a crash. */
function endsMidLine(file: string): boolean {
  let fd: number;
  try {
    fd = fs.openSync(file, "r");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw e;
  }
  try {
    const { size } = fs.fstatSync(fd);
    const last = Buffer.alloc(1);
    return size > 0 && fs.readSync(fd, last, 0, 1, size - 1) === 1 && last[0] !== 0x0a;
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Appends one line. The first append to a file, and the first after a failed one, ends a line that
 * was cut off before: otherwise the new line would join it and both would be unreadable.
 */
export function appendLine(file: string, line: string): void {
  const start = !complete.has(file) && endsMidLine(file) ? "\n" : "";
  complete.delete(file);
  fs.appendFileSync(file, `${start}${line}\n`, "utf8");
  complete.add(file);
}
