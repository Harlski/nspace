import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, it } from "node:test";
import express from "express";

process.env.FORUM_SQLITE_PATH = ":memory:";

import { registerForumRoutes } from "../src/forum/forumRoutes.js";
import {
  checkForumContent,
  checkForumPost,
  cleanForumText,
  outsideLinks,
  type ForumPostHistory,
} from "../src/forum/forumSpam.js";
import {
  _resetForumStoreForTests,
  countForumReview,
  countForumUnread,
  forumAchievementFacts,
  createForumReply,
  createForumThread,
  deleteForumPost,
  editForumPost,
  getForumThread,
  getForumThreadForViewer,
  initForumStore,
  isForumTrusted,
  listForumNotices,
  listForumPosts,
  listForumThreads,
  markForumThreadRead,
  markForumThreadsSeen,
  mentionedNames,
  moderateForumPost,
  newForumThreads,
  reportForumPost,
  setForumFollow,
  setForumLike,
  similarForumThreads,
  suggestForumThreads,
  updateForumThread,
  type ForumWriteResult,
} from "../src/forum/forumStore.js";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1);
const NAMES: Record<string, string> = { ann: "NQANN", bob: "NQBOB", cat: "NQCAT", dev: "NQDEV" };
const as = (name: keyof typeof NAMES | string, admin = false) => ({
  wallet: NAMES[name] ?? name,
  admin,
  resolveName: (n: string) => NAMES[n.toLowerCase()] ?? null,
});

function must(r: ForumWriteResult): Extract<ForumWriteResult, { ok: true }> {
  assert.ok(r.ok, JSON.stringify(r));
  return r;
}
const topic = (who: string, title: string, at: number, body = `Details about ${title}`, category = "general" as const) =>
  must(createForumThread({ category, title, body }, as(who), at));

/** Give a wallet standing: five accepted posts over the days before T0. */
function earnTrust(name: string): void {
  const t = must(createForumThread({ category: "general", title: `Hello from ${name}`, body: `I am ${name}` }, as(name), T0 - 9 * DAY));
  for (let i = 0; i < 5; i++) {
    must(createForumReply({ threadId: t.threadId, body: `${name} note number ${i}` }, as(name), T0 - (8 - i) * DAY));
  }
  assert.equal(isForumTrusted(as(name).wallet, T0), true);
}

const clean: ForumPostHistory = {
  trusted: false, lastPostAt: 0, lastThreadAt: 0, threadsLastDay: 0, postsLastDay: 0,
  duplicateOwn: false, duplicateOther: false, firstPost: true, freshWalletsLastTenMin: 0,
};

describe("forum spam filter", () => {
  const judge = (body: string, trusted = false, title: string | null = null) => checkForumContent({ title, body }, trusted).action;

  it("lets ordinary posts through", () => {
    for (const s of [
      "The bridge in the Commons drops me through the floor when I walk north.",
      "Me too!",
      "I sent 5 NIM to the door and it opened, nice work",
      "How do I get free building blocks?",
      "Phòng của tôi không tải được trên điện thoại",
      "Can we get a signal light for the maze? My telegram group loves it",
      "I lost my wallet password, is there a way back in?",
      "see nimiq.space/patchnotes and https://www.nimiq.com/wallet",
    ]) assert.equal(judge(s), "allow", s);
  });

  it("holds outside links from new wallets, and lets trusted ones share a few", () => {
    assert.equal(judge("look at https://example.com/x"), "hold");
    assert.equal(judge("look at example.com"), "hold");
    assert.equal(judge("look at https://example.com/x", true), "allow");
    assert.equal(judge("a.com b.com c.com d.com e.com", true), "hold");
  });

  it("is not fooled by lookalike hosts", () => {
    assert.equal(outsideLinks("https://nimiq.space.evil.com/login").length, 1);
    assert.equal(outsideLinks("https://nimiq.com@evil.com").length, 1);
    assert.equal(outsideLinks("https://notnimiq.com").length, 1);
    assert.equal(outsideLinks("https://wallet.nimiq.com/x").length, 0);
  });

  it("holds wallet scams whatever the standing", () => {
    for (const s of [
      "Please confirm your 24 words here to keep your account",
      "DM me your private key so I can fix it",
      "Send 100 NIM and receive 200 NIM back",
      "I will double your NIM today",
    ]) assert.equal(judge(s, true), "hold", s);
  });

  it("strips invisible characters and tames stacked accents", () => {
    assert.equal(cleanForumText("a​b‮c", { multiline: true }), "abc");
    assert.equal(cleanForumText("z" + "́".repeat(30), { multiline: true }).normalize("NFD").length <= 4, true);
    assert.equal(cleanForumText("a\n\n\n\n\nb", { multiline: true }), "a\n\nb");
  });

  it("limits speed, repeats and floods", () => {
    const post = (h: Partial<ForumPostHistory>, body = "A normal sentence about blocks", title: string | null = null) =>
      checkForumPost({ title, body }, { ...clean, ...h }, T0);
    assert.equal(post({ lastPostAt: T0 - 1000 }).action, "reject");
    assert.deepEqual(post({ duplicateOwn: true }), { action: "reject", error: "duplicate" });
    assert.equal(post({ duplicateOther: true }).action, "hold");
    assert.equal(post({ duplicateOther: true }, "me too").action, "allow");
    assert.deepEqual(post({ threadsLastDay: 3 }, "Body here", "A title"), { action: "reject", error: "daily_threads" });
    assert.equal(post({ threadsLastDay: 3, trusted: true }, "Body here", "A title").action, "allow");
    assert.equal(post({ freshWalletsLastTenMin: 10 }).action, "hold");
    assert.equal(post({ freshWalletsLastTenMin: 10, firstPost: false }).action, "allow");
  });

  it("reports a bad title before it reports a cooldown", () => {
    const r = checkForumPost({ title: "Hi", body: "Body" }, { ...clean, lastPostAt: T0 }, T0);
    assert.deepEqual(r, { action: "reject", error: "title_too_short" });
  });
});

describe("forum store", () => {
  beforeEach(() => {
    _resetForumStoreForTests();
    initForumStore();
  });

  it("notifies followers once per thread and counts further replies", () => {
    const t = topic("ann", "Bridge is broken", T0);
    const a = must(createForumReply({ threadId: t.threadId, body: "Same for me" }, as("bob"), T0 + 1000));
    assert.deepEqual([...a.audience.wallets], ["NQANN"]);
    must(createForumReply({ threadId: t.threadId, body: "And for me" }, as("cat"), T0 + 2000));
    const [n, ...rest] = listForumNotices("NQANN");
    assert.equal(rest.length, 0);
    assert.equal(n!.count, 2);
    assert.equal(n!.actor, "NQCAT");
    assert.equal(n!.post_id, a.postId, "opens at the first reply not yet read");
    assert.equal(countForumUnread("NQANN"), 1);
    assert.equal(countForumUnread("NQCAT"), 0, "nobody hears about their own reply");
    markForumThreadRead("NQANN", t.threadId, a.postId);
    assert.equal(countForumUnread("NQANN"), 0);
    assert.equal(getForumThreadForViewer(t.threadId, { wallet: "NQANN", admin: false })!.unread, 1);
  });

  it("stays quiet after unfollowing, even when that player replies again", () => {
    const t = topic("ann", "Quiet please", T0);
    setForumFollow(t.threadId, as("ann"), false);
    must(createForumReply({ threadId: t.threadId, body: "Hello there" }, as("bob"), T0 + 1000));
    must(createForumReply({ threadId: t.threadId, body: "Answering once" }, as("ann"), T0 + 30_000));
    must(createForumReply({ threadId: t.threadId, body: "Another one" }, as("cat"), T0 + 31_000));
    assert.equal(countForumUnread("NQANN"), 0);
  });

  it("notifies mentions, but not quoted ones", () => {
    assert.deepEqual(mentionedNames("hi @bob and @Cat, mail me@dev.com\n> @ann said"), ["bob", "Cat"]);
    const t = topic("ann", "Who built this", T0, "Was it @bob?");
    assert.deepEqual([...t.audience.wallets], ["NQBOB"]);
    assert.equal(listForumNotices("NQBOB")[0]!.kind, "mention");
  });

  it("lists new threads by others until seen, and starts newcomers with the past week", () => {
    topic("ann", "Old news", T0 - 10 * DAY);
    topic("ann", "This week", T0 - 2 * DAY);
    assert.equal(newForumThreads("NQBOB", T0).count, 1);
    assert.equal(newForumThreads("NQBOB", T0).latest!.title, "This week");
    markForumThreadsSeen("NQBOB", T0);
    assert.equal(newForumThreads("NQBOB", T0).count, 0);
    topic("bob", "My own", T0 + 1000);
    assert.equal(newForumThreads("NQBOB", T0 + 2000).count, 0);
  });

  it("suggests unopened threads, preferring categories the player takes part in", () => {
    const builds = must(createForumThread({ category: "builds", title: "My tower", body: "Look at it" }, as("ann"), T0));
    must(createForumReply({ threadId: builds.threadId, body: "Lovely" }, as("bob"), T0 + 1000));
    const other = must(createForumThread({ category: "builds", title: "My castle", body: "Look again" }, as("cat"), T0 + 2000));
    must(createForumThread({ category: "general", title: "Weather talk", body: "It rains" }, as("dev"), T0 + 3000));
    const s = suggestForumThreads("NQBOB", T0 + 4000);
    assert.equal(s[0]!.id, other.threadId);
    assert.equal(s[0]!.why, "category");
    assert.ok(!s.some((x) => x.id === builds.threadId));
  });

  it("hides held posts from everyone but the author and the team, then announces on approval", () => {
    const t = topic("ann", "Good links", T0);
    const held = must(createForumReply({ threadId: t.threadId, body: "try https://example.com now" }, as("bob"), T0 + 1000));
    assert.equal(held.held, true);
    assert.equal(held.audience.wallets.size, 0);
    assert.equal(getForumThread(t.threadId)!.replies, 0);
    const see = (wallet: string, admin = false) =>
      listForumPosts(getForumThreadForViewer(t.threadId, { wallet, admin })!, { wallet, admin }, 1).posts.length;
    assert.deepEqual([see("NQCAT"), see("NQBOB"), see("NQDEV", true)], [1, 2, 2]);
    assert.equal(countForumReview(), 1);
    const ok = moderateForumPost(held.postId, "approve", () => null, T0 + 2000);
    assert.ok(ok.ok && ok.audience.wallets.has("NQANN"));
    assert.equal(getForumThread(t.threadId)!.replies, 1);
    assert.equal(countForumReview(), 0);
  });

  it("keeps a held topic out of lists, similar topics and direct links", () => {
    const t = topic("bob", "Visit example.com today", T0);
    assert.equal(t.held, true);
    const cat = { wallet: "NQCAT", admin: false };
    assert.equal(listForumThreads({}, cat).total, 0);
    assert.equal(listForumThreads({}, null).total, 0);
    assert.equal(getForumThreadForViewer(t.threadId, cat), null);
    assert.equal(similarForumThreads("visit example today").length, 0);
    assert.equal(createForumReply({ threadId: t.threadId, body: "hello" }, as("cat"), T0).ok, false);
  });

  it("dates an approved topic from when it went public, so it shows up as new", () => {
    const t = topic("bob", "Visit example.com today", T0);
    markForumThreadsSeen("NQCAT", T0 + 1000);
    moderateForumPost(t.postId, "approve", () => null, T0 + 2000);
    assert.equal(newForumThreads("NQCAT", T0 + 3000).count, 1);
  });

  it("notifies about a like once, however often it is toggled", () => {
    const t = topic("ann", "Like me", T0);
    for (const on of [true, false, true, false, true]) assert.ok(setForumLike(t.postId, as("bob"), on, T0).ok);
    assert.equal(listForumNotices("NQANN").length, 1);
    assert.equal(listForumNotices("NQANN")[0]!.count, 1);
    assert.equal(getForumThread(t.threadId)!.likes, 1);
    assert.equal(setForumLike(t.postId, as("ann"), true, T0).ok, false);
  });

  it("takes a post down after three reports from trusted players, not from new wallets", () => {
    const t = topic("dev", "Report me", T0);
    for (const w of ["x1", "x2", "x3", "x4"]) {
      const r = reportForumPost(t.postId, w, "spam", { authorIsAdmin: false }, T0);
      assert.ok(r.ok && !r.heldNow);
    }
    assert.equal(countForumReview(), 1);
    for (const n of ["ann", "bob", "cat"]) earnTrust(n);
    const out = ["ann", "bob", "cat"].map((n) => reportForumPost(t.postId, as(n).wallet, "spam", { authorIsAdmin: false }, T0));
    assert.ok(out[2]!.ok && out[2]!.heldNow);
    assert.equal(getForumThread(t.threadId)!.state, "held");
  });

  it("re-checks edits and only lets the author edit or delete", () => {
    const t = topic("ann", "Nice and clean", T0);
    assert.equal(editForumPost({ postId: t.postId, body: "hijack" }, as("bob"), T0).ok, false);
    assert.equal(deleteForumPost(t.postId, "NQBOB").ok, false);
    const e = must(editForumPost({ postId: t.postId, body: "now with https://example.com" }, as("ann"), T0));
    assert.equal(e.held, true);
    assert.equal(getForumThread(t.threadId)!.state, "held");
  });

  it("keeps a thread people replied to when its author deletes the first post", () => {
    const t = topic("ann", "Delete me", T0);
    must(createForumReply({ threadId: t.threadId, body: "A useful answer" }, as("bob"), T0 + 1000));
    assert.deepEqual(deleteForumPost(t.postId, "NQANN"), { ok: true, threadGone: false });
    const row = getForumThreadForViewer(t.threadId, null)!;
    assert.equal(row.excerpt, null);
    assert.deepEqual(listForumPosts(row, null, 1).posts.map((p) => p.state), ["deleted", "ok"]);
    assert.ok(moderateForumPost(t.postId, "hide", () => null).ok, "the team can still take it down");
    assert.equal(getForumThreadForViewer(t.threadId, null), null);
    const lone = topic("ann", "Lonely one", T0 + DAY);
    assert.deepEqual(deleteForumPost(lone.postId, "NQANN"), { ok: true, threadGone: true });
  });

  it("opens a thread at the first unread page", () => {
    const t = topic("ann", "Long thread", T0);
    let firstOnPage3 = 0;
    for (let i = 0; i < 60; i++) {
      const p = must(createForumReply({ threadId: t.threadId, body: `Reply number ${i}` }, as("dev", true), T0 + i));
      if (i === 49) firstOnPage3 = p.postId;
    }
    const open = (wallet: string, at: Parameters<typeof listForumPosts>[2] = "auto") => {
      const v = { wallet, admin: false };
      return listForumPosts(getForumThreadForViewer(t.threadId, v)!, v, at);
    };
    assert.equal(open("NQCAT").page, 1);
    markForumThreadRead("NQCAT", t.threadId, firstOnPage3 - 1);
    assert.deepEqual([open("NQCAT").page, open("NQCAT").firstUnread], [3, firstOnPage3]);
    markForumThreadRead("NQCAT", t.threadId, 9_999_999);
    assert.deepEqual([open("NQCAT").page, open("NQCAT").firstUnread], [3, null]);
    must(createForumReply({ threadId: t.threadId, body: "One more" }, as("dev", true), T0 + 100));
    assert.ok(open("NQCAT").firstUnread, "a made-up read id does not swallow later replies");
    assert.equal(open("NQCAT", { postId: t.postId }).page, 1);
  });

  it("lets only the team post news, reply to locked topics, and tells followers about a status", () => {
    assert.deepEqual(createForumThread({ category: "news", title: "Fake news", body: "Hello" }, as("ann"), T0), { ok: false, error: "team_only" });
    const t = topic("ann", "Add a slide", T0);
    const s = updateForumThread(t.threadId, { status: "planned", locked: true }, "NQDEV", T0);
    assert.ok(s.ok && s.audience.wallets.has("NQANN"));
    assert.equal(createForumReply({ threadId: t.threadId, body: "more" }, as("bob"), T0).ok, false);
    assert.equal(createForumReply({ threadId: t.threadId, body: "more" }, as("dev", true), T0).ok, true);
  });

  it("treats search wildcards as text and finds words in replies", () => {
    const t = topic("ann", "Bridge trouble", T0);
    must(createForumReply({ threadId: t.threadId, body: "Only on the drawbridge at 100% speed" }, as("bob"), T0 + 1));
    assert.equal(listForumThreads({ search: "drawbridge" }, null).total, 1);
    assert.equal(listForumThreads({ search: "100%" }, null).total, 1);
    assert.equal(listForumThreads({ search: "%%" }, null).total, 0);
    assert.equal(similarForumThreads("bridge trouble again")[0]!.id, t.threadId);
  });
});

describe("forum HTTP", () => {
  let server: Server;
  let base = "";
  const WALLETS: Record<string, string> = {
    ann: "NQ11ANNANNANNANNANNANNANNANNANNANNAN",
    dev: "NQ22DEVDEVDEVDEVDEVDEVDEVDEVDEVDEVDE",
    mute: "NQ33MUTEMUTEMUTEMUTEMUTEMUTEMUTEMUTE",
    noname: "NQ44NONAMENONAMENONAMENONAMENONAMENO",
    guest: "GUEST:abc",
  };
  const feedback: string[] = [];
  const progress: string[] = [];
  before(async () => {
    _resetForumStoreForTests();
    initForumStore();
    const app = express();
    app.use(express.json());
    registerForumRoutes(app, {
      walletFromReq: (req) => WALLETS[String(req.headers["x-as"] ?? "")] ?? null,
      isAdmin: (w) => w === WALLETS.dev,
      isMuted: (w) => w === WALLETS.mute,
      needsUsername: (w) => w === WALLETS.noname,
      displayName: (w) => Object.keys(WALLETS).find((k) => WALLETS[k] === w) ?? "?",
      walletByName: (n) => (n === "ann" ? WALLETS.ann! : null),
      identiconDataUrl: async () => `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`,
      notify: () => {},
      tellTeam: () => {},
      onFeedbackThread: (w) => feedback.push(w),
      onProgress: (w) => progress.push(w),
      adminPath: () => "/admin/user/x",
      siteUrl: "https://example.test",
    });
    server = createServer(app).listen(0);
    await new Promise((r) => server.once("listening", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/forum`;
  });
  after(() => server.close());

  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", "x-as": who },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await r.text();
    return { status: r.status, text, json: text.startsWith("{") ? JSON.parse(text) : null };
  };
  const idea = { category: "ideas", title: "Add a slide", body: "It would be fun" };

  it("turns away guests, the signed out, muted players and players without a name", async () => {
    assert.equal((await call("", "POST", "/threads", idea)).status, 401);
    assert.equal((await call("guest", "POST", "/threads", idea)).status, 401);
    assert.equal((await call("mute", "POST", "/threads", idea)).json.error, "muted");
    assert.equal((await call("noname", "POST", "/threads", idea)).json.error, "username_required");
    assert.equal((await call("ann", "GET", "/review")).status, 403);
    assert.equal((await call("ann", "PATCH", "/threads/1", { pinned: true })).status, 403);
  });

  it("reads without a session and never sends a wallet address", async () => {
    const made = await call("ann", "POST", "/threads", idea);
    assert.equal(made.status, 200, made.text);
    assert.deepEqual(feedback, [WALLETS.ann], "an idea still counts as feedback");
    const id = made.json.threadId;
    for (const [who, path] of [["", "/threads"], ["", `/threads/${id}`], ["dev", "/threads"], ["dev", "/summary"], ["ann", "/summary"], ["ann", `/threads/${id}`]]) {
      const r = await call(who!, "GET", path!);
      assert.equal(r.status, 200, path);
      for (const w of Object.values(WALLETS)) assert.ok(!r.text.includes(w), `${path} leaks a wallet`);
    }
    const list = await call("", "GET", "/threads");
    const avatar = await fetch(`${base}/avatar/${list.json.threads[0].author.id}`);
    assert.equal(avatar.headers.get("content-type"), "image/svg+xml");
  });

  it("tells signed-in players who is behind a post or a mention, and nobody else", async () => {
    const list = await call("", "GET", "/threads");
    const byId = `/player?id=${list.json.threads[0].author.id}`;
    for (const path of [byId, "/player?name=ann"]) {
      assert.deepEqual((await call("dev", "GET", path)).json, { address: WALLETS.ann, name: "ann" });
      for (const who of ["", "guest"]) assert.equal((await call(who, "GET", path)).status, 401);
    }
    for (const path of ["/player?name=nobody", "/player?id=nope", "/player"]) {
      const r = await call("dev", "GET", path);
      assert.equal(r.status, 404);
      assert.equal(r.json.error, "no_player");
    }
  });

  it("reports the author when a post is liked or a topic gets a status, and counts what is public", async () => {
    const { threads } = (await call("", "GET", "/threads")).json;
    const { posts } = (await call("", "GET", `/threads/${threads[0].id}`)).json;
    const none = { replies: 0, topics: 1, buildTopics: 0, acceptedIdeas: 0, likers: 0 };
    assert.deepEqual(forumAchievementFacts(WALLETS.ann!), none);
    progress.length = 0;
    assert.equal((await call("dev", "POST", `/posts/${posts[0].id}/like`, { on: true })).status, 200);
    assert.equal((await call("dev", "PATCH", `/threads/${threads[0].id}`, { status: "planned" })).status, 200);
    assert.deepEqual(progress, [WALLETS.ann, WALLETS.ann]);
    assert.deepEqual(forumAchievementFacts(WALLETS.ann!), { ...none, acceptedIdeas: 1, likers: 1 });
    await call("dev", "PATCH", `/threads/${threads[0].id}`, { status: "declined" });
    await call("dev", "POST", `/posts/${posts[0].id}/like`, { on: false });
    assert.deepEqual(forumAchievementFacts(WALLETS.ann!), none);
  });

  it("says how long to wait when someone posts too fast", async () => {
    const r = await call("ann", "POST", "/threads", { ...idea, title: "Another idea" });
    assert.equal(r.status, 429);
    assert.equal(r.json.error, "slow_down");
    assert.ok(r.json.retryAfterMs > 0);
  });
});
