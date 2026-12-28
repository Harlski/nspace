import assert from "node:assert/strict";
import fs from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import express from "express";

process.env.FORUM_SQLITE_PATH = ":memory:";

import {
  getReleaseTopic,
  listReleaseTopics,
  readReleases,
  setCardReaction,
  syncReleaseTopics,
  type Release,
} from "../src/forum/forumReleases.js";
import { registerForumRoutes } from "../src/forum/forumRoutes.js";
import {
  _resetForumStoreForTests,
  createForumReply,
  createForumThread,
  FORUM_SPACE_WALLET,
  getForumThread,
  initForumStore,
  listForumPosts,
  getForumThreadForViewer,
  listForumThreads,
  newForumThreads,
  setForumLike,
  suggestForumThreads,
} from "../src/forum/forumStore.js";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 28, 18);
const card = (id: string, line = "", players = true) => ({ id, title: id.toUpperCase(), line, players });
const RELEASES: Release[] = [
  { version: "0.9.0", date: "2026-12-20", cards: [card("only", "The one thing")] },
  { version: "0.15.0", date: "2026-12-27", cards: [card("overview"), card("dice", "Roll them"), card("admin", "For staff", false)] },
  { version: "0.16.0", date: "2026-12-28", cards: [card("overview"), card("friends", "See who is around")] },
  { version: "0.16.1", date: "2026-12-28", cards: [card("staff", "Nothing for players", false)] },
];
const ann = { wallet: "NQANN", admin: false, resolveName: () => null };
const bob = { ...ann, wallet: "NQBOB" };
const topicId = (version: string): number => listReleaseTopics().find((t) => t.version === version)!.threadId;
const say = (threadId: number, who = ann, at = T0 + 1000): void => {
  const r = createForumReply({ threadId, body: "The dice are great" }, who, at);
  assert.ok(r.ok, JSON.stringify(r));
};
const titles = (q: Parameters<typeof listForumThreads>[0] = {}): string[] => listForumThreads(q, bob).threads.map((t) => t.title);

describe("release topics", () => {
  beforeEach(() => {
    _resetForumStoreForTests();
    initForumStore();
    syncReleaseTopics(RELEASES, T0);
  });

  it("opens one topic per release that players can notice, dated to the release, and only once", () => {
    assert.deepEqual(listReleaseTopics().map((t) => t.version).sort(), ["0.15.0", "0.16.0", "0.9.0"]);
    const t = getForumThread(topicId("0.15.0"))!;
    assert.equal(t.title, "What's new in 0.15.0");
    assert.equal(t.created_at, Date.UTC(2026, 11, 27, 12));
    say(t.id);
    syncReleaseTopics(RELEASES, T0 + DAY);
    assert.equal(listReleaseTopics().length, 3);
    assert.equal(topicId("0.15.0"), t.id);
    assert.equal(getForumThread(t.id)!.replies, 1);
  });

  it("lists what is in it, without the overview and admin work, and follows corrections", () => {
    const text = (): string => {
      const t = getForumThreadForViewer(topicId("0.15.0"), ann)!;
      return listForumPosts(t, ann, 1).posts[0]!.body;
    };
    assert.equal(text(), "DICE: Roll them.");
    syncReleaseTopics([{ ...RELEASES[1]!, cards: [card("overview"), card("dice", "Walk into them")] }], T0);
    assert.equal(text(), "DICE: Walk into them.");
  });

  it("does not crowd the forum: listed under News, and among all topics once somebody commented", () => {
    const own = createForumThread({ category: "general", title: "Hello there", body: "Hi all" }, ann, T0);
    assert.ok(own.ok);
    assert.deepEqual(titles(), ["Hello there"]);
    assert.deepEqual(titles({ category: "news" }), ["What's new in 0.16.0", "What's new in 0.15.0", "What's new in 0.9.0"]);
    assert.deepEqual(titles({ search: "dice" }), ["What's new in 0.15.0"]);
    assert.equal(newForumThreads("NQBOB", T0 + 1).count, 1, "the splash already tells about a release");
    assert.deepEqual(suggestForumThreads("NQBOB", T0 + 1).map((t) => t.title), ["Hello there"]);
    say(topicId("0.15.0"), ann, T0 + 60_000);
    assert.deepEqual(titles(), ["What's new in 0.15.0", "Hello there"]);
  });

  it("keeps one reaction per player and card, and takes it back", () => {
    assert.deepEqual(setCardReaction("0.15.0", "dice", "NQANN", "love"), { counts: { love: 1 }, mine: "love" });
    assert.deepEqual(setCardReaction("0.15.0", "dice", "NQBOB", "love"), { counts: { love: 2 }, mine: "love" });
    assert.deepEqual(setCardReaction("0.15.0", "dice", "NQBOB", "unsure"), { counts: { love: 1, unsure: 1 }, mine: "unsure" });
    setCardReaction("0.15.0", "overview", "NQANN", "fun");
    assert.equal(getForumThread(topicId("0.15.0"))!.likes, 1, "a topic counts the hearts of its cards");
    assert.deepEqual(getReleaseTopic("0.15.0", "NQANN")!.cards, {
      dice: { counts: { love: 1, unsure: 1 }, mine: "love" },
      overview: { counts: { fun: 1 }, mine: "fun" },
    });
    assert.equal(getReleaseTopic("0.15.0", null)!.cards.dice!.mine, null);
    assert.equal(listReleaseTopics().find((t) => t.version === "0.15.0")!.reactions, 3);
    assert.deepEqual(setCardReaction("0.15.0", "dice", "NQANN", null), { counts: { unsure: 1 }, mine: null });
    say(topicId("0.15.0"));
    assert.equal(getForumThread(topicId("0.15.0"))!.likes, 0, "a comment does not disturb the count");
  });

  it("knows only the cards that were released", () => {
    assert.equal(setCardReaction("0.15.0", "nope", "NQANN", "love"), null);
    assert.equal(setCardReaction("9.9.9", "dice", "NQANN", "love"), null);
    assert.equal(getReleaseTopic("9.9.9", null), null);
  });

  it("adds the release to a forum from before", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "forum-"));
    process.env.FORUM_SQLITE_PATH = path.join(dir, "forum.sqlite");
    try {
      for (let i = 0; i < 2; i++) {
        _resetForumStoreForTests();
        initForumStore();
        syncReleaseTopics(RELEASES, T0);
        assert.equal(listReleaseTopics().length, 3);
      }
    } finally {
      _resetForumStoreForTests();
      process.env.FORUM_SQLITE_PATH = ":memory:";
      fs.rmSync(dir, { recursive: true });
    }
  });
});

describe("cards.json", () => {
  it("is read for every release in the repository, oldest first", () => {
    const releases = readReleases();
    assert.ok(releases.length >= 19);
    assert.ok(releases.findIndex((r) => r.version === "0.11.9") < releases.findIndex((r) => r.version === "0.11.19"));
    const friends = releases.find((r) => r.version === "0.16.0")!.cards;
    assert.deepEqual(friends[1], { id: "friends", title: "Friends", line: "See who is around and start a party", players: true });
    assert.equal(friends.find((c) => c.id === "switches")!.players, false);
    for (const r of releases) for (const c of r.cards) assert.match(c.id, /^[\w-]+$/, `${r.version} ${c.id}`);
  });

  it("missing or broken costs only that release", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cards-"));
    const write = (v: string, s: string): void => {
      fs.mkdirSync(path.join(dir, v, "cards"), { recursive: true });
      fs.writeFileSync(path.join(dir, v, "cards", "cards.json"), s);
    };
    write("1.0.0", "{ nope");
    write("1.0.1", JSON.stringify({ date: "2026-12-01", cards: [{ file: "a.webp", title: "A", line: "" }] }));
    write("UNRELEASED", JSON.stringify({ cards: [] }));
    assert.deepEqual(readReleases(dir).map((r) => r.version), ["1.0.1"]);
    assert.deepEqual(readReleases(path.join(dir, "none")), []);
    fs.rmSync(dir, { recursive: true });
  });
});

describe("release routes", () => {
  const WALLETS: Record<string, string> = { ann: "NQ11ANN", bob: "NQ55BOB", dev: "NQ22DEV", mute: "NQ33MUTE", noname: "NQ44NONAME", guest: "GUEST:abc" };
  let server: Server;
  let base = "";
  const told: string[] = [];
  const progress: string[] = [];
  before(async () => {
    _resetForumStoreForTests();
    initForumStore();
    syncReleaseTopics(RELEASES);
    const app = express();
    app.use(express.json());
    registerForumRoutes(app, {
      walletFromReq: (req) => WALLETS[String(req.headers["x-as"] ?? "")] ?? null,
      isAdmin: (w) => w === WALLETS.dev,
      isMuted: (w) => w === WALLETS.mute,
      needsUsername: (w) => w === WALLETS.noname,
      displayName: (w) => Object.keys(WALLETS).find((k) => WALLETS[k] === w) ?? "?",
      walletByName: () => null,
      identiconDataUrl: async () => assert.fail("the game has no wallet to draw"),
      notify: () => {},
      tellTeam: (text) => told.push(text),
      onFeedbackThread: () => {},
      onProgress: (w) => progress.push(w),
      adminPath: () => "",
      siteUrl: "https://example.test",
    });
    server = createServer(app).listen(0);
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/forum`;
  });
  after(() => server.close());
  const call = async (who: string, method: string, url: string, body?: unknown) => {
    const r = await fetch(base + url, {
      method,
      headers: { "content-type": "application/json", "x-as": who },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: r.status, json: await r.json() };
  };
  const react = (who: string, reaction: unknown, to = "0.15.0/cards/dice") => call(who, "PUT", `/releases/${to}/reaction`, { reaction });

  it("lets everybody read, and signed-in players react, with or without a username", async () => {
    assert.equal((await react("", "love")).status, 401);
    assert.equal((await react("guest", "love")).status, 401);
    assert.deepEqual((await react("mute", "love")).json, { error: "muted" });
    assert.equal((await react("ann", "hate")).status, 400);
    assert.equal((await react("ann", undefined)).status, 400);
    assert.equal((await react("ann", "love", "0.15.0/cards/nope")).status, 404);
    assert.deepEqual((await react("noname", "love")).json, { counts: { love: 1 }, mine: "love" });
    const seen = await call("", "GET", "/releases/0.15.0");
    assert.deepEqual(seen.json.cards, { dice: { counts: { love: 1 }, mine: null } });
    assert.ok(!JSON.stringify(seen.json).includes("NQ"), "never says who reacted");
    assert.equal((await call("", "GET", "/releases/7.7.7")).status, 404);
    assert.equal((await call("", "GET", "/releases")).json.releases.length, 3);
  });

  it("shows the reactions with the topic, written by the game", async () => {
    const { json } = await call("ann", "GET", `/threads/${topicId("0.15.0")}`);
    assert.equal(json.thread.release, "0.15.0");
    assert.equal(json.release.cards.dice.counts.love, 1);
    assert.equal(json.thread.author.name, "Nimiq Space");
    assert.equal(json.thread.author.team, true);
    const avatar = await fetch(`${base}/avatar/${json.thread.author.id}`);
    assert.match(await avatar.text(), /^<svg/);
    assert.equal((await call("ann", "GET", `/player?id=${json.thread.author.id}`)).status, 404);
    // Clients from before this release still offer to like the first post.
    assert.equal((await call("ann", "POST", `/posts/${json.posts[0].id}/like`, { on: true })).status, 403);
  });

  it("tells the team about a player's comment, not about its own", async () => {
    const id = topicId("0.15.0");
    assert.equal((await call("ann", "POST", `/threads/${id}/posts`, { body: "> DICE\n\nToo small on my phone" })).status, 200);
    assert.equal((await call("dev", "POST", `/threads/${id}/posts`, { body: "Thanks, looking into it" })).status, 200);
    assert.equal(told.length, 1);
    assert.match(told[0]!, /^Feedback on 0\.15\.0 by ann\n> DICE\n\nToo small on my phone\nhttps:\/\/example\.test\/forum\/t\/\d+#p\d+$/);
    await call("dev", "PATCH", `/threads/${id}`, { pinned: true });
    assert.ok(!progress.includes(FORUM_SPACE_WALLET));
  });

  it("closes the comments when the team locks it, and keeps the reactions open", async () => {
    const id = topicId("0.15.0");
    const comment = (who: string) => call(who, "POST", `/threads/${id}/posts`, { body: `One more thing from ${who}` });
    assert.equal((await call("ann", "PATCH", `/threads/${id}`, { locked: true })).status, 403);
    assert.equal((await call("ann", "GET", "/releases/0.15.0")).json.locked, false);
    await call("dev", "PATCH", `/threads/${id}`, { locked: true });
    assert.equal((await call("", "GET", "/releases/0.15.0")).json.locked, true);
    assert.deepEqual(await comment("bob"), { status: 403, json: { error: "locked" } });
    assert.equal((await comment("dev")).status, 200);
    assert.equal((await react("ann", "fun")).status, 200);
    syncReleaseTopics(RELEASES);
    assert.equal(getForumThread(id)!.locked, 1, "a restart leaves it locked");
    await call("dev", "PATCH", `/threads/${id}`, { locked: false });
    assert.equal((await comment("bob")).status, 200);
  });

  it("does not take a like for the first post", () => {
    const t = getForumThreadForViewer(topicId("0.16.0"), ann)!;
    assert.deepEqual(setForumLike(listForumPosts(t, ann, 1).posts[0]!.id, ann, true), { ok: false, error: "forbidden" });
  });
});
