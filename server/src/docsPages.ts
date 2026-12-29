/**
 * Public docs at `/docs`: how to make a game for Nimiq Space. The text is in `docs/addons/*.md`, the
 * same files that people read on GitHub. Each page is also served as plain Markdown (`/docs/<page>.md`)
 * for agents, and `/llms.txt` lists them.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Express } from "express";
import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { renderDoc } from "./docsMarkdown.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

const REPO = "https://github.com/Harlski/nspace";
const SITE = "https://nimiq.space";
/** From `server/src` and `server/dist` alike. */
const DOCS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../docs/addons");

/** Name of the file, name in the menu, and one line on what is in it. The first one is `/docs`. */
export const DOC_PAGES = [
  { file: "overview", label: "Overview", about: "How games work on Nimiq Space, what is possible and what is not" },
  { file: "making-a-game", label: "Make a game", about: "From nothing to a playable game: files, settings, state, calls" },
  { file: "worlds", label: "A world of its own", about: "Games that fill the window: how they work, their kinds, their settings" },
  { file: "open-places", label: "Open places", about: "Games that never wait: jump in, play among whoever is there, go when you like" },
  { file: "for-agents", label: "For agents", about: "A prompt to copy, and the whole contract for an AI agent" },
  { file: "proposing-a-change", label: "Propose a change", about: "Ask for a new setting, kind of game or rule" },
  { file: "guidelines", label: "Rules", about: "What every submitted game is checked against" },
] as const;

const hrefOf = (file: string): string => (file === "overview" ? "/docs" : `/docs/${file}`);

/** Links in the files are relative to the repository. Here they go to the page, or to GitHub. */
export function siteLinks(markdown: string, link: (file: string, hash: string) => string, origin = ""): string {
  return markdown.replace(/\]\((?!https?:|#|\/)([^)#\s]+)(#[^)\s]*)?\)/g, (_all, target: string, hash = "") => {
    const inRepo = path.posix.join("docs/addons", target);
    if (inRepo.startsWith("client/public/")) return `](${origin}${inRepo.slice("client/public".length)})`;
    const page = DOC_PAGES.find((p) => inRepo === `docs/addons/${p.file}.md`);
    return page ? `](${link(page.file, hash)})` : `](${REPO}/${inRepo.endsWith("/") ? "tree" : "blob"}/main/${inRepo.replace(/\/$/, "")}${hash})`;
  });
}

function pageCss(): string {
  return `
    :root { color-scheme: dark; }
    .doc-layout { display: grid; grid-template-columns: 12.5rem minmax(0, 1fr); gap: 2.25rem; align-items: start; }
    .doc-nav { position: sticky; top: 1rem; display: flex; flex-direction: column; gap: 0.15rem; font-size: 0.9rem; }
    .doc-nav a { padding: 0.4rem 0.7rem; border-radius: 8px; color: var(--ms-muted-bright); text-decoration: none; }
    .doc-nav a:hover { color: var(--ms-text); background: var(--ms-accent-tint); }
    .doc-nav a[aria-current] { color: #fff; background: var(--ms-accent); font-weight: 700; }
    .doc-nav .doc-nav__part { padding: 0.2rem 0.7rem 0.2rem 1.35rem; font-size: 0.8rem; }
    .doc { max-width: 46rem; font-size: 0.98rem; line-height: 1.6; color: #c3cfdf; }
    .doc h1, .doc h2, .doc h3 { color: var(--ms-text); line-height: 1.25; scroll-margin-top: 1rem; }
    .doc h1 { margin: 0 0 0.9rem; font-size: clamp(1.6rem, 4vw, 2.1rem); }
    .doc h1 + p { font-size: 1.08rem; }
    .doc h2 { margin: 2.4rem 0 0.8rem; font-size: 1.35rem; }
    .doc h3 { margin: 1.7rem 0 0.6rem; font-size: 1.05rem; }
    .doc p, .doc ul, .doc ol { margin: 0 0 1rem; }
    .doc ul, .doc ol { padding-left: 1.3rem; }
    .doc li { margin-bottom: 0.35rem; }
    .doc strong { color: var(--ms-text); }
    .doc a { color: var(--ms-link); }
    .doc a:hover { color: var(--ms-link-hover); }
    .doc code { font-family: "Fira Mono", ui-monospace, Menlo, monospace; font-variant-ligatures: none; font-size: 0.86em; background: rgba(255, 255, 255, 0.07); border-radius: 4px; padding: 0.1em 0.35em; overflow-wrap: anywhere; }
    .doc-code { position: relative; margin: 0 0 1.1rem; }
    .doc-code pre { margin: 0; padding: 0.95rem 1.05rem; overflow-x: auto; border: 1px solid var(--ms-border-soft); border-radius: 10px; background: #0a1018; line-height: 1.5; }
    .doc-code code { padding: 0; background: none; font-size: 0.8rem; color: #d5e0ee; overflow-wrap: normal; }
    .doc-code button { position: absolute; top: 0.5rem; right: 0.5rem; padding: 0.25rem 0.65rem; border: 1px solid var(--ms-border-soft); border-radius: 7px; background: #1a2433; color: var(--ms-text); font: inherit; font-size: 0.75rem; cursor: pointer; }
    .doc-code button:hover { border-color: var(--ms-accent-hover-border); }
    .doc-code--copy pre { padding-top: 2.6rem; }
    .doc figure { margin: 1.4rem 0; }
    .doc img { display: block; width: 100%; height: auto; border: 1px solid var(--ms-border-soft); border-radius: 12px; }
    .doc blockquote { margin: 0 0 1.1rem; padding: 0.75rem 1rem; border-left: 3px solid var(--ms-accent-hover-border); border-radius: 0 8px 8px 0; background: var(--ms-accent-tint); }
    .doc blockquote p { margin: 0; }
    .doc-table { margin: 0 0 1.2rem; overflow-x: auto; border: 1px solid var(--ms-border-soft); border-radius: 10px; }
    .doc-table table { width: 100%; margin: 0; border-collapse: collapse; font-size: 0.9rem; }
    .doc-table th, .doc-table td { padding: 0.55rem 0.85rem; text-align: left; vertical-align: top; border: 0; border-top: 1px solid var(--ms-border); line-height: 1.45; }
    .doc-table tr > :first-child { min-width: 9rem; }
    .doc-table thead th { border-top: 0; color: var(--ms-muted-bright); font-size: 0.8rem; background: var(--ms-surface); }
    .doc-badge { display: inline-block; min-width: 3.9rem; padding: 0.12rem 0.55rem; border-radius: 999px; text-align: center; white-space: nowrap; font-size: 0.78rem; font-weight: 700; }
    .doc-badge--yes { background: rgba(33, 188, 165, 0.18); color: #5fe0cc; }
    .doc-badge--later { background: rgba(246, 174, 45, 0.16); color: #f8c66a; }
    .doc-badge--no { background: rgba(248, 113, 113, 0.14); color: #fca5a5; }
    .doc .doc-flow { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5rem; margin: 0 0 1.3rem; padding: 0; list-style: none; }
    .doc-flow li { position: relative; margin: 0; padding: 0.8rem 0.85rem; border: 1px solid var(--ms-border-soft); border-radius: 12px; background: var(--ms-surface); font-size: 0.85rem; line-height: 1.45; }
    .doc-flow li strong { display: block; margin-bottom: 0.3rem; font-size: 0.92rem; line-height: 1.3; }
    .doc-flow li + li::before { content: "→"; position: absolute; left: -1.25rem; top: 50%; transform: translateY(-50%); color: var(--ms-muted-bright); }
    @media (max-width: 760px) {
      .doc-layout { grid-template-columns: minmax(0, 1fr); gap: 1.3rem; }
      .doc-nav { position: static; flex-flow: row wrap; gap: 0.35rem; }
      .doc-nav a { border: 1px solid var(--ms-border-soft); }
      .doc-nav .doc-nav__part { display: none; }
      .doc .doc-flow { grid-template-columns: 1fr; }
      .doc-flow li + li::before { content: "↓"; left: 50%; top: -1.35rem; transform: translateX(-50%); }
    }`;
}

const COPY_JS = `
(function () {
  if (!navigator.clipboard) return;
  document.querySelectorAll(".doc-code").forEach(function (box) {
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = "Copy";
    b.addEventListener("click", function () {
      navigator.clipboard.writeText(box.querySelector("code").textContent).then(function () {
        b.textContent = "Copied";
        setTimeout(function () { b.textContent = "Copy"; }, 1500);
      });
    });
    box.classList.add("doc-code--copy");
    box.appendChild(b);
  });
})();`;

export function docsPageHtml(file: string, markdown: string): string {
  const doc = renderDoc(siteLinks(markdown, (f, hash) => hrefOf(f) + hash));
  const about = DOC_PAGES.find((p) => p.file === file)!.about;
  const nav = DOC_PAGES.map((p) => {
    const here = p.file === file;
    const parts = here ? doc.headings.map((h) => `<a class="doc-nav__part" href="#${h.id}">${h.text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</a>`).join("") : "";
    return `<a href="${hrefOf(p.file)}"${here ? ' aria-current="page"' : ""}>${p.label}</a>${parts}`;
  }).join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${doc.title === "Games on Nimiq Space" ? doc.title : `${doc.title} - Nimiq Space`}</title>
  <meta name="description" content="${about}"/>
  <link rel="alternate" type="text/markdown" href="/docs/${file}.md"/>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${pageCss()}
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("docs")}
  <div class="doc-layout">
    <nav class="doc-nav" aria-label="Docs">${nav}</nav>
    <main class="doc">${doc.html}</main>
  </div>
  <script>${COPY_JS}</script>
</body>
</html>`;
}

function llmsTxt(): string {
  const list = DOC_PAGES.map((p) => `- [${p.label}](${SITE}/docs/${p.file}.md): ${p.about}`).join("\n");
  return `# Nimiq Space

> A shared world in the browser for the Nimiq community. Anyone can make small 1v1 games that players start in the world.

To make a game, read "For agents" first.

## Docs

${list}

## Source

- [Repository](${REPO})
`;
}

export function registerDocsRoutes(app: Express, dir = DOCS_DIR): void {
  for (const { file } of DOC_PAGES) {
    let markdown: string;
    try {
      markdown = fs.readFileSync(path.join(dir, `${file}.md`), "utf8");
    } catch {
      console.error(`[docs] ${file}.md is missing, so ${hrefOf(file)} is off`);
      continue;
    }
    const html = docsPageHtml(file, markdown);
    const raw = siteLinks(markdown, (f, hash) => `${SITE}/docs/${f}.md${hash}`, SITE);
    app.get(hrefOf(file), (_req, res) => {
      res.set("Cache-Control", "public, max-age=300").type("html").send(html);
    });
    app.get(`/docs/${file}.md`, (_req, res) => {
      res.set("Cache-Control", "public, max-age=300").type("text/markdown").send(raw);
    });
  }
  app.get("/docs/overview", (_req, res) => res.redirect(301, "/docs"));
  // Without this the game would open, which tells a reader or an agent nothing.
  app.use("/docs", (_req, res) => void res.status(404).type("text/plain").send(`No such page. All pages: ${SITE}/docs\n`));
  app.get("/llms.txt", (_req, res) => {
    res.set("Cache-Control", "public, max-age=300").type("text/plain").send(llmsTxt());
  });
}
