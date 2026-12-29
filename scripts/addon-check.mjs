/** Checks of one addon folder that need no judgment. Reads files, and never runs any of them. */
import fs from "node:fs";
import path from "node:path";
import { register } from "tsx/esm/api";
import { FILE_TYPES, filesIn } from "../addons/sdk/files.mjs";

register();
const { manifestProblems } = await import("../server/src/communityGames/manifest.ts");

const TEXT = new Set([".html", ".js", ".css", ".json", ".svg", ".md", ".mjs", ".ts"]);
/** Longest line in a file that a person wrote. */
const MAX_LINE = 400;

/** What a frame may not try. The frame's policy blocks most of it, too; trying already fails (SEC-04). */
const FORBIDDEN = [
  [/\b(fetch|XMLHttpRequest|WebSocket|WebTransport|EventSource|sendBeacon|RTCPeerConnection|importScripts)\b/, "uses the network (SEC-04)"],
  [/\b(eval|Function)\s*\(|\bnew\s+Function\b|\bimport\s*\(/, "loads or builds code while running (SEC-09)"],
  [/\b(innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment|DOMParser)\b|document\.write/, "writes HTML: use textContent (SEC-09)"],
  [/\b(localStorage|sessionStorage|indexedDB|cookie|serviceWorker|SharedWorker|Worker|BroadcastChannel)\b/, "uses storage or workers (SEC-03)"],
  [/\b(parent|top|opener|frameElement)\s*(\.|\[)|window\.open|\blocation\s*(=|\.)|\bpostMessage\b/, "reaches out of the frame: use space.js (SEC-03, SEC-05)"],
  [/<\s*(iframe|object|embed|form|base|a)\b|http-equiv/i, "has a tag that has no use in a frame (SEC-03)"],
  [/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}/i, "names another address (SEC-04)"],
  [/\bon[a-z]+\s*=\s*["']/i, "has script in an HTML attribute, which the frame does not run"],
  // eslint-disable-next-line no-misleading-character-class
  [/[​‌‎‏‪-‮⁠-⁤⁦-⁩﻿]/, "has invisible characters (SEC-09)"],
];

/** Largest `banner.webp`. */
const BANNER_KB = 200;

/** Width and height of a WebP file, from its first bytes. */
function webpSize(b) {
  const kind = b.toString("latin1", 12, 16);
  if (b.toString("latin1", 8, 12) !== "WEBP") return null;
  if (kind === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === "VP8L") return [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1];
  return null;
}

/** `//` comments would look like addresses, and words in a comment do nothing. */
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1").replace(/<!--[\s\S]*?-->/g, "");

export async function checkFolder(dir, name) {
  const out = [];
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(dir, "addon.json"), "utf8"));
    out.push(...manifestProblems(manifest, name));
  } catch (e) {
    return [`addon.json: ${e.message}`];
  }
  const links = fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isSymbolicLink());
  for (const l of links) out.push(`${l.name} is a link`);
  let bytes = 0;
  for (const file of filesIn(dir)) {
    const full = path.join(dir, file);
    const ext = path.extname(file);
    if (file.startsWith("frontend/")) {
      bytes += fs.statSync(full).size;
      if (!FILE_TYPES[ext]) out.push(`${file}: files of this type are not served`);
    }
    if (!TEXT.has(ext)) continue;
    const text = fs.readFileSync(full, "utf8");
    if (text.split("\n").some((l) => l.length > MAX_LINE)) out.push(`${file}: a line is longer than ${MAX_LINE} characters, which looks generated (SEC-09)`);
    if (!file.startsWith("frontend/")) continue;
    const code = withoutComments(text);
    for (const [pattern, what] of FORBIDDEN) {
      // Invisible characters count in comments as well.
      const found = pattern.exec(what.startsWith("has invisible") ? text : code);
      if (found) out.push(`${file}: ${what}: ${JSON.stringify(found[0].slice(0, 40))}`);
    }
  }
  if (typeof manifest.frontend === "string" && !fs.existsSync(path.join(dir, manifest.frontend))) out.push(`${manifest.frontend} does not exist`);
  const banner = path.join(dir, "banner.webp");
  if (manifest.banner && !fs.existsSync(banner)) out.push("banner.webp does not exist");
  else if (manifest.banner) {
    const file = fs.readFileSync(banner);
    if (webpSize(file)?.join() !== "1536,1152") out.push("banner.webp must be 1536 by 1152 pixels: 16 pictures, four in a row");
    if (file.length > BANNER_KB * 1024) out.push(`banner.webp is larger than ${BANNER_KB} KB`);
  }
  const limit = manifest.budgets?.bundleKB;
  if (bytes > limit * 1024) out.push(`frontend/ is ${Math.ceil(bytes / 1024)} KB, and budgets.bundleKB says ${limit}`);
  if (/^frontend\/index\.html$/.test(manifest.frontend ?? "") && !out.length) {
    const html = fs.readFileSync(path.join(dir, manifest.frontend), "utf8");
    if (/<script(?![^>]*\bsrc=)/i.test(html) || /<style/i.test(html) || /\sstyle=/i.test(html)) out.push(`${manifest.frontend}: the frame blocks scripts and styles written inside the page. Put them in files`);
  }
  return out;
}
