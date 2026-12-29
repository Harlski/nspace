import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    /** This checkout's catalogs, as in `vite.config.ts` (worktrees share one `node_modules`). */
    alias: {
      "@nspace/i18n/all": fileURLToPath(new URL("../packages/i18n/dist/all.js", import.meta.url)),
      "@nspace/i18n": fileURLToPath(new URL("../packages/i18n/dist/index.js", import.meta.url)),
    },
  },
  test: {
    environment: "happy-dom",
    include: ["src/**/*.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
  },
});
