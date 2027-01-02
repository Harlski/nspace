import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import test, { after } from "node:test";
import express from "express";
import { HALL_GAMES } from "../src/hall/catalog.js";
import { POST_GAMES, dareCode, isPostGame, playerPath, postPath, postSeed, readDare, readPlayer, type PostPlaceId } from "../src/hall/postLink.js";
import { POST_FRAME_CSP, postPageHtml, registerPostRoutes } from "../src/hall/postPages.js";

const SITE = "https://nimiq.space";
const root = new URL("../../", import.meta.url);
let closed = new Set<PostPlaceId>();
const app = express();
registerPostRoutes(app, SITE, (g) => !closed.has(g));
app.get("/play.html", (_req, res) => void res.type("html").send("the game"));
const server = app.listen(0);
after(() => void server.close());
const get = (path: string) => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, { redirect: "manual" });
const metaOf = (html: string, name: string): string | undefined => new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)">`).exec(html)?.[1];

test("every game of the hall can be in a post, except Color Call, which needs a room, and the two newest", () => {
  assert.deepEqual(HALL_GAMES.map((g) => g.id).filter((g) => !isPostGame(g)), ["color-call", "skid", "overboard"]);
  for (const g of POST_GAMES) assert.ok(existsSync(new URL(`client/public/post-pictures/${g}.jpg`, root)), `${g} has a picture`);
});

test("the page tells X which picture to show and which page to load", async () => {
  for (const g of POST_GAMES) {
    const res = await get(postPath(g));
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.equal(metaOf(html, "twitter:card"), "player");
    // X takes nothing that is not encrypted, and an "&" in an address is read in different ways.
    assert.equal(metaOf(html, "twitter:player"), `${SITE}/play.html?${g}`);
    assert.equal(metaOf(html, "twitter:image"), `${SITE}/post-pictures/${g}.jpg`);
    for (const k of ["twitter:player:width", "twitter:player:height"]) assert.equal(metaOf(html, k), "600");
    for (const k of ["twitter:title", "twitter:description", "og:title", "og:description"]) assert.ok(metaOf(html, k) && !/hall\.|post\./.test(metaOf(html, k)!), `${g} ${k}`);
  }
});

test("a challenge keeps its layout and its points all the way into the post", async () => {
  const dare = { seed: "k3v9x2a", points: 1240 };
  const path = postPath("crossfire", dare);
  assert.equal(path, "/play/crossfire/k3v9x2a-1240");
  const html = await (await get(path)).text();
  const player = new URL(metaOf(html, "twitter:player")!);
  assert.deepEqual(readPlayer(player.search), { game: "crossfire", dare });
  assert.match(metaOf(html, "twitter:title")!, /1,240/);
  assert.equal(readPlayer("?color-call"), null);
  assert.equal(readPlayer(""), null);
});

test("the Arcade can be in a post as well, and never with points to beat", async () => {
  const res = await get("/play/arcade");
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.equal(metaOf(html, "twitter:player"), `${SITE}/play.html?arcade`);
  assert.equal(metaOf(html, "twitter:title"), "Nimiq Space X Arcade");
  assert.ok(existsSync(new URL("client/public/post-pictures/arcade.jpg", root)));
  for (const s of ["?arcade", "?arcade=&autoplay=1"]) assert.deepEqual(readPlayer(s), { game: "arcade" });
  const dared = await get("/play/arcade/3uilq3u-137");
  assert.deepEqual([dared.status, dared.headers.get("location")], [302, "/play/arcade"]);
  closed = new Set(["arcade"]);
  assert.equal((await get("/play/arcade")).headers.get("location"), "/");
  assert.equal((await get("/play/slide")).status, 200);
  closed = new Set();
});

test("whatever X does to the address, the game is still in it", () => {
  const code = "3uilq3u-137";
  const dare = { seed: "3uilq3u", points: 137 };
  /** As `URL` writes it once somebody has added something. */
  const anew = (search: string): string => {
    const u = new URL(`${SITE}/play.html${search}`);
    u.searchParams.set("autoplay", "1");
    return u.search;
  };
  for (const g of POST_GAMES) {
    const [plain, dared] = [playerPath(g), playerPath(g, dare)].map((p) => new URL(SITE + p).search) as [string, string];
    assert.ok(anew(dared).startsWith(dared), "nothing in it is written in another way");
    for (const s of [plain, `${plain}=`, `${plain}&t=5`, anew(plain), `?autoplay=1&${plain.slice(1)}`]) assert.deepEqual(readPlayer(s), { game: g, dare: null }, s);
    // The second row is how it was until 0.18.4. Posts from then stay as they are.
    for (const s of [dared, `${dared}=`, anew(dared), encodeURIComponent(dared.slice(1)),
      `?${g}/${code}`, `?${g}%2F${code}`, `?${g}%2f${code}=`, `?${g}%252F${code}`, anew(`?${g}/${code}`)]) assert.deepEqual(readPlayer(s), { game: g, dare }, s);
  }
  for (const s of ["?", "?autoplay=1", "?x=slide", "?slides", "?%"]) assert.equal(readPlayer(s), null, s);
});

test("a challenge of Big Bounce is in meters, and can have any number of them", async () => {
  const at = (points: number, infinite?: true) => ({ seed: "k3v9x2a", points, ...(infinite ? { infinite } : {}) });
  for (const [dare, path, title] of [
    [at(245), "/play/big-bounce/k3v9x2a-245", "Big Bounce: 24.5 m to beat"],
    [at(245, true), "/play/big-bounce/k3v9x2a-245-infinite", "Big Bounce: 24.5 m to beat"],
    [at(3.2e17, true), "/play/big-bounce/k3v9x2a-320e15-infinite", "Big Bounce: 3.38 ly to beat"],
  ] as const) {
    assert.equal(postPath("big-bounce", dare), path);
    const html = await (await get(path)).text();
    assert.equal(metaOf(html, "twitter:title"), title);
    assert.deepEqual(readPlayer(new URL(metaOf(html, "twitter:player")!).search), { game: "big-bounce", dare });
  }
  // Only three digits of it are in the link, and never more than they got.
  for (let e = 1; e < 300; e += 7) {
    const points = Math.round(6.7891234 * 10 ** e);
    const back = readDare("big-bounce", dareCode(at(points, true)))!.points;
    assert.ok(back <= points && back > points * 0.98, `${points} ${back}`);
  }
  assert.equal(readDare("big-bounce", "abcd-9999999e303-infinite"), null);
  assert.equal(readDare("big-bounce", "abcd-5e9"), null);
});

test("nothing but a layout and points gets through a link", async () => {
  for (const code of ["", "abc-5", "abcd-0", "abcd-05", "abcd--5", "ABCD-5", "abcd-12345678", "abcd-5-6", "abcd-5e9", "abcd-5-infinite", '"><script>-5', "abcd-5 ", undefined, 5]) assert.equal(readDare("slide", code), null, String(code));
  for (const [path, to] of [["/play/slide/evil", "/play/slide"], ["/play/slide/%22%3E%3Cb%3E-5", "/play/slide"], ["/play/color-call", "/"], ["/play/nope", "/"], ["/play/constructor", "/"]] as const) {
    const res = await get(path);
    assert.deepEqual([res.status, res.headers.get("location")], [302, to], path);
  }
  assert.doesNotMatch(postPageHtml("https://a.b/\"><x>", "slide", null), /"><x>/);
});

test("a game that is not open to everybody has no page", async () => {
  closed = new Set(["vault"]);
  const res = await get("/play/vault/abcd-5");
  assert.deepEqual([res.status, res.headers.get("location"), res.headers.get("cache-control")], [302, "/", "no-store"]);
  assert.equal((await get("/play/slide")).status, 200);
  closed = new Set();
});

test("only X may put the game into a page of its own, wherever that page comes from", async () => {
  assert.equal((await get("/play.html?slide")).headers.get("content-security-policy"), POST_FRAME_CSP);
  assert.equal((await get("/play/slide")).headers.get("content-security-policy"), null);
  for (const file of ["vercel.json", "client/vercel.json"]) {
    const { headers } = JSON.parse(readFileSync(new URL(file, root), "utf8")) as { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }> };
    assert.deepEqual(headers.find((h) => h.source === "/play.html")?.headers, [{ key: "Content-Security-Policy", value: POST_FRAME_CSP }], file);
  }
});

test("no layout of a post is one of a Daily Challenge or of a lobby", () => {
  for (const g of POST_GAMES) assert.ok(postSeed(g, "abcd").startsWith("post:") && !postSeed(g, "abcd").startsWith(`${g}:`));
});
