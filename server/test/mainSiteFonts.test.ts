import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { mainSiteNimiqFontLinkTags } from "../src/mainSiteTypography.js";

const repo = path.join(import.meta.dirname, "../..");
const read = (file: string): string => fs.readFileSync(path.join(repo, file), "utf8");
const pages = fs.readdirSync(path.join(repo, "client")).filter((f) => f.endsWith(".html"));

test("every font a page asks for is in client/public, and every font there is asked for", () => {
  const css = read("client/public/fonts/main-site.css") + read("client/src/gameFonts.css");
  const asked = (mainSiteNimiqFontLinkTags() + pages.map((p) => read(`client/${p}`)).join() + css).match(/\/fonts\/[\w.-]+\.(woff2|css)/g)!;
  for (const url of new Set(asked)) assert.ok(fs.existsSync(path.join(repo, "client/public", url)), url);
  const files = fs.readdirSync(path.join(repo, "client/public/fonts"));
  for (const f of files.filter((f) => f.endsWith(".woff2"))) assert.ok(css.includes(`/fonts/${f}`), f);
  for (const family of ["Muli", "Mulish", "Fira-Mono"]) assert.ok(files.includes(`OFL-${family}.txt`), family);
});

test("no page loads fonts from another host", () => {
  for (const text of [mainSiteNimiqFontLinkTags(), read("client/src/style.css"), read("client/src/mainSiteClient.css"), ...pages.map((p) => read(`client/${p}`))]) {
    assert.doesNotMatch(text, /fonts\.(googleapis|gstatic)\.com/);
  }
});

test("both Vercel projects keep the font files for a year", () => {
  for (const file of ["vercel.json", "client/vercel.json"]) {
    const { headers } = JSON.parse(read(file)) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
    assert.equal(headers.find((h) => h.source === "/fonts/(.*).woff2")?.headers[0]?.value, "public, max-age=31536000, immutable", file);
  }
});
