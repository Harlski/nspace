/** Which files of `addons/` are served, and where. Used by the client build, the dev server and the tools. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ADDONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const FRAME_HEADERS = JSON.parse(fs.readFileSync(path.join(ADDONS_DIR, "sdk/frame-headers.json"), "utf8"));

/** A game's frame may hold these. Anything else is not served. */
export const FILE_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
};

/** Files under `dir`, relative to it. Links are not followed. */
export function filesIn(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? filesIn(path.join(dir, e.name)).map((f) => `${e.name}/${f}`) : e.isFile() ? [e.name] : []));
}

/** Map of URL path below `/addons/` to the file on disk. */
export function servedFiles() {
  const out = new Map();
  const add = (url, dir, files) => {
    for (const f of files) if (FILE_TYPES[path.extname(f)]) out.set(`${url}/${f}`, path.join(dir, f));
  };
  for (const e of fs.readdirSync(ADDONS_DIR, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const dir = path.join(ADDONS_DIR, e.name);
    if (e.name === "sdk") {
      add("sdk/1", path.join(dir, "1"), filesIn(path.join(dir, "1")));
      continue;
    }
    try {
      const { version } = JSON.parse(fs.readFileSync(path.join(dir, "addon.json"), "utf8"));
      if (!/^\d+\.\d+\.\d+$/.test(version)) continue;
      add(`${e.name}/${version}`, dir, ["addon.json", ...(fs.existsSync(path.join(dir, "banner.webp")) ? ["banner.webp"] : []), ...filesIn(path.join(dir, "frontend")).map((f) => `frontend/${f}`)]);
    } catch {
      // The server and `npm run addon:check` say what is wrong with it.
    }
  }
  return out;
}

/** Vite plugin: the same files, with the same headers, in development and in the build. */
export function addonFilesPlugin() {
  const middleware = (req, res, next) => {
    const url = decodeURI((req.url ?? "").split("?")[0]);
    if (!url.startsWith("/addons/")) return next();
    const file = servedFiles().get(url.slice("/addons/".length));
    for (const [k, v] of Object.entries(FRAME_HEADERS)) res.setHeader(k, v);
    if (!file) {
      res.statusCode = 404;
      return res.end("Not found");
    }
    res.setHeader("Content-Type", FILE_TYPES[path.extname(file)]);
    res.setHeader("Cache-Control", "no-store");
    res.end(fs.readFileSync(file));
  };
  return {
    name: "nspace-addon-files",
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
    generateBundle() {
      for (const [url, file] of servedFiles()) this.emitFile({ type: "asset", fileName: `addons/${url}`, source: fs.readFileSync(file) });
    },
  };
}
