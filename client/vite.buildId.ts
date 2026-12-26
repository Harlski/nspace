import { createHash } from "node:crypto";
import type { Plugin, Rollup } from "vite";

const PAGE = "index.html";

/**
 * Names every file the game page can load. The names carry content hashes, so they stand for the
 * content too.
 */
function filesOfPage(bundle: Rollup.OutputBundle, html: string): string[] {
  const seen = new Set<string>();
  const visit = (name: string): void => {
    const file = bundle[name];
    if (!file || seen.has(name)) return;
    seen.add(name);
    if (file.type !== "chunk") return;
    for (const n of [
      ...file.imports,
      ...file.dynamicImports,
      ...(file.viteMetadata?.importedCss ?? []),
      ...(file.viteMetadata?.importedAssets ?? []),
    ]) {
      visit(n);
    }
  };
  for (const name of Object.keys(bundle)) if (html.includes(name)) visit(name);
  return [...seen].sort();
}

/**
 * Gives the game page a build id, in `index.html` (what is running) and in `version.json` (what is
 * online). `client/src/clientRefresh` compares them.
 *
 * The id is made from the content, not from the commit or the time: the same code gives the same
 * id on every host, Docker builds have no git, and a release that leaves the game page as it was
 * (docs, server, admin pages) makes nobody reload.
 */
export function buildIdPlugin(): Plugin {
  return {
    name: "nspace-build-id",
    apply: "build",
    enforce: "post",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const page = bundle[PAGE];
        if (page?.type !== "asset") return this.error(`${PAGE} is missing from the build`);
        const html = String(page.source);
        const id = createHash("sha256")
          .update(JSON.stringify([html, filesOfPage(bundle, html)]))
          .digest("hex")
          .slice(0, 12);
        page.source = html.replace("<head>", `<head>\n    <meta name="nspace-build" content="${id}" />`);
        if (page.source === html) return this.error(`${PAGE} has no <head>`);
        this.emitFile({ type: "asset", fileName: "version.json", source: `{"build":"${id}"}\n` });
      },
    },
  };
}
