import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test, { type TestContext } from "node:test";
import { gzipSync } from "node:zlib";
import { check, looksLike } from "../../scripts/check-addon-deps.mjs";

type Entry = Record<string, unknown>;
const HASH = "sha512-" + "A".repeat(86) + "==";
const entry = (name: string, version = "1.0.0", extra: Entry = {}): Entry => ({
  version,
  resolved: `https://registry.npmjs.org/${name}/-/${name.split("/").pop()}-${version}.tgz`,
  integrity: HASH,
  license: "MIT",
  ...extra,
});

/** Two commits: `base` has `ws`; `head` adds what is given. */
function commits(added: Record<string, Entry>, manifest: Entry = {}, files: Record<string, string> = {}) {
  const deps = Object.fromEntries(Object.entries(added).filter(([p]) => p.split("node_modules/").length === 2).map(([p, e]) => [p.replace("node_modules/", ""), `^${e.version}`]));
  const at = (dependencies: Entry, packages: Record<string, Entry>, more: Entry): Record<string, string> => ({
    "package.json": JSON.stringify({ dependencies, ...more }),
    "package-lock.json": JSON.stringify({ packages: { "": { dependencies }, "node_modules/ws": entry("ws"), ...packages } }),
  });
  const trees: Record<string, Record<string, string>> = {
    base: at({ ws: "^1.0.0" }, {}, {}),
    head: { ...at({ ws: "^1.0.0", ...deps }, added, manifest), ...files },
  };
  return {
    base: "base",
    head: "head",
    list: (c: string) => Object.keys(trees[c]!),
    read: (c: string, path: string) => trees[c]![path] ?? null,
  };
}
const texts = (r: Awaited<ReturnType<typeof check>>, level: string): string =>
  [...r.general, ...r.packages.flatMap((p: { findings: { level: string; text: string }[] }) => p.findings)]
    .filter((f) => f.level === level).map((f) => f.text).join("\n");

test("no dependency change gives no findings", async () => {
  const r = await check({ ...commits({}), offline: true });
  assert.deepEqual([r.general, r.packages], [[], []]);
});

test("the lockfile alone shows swapped sources, missing hashes and install scripts", async () => {
  const r = await check({
    ...commits({
      "node_modules/good": entry("good"),
      "node_modules/elsewhere": entry("elsewhere", "1.0.0", { resolved: "https://example.org/x.tgz" }),
      "node_modules/swapped": entry("other"),
      "node_modules/nohash": entry("nohash", "1.0.0", { integrity: undefined }),
      "node_modules/script": entry("script", "1.0.0", { hasInstallScript: true, license: "GPL-3.0" }),
      "node_modules/wss": entry("wss"),
      "node_modules/ws": { ...entry("ws"), integrity: HASH.replace("A", "B") },
    }),
    offline: true,
  });
  const fail = texts(r, "FAIL");
  for (const expected of [/not from the npm registry: https:\/\/example/, /installs a different package/, /no sha512/, /another hash than on the base/]) assert.match(fail, expected);
  const look = texts(r, "LOOK");
  for (const expected of [/runs a script on install/, /GPL-3.0/, /one letter away from ws/, /offline/]) assert.match(look, expected);
  assert.deepEqual(r.packages.find((p: { name: string }) => p.name === "good")!.findings, []);
});

test("changes that alter an install are failures", async () => {
  const r = await check({
    ...commits({}, { dependencies: { ws: "^1.0.0", evil: "github:a/b" }, scripts: { postinstall: "node x.js", test: "x" }, workspaces: ["addons/x"] }, {
      ".npmrc": "registry=https://example.org",
      "patches/ws.patch": "x",
      "server/node_modules/a/index.js": "",
      "addons/x/package.json": JSON.stringify({ dependencies: { a: "^1.0.0" }, scripts: { preinstall: "node y.js" } }),
    }),
    offline: true,
  });
  const fail = texts(r, "FAIL");
  for (const expected of [/evil added github:a\/b \(not a plain/, /"postinstall" changed \(runs on install\)/, /\.npmrc changed/, /patches\/ws\.patch changed/, /does not match \.\/package\.json/, /package files in the repository/, /addons\/x\/package\.json: dependencies without a lockfile/, /"preinstall" changed/, /workspaces changed/]) {
    assert.match(fail, expected);
  }
});

/** A registry with one package whose file holds `name`. */
function stubRegistry(t: TestContext, name: string, o: { file: string; scripts?: Entry; advisory?: boolean; down?: boolean }): string {
  const header = Buffer.alloc(512);
  header.write(o.file);
  header.write("00000000000", 124);
  header.write("0", 156);
  const tarball = gzipSync(Buffer.concat([header, Buffer.alloc(1024)]));
  const integrity = "sha512-" + createHash("sha512").update(tarball).digest("base64");
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (o.down) return new Response("", { status: 503 });
    if (url.endsWith(".tgz")) return new Response(tarball);
    if (url.includes("advisories")) return Response.json(o.advisory ? { [name]: [{ severity: "high", vulnerable_versions: "<2", title: "bad", url: "u" }] } : {});
    const old = "2015-01-01T00:00:00Z";
    return Response.json({ versions: { "1.0.0": { dist: { integrity }, scripts: o.scripts } }, time: { created: old, "1.0.0": old }, maintainers: [{}, {}] });
  });
  return integrity;
}

test("registry: a clean package has nothing to look at", async (t) => {
  const integrity = stubRegistry(t, "a", { file: "package/index.js" });
  const r = await check(commits({ "node_modules/a": entry("a", "1.0.0", { integrity }) }));
  assert.equal(texts(r, "FAIL"), "");
  assert.equal(texts(r, "LOOK"), "package.json: dependencies a added ^1.0.0");
});

test("registry: advisories, wrong hashes, hidden scripts and native files are found", async (t) => {
  stubRegistry(t, "a", { file: "package/build/x.node", scripts: { postinstall: "node y.js" }, advisory: true });
  const r = await check(commits({ "node_modules/a": entry("a") }));
  for (const expected of [/hash is not the registry's/, /does not match the lockfile hash/, /the lockfile hides/, /advisory \(high/]) assert.match(texts(r, "FAIL"), expected);
  for (const expected of [/postinstall: node y\.js/, /native code: package\/build\/x\.node/]) assert.match(texts(r, "LOOK"), expected);
});

test("registry down: reported for a person, never as fine", async (t) => {
  stubRegistry(t, "a", { file: "x", down: true });
  const r = await check(commits({ "node_modules/a": entry("a") }));
  assert.match(texts(r, "LOOK"), /registry check did not run/);
  assert.match(texts(r, "LOOK"), /advisory check did not run/);
  assert.doesNotMatch(texts(r, "ok"), /no known advisory/);
});

test("look-alike names", () => {
  for (const [a, b] of [["expres", "express"], ["expresss", "express"], ["exprses", "express"], ["exprezs", "express"]]) assert.equal(looksLike(a, b), true, a);
  for (const [a, b] of [["express", "express"], ["react", "preact-x"], ["cors", "colors"]]) assert.equal(looksLike(a, b), false, a);
});
