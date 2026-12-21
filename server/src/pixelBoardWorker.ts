import { parentPort, workerData } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

// Import the pure palette only. Loading room layouts would initialize game stores.
const palette = fileURLToPath(import.meta.url).endsWith(".ts") ? "./blockColors.ts" : "./blockColors.js";
const { pixelImplicitFloorColorRgb } = await import(palette) as typeof import("./blockColors.js");
const { bounds, width, height, scale, painted } = workerData;
const png = new PNG({ width, height });
for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
  for (let x = bounds.minX; x <= bounds.maxX; x++) {
    const rgb = painted.get(`${x},${z}`) ?? pixelImplicitFloorColorRgb(x, z);
    const rgba = ((rgb << 8) | 255) >>> 0;
    for (let dz = 0; dz < scale; dz++) {
      const row = ((z - bounds.minZ) * scale + dz) * width;
      for (let dx = 0; dx < scale; dx++) {
        png.data.writeUInt32BE(rgba, (row + (x - bounds.minX) * scale + dx) * 4);
      }
    }
  }
}
const bytes = PNG.sync.write(png);
parentPort!.postMessage(bytes, [bytes.buffer as ArrayBuffer]);
