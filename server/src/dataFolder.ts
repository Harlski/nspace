import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The folder that holds everything the server saves (`server/data`).
 * `SERVER_DATA_DIR` moves all of it at once. The tests use that so every test file has a folder of
 * its own and never touches the saved game of the checkout it runs in.
 */
export const DATA_FOLDER = process.env.SERVER_DATA_DIR?.trim()
  ? path.resolve(process.env.SERVER_DATA_DIR.trim())
  : path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
