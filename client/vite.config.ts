import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { addonFilesPlugin } from "../addons/sdk/files.mjs";
import { createLogger, defineConfig, type Plugin } from "vite";
import { buildIdPlugin } from "./vite.buildId.js";
import { nimiqIconsPlugin } from "./vite.nimiqIcons.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

const rootPackageJsonPath = resolve(__dirname, "../package.json");
const rootPackageVersion = JSON.parse(readFileSync(rootPackageJsonPath, "utf8")) as {
  version?: string;
};
const appDisplayVersion =
  typeof rootPackageVersion.version === "string" && rootPackageVersion.version.length > 0
    ? `v${rootPackageVersion.version}`
    : "v0.0.0";

/** How often we repeat the “backend not ready” hint (Vite may re-evaluate config; use global). */
const BACKEND_DOWN_LOG_THROTTLE_MS = 10_000;
const BACKEND_DOWN_HINT_TS_KEY = "__nspaceViteBackendDownHintTs";

function isBenignBackendTransportError(err: NodeJS.ErrnoException): boolean {
  const code = err.code;
  const msg = String(err.message ?? "").toLowerCase();
  return (
    code === "ECONNREFUSED" ||
    code === "ECONNRESET" ||
    code === "EPIPE" ||
    code === "ETIMEDOUT" ||
    msg.includes("socket hang up")
  );
}

/**
 * When the dev API is not listening (or resets a long request), http-proxy would otherwise
 * leave some HTTP upgrades hanging and Vite prints large stack traces. Finish the response
 * or destroy the client socket so the browser / fetch can fail fast and retry.
 */
function installDevApiProxyErrorHandler(proxy: EventEmitter): void {
  proxy.on("error", (err: NodeJS.ErrnoException, req: unknown, resOrSocket: unknown) => {
    if (!isBenignBackendTransportError(err)) return;

    const maybeRes = resOrSocket as Partial<ServerResponse> | undefined;
    if (maybeRes?.writeHead && typeof maybeRes.end === "function") {
      const res = maybeRes as ServerResponse;
      if (!res.headersSent) {
        const path = String((req as IncomingMessage | undefined)?.url ?? "")
          .split("?")[0]!
          .replace(/\/$/, "");
        /** Avoid Chrome “503 (Service Unavailable)” noise for the frequent wallet poll. */
        if (path === "/api/nim/payout-balance") {
          res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
          res.end(
            JSON.stringify({
              configured: true,
              hasNim: false,
              balanceNim: "0.0000",
              _devProxyBackendDown: true,
            })
          );
        } else {
          res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
          res.end(
            JSON.stringify({
              error: "backend_unavailable",
              message:
                "Dev API not reachable on port 3001 (server still starting or stopped).",
            })
          );
        }
      }
      return;
    }

    const sock = resOrSocket as Socket | undefined;
    if (sock && typeof sock.destroy === "function" && !sock.destroyed) {
      sock.destroy();
    }
  });
}

/** Vite logs a warn + often a separate error stack for the same transient failure - soften both. */
function shouldMuteViteProxyNoise(msg: string): boolean {
  const s = msg.toLowerCase();
  if (s.includes("http proxy error") || s.includes("ws proxy error")) return true;
  if (s.includes("econnrefused") && s.includes("3001")) return true;
  if (s.trim().startsWith("error:") && s.includes("socket hang up")) return true;
  return false;
}

function createDevProxyFriendlyLogger(): ReturnType<typeof createLogger> {
  const logger = createLogger();
  const origWarn = logger.warn.bind(logger);
  const origError = logger.error.bind(logger);

  const hint = () => {
    const t = Date.now();
    const g = globalThis as unknown as Record<string, number>;
    const last = g[BACKEND_DOWN_HINT_TS_KEY] ?? 0;
    if (t - last < BACKEND_DOWN_LOG_THROTTLE_MS) return;
    g[BACKEND_DOWN_HINT_TS_KEY] = t;
    logger.info(
      "\x1b[2m[vite]\x1b[0m Dev proxy: API on :3001 not ready yet (normal right after `npm run dev`). Wallet poll gets a placeholder JSON; WS retries until the server listens."
    );
  };

  logger.warn = (msg, options) => {
    if (shouldMuteViteProxyNoise(String(msg))) {
      hint();
      return;
    }
    origWarn(msg, options);
  };

  logger.error = (msg, options) => {
    if (shouldMuteViteProxyNoise(String(msg))) {
      hint();
      return;
    }
    origError(msg, options);
  };

  return logger;
}

function attachDevProxyHandlers(proxy: EventEmitter): void {
  installDevApiProxyErrorHandler(proxy);
}

/** Dev/preview middleware: SPA entry for `/patchnotes`; map clean paths to Terms/Privacy/Forum MPA HTML. */
function patchnotesSpaFallbackPlugin(): Plugin {
  const rewrite = (req: { url?: string }): void => {
    const raw = req.url ?? "";
    const pathOnly = raw.split("?")[0] ?? "";
    const q = raw.includes("?") ? raw.slice(raw.indexOf("?")) : "";
    if (pathOnly === "/patchnotes" || pathOnly === "/patchnotes/") {
      req.url = "/" + q;
      return;
    }
    if (pathOnly === "/forum" || pathOnly.startsWith("/forum/")) {
      req.url = "/forum.html" + q;
      return;
    }
    if (pathOnly === "/tacs" || pathOnly === "/tacs/") {
      req.url = "/tacs.html" + q;
      return;
    }
    if (pathOnly === "/privacy" || pathOnly === "/privacy/") {
      req.url = "/privacy.html" + q;
    }
  };
  return {
    name: "nspace-patchnotes-spa-fallback",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
  };
}

/**
 * `define` is evaluated when this config loads. `readFileSync` is not a Vite
 * config import, so `prepare-merge` bumping root `package.json` would otherwise
 * leave the lobby version stale until a manual restart. Watch the file and
 * restart so `/` and `/patchnotes` pick up the new `vX.Y.Z`.
 */
function nspaceAppVersionPlugin(): Plugin {
  return {
    name: "nspace-app-version",
    configureServer(server) {
      server.watcher.add(rootPackageJsonPath);
      server.watcher.on("change", (file) => {
        if (resolve(file) === rootPackageJsonPath) {
          void server.restart();
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [addonFilesPlugin(), nimiqIconsPlugin(), nspaceAppVersionPlugin(), patchnotesSpaFallbackPlugin(), buildIdPlugin()],
  resolve: {
    /**
     * This checkout's catalogs (built by `prebuild` / `build:i18n`), not whichever copy a
     * shared `node_modules` links to: git worktrees share the main checkout's node_modules.
     */
    alias: {
      "@nspace/i18n/all": resolve(__dirname, "../packages/i18n/dist/all.js"),
      "@nspace/i18n": resolve(__dirname, "../packages/i18n/dist/index.js"),
    },
  },
  /** Shown on the wallet login / main menu - matches monorepo root `package.json` `version`. */
  define: {
    __NSPACE_APP_VERSION__: JSON.stringify(appDisplayVersion),
  },
  customLogger: createDevProxyFriendlyLogger(),
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        analytics: resolve(__dirname, "analytics.html"),
        admin: resolve(__dirname, "admin.html"),
        roomPreview: resolve(__dirname, "roomPreview.html"),
        replay: resolve(__dirname, "replay.html"),
        adminCosmeticPreview: resolve(__dirname, "adminCosmeticPreview.html"),
        tacs: resolve(__dirname, "tacs.html"),
        privacy: resolve(__dirname, "privacy.html"),
        forum: resolve(__dirname, "forum.html"),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "adminCosmeticPreview"
            ? "assets/admin-cosmetic-preview.js"
            : "assets/[name]-[hash].js",
      },
    },
  },
  server: {
    fs: {
      allow: [resolve(__dirname, "..")],
    },
    /** Listen on all interfaces so other devices on the LAN can open the dev app (same Wi‑Fi). */
    host: true,
    port: 5173,
    proxy: {
      // Nimiq balance uses light client + consensus; long proxy timeouts avoid premature hang-up.
      "/api": {
        // Must match server PORT (default 3001 in server/.env).
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        timeout: 120_000,
        proxyTimeout: 120_000,
        configure: attachDevProxyHandlers,
      },
      "/ws": {
        target: "ws://127.0.0.1:3001",
        ws: true,
        configure: attachDevProxyHandlers,
      },
      /** Public HTML from Express (`server/src/index.ts`); without this, SPA serves `index.html`. */
      "/stats": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      /** Legacy path; server responds with 301 → `/stats`. */
      "/payouts": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      /** Legacy path; server responds with 301 → `/stats`. */
      "/pending-payouts": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      "/analytics": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      "/advertise": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      "/docs": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      "/llms.txt": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      "/admin": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      /** Live Pixel board PNG from game server (`GET /pixels.png`). */
      "/pixels.png": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      /** Standalone nim-chart-service (Docker :3080 or `node nim-chart-service/server.mjs`). */
      "/nim-chart-api": {
        target: "http://127.0.0.1:3080",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/nim-chart-api/, "") || "/",
      },
    },
  },
  preview: {
    host: true,
    port: 4173,
    proxy: {
      "/pixels.png": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        configure: attachDevProxyHandlers,
      },
    },
  },
});
