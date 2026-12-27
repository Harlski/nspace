#!/usr/bin/env node
/**
 * Dependency check for a submitted addon: what a commit adds or changes in package.json files and
 * the lockfile, and what is known about each package. See docs/addons/guidelines.md.
 *
 *   node scripts/check-addon-deps.mjs --base origin/main --head <commit> [--offline]
 *
 * Run it from a trusted checkout, not from the submitted branch. It reads commits with `git show`
 * and never installs or runs anything. Exit code 1 when something is a FAIL. A check that could
 * not run is a LOOK, never a pass.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { gunzipSync } from "node:zlib";

const REGISTRY = "https://registry.npmjs.org/";
const FIELDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "overrides"];
const INSTALL_SCRIPTS = ["preinstall", "install", "postinstall", "prepare"];
const LICENCES = new Set(["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "0BSD", "CC0-1.0", "Unlicense", "BlueOak-1.0.0"]);
const NATIVE_FILE = /\.(node|wasm|so|dll|dylib|exe)$|(^|\/)binding\.gyp$/;
const YOUNG_DAYS = 90;
const MAX_TARBALL_BYTES = 200 * 2 ** 20;

const finding = (level, text) => ({ level, text });
/** Text from a package or a branch goes into a report that people and agents read. */
const clean = (value) => String(value).replace(/[^\x20-\x7e]/g, "?").replace(/[|`<>]/g, "?").slice(0, 160);

/** `node_modules/a/node_modules/@b/c` -> `@b/c` */
export const nameFromPath = (path) => path.slice(path.lastIndexOf("node_modules/") + "node_modules/".length);

/** Compare two manifests of the same path. */
export function manifestFindings(path, before = {}, after = {}) {
  const out = [];
  for (const field of FIELDS) {
    for (const name of new Set([...Object.keys(before[field] ?? {}), ...Object.keys(after[field] ?? {})])) {
      const [was, is] = [before[field]?.[name], after[field]?.[name]];
      if (isDeepStrictEqual(was, is)) continue;
      const change = `${path}: ${field} ${name} ${was === undefined ? "added" : is === undefined ? "removed" : `was ${was}, now`} ${is === undefined ? "" : typeof is === "string" ? is : JSON.stringify(is)}`;
      const outside = typeof is === "string" && !/^[\^~>=<\d.*x|\s-]+[\w.-]*$/.test(is);
      out.push(finding(outside ? "FAIL" : is === undefined ? "ok" : "LOOK", change + (outside ? " (not a plain registry version)" : "")));
    }
  }
  if (!isDeepStrictEqual(before.workspaces, after.workspaces)) out.push(finding("FAIL", path + ": workspaces changed"));
  for (const name of new Set([...Object.keys(before.scripts ?? {}), ...Object.keys(after.scripts ?? {})])) {
    if (before.scripts?.[name] === after.scripts?.[name]) continue;
    const runsOnInstall = INSTALL_SCRIPTS.includes(name);
    out.push(finding(runsOnInstall ? "FAIL" : "LOOK", `${path}: script "${name}" changed${runsOnInstall ? " (runs on install)" : ""}`));
  }
  return out;
}

/** New or changed entries of a lockfile (version 2 or 3), without the repository's own workspaces. */
export function changedPackages(before, after) {
  const old = before?.packages ?? {};
  return Object.entries(after?.packages ?? {})
    .filter(([path, entry]) => path.includes("node_modules/") && !entry.link && !isDeepStrictEqual(old[path], entry))
    .map(([path, entry]) => ({ path, name: nameFromPath(path), entry, previous: old[path] ?? null }));
}

/** What the lockfile alone says about one entry. */
export function lockFindings({ name, entry, previous }) {
  const out = [];
  if (!entry.resolved?.startsWith(REGISTRY)) out.push(finding("FAIL", `not from the npm registry: ${entry.resolved ?? "no source"}`));
  // Aliases and swapped sources: the file must belong to the package it is installed as.
  else if (!entry.resolved.startsWith(`${REGISTRY}${name}/-/`)) out.push(finding("FAIL", `installs a different package: ${entry.resolved}`));
  if (!/^sha512-[A-Za-z0-9+/]{86}==$/.test(entry.integrity ?? "")) out.push(finding("FAIL", "no sha512 hash in the lockfile"));
  if (previous?.version === entry.version && previous?.integrity !== entry.integrity) out.push(finding("FAIL", "same version, but another hash than on the base"));
  if (entry.hasInstallScript) out.push(finding("LOOK", "runs a script on install"));
  if (entry.os || entry.cpu) out.push(finding("LOOK", "built for one platform (native code)"));
  if (!LICENCES.has(entry.license)) out.push(finding("LOOK", `licence: ${entry.license ?? "not stated"}`));
  return out;
}

/** One changed, missing, extra or swapped letter. */
export function looksLike(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) ||
    (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}

/** File names in a tar archive, from its headers. */
export function tarNames(tar) {
  const names = [];
  let at = 0;
  let longName = null;
  while (at + 512 <= tar.length && tar[at] !== 0) {
    const text = (from, length) => tar.toString("utf8", at + from, at + from + length).split("\0")[0];
    const size = parseInt(text(124, 12).trim(), 8) || 0;
    const type = String.fromCharCode(tar[at + 156]);
    const body = tar.toString("utf8", at + 512, at + 512 + Math.min(size, 8192));
    if (type === "x") longName = /\d+ path=([^\n]+)/.exec(body)?.[1] ?? null;
    else if (type === "L") longName = body.split("\0")[0];
    else {
      const prefix = text(345, 155);
      names.push(longName ?? (prefix ? `${prefix}/${text(0, 100)}` : text(0, 100)));
      longName = null;
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return names;
}

async function request(url, options) {
  const res = await fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`the registry answered ${res.status}`);
  return res;
}

/** What the registry and the package file say about one entry. */
async function registryFindings({ name, entry }) {
  const out = [];
  const info = await (await request(REGISTRY + name.replace("/", "%2f"))).json();
  const version = info.versions?.[entry.version];
  if (!version) return [finding("FAIL", `version ${entry.version} is not in the registry`)];
  if (version.dist.integrity !== entry.integrity) out.push(finding("FAIL", "the lockfile hash is not the registry's"));
  if (version.deprecated) out.push(finding("LOOK", `deprecated: ${version.deprecated}`));
  const scripts = INSTALL_SCRIPTS.slice(0, 3).filter((s) => version.scripts?.[s]);
  for (const s of scripts) out.push(finding("LOOK", `${s}: ${version.scripts[s]}`));
  if (scripts.length && !entry.hasInstallScript) out.push(finding("FAIL", "has an install script that the lockfile hides"));
  const days = (date) => Math.floor((Date.now() - Date.parse(date)) / 86_400_000);
  const [age, versionAge] = [days(info.time.created), days(info.time[entry.version])];
  const maintainers = info.maintainers?.length ?? 0;
  const young = age < YOUNG_DAYS || versionAge < 14;
  out.push(finding(young ? "LOOK" : "ok", `package ${age} days old, this version ${versionAge} days`));
  out.push(finding(maintainers < 2 ? "LOOK" : "ok", `${maintainers} maintainer(s)`));
  out.push(finding("ok", version.dist.attestations ? "has provenance" : "no provenance statement"));

  const file = Buffer.from(await (await request(entry.resolved)).arrayBuffer());
  if ("sha512-" + createHash("sha512").update(file).digest("base64") !== entry.integrity) {
    out.push(finding("FAIL", "the downloaded file does not match the lockfile hash"));
  }
  const native = tarNames(gunzipSync(file, { maxOutputLength: MAX_TARBALL_BYTES })).filter((f) => NATIVE_FILE.test(f));
  if (native.length) out.push(finding("LOOK", `native code: ${native.slice(0, 3).join(", ")}${native.length > 3 ? ` and ${native.length - 3} more` : ""}`));
  return out;
}

/** The advisory source that `npm audit` uses. */
async function advisories(packages) {
  const wanted = {};
  for (const { name, entry } of packages) (wanted[name] ??= []).push(entry.version);
  const res = await request(`${REGISTRY}-/npm/v1/security/advisories/bulk`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(wanted),
  });
  return res.json();
}

export async function check({ read, list, base, head, offline = false }) {
  const json = (commit, path) => JSON.parse(read(commit, path) ?? "null") ?? undefined;
  const [before, after] = [list(base), list(head)];
  const general = [];
  for (const path of [...new Set([...before, ...after])].filter((p) => /(^|\/)package\.json$/.test(p))) {
    general.push(...manifestFindings(path, json(base, path), json(head, path)));
  }
  for (const path of [...new Set([...before, ...after])].filter((p) => /(^|\/)(\.npmrc|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$|^patches\//.test(p))) {
    if (read(base, path) !== read(head, path)) general.push(finding("FAIL", `${path} changed: it alters what gets installed`));
  }
  for (const path of after.filter((p) => /(^|\/)node_modules\//.test(p))) general.push(finding("FAIL", `${path}: package files in the repository`));

  const isLock = (p) => /(^|\/)package-lock\.json$/.test(p);
  const locks = after.filter(isLock).map((path) => ({ dir: path.slice(0, -"package-lock.json".length), path, was: json(base, path), is: json(head, path) }));
  const locked = new Set(locks.flatMap(({ dir, is }) => Object.keys(is?.packages ?? {}).filter((p) => !p.includes("node_modules/")).map((p) => dir + (p ? p + "/" : "") + "package.json")));
  for (const path of after.filter((p) => /(^|\/)package\.json$/.test(p) && !locked.has(p) && read(base, p) !== read(head, p))) {
    if (FIELDS.slice(0, 3).some((f) => Object.keys(json(head, path)?.[f] ?? {}).length)) general.push(finding("FAIL", path + ": dependencies without a lockfile"));
  }
  const known = [...new Set(before.filter(isLock).flatMap((p) => Object.keys(json(base, p)?.packages ?? {})).filter((p) => p.includes("node_modules/")).map(nameFromPath))];

  const packages = [];
  for (const { path, was, is } of locks) {
    for (const [workspace, entry] of Object.entries(is?.packages ?? {}).filter(([p]) => !p.includes("node_modules/"))) {
      const manifest = json(head, path.replace(/package-lock\.json$/, "") + (workspace ? `${workspace}/` : "") + "package.json");
      if (manifest && FIELDS.slice(0, 3).some((f) => !isDeepStrictEqual(entry[f] ?? {}, manifest[f] ?? {}))) {
        general.push(finding("FAIL", `${path} does not match ${workspace || "."}/package.json`));
      }
    }
    for (const p of changedPackages(was, is)) {
      const twin = known.includes(p.name) ? undefined : known.find((k) => looksLike(p.name, k));
      packages.push({ ...p, findings: [...lockFindings(p), ...(twin ? [finding("LOOK", `name is one letter away from ${twin}`)] : [])] });
    }
  }

  if (packages.length && offline) general.push(finding("LOOK", "offline: registry, package files and advisories were not checked"));
  if (packages.length && !offline) {
    for (const p of packages.filter((p) => p.entry.resolved?.startsWith(REGISTRY))) {
      try {
        p.findings.push(...await registryFindings(p));
      } catch (e) {
        p.findings.push(finding("LOOK", `registry check did not run: ${e.message}`));
      }
    }
    try {
      const known = await advisories(packages);
      for (const p of packages) {
        const list = known[p.name] ?? [];
        for (const a of list) p.findings.push(finding("FAIL", `advisory (${a.severity}, versions ${a.vulnerable_versions}): ${a.title} ${a.url}`));
        if (!list.length) p.findings.push(finding("ok", "no known advisory"));
      }
    } catch (e) {
      general.push(finding("LOOK", `advisory check did not run: ${e.message}`));
    }
  }
  return { general, packages };
}

function report({ general, packages }, base, head) {
  const lines = [`# Dependency check`, ``, `${clean(base)} .. ${clean(head)}`, ``];
  const add = (findings) => {
    for (const level of ["FAIL", "LOOK", "ok"]) for (const f of findings) if (f.level === level) lines.push(`- ${level}: ${clean(f.text)}`);
  };
  add(general);
  if (!packages.length) lines.push("- ok: no new or changed packages in the lockfile");
  for (const p of packages) {
    lines.push(``, `## ${clean(p.name)} ${clean(p.entry.version)} (${p.previous ? `was ${clean(p.previous.version)}` : "new"}${p.entry.dev ? ", dev only" : ""})`, ``);
    add(p.findings);
  }
  const all = [...general, ...packages.flatMap((p) => p.findings)];
  const count = (level) => all.filter((f) => f.level === level).length;
  lines.push(``, `Result: ${count("FAIL")} FAIL, ${count("LOOK")} LOOK for a person. No known advisory does not mean a package is safe.`);
  return { text: lines.join("\n"), failed: count("FAIL") > 0 };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { values } = parseArgs({
    options: { base: { type: "string", default: "origin/main" }, head: { type: "string", default: "HEAD" }, offline: { type: "boolean" } },
  });
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 2 ** 28, stdio: ["ignore", "pipe", "ignore"] });
  const commit = (ref) => git("rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`).trim();
  const head = commit(values.head);
  const base = git("merge-base", commit(values.base), head).trim();
  const files = new Map([base, head].map((c) => [c, git("ls-tree", "-r", "--name-only", "-z", c).split("\0").filter(Boolean)]));
  const result = await check({
    base,
    head,
    offline: values.offline,
    list: (c) => files.get(c),
    read: (c, path) => (files.get(c).includes(path) ? git("show", `${c}:${path}`) : null),
  });
  const { text, failed } = report(result, base, head);
  console.log(text);
  process.exitCode = failed ? 1 : 0;
}
