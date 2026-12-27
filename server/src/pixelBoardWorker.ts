import { parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

// Import the pure palette only. Loading room layouts would initialize game stores.
const palette = fileURLToPath(import.meta.url).endsWith(".ts") ? "./blockColors.ts" : "./blockColors.js";
const { pixelImplicitFloorColorRgb } = await import(palette) as typeof import("./blockColors.js");
const { bounds, width, height, scale, painted } = workerData;
const tilesX = width / scale;
const tiles = new Uint32Array(tilesX * (height / scale));
const paletteIndex = new Map<number, number>();
let tile = 0;
for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
  for (let x = bounds.minX; x <= bounds.maxX; x++) {
    const rgb = (painted.get(`${x},${z}`) ?? pixelImplicitFloorColorRgb(x, z)) & 0xffffff;
    tiles[tile++] = rgb;
    if (!paletteIndex.has(rgb)) paletteIndex.set(rgb, paletteIndex.size);
  }
}

// pngjs cannot write palettes, so the file is put together here: one byte per
// pixel while the colors fit a palette, three otherwise.
const indexed = paletteIndex.size <= 256;
const pixelBytes = indexed ? 1 : 3;
const rowBytes = 1 + width * pixelBytes;

/** Filter 0 stores a row as is (best for drawings), 1 as differences to the left (best for noise). */
function compressRows(filter: 0 | 1): Buffer {
  const rows = Buffer.alloc(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const start = y * rowBytes;
    if (y % scale !== 0) {
      rows[start] = 2; // Differences to the row above: all zero, it is the same tiles again.
      continue;
    }
    rows[start] = filter;
    const firstTile = (y / scale) * tilesX;
    let at = start + 1;
    for (let x = 0; x < width; x++) {
      const rgb = tiles[firstTile + Math.floor(x / scale)]!;
      if (indexed) {
        rows[at++] = paletteIndex.get(rgb)!;
      } else {
        rows[at++] = rgb >> 16;
        rows[at++] = rgb >> 8;
        rows[at++] = rgb;
      }
    }
    if (filter === 1) {
      for (let i = at - 1; i > start + pixelBytes; i--) rows[i]! -= rows[i - pixelBytes]!;
    }
  }
  return deflateSync(rows);
}

function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, -4)), data.length + 8);
  return out;
}

const header = Buffer.alloc(13);
header.writeUInt32BE(width, 0);
header.writeUInt32BE(height, 4);
header[8] = 8; // Bits per sample
header[9] = indexed ? 3 : 2; // Palette or RGB
const plain = compressRows(0);
const differences = compressRows(1);
// Copied, because a small Buffer can share pooled memory that cannot be transferred.
const bytes = new Uint8Array(Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", header),
  ...(indexed
    ? [chunk("PLTE", Buffer.from([...paletteIndex.keys()].flatMap(c => [c >> 16, (c >> 8) & 255, c & 255])))]
    : []),
  chunk("IDAT", plain.length <= differences.length ? plain : differences),
  chunk("IEND", Buffer.alloc(0)),
]));
parentPort!.postMessage(bytes, [bytes.buffer]);
