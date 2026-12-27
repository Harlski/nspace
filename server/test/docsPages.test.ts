import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { renderDoc } from "../src/docsMarkdown.js";
import { DOC_PAGES, docsPageHtml, siteLinks } from "../src/docsPages.js";

const ROOT = path.join(import.meta.dirname, "../..");
const read = (file: string): string => fs.readFileSync(path.join(ROOT, "docs/addons", `${file}.md`), "utf8");
const pages = new Map(DOC_PAGES.map((p) => [p.file === "overview" ? "/docs" : `/docs/${p.file}`, docsPageHtml(p.file, read(p.file))]));

test("every link in the docs leads somewhere", () => {
  for (const [url, html] of pages) {
    const body = html.slice(html.indexOf('<nav class="doc-nav"'));
    for (const [, href] of body.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const [to, hash] = href!.split("#") as [string, string?];
      if (to.startsWith("/assets/")) assert.ok(fs.existsSync(path.join(ROOT, "client/public", to)), `${url}: ${href}`);
      else if (/^https:\/\/github\.com\/[^/]+\/nspace\/(blob|tree)\/main\//.test(to)) assert.ok(fs.existsSync(path.join(ROOT, to.split("/main/")[1]!)), `${url}: ${href}`);
      else if (!to.startsWith("https://")) {
        const target = to === "" ? html : pages.get(to);
        assert.ok(target, `${url}: ${href}`);
        if (hash) assert.ok(target.includes(`id="${hash}"`), `${url}: ${href}`);
      }
    }
  }
});

test("scripts on the page parse, and no Markdown is left over", () => {
  for (const [url, html] of pages) {
    for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new vm.Script(code!), url);
    const text = html.slice(html.indexOf('<main class="doc">'), html.indexOf("</main>")).replace(/<code>[\s\S]*?<\/code>/g, "").replace(/<[^>]+>/g, "");
    assert.doesNotMatch(text, /\*\*|\]\(|```|^\|/m, url);
  }
});

test("renders tables, steps and badges, and escapes HTML", () => {
  const { html, headings } = renderDoc("# T\n\n## A `b` & c\n\n| X | Y |\n|-|-|\n| `a | b` | Not yet |\n\n```flow\nOne | first\n```\n\n<b>Bo</b> <!-- gone -->");
  assert.deepEqual(headings, [{ id: "a-b--c", text: "A b & c" }]);
  assert.match(html, /<td><code>a \| b<\/code><\/td><td><span class="doc-badge doc-badge--later">Not yet<\/span><\/td>/);
  assert.match(html, /<ol class="doc-flow"><li><strong>One<\/strong><span>first<\/span><\/li><\/ol>/);
  assert.match(html, /&lt;b&gt;Bo&lt;\/b&gt;/);
  assert.doesNotMatch(html, /gone/);
});

test("Markdown for agents has only full addresses", () => {
  for (const { file } of DOC_PAGES) {
    const raw = siteLinks(read(file), (f, hash) => `https://nimiq.space/docs/${f}.md${hash}`, "https://nimiq.space");
    for (const [, to] of raw.replace(/```[\s\S]*?```/g, "").matchAll(/\]\(([^)\s]+)\)/g)) assert.match(to!, /^(https:|#)/, `${file}: ${to}`);
  }
});
