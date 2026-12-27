/** Reading a recording line by line and writing a changed copy, off the game thread as far as it goes. */
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";

/** The lines of a recording. One that was cut off gives what is there. */
export async function* recordingLines(file: string): AsyncGenerator<string> {
  const source = fs.createReadStream(file);
  const text = source.pipe(createGunzip());
  text.setEncoding("utf8");
  source.on("error", (e) => text.destroy(e));
  let rest = "";
  try {
    for await (const chunk of text as AsyncIterable<string>) {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop()!;
      for (const l of lines) if (l) yield l;
    }
  } catch (err) {
    if (!String((err as NodeJS.ErrnoException).code ?? "").startsWith("Z_")) throw err;
  } finally {
    source.destroy();
  }
}

/** Writes what `change` makes of each line; null leaves one out. The file is there whole or not at all. */
export async function rewriteRecording(from: string, to: string, change: (line: string, first: boolean) => string | null): Promise<void> {
  await fs.promises.mkdir(path.dirname(to), { recursive: true });
  const tmp = `${to}.tmp`;
  async function* lines(): AsyncGenerator<string> {
    let first = true;
    for await (const line of recordingLines(from)) {
      const out = change(line, first);
      first = false;
      if (out !== null) yield `${out}\n`;
    }
  }
  await pipeline(Readable.from(lines()), createGzip({ level: 6 }), fs.createWriteStream(tmp));
  await fs.promises.rename(tmp, to);
}

/** Time and kind of a line after the first, without reading all of it. */
export function lineHead(line: string): { t: number; type: string } | null {
  const m = /^\[(\d+),\{"type":"([^"\\]*)"/.exec(line);
  return m ? { t: Number(m[1]), type: m[2]! } : null;
}
