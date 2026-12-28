/**
 * `/api/forum/*`. Reading is public; writing needs a signed-in wallet with a username.
 *
 * Posts and lists never carry a wallet address: people are a public id, a display name and an
 * avatar. Only `/api/forum/player` turns one into a wallet, for signed-in players opening a profile.
 */
import type { Express, Request, RequestHandler, Response } from "express";
import {
  getReleaseTopic,
  isCardReaction,
  listReleaseTopics,
  setCardReaction,
} from "./forumReleases.js";
import {
  canSeeForumThread,
  countForumReview,
  countForumUnread,
  createForumReply,
  createForumThread,
  deleteForumPost,
  editForumPost,
  ensureForumUser,
  FORUM_SPACE_WALLET,
  forumWalletByPublicId,
  getForumPost,
  getForumThread,
  getForumThreadForViewer,
  isForumCategory,
  isForumStatus,
  listForumNotices,
  listForumPosts,
  listForumReview,
  listForumThreads,
  markForumNoticesRead,
  markForumThreadRead,
  markForumThreadsSeen,
  moderateForumPost,
  newForumThreads,
  reportForumPost,
  setForumFollow,
  setForumLike,
  setForumNotifyNew,
  similarForumThreads,
  suggestForumThreads,
  updateForumThread,
  type ForumAudience,
  type ForumPostRow,
  type ForumSort,
  type ForumThreadListRow,
  type ForumWriteResult,
} from "./forumStore.js";

export type ForumRouteDeps = {
  /** Compact wallet from a valid session, or null. */
  walletFromReq: (req: Request) => string | null;
  isAdmin: (wallet: string) => boolean;
  isMuted: (wallet: string) => boolean;
  needsUsername: (wallet: string) => boolean;
  displayName: (wallet: string) => string;
  /** Compact wallet for a custom username. */
  walletByName: (name: string) => string | null;
  identiconDataUrl: (wallet: string) => Promise<string>;
  /** In-game nudge: these wallets (or everyone) should refresh their forum summary. */
  notify: (audience: ForumAudience) => void;
  /** Ping the team chat. */
  tellTeam: (text: string) => void;
  onFeedbackThread: (wallet: string) => void;
  /** Something about this player's posts changed: written, liked, approved or given a status. */
  onProgress: (wallet: string) => void;
  /** Admin dossier for a player, where muting lives. */
  adminPath: (wallet: string) => string;
  siteUrl: string;
};

type Me = { wallet: string; admin: boolean };

const NAME_CACHE_MS = 60_000;
const REPORT_REASONS = new Set(["spam", "abuse", "other"]);
const SPACE_AVATAR =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 48"><path fill="#f5af2d" d="M51.9 21.9 41.3 3.6a4.2 4.2 0 0 0-3.7-2.1H16.4a4.2 4.2 0 0 0-3.7 2.1L2.1 21.9a4.2 4.2 0 0 0 0 4.2l10.6 18.3a4.2 4.2 0 0 0 3.7 2.1h21.3a4.2 4.2 0 0 0 3.7-2.1l10.6-18.3a4.2 4.2 0 0 0-.1-4.2Z"/></svg>';

export function registerForumRoutes(app: Express, deps: ForumRouteDeps): void {
  const names = new Map<string, { name: string; at: number }>();
  function displayName(wallet: string): string {
    if (wallet === FORUM_SPACE_WALLET) return "Nimiq Space";
    const hit = names.get(wallet);
    if (hit && Date.now() - hit.at < NAME_CACHE_MS) return hit.name;
    if (names.size > 2000) names.clear();
    const name = deps.displayName(wallet);
    names.set(wallet, { name, at: Date.now() });
    return name;
  }

  const isTeam = (wallet: string): boolean => wallet === FORUM_SPACE_WALLET || deps.isAdmin(wallet);
  const progressOf = (wallet: string | undefined | null): void => {
    if (wallet && wallet !== FORUM_SPACE_WALLET) deps.onProgress(wallet);
  };

  const isGuest = (wallet: string): boolean => wallet.startsWith("GUEST:");

  function viewerOf(req: Request): Me | null {
    const wallet = deps.walletFromReq(req);
    if (!wallet || isGuest(wallet)) return null;
    return { wallet, admin: deps.isAdmin(wallet) };
  }

  function blockedFromPosting(me: Me): string | null {
    if (me.admin) return null;
    if (deps.isMuted(me.wallet)) return "muted";
    if (deps.needsUsername(me.wallet)) return "username_required";
    return null;
  }

  const authorWire = (wallet: string, me: Me | null) => ({
    id: ensureForumUser(wallet).public_id,
    name: displayName(wallet),
    ...(isTeam(wallet) ? { team: true } : {}),
    ...(me?.wallet === wallet ? { me: true } : {}),
  });

  function threadWire(t: ForumThreadListRow, me: Me | null, seenAt: number) {
    return {
      id: t.id,
      category: t.category,
      title: t.title,
      excerpt: (t.excerpt ?? "").replace(/\s+/g, " ").trim(),
      author: authorWire(t.wallet, me),
      createdAt: t.created_at,
      lastPostAt: t.last_post_at,
      lastBy: displayName(t.last_wallet),
      replies: t.replies,
      likes: t.likes,
      status: t.status,
      pinned: Boolean(t.pinned),
      locked: Boolean(t.locked),
      state: t.state,
      release: t.release,
      following: Boolean(t.following),
      unread: t.unread,
      isNew: Boolean(me) && t.last_read === null && t.wallet !== me?.wallet && t.created_at > seenAt,
    };
  }

  function postWire(p: ForumPostRow, me: Me | null) {
    const own = me?.wallet === p.wallet;
    return {
      id: p.id,
      threadId: p.thread_id,
      first: Boolean(p.is_first),
      author: authorWire(p.wallet, me),
      body: p.body,
      createdAt: p.created_at,
      editedAt: p.edited_at,
      likes: p.likes,
      liked: Boolean(p.liked),
      state: p.state,
      ...(me?.admin && p.hold_reason ? { holdReason: p.hold_reason } : {}),
      canEdit: own && (p.state === "ok" || p.state === "held"),
    };
  }

  const seenAtOf = (me: Me | null): number => (me ? ensureForumUser(me.wallet).threads_seen_at : 0);

  /** Wrap a handler so a thrown error is a clean 500 and never reaches Express's HTML page. */
  function route(handler: (req: Request, res: Response) => unknown): RequestHandler {
    return (req, res) => {
      Promise.resolve()
        .then(() => handler(req, res))
        .catch((err) => {
          console.error("[forum]", req.method, req.route?.path, err);
          if (!res.headersSent) res.status(500).json({ error: "internal" });
        });
    };
  }

  function signedIn(handler: (req: Request, res: Response, me: Me) => unknown): RequestHandler {
    return route((req, res) => {
      const me = viewerOf(req);
      if (!me) return res.status(401).json({ error: "sign_in" });
      return handler(req, res, me);
    });
  }

  function team(handler: (req: Request, res: Response, me: Me) => unknown): RequestHandler {
    return signedIn((req, res, me) => {
      if (!me.admin) return res.status(403).json({ error: "forbidden" });
      return handler(req, res, me);
    });
  }

  const idOf = (req: Request): number => {
    const n = Number(req.params.id);
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  };
  const bodyOf = (req: Request): Record<string, unknown> =>
    req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};

  const STATUS_BY_ERROR: Record<string, number> = {
    sign_in: 401,
    not_found: 404,
    no_player: 404,
    forbidden: 403,
    team_only: 403,
    locked: 403,
    own_post: 403,
    slow_down: 429,
    daily_threads: 429,
    daily_posts: 429,
    daily_reports: 429,
    duplicate: 409,
  };
  const fail = (res: Response, error: string, extra: Record<string, unknown> = {}) =>
    res.status(STATUS_BY_ERROR[error] ?? 400).json({ error, ...extra });

  const threadUrl = (threadId: number, postId?: number): string =>
    `${deps.siteUrl}/forum/t/${threadId}${postId ? `#p${postId}` : ""}`;

  function answerWrite(
    res: Response,
    out: ForumWriteResult,
    me: Me,
    what: { kind: "topic" | "reply" | "edit" }
  ): void {
    if (!out.ok) {
      fail(res, out.error, out.retryAfterMs ? { retryAfterMs: out.retryAfterMs } : {});
      return;
    }
    deps.notify(out.audience);
    const thread = getForumThread(out.threadId)!;
    if (out.held) {
      deps.tellTeam(
        `Forum ${what.kind} waiting for review${out.holdReason ? ` (${out.holdReason})` : ""}\n${thread.title}\n${deps.siteUrl}/forum/review`
      );
    } else if (what.kind === "topic") {
      if (!me.admin) {
        deps.tellTeam(`New forum topic [${thread.category}] by ${displayName(me.wallet)}\n${thread.title}\n${threadUrl(thread.id)}`);
      }
      if (thread.category === "bugs" || thread.category === "ideas") deps.onFeedbackThread(me.wallet);
    } else if (what.kind === "reply" && thread.release && !me.admin) {
      // Nobody follows a release topic by having started it, so the team would not hear of this.
      const said = getForumPost(out.postId)!.body.slice(0, 400);
      deps.tellTeam(`Feedback on ${thread.release} by ${displayName(me.wallet)}\n${said}\n${threadUrl(thread.id, out.postId)}`);
    }
    if (!out.held) progressOf(me.wallet);
    res.json({ ok: true, threadId: out.threadId, postId: out.postId, held: out.held });
  }

  // --- reading -------------------------------------------------------------------------------

  /** Everything the in-game button and the page header need, in one small response. */
  app.get(
    "/api/forum/summary",
    signedIn((_req, res, me) => {
      const user = ensureForumUser(me.wallet);
      const fresh = newForumThreads(me.wallet);
      res.json({
        me: authorWire(me.wallet, me),
        admin: me.admin,
        blocked: blockedFromPosting(me),
        notifyNew: Boolean(user.notify_new),
        unread: countForumUnread(me.wallet),
        notices: listForumNotices(me.wallet).map((n) => ({
          id: n.id,
          kind: n.kind,
          threadId: n.thread_id,
          postId: n.post_id,
          title: n.title,
          status: n.status,
          by: displayName(n.actor),
          count: n.count,
          at: n.at,
          read: Boolean(n.read),
        })),
        newThreads: {
          count: user.notify_new ? fresh.count : 0,
          latest:
            user.notify_new && fresh.latest
              ? { id: fresh.latest.id, title: fresh.latest.title, category: fresh.latest.category }
              : null,
        },
        suggested: suggestForumThreads(me.wallet).map((t) => ({
          ...threadWire(t, me, user.threads_seen_at),
          why: t.why,
        })),
        ...(me.admin ? { review: countForumReview() } : {}),
      });
    })
  );

  app.get(
    "/api/forum/threads",
    route((req, res) => {
      const me = viewerOf(req);
      const q = req.query;
      const only = q.only === "following" || q.only === "mine" ? q.only : undefined;
      if (only && !me) return fail(res, "sign_in");
      const sort: ForumSort = q.sort === "new" || q.sort === "top" ? q.sort : "active";
      const seenAt = seenAtOf(me);
      const out = listForumThreads(
        {
          category: isForumCategory(q.category) ? q.category : undefined,
          sort,
          search: typeof q.q === "string" ? q.q.slice(0, 120) : undefined,
          only,
          page: Number(q.page) || 1,
        },
        me
      );
      res.json({
        threads: out.threads.map((t) => threadWire(t, me, seenAt)),
        total: out.total,
        page: out.page,
        pages: out.pages,
      });
    })
  );

  app.get(
    "/api/forum/threads/:id",
    route((req, res) => {
      const me = viewerOf(req);
      const thread = getForumThreadForViewer(idOf(req), me);
      if (!thread) return fail(res, "not_found");
      const postId = Number(req.query.post);
      const page = Number(req.query.page);
      const at =
        Number.isSafeInteger(postId) && postId > 0
          ? { postId }
          : req.query.page === "last"
            ? ("last" as const)
            : Number.isSafeInteger(page) && page > 0
              ? page
              : ("auto" as const);
      const out = listForumPosts(thread, me, at);
      res.json({
        thread: threadWire(thread, me, seenAtOf(me)),
        posts: out.posts.map((p) => postWire(p, me)),
        page: out.page,
        pages: out.pages,
        firstUnread: out.firstUnread,
        release: thread.release ? getReleaseTopic(thread.release, me?.wallet ?? null) : null,
      });
    })
  );

  app.get(
    "/api/forum/releases",
    route((_req, res) => {
      res.json({ releases: listReleaseTopics() });
    })
  );

  /** What people said about one release: its topic, and the reactions to each card. */
  app.get(
    "/api/forum/releases/:version",
    route((req, res) => {
      const release = getReleaseTopic(String(req.params.version), viewerOf(req)?.wallet ?? null);
      if (!release) return fail(res, "not_found");
      res.json(release);
    })
  );

  app.get(
    "/api/forum/similar",
    route((req, res) => {
      res.json({ threads: similarForumThreads(String(req.query.q ?? "").slice(0, 200)) });
    })
  );

  /** Identicon for a public id, so the wallet behind a post is not exposed by its picture's URL. */
  app.get(
    "/api/forum/avatar/:id",
    route(async (req, res) => {
      const wallet = forumWalletByPublicId(String(req.params.id ?? ""));
      if (!wallet) return res.status(404).end();
      let svg = Buffer.from(SPACE_AVATAR);
      if (wallet !== FORUM_SPACE_WALLET) {
        const url = await deps.identiconDataUrl(wallet);
        const comma = url.indexOf(",");
        const isBase64 = url.slice(0, comma).endsWith(";base64");
        svg = isBase64
          ? Buffer.from(url.slice(comma + 1), "base64")
          : Buffer.from(decodeURIComponent(url.slice(comma + 1)));
      }
      res.setHeader("Cache-Control", "public, max-age=604800, immutable");
      res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
      res.type("image/svg+xml").send(svg);
    })
  );

  /** Who is behind a post (`id`) or an @mention (`name`), so the game can open their profile card. */
  app.get(
    "/api/forum/player",
    signedIn((req, res) => {
      const { id, name } = req.query;
      const wallet =
        typeof id === "string"
          ? forumWalletByPublicId(id)
          : typeof name === "string"
            ? deps.walletByName(name)
            : null;
      if (!wallet || wallet === FORUM_SPACE_WALLET) return fail(res, "no_player");
      res.setHeader("Cache-Control", "private, no-store");
      res.json({ address: wallet, name: displayName(wallet) });
    })
  );

  // --- taking part ---------------------------------------------------------------------------

  app.post(
    "/api/forum/threads",
    signedIn((req, res, me) => {
      const blocked = blockedFromPosting(me);
      if (blocked) return res.status(403).json({ error: blocked });
      const b = bodyOf(req);
      if (!isForumCategory(b.category)) return fail(res, "bad_category");
      const out = createForumThread(
        { category: b.category, title: String(b.title ?? ""), body: String(b.body ?? "") },
        { ...me, resolveName: deps.walletByName }
      );
      answerWrite(res, out, me, { kind: "topic" });
    })
  );

  app.post(
    "/api/forum/threads/:id/posts",
    signedIn((req, res, me) => {
      const blocked = blockedFromPosting(me);
      if (blocked) return res.status(403).json({ error: blocked });
      const out = createForumReply(
        { threadId: idOf(req), body: String(bodyOf(req).body ?? "") },
        { ...me, resolveName: deps.walletByName }
      );
      answerWrite(res, out, me, { kind: "reply" });
    })
  );

  app.patch(
    "/api/forum/posts/:id",
    signedIn((req, res, me) => {
      const blocked = blockedFromPosting(me);
      if (blocked) return res.status(403).json({ error: blocked });
      const b = bodyOf(req);
      const out = editForumPost(
        { postId: idOf(req), body: String(b.body ?? ""), ...(typeof b.title === "string" ? { title: b.title } : {}) },
        me
      );
      answerWrite(res, out, me, { kind: "edit" });
    })
  );

  app.delete(
    "/api/forum/posts/:id",
    signedIn((req, res, me) => {
      const out = deleteForumPost(idOf(req), me.wallet);
      if (!out.ok) return fail(res, out.error);
      res.json(out);
    })
  );

  app.post(
    "/api/forum/posts/:id/like",
    signedIn((req, res, me) => {
      const blocked = blockedFromPosting(me);
      if (blocked) return res.status(403).json({ error: blocked });
      const out = setForumLike(idOf(req), me, bodyOf(req).on === true);
      if (!out.ok) return fail(res, out.error);
      deps.notify(out.audience);
      progressOf(getForumPost(idOf(req))?.wallet);
      res.json({ ok: true, likes: out.likes });
    })
  );

  /** Counts only, never who: so unlike a post, this needs no username. */
  app.put(
    "/api/forum/releases/:version/cards/:card/reaction",
    signedIn((req, res, me) => {
      if (!me.admin && deps.isMuted(me.wallet)) return res.status(403).json({ error: "muted" });
      const { reaction } = bodyOf(req);
      if (reaction !== null && !isCardReaction(reaction)) return fail(res, "bad_reaction");
      const card = setCardReaction(String(req.params.version), String(req.params.card), me.wallet, reaction);
      if (!card) return fail(res, "not_found");
      res.json(card);
    })
  );

  app.post(
    "/api/forum/posts/:id/report",
    signedIn((req, res, me) => {
      const postId = idOf(req);
      const reason = String(bodyOf(req).reason ?? "other");
      const post = getForumPost(postId);
      const thread = post && getForumThread(post.thread_id);
      if (!post || !thread || !canSeeForumThread(thread, me)) return fail(res, "not_found");
      const out = reportForumPost(postId, me.wallet, REPORT_REASONS.has(reason) ? reason : "other", {
        authorIsAdmin: isTeam(post.wallet),
      });
      if (!out.ok) return fail(res, out.error);
      if (out.firstReport || out.heldNow) {
        deps.tellTeam(
          `Forum post reported (${reason})${out.heldNow ? " and held after several reports" : ""}\n${thread.title}\n${deps.siteUrl}/forum/review`
        );
      }
      res.json({ ok: true });
    })
  );

  app.post(
    "/api/forum/threads/:id/follow",
    signedIn((req, res, me) => {
      const on = bodyOf(req).on === true;
      if (!setForumFollow(idOf(req), me, on)) return fail(res, "not_found");
      res.json({ ok: true, following: on });
    })
  );

  app.post(
    "/api/forum/threads/:id/read",
    signedIn((req, res, me) => {
      const threadId = idOf(req);
      const thread = getForumThread(threadId);
      if (!thread || !canSeeForumThread(thread, me)) return fail(res, "not_found");
      const postId = Number(bodyOf(req).postId);
      if (Number.isSafeInteger(postId) && postId > 0) markForumThreadRead(me.wallet, threadId, postId);
      res.json({ ok: true, unread: countForumUnread(me.wallet) });
    })
  );

  app.post(
    "/api/forum/seen",
    signedIn((req, res, me) => {
      markForumThreadsSeen(me.wallet);
      if (bodyOf(req).notices === true) markForumNoticesRead(me.wallet);
      res.json({ ok: true, unread: countForumUnread(me.wallet) });
    })
  );

  app.put(
    "/api/forum/prefs",
    signedIn((req, res, me) => {
      setForumNotifyNew(me.wallet, bodyOf(req).notifyNew === true);
      res.json({ ok: true });
    })
  );

  // --- the team ------------------------------------------------------------------------------

  app.get(
    "/api/forum/review",
    team((_req, res, me) => {
      res.json({
        posts: listForumReview().map((p) => ({
          ...postWire(p, me),
          title: p.title,
          reports: p.reports,
          reportReasons: p.report_reasons ? p.report_reasons.split(",") : [],
          adminPath: deps.adminPath(p.wallet),
        })),
      });
    })
  );

  app.post(
    "/api/forum/posts/:id/moderate",
    team((req, res) => {
      const action = bodyOf(req).action;
      if (action !== "approve" && action !== "hide") return fail(res, "bad_action");
      const out = moderateForumPost(idOf(req), action, deps.walletByName);
      if (!out.ok) return fail(res, out.error);
      deps.notify(out.audience);
      if (action === "approve") progressOf(getForumPost(idOf(req))?.wallet);
      res.json({ ok: true });
    })
  );

  app.patch(
    "/api/forum/threads/:id",
    team((req, res, me) => {
      const b = bodyOf(req);
      const out = updateForumThread(
        idOf(req),
        {
          ...(typeof b.pinned === "boolean" ? { pinned: b.pinned } : {}),
          ...(typeof b.locked === "boolean" ? { locked: b.locked } : {}),
          ...(isForumCategory(b.category) ? { category: b.category } : {}),
          ...(b.status === null || isForumStatus(b.status) ? { status: b.status } : {}),
        },
        me.wallet
      );
      if (!out.ok) return fail(res, out.error);
      deps.notify(out.audience);
      progressOf(getForumThread(idOf(req))?.wallet);
      res.json({ ok: true });
    })
  );
}
