/**
 * Player forum storage (SQLite, `server/data/forum.sqlite`).
 *
 * A thread is a title plus its first post. Threads and posts share one state:
 *   ok       everyone sees it
 *   held     waiting for an admin; only the author and admins see it
 *   hidden   taken down by an admin
 *   deleted  removed by its author
 * A thread takes the state of its first post, except that deleting the first post of a thread
 * people have replied to only blanks the text.
 *
 * Callers pass compact wallet keys. Wallets never leave this module's callers: the public id in
 * `users` stands in for them on the wire.
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import {
  checkForumContent,
  checkForumPost,
  forumTextKey,
  type ForumPostHistory,
} from "./forumSpam.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const FORUM_CATEGORIES = ["news", "general", "ideas", "bugs", "builds"] as const;
export type ForumCategory = (typeof FORUM_CATEGORIES)[number];
/** Only the team starts threads here; anyone may reply. */
export const FORUM_TEAM_CATEGORY: ForumCategory = "news";
/** Author of the topics the game opens itself (see `forumReleases.ts`). Not a wallet: nobody can sign in as it. */
export const FORUM_SPACE_WALLET = "NIMIQ_SPACE";

export const FORUM_STATUSES = ["planned", "done", "declined"] as const;
export type ForumStatus = (typeof FORUM_STATUSES)[number];

export type ForumState = "ok" | "held" | "hidden" | "deleted";
export type ForumSort = "active" | "new" | "top";
export type ForumNoticeKind = "reply" | "mention" | "like" | "status";

export const FORUM_POSTS_PER_PAGE = 25;
export const FORUM_THREADS_PER_PAGE = 20;

const DAY_MS = 86_400_000;
const TRUST_POSTS = 5;
const TRUST_AGE_MS = 3 * DAY_MS;
const REPORTS_TO_HOLD = 3;
const REPORTS_PER_DAY = 20;
const NOTICES_KEPT = 60;

export type ForumThreadRow = {
  id: number;
  category: ForumCategory;
  title: string;
  wallet: string;
  state: ForumState;
  status: ForumStatus | null;
  pinned: number;
  locked: number;
  created_at: number;
  last_post_at: number;
  last_wallet: string;
  replies: number;
  likes: number;
  /** The release this topic is about, for topics opened from its update cards. */
  release: string | null;
};

export type ForumThreadListRow = ForumThreadRow & {
  excerpt: string;
  /** Highest post id the viewer has seen here; null when never opened. */
  last_read: number | null;
  unread: number;
  following: number;
};

export type ForumPostRow = {
  id: number;
  thread_id: number;
  wallet: string;
  body: string;
  state: ForumState;
  hold_reason: string | null;
  created_at: number;
  edited_at: number | null;
  published_at: number | null;
  is_first: number;
  likes: number;
  liked: number;
};

export type ForumNoticeRow = {
  id: number;
  kind: ForumNoticeKind;
  thread_id: number;
  post_id: number | null;
  actor: string;
  count: number;
  at: number;
  read: number;
  title: string;
  status: ForumStatus | null;
};

/** Who to tell after a change. `everyone` is set when a new thread went public. */
export type ForumAudience = { wallets: Set<string>; everyone: boolean };

export type ForumViewer = { wallet: string; admin: boolean } | null;

export type ForumWriteResult =
  | { ok: true; threadId: number; postId: number; held: boolean; holdReason?: string; audience: ForumAudience }
  | { ok: false; error: string; retryAfterMs?: number };

function dbPath(): string {
  const raw = process.env.FORUM_SQLITE_PATH?.trim();
  if (raw === ":memory:") return raw;
  return raw ? path.resolve(raw) : path.join(__dirname, "..", "..", "data", "forum.sqlite");
}

let db: Database.Database | null = null;

function store(): Database.Database {
  if (!db) throw new Error("forum_store_not_initialised");
  return db;
}
export { store as forumDb };

export function initForumStore(): void {
  if (db) return;
  const file = dbPath();
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const next = new Database(file);
  next.pragma("journal_mode = WAL");
  next.pragma("foreign_keys = ON");
  next.exec(`
    CREATE TABLE IF NOT EXISTS users (
      wallet TEXT PRIMARY KEY,
      public_id TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      threads_seen_at INTEGER NOT NULL,
      notify_new INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS threads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      wallet TEXT NOT NULL,
      state TEXT NOT NULL,
      status TEXT,
      pinned INTEGER NOT NULL DEFAULT 0,
      locked INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_post_at INTEGER NOT NULL,
      last_wallet TEXT NOT NULL,
      replies INTEGER NOT NULL DEFAULT 0,
      likes INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS threads_active ON threads (state, pinned DESC, last_post_at DESC);
    CREATE INDEX IF NOT EXISTS threads_created ON threads (state, created_at DESC);
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id INTEGER NOT NULL REFERENCES threads(id),
      wallet TEXT NOT NULL,
      body TEXT NOT NULL,
      text_key TEXT NOT NULL,
      state TEXT NOT NULL,
      hold_reason TEXT,
      created_at INTEGER NOT NULL,
      edited_at INTEGER,
      published_at INTEGER,
      is_first INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS posts_thread ON posts (thread_id, id);
    CREATE INDEX IF NOT EXISTS posts_wallet ON posts (wallet, created_at);
    CREATE INDEX IF NOT EXISTS posts_text ON posts (text_key, created_at);
    CREATE INDEX IF NOT EXISTS posts_held ON posts (state) WHERE state = 'held';
    CREATE TABLE IF NOT EXISTS likes (
      post_id INTEGER NOT NULL REFERENCES posts(id),
      wallet TEXT NOT NULL,
      at INTEGER NOT NULL,
      -- Unliking keeps the row, so liking again never notifies the author twice.
      active INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (post_id, wallet)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS likes_wallet ON likes (wallet, at);
    CREATE TABLE IF NOT EXISTS follows (
      thread_id INTEGER NOT NULL REFERENCES threads(id),
      wallet TEXT NOT NULL,
      following INTEGER NOT NULL,
      PRIMARY KEY (thread_id, wallet)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS reads (
      wallet TEXT NOT NULL,
      thread_id INTEGER NOT NULL REFERENCES threads(id),
      last_read INTEGER NOT NULL,
      PRIMARY KEY (wallet, thread_id)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS reports (
      post_id INTEGER NOT NULL REFERENCES posts(id),
      wallet TEXT NOT NULL,
      reason TEXT NOT NULL,
      at INTEGER NOT NULL,
      resolved INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (post_id, wallet)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wallet TEXT NOT NULL,
      kind TEXT NOT NULL,
      thread_id INTEGER NOT NULL REFERENCES threads(id),
      post_id INTEGER,
      actor TEXT NOT NULL,
      count INTEGER NOT NULL DEFAULT 1,
      at INTEGER NOT NULL,
      read INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS notices_wallet ON notices (wallet, read, at DESC);
    CREATE TABLE IF NOT EXISTS card_reactions (
      thread_id INTEGER NOT NULL REFERENCES threads(id),
      card TEXT NOT NULL,
      wallet TEXT NOT NULL,
      kind TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (thread_id, card, wallet)
    ) WITHOUT ROWID;
  `);
  const columns = next.pragma("table_info(threads)") as Array<{ name: string }>;
  if (!columns.some((c) => c.name === "release")) next.exec("ALTER TABLE threads ADD COLUMN release TEXT");
  next.exec("CREATE UNIQUE INDEX IF NOT EXISTS threads_release ON threads (release) WHERE release IS NOT NULL");
  db = next;
}

export function _resetForumStoreForTests(): void {
  db?.close();
  db = null;
}

export function isForumCategory(v: unknown): v is ForumCategory {
  return typeof v === "string" && (FORUM_CATEGORIES as readonly string[]).includes(v);
}

export function isForumStatus(v: unknown): v is ForumStatus {
  return typeof v === "string" && (FORUM_STATUSES as readonly string[]).includes(v);
}

// --- people ----------------------------------------------------------------------------------

type UserRow = { wallet: string; public_id: string; threads_seen_at: number; notify_new: number };

/** A first-time visitor starts with the last week counted as new, so there is something to see. */
export function ensureForumUser(wallet: string, now = Date.now()): UserRow {
  const d = store();
  const get = d.prepare("SELECT * FROM users WHERE wallet = ?");
  const row = get.get(wallet) as UserRow | undefined;
  if (row) return row;
  d.prepare(
    "INSERT OR IGNORE INTO users (wallet, public_id, created_at, threads_seen_at) VALUES (?, ?, ?, ?)"
  ).run(wallet, randomBytes(9).toString("base64url"), now, now - 7 * DAY_MS);
  return get.get(wallet) as UserRow;
}

export function forumWalletByPublicId(publicId: string): string | null {
  const row = store().prepare("SELECT wallet FROM users WHERE public_id = ?").get(publicId) as
    | { wallet: string }
    | undefined;
  return row?.wallet ?? null;
}

export function setForumNotifyNew(wallet: string, on: boolean): void {
  ensureForumUser(wallet);
  store().prepare("UPDATE users SET notify_new = ? WHERE wallet = ?").run(on ? 1 : 0, wallet);
}

export function markForumThreadsSeen(wallet: string, now = Date.now()): void {
  ensureForumUser(wallet, now);
  store().prepare("UPDATE users SET threads_seen_at = ? WHERE wallet = ?").run(now, wallet);
}

/** A few accepted posts over a few days, with nothing taken down lately. */
export function isForumTrusted(wallet: string, now = Date.now()): boolean {
  const r = store()
    .prepare(
      `SELECT SUM(state = 'ok') AS good, MIN(created_at) AS first,
              SUM(state = 'hidden' AND created_at > ?) AS bad
       FROM posts WHERE wallet = ?`
    )
    .get(now - 14 * DAY_MS, wallet) as { good: number | null; first: number | null; bad: number | null };
  return (r.good ?? 0) >= TRUST_POSTS && (r.first ?? now) <= now - TRUST_AGE_MS && !(r.bad ?? 0);
}

function postHistory(wallet: string, key: string, now: number): ForumPostHistory {
  const d = store();
  const dayAgo = now - DAY_MS;
  const own = d
    .prepare(
      `SELECT COUNT(*) AS total, MAX(created_at) AS lastPost,
              MAX(CASE WHEN is_first THEN created_at END) AS lastThread,
              SUM(created_at > @dayAgo) AS postsDay,
              SUM(is_first AND created_at > @dayAgo) AS threadsDay,
              SUM(text_key = @key AND created_at > @dayAgo AND state != 'deleted') AS dup
       FROM posts WHERE wallet = @wallet`
    )
    .get({ wallet, key, dayAgo }) as Record<string, number | null>;
  const other = d
    .prepare("SELECT 1 FROM posts WHERE text_key = ? AND created_at > ? AND wallet != ? LIMIT 1")
    .get(key, dayAgo, wallet);
  const fresh = d
    .prepare(
      `SELECT COUNT(*) AS n FROM (SELECT wallet FROM posts GROUP BY wallet HAVING MIN(created_at) > ?)`
    )
    .get(now - 600_000) as { n: number };
  return {
    trusted: isForumTrusted(wallet, now),
    lastPostAt: own.lastPost ?? 0,
    lastThreadAt: own.lastThread ?? 0,
    threadsLastDay: own.threadsDay ?? 0,
    postsLastDay: own.postsDay ?? 0,
    duplicateOwn: (own.dup ?? 0) > 0,
    duplicateOther: Boolean(other),
    firstPost: !own.total,
    freshWalletsLastTenMin: fresh.n,
  };
}

// --- reading ---------------------------------------------------------------------------------

export function getForumThread(id: number): ForumThreadRow | null {
  return (store().prepare("SELECT * FROM threads WHERE id = ?").get(id) as ForumThreadRow) ?? null;
}

export function getForumPost(id: number): ForumPostRow | null {
  return (
    (store()
      .prepare(
        "SELECT p.*, 0 AS liked, (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id AND l.active = 1) AS likes FROM posts p WHERE p.id = ?"
      )
      .get(id) as ForumPostRow) ?? null
  );
}

export type ForumAchievementFacts = {
  replies: number;
  topics: number;
  buildTopics: number;
  /** Ideas topics marked planned or done. */
  acceptedIdeas: number;
  /** Different people who like at least one of this player's posts. */
  likers: number;
};

/** What a player has on the forum that everyone can see. Null before the store is open. */
export function forumAchievementFacts(wallet: string): ForumAchievementFacts | null {
  if (!db) return null;
  const own = db
    .prepare(
      `SELECT SUM(p.is_first = 0) AS replies,
              SUM(p.is_first = 1) AS topics,
              SUM(p.is_first = 1 AND t.category = 'builds') AS buildTopics,
              SUM(p.is_first = 1 AND t.category = 'ideas' AND t.status IN ('planned', 'done')) AS acceptedIdeas
       FROM posts p JOIN threads t ON t.id = p.thread_id
       WHERE p.wallet = ? AND p.state = 'ok' AND t.state = 'ok'`
    )
    .get(wallet) as Record<Exclude<keyof ForumAchievementFacts, "likers">, number | null>;
  const { likers } = db
    .prepare(
      `SELECT COUNT(DISTINCT l.wallet) AS likers
       FROM posts p JOIN likes l ON l.post_id = p.id AND l.active = 1
       WHERE p.wallet = ? AND p.state = 'ok' AND l.wallet != p.wallet`
    )
    .get(wallet) as { likers: number };
  return {
    replies: own.replies ?? 0,
    topics: own.topics ?? 0,
    buildTopics: own.buildTopics ?? 0,
    acceptedIdeas: own.acceptedIdeas ?? 0,
    likers,
  };
}

export function canSeeForumThread(t: ForumThreadRow, viewer: ForumViewer): boolean {
  if (t.state === "ok") return true;
  if (viewer?.admin) return true;
  return t.state === "held" && viewer?.wallet === t.wallet;
}

/** SQL for "this viewer may see `alias`". Uses @wallet and @admin. */
function visible(alias: string): string {
  return `(${alias}.state = 'ok' OR (${alias}.state = 'held' AND (${alias}.wallet = @wallet OR @admin = 1)) OR (${alias}.state = 'hidden' AND @admin = 1))`;
}

/** Excerpt, read marker, unread count and follow flag for the viewer (@wallet). */
const LIST_COLUMNS = `
  t.*,
  (SELECT substr(p.body, 1, 160) FROM posts p WHERE p.thread_id = t.id AND p.is_first = 1 AND p.state != 'deleted') AS excerpt,
  r.last_read AS last_read,
  CASE WHEN r.last_read IS NULL THEN 0 ELSE
    (SELECT COUNT(*) FROM posts p WHERE p.thread_id = t.id AND p.id > r.last_read AND p.state = 'ok' AND p.wallet != @wallet)
  END AS unread,
  COALESCE(f.following, 0) AS following`;
const LIST_JOINS = `
  LEFT JOIN reads r ON r.thread_id = t.id AND r.wallet = @wallet
  LEFT JOIN follows f ON f.thread_id = t.id AND f.wallet = @wallet`;

/** Not a release nobody has commented on yet: those are listed under News and in the Updates tab. */
const DISCUSSED = "(t.release IS NULL OR t.replies > 0)";

export type ForumListQuery = {
  category?: ForumCategory;
  sort?: ForumSort;
  search?: string;
  /** Threads the viewer follows / started or replied in. */
  only?: "following" | "mine";
  page?: number;
};

function likePattern(s: string): string {
  return `%${s.replace(/[\\%_]/g, "\\$&")}%`;
}

export function listForumThreads(
  q: ForumListQuery,
  viewer: ForumViewer
): { threads: ForumThreadListRow[]; total: number; page: number; pages: number } {
  const where: string[] = ["t.state != 'deleted'", visible("t")];
  const params: Record<string, string | number> = {
    wallet: viewer?.wallet ?? "",
    admin: viewer?.admin ? 1 : 0,
  };
  if (q.category) {
    where.push("t.category = @category");
    params.category = q.category;
  }
  const words = cleanSearch(q.search);
  words.forEach((w, i) => {
    params[`q${i}`] = likePattern(w);
    where.push(
      `(t.title LIKE @q${i} ESCAPE '\\' OR EXISTS (SELECT 1 FROM posts p WHERE p.thread_id = t.id AND p.state = 'ok' AND p.body LIKE @q${i} ESCAPE '\\'))`
    );
  });
  if (!q.category && !words.length && !q.only) where.push(DISCUSSED);
  if (q.only === "following") where.push("f.following = 1");
  if (q.only === "mine") {
    where.push(
      "(t.wallet = @wallet OR EXISTS (SELECT 1 FROM posts p WHERE p.thread_id = t.id AND p.wallet = @wallet AND p.state IN ('ok','held')))"
    );
  }
  const order =
    q.sort === "new"
      ? "t.created_at DESC"
      : q.sort === "top"
        ? "(t.likes * 2 + t.replies) DESC, t.last_post_at DESC"
        : "t.last_post_at DESC";
  // Pins belong at the top of browsing, not in the middle of search results.
  const pins = words.length || q.only ? "" : "t.pinned DESC, ";
  const from = `FROM threads t ${LIST_JOINS} WHERE ${where.join(" AND ")}`;
  const d = store();
  const total = (d.prepare(`SELECT COUNT(*) AS n ${from}`).get(params) as { n: number }).n;
  const pages = Math.max(1, Math.ceil(total / FORUM_THREADS_PER_PAGE));
  const page = Math.min(pages, Math.max(1, Math.floor(q.page || 1)));
  const threads = d
    .prepare(`SELECT ${LIST_COLUMNS} ${from} ORDER BY ${pins}${order}, t.id DESC LIMIT @limit OFFSET @offset`)
    .all({
      ...params,
      limit: FORUM_THREADS_PER_PAGE,
      offset: (page - 1) * FORUM_THREADS_PER_PAGE,
    }) as ForumThreadListRow[];
  return { threads, total, page, pages };
}

function cleanSearch(raw: string | undefined): string[] {
  return String(raw ?? "")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .slice(0, 5)
    .map((w) => w.slice(0, 40));
}

export function getForumThreadForViewer(id: number, viewer: ForumViewer): ForumThreadListRow | null {
  const row = store()
    .prepare(`SELECT ${LIST_COLUMNS} FROM threads t ${LIST_JOINS} WHERE t.id = @id`)
    .get({ id, wallet: viewer?.wallet ?? "" }) as ForumThreadListRow | undefined;
  if (!row || !canSeeForumThread(row, viewer)) return null;
  return row;
}

/**
 * One page of posts. `at` is a page number, "last", or "auto": the page with the viewer's first
 * unread post, the last page when they are caught up, and the first when they have never been here.
 */
export function listForumPosts(
  thread: ForumThreadListRow,
  viewer: ForumViewer,
  at: number | "last" | "auto" | { postId: number }
): { posts: ForumPostRow[]; page: number; pages: number; firstUnread: number | null } {
  const d = store();
  const params = { thread: thread.id, wallet: viewer?.wallet ?? "", admin: viewer?.admin ? 1 : 0 };
  const where = `p.thread_id = @thread AND (${visible("p")} OR (p.state = 'deleted' AND p.is_first = 1))`;
  const count = (extra: string, more: Record<string, number> = {}): number =>
    (
      d.prepare(`SELECT COUNT(*) AS n FROM posts p WHERE ${where} ${extra}`).get({ ...params, ...more }) as {
        n: number;
      }
    ).n;
  const total = count("");
  const pages = Math.max(1, Math.ceil(total / FORUM_POSTS_PER_PAGE));
  const pageOf = (postId: number): number =>
    Math.floor(Math.max(0, count("AND p.id < @before", { before: postId })) / FORUM_POSTS_PER_PAGE) + 1;

  let firstUnread: number | null = null;
  if (thread.last_read !== null) {
    const row = d
      .prepare(
        "SELECT MIN(id) AS id FROM posts WHERE thread_id = ? AND id > ? AND state = 'ok' AND wallet != ?"
      )
      .get(thread.id, thread.last_read, params.wallet) as { id: number | null };
    firstUnread = row.id;
  }
  let page: number;
  if (typeof at === "number") page = at;
  else if (at === "last") page = pages;
  else if (at === "auto") page = firstUnread ? pageOf(firstUnread) : thread.last_read === null ? 1 : pages;
  else page = pageOf(at.postId);
  page = Math.min(pages, Math.max(1, Math.floor(page) || 1));

  const posts = d
    .prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id AND l.active = 1) AS likes,
              EXISTS (SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.wallet = @wallet AND l.active = 1) AS liked
       FROM posts p WHERE ${where} ORDER BY p.id LIMIT @limit OFFSET @offset`
    )
    .all({ ...params, limit: FORUM_POSTS_PER_PAGE, offset: (page - 1) * FORUM_POSTS_PER_PAGE }) as ForumPostRow[];
  return { posts, page, pages, firstUnread };
}

export function markForumThreadRead(wallet: string, threadId: number, postId: number): void {
  const d = store();
  ensureForumUser(wallet);
  // Never past the end: a made-up id must not swallow future replies.
  const max = d.prepare("SELECT MAX(id) AS id FROM posts WHERE thread_id = ?").get(threadId) as {
    id: number | null;
  };
  if (max.id === null) return;
  d.prepare(
    `INSERT INTO reads (wallet, thread_id, last_read) VALUES (?, ?, ?)
     ON CONFLICT (wallet, thread_id) DO UPDATE SET last_read = MAX(last_read, excluded.last_read)`
  ).run(wallet, threadId, Math.min(max.id, postId));
  d.prepare("UPDATE notices SET read = 1 WHERE wallet = ? AND thread_id = ? AND read = 0").run(wallet, threadId);
}

const STOP_WORDS = new Set(
  "the and for with that this from have when what your you are not but can cannot would should could more please just game nimiq space add make about para que con una por les ile bir".split(" ")
);

/** Threads whose title or first post shares meaningful words with what is being typed. */
export function similarForumThreads(text: string, limit = 3): Array<{ id: number; title: string; replies: number; status: ForumStatus | null }> {
  const words = [
    ...new Set(
      text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
    ),
  ].slice(0, 8);
  if (!words.length) return [];
  const params: Record<string, string | number> = { limit };
  const score = words
    .map((w, i) => {
      // Match the stem so "bridges" finds "bridge".
      params[`w${i}`] = likePattern(w.length > 5 ? w.slice(0, w.length - 1) : w);
      return `(CASE WHEN t.title LIKE @w${i} ESCAPE '\\' THEN 2 WHEN p.body LIKE @w${i} ESCAPE '\\' THEN 1 ELSE 0 END)`;
    })
    .join(" + ");
  return store()
    .prepare(
      `SELECT id, title, replies, status FROM (
         SELECT t.id, t.title, t.replies, t.status, t.last_post_at, ${score} AS score
         FROM threads t JOIN posts p ON p.thread_id = t.id AND p.is_first = 1
         WHERE t.state = 'ok'
       ) WHERE score >= 2 ORDER BY score DESC, last_post_at DESC LIMIT @limit`
    )
    .all(params) as Array<{ id: number; title: string; replies: number; status: ForumStatus | null }>;
}

// --- notices ---------------------------------------------------------------------------------

/** Merge into the unread notice for the same thing instead of stacking a new one per event. */
function pushNotice(n: {
  wallet: string;
  kind: ForumNoticeKind;
  threadId: number;
  postId: number | null;
  actor: string;
  at: number;
}): void {
  const d = store();
  const merged =
    n.kind !== "mention" &&
    d
      .prepare(
        `UPDATE notices SET count = count + 1, actor = @actor, at = @at
         WHERE id = (SELECT id FROM notices WHERE wallet = @wallet AND kind = @kind AND thread_id = @threadId
                     AND read = 0 AND (@kind != 'like' OR post_id = @postId) LIMIT 1)`
      )
      .run(n).changes > 0;
  if (merged) return;
  d.prepare(
    `INSERT INTO notices (wallet, kind, thread_id, post_id, actor, at)
     VALUES (@wallet, @kind, @threadId, @postId, @actor, @at)`
  ).run(n);
  d.prepare(
    `DELETE FROM notices WHERE wallet = @wallet AND id NOT IN
       (SELECT id FROM notices WHERE wallet = @wallet ORDER BY read, at DESC LIMIT ${NOTICES_KEPT})`
  ).run({ wallet: n.wallet });
}

export function listForumNotices(wallet: string, limit = 20): ForumNoticeRow[] {
  return store()
    .prepare(
      `SELECT n.*, t.title, t.status FROM notices n JOIN threads t ON t.id = n.thread_id
       WHERE n.wallet = ? AND t.state = 'ok' ORDER BY n.read, n.at DESC LIMIT ?`
    )
    .all(wallet, limit) as ForumNoticeRow[];
}

export function countForumUnread(wallet: string): number {
  return (
    store()
      .prepare(
        `SELECT COUNT(*) AS n FROM notices n JOIN threads t ON t.id = n.thread_id
         WHERE n.wallet = ? AND n.read = 0 AND t.state = 'ok'`
      )
      .get(wallet) as { n: number }
  ).n;
}

export function markForumNoticesRead(wallet: string): void {
  store().prepare("UPDATE notices SET read = 1 WHERE wallet = ? AND read = 0").run(wallet);
}

/** Threads by others opened since the viewer last looked at the list, and not read yet. Releases announce themselves. */
export function newForumThreads(wallet: string, now = Date.now()): { count: number; latest: ForumThreadRow | null } {
  const user = ensureForumUser(wallet, now);
  const from = `FROM threads t WHERE t.state = 'ok' AND t.release IS NULL AND t.wallet != @wallet AND t.created_at > @seen
    AND NOT EXISTS (SELECT 1 FROM reads r WHERE r.wallet = @wallet AND r.thread_id = t.id)`;
  const params = { wallet, seen: user.threads_seen_at };
  const count = (store().prepare(`SELECT COUNT(*) AS n ${from}`).get(params) as { n: number }).n;
  const latest = count
    ? (store().prepare(`SELECT t.* ${from} ORDER BY t.created_at DESC LIMIT 1`).get(params) as ForumThreadRow)
    : null;
  return { count, latest };
}

export type ForumSuggestion = ForumThreadListRow & { why: "category" | "popular" | "new" };

/** Unopened threads worth a look: where the viewer already takes part, then what others are busy with. */
export function suggestForumThreads(wallet: string, now = Date.now(), limit = 5): ForumSuggestion[] {
  const d = store();
  const mine = new Set(
    (
      d
        .prepare(
          `SELECT DISTINCT t.category AS c FROM posts p JOIN threads t ON t.id = p.thread_id
             WHERE p.wallet = @wallet AND p.state = 'ok' AND p.created_at > @since
           UNION SELECT DISTINCT t.category FROM likes l JOIN posts p ON p.id = l.post_id JOIN threads t ON t.id = p.thread_id
             WHERE l.wallet = @wallet AND l.active = 1 AND l.at > @since`
        )
        .all({ wallet, since: now - 60 * DAY_MS }) as Array<{ c: string }>
    ).map((r) => r.c)
  );
  const rows = d
    .prepare(
      `SELECT ${LIST_COLUMNS} FROM threads t ${LIST_JOINS}
       WHERE t.state = 'ok' AND t.wallet != @wallet AND r.last_read IS NULL AND f.following IS NULL
         AND t.last_post_at > @since AND ${DISCUSSED}
       ORDER BY t.last_post_at DESC LIMIT 60`
    )
    .all({ wallet, since: now - 21 * DAY_MS }) as ForumThreadListRow[];
  return rows
    .map((t) => {
      const buzz = t.likes + t.replies;
      const popular = buzz >= 5;
      const known = mine.has(t.category);
      const ageDays = (now - t.last_post_at) / DAY_MS;
      const why: ForumSuggestion["why"] = known ? "category" : popular ? "popular" : "new";
      return { t, why, score: (known ? 3 : 0) + Math.min(4, buzz / 3) + (t.category === "news" ? 2 : 0) - ageDays / 3 };
    })
    .sort((a, b) => b.score - a.score || b.t.last_post_at - a.t.last_post_at)
    .slice(0, limit)
    .map(({ t, why }) => ({ ...t, why }));
}

// --- writing ---------------------------------------------------------------------------------

export function mentionedNames(body: string): string[] {
  const out = new Set<string>();
  for (const line of body.split("\n")) {
    // Quoting someone should not ping the people they mentioned.
    if (line.startsWith(">")) continue;
    for (const m of line.matchAll(/(?:^|[^\w@])@([a-zA-Z0-9]{1,12})(?![\w])/g)) out.add(m[1]!);
  }
  return [...out].slice(0, 5);
}

type ResolveName = (name: string) => string | null;

/**
 * Counters and "last post" come from what is public, so holds and removals never leave a trace.
 * A release is liked through its cards.
 */
function recount(threadId: number): void {
  store()
    .prepare(
      `UPDATE threads SET
         replies = (SELECT COUNT(*) FROM posts WHERE thread_id = @id AND is_first = 0 AND state = 'ok'),
         likes = CASE WHEN release IS NULL
           THEN (SELECT COUNT(*) FROM likes l JOIN posts p ON p.id = l.post_id WHERE p.thread_id = @id AND p.is_first = 1 AND l.active = 1)
           ELSE (SELECT COUNT(*) FROM card_reactions WHERE thread_id = @id AND kind = 'love')
         END,
         last_post_at = COALESCE((SELECT published_at FROM posts WHERE thread_id = @id AND state = 'ok' ORDER BY published_at DESC, id DESC LIMIT 1), created_at),
         last_wallet = COALESCE((SELECT wallet FROM posts WHERE thread_id = @id AND state = 'ok' ORDER BY published_at DESC, id DESC LIMIT 1), wallet)
       WHERE id = @id`
    )
    .run({ id: threadId });
}
export { recount as recountForumThread };

/** A post just became public for the first time: tell followers and anyone mentioned. */
function announcePost(post: ForumPostRow, resolveName: ResolveName, now: number): ForumAudience {
  const d = store();
  const audience: ForumAudience = { wallets: new Set(), everyone: post.is_first === 1 };
  const base = { threadId: post.thread_id, postId: post.id, actor: post.wallet, at: now };
  for (const name of mentionedNames(post.body)) {
    const wallet = resolveName(name);
    if (!wallet || wallet === post.wallet || audience.wallets.has(wallet)) continue;
    pushNotice({ ...base, wallet, kind: "mention" });
    audience.wallets.add(wallet);
  }
  if (!post.is_first) {
    const followers = d
      .prepare("SELECT wallet FROM follows WHERE thread_id = ? AND following = 1 AND wallet != ?")
      .all(post.thread_id, post.wallet) as Array<{ wallet: string }>;
    for (const { wallet } of followers) {
      if (audience.wallets.has(wallet)) continue;
      pushNotice({ ...base, wallet, kind: "reply" });
      audience.wallets.add(wallet);
    }
  }
  return audience;
}

function insertPost(o: {
  threadId: number;
  wallet: string;
  body: string;
  key: string;
  holdReason: string | null;
  first: boolean;
  now: number;
}): number {
  const d = store();
  const held = o.holdReason !== null;
  const id = Number(
    d
      .prepare(
        `INSERT INTO posts (thread_id, wallet, body, text_key, state, hold_reason, created_at, published_at, is_first)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(o.threadId, o.wallet, o.body, o.key, held ? "held" : "ok", o.holdReason, o.now, held ? null : o.now, o.first ? 1 : 0)
      .lastInsertRowid
  );
  // Taking part means wanting to hear back, unless they already said no.
  d.prepare("INSERT OR IGNORE INTO follows (thread_id, wallet, following) VALUES (?, ?, 1)").run(o.threadId, o.wallet);
  d.prepare(
    `INSERT INTO reads (wallet, thread_id, last_read) VALUES (?, ?, ?)
     ON CONFLICT (wallet, thread_id) DO UPDATE SET last_read = MAX(last_read, excluded.last_read)`
  ).run(o.wallet, o.threadId, id);
  recount(o.threadId);
  return id;
}
export { insertPost as insertForumPost };

export type ForumWriter = { wallet: string; admin: boolean; resolveName: ResolveName };

export function createForumThread(
  input: { category: ForumCategory; title: string; body: string },
  who: ForumWriter,
  now = Date.now()
): ForumWriteResult {
  if (input.category === FORUM_TEAM_CATEGORY && !who.admin) return { ok: false, error: "team_only" };
  return write({ ...input, thread: null }, who, now);
}

export function createForumReply(
  input: { threadId: number; body: string },
  who: ForumWriter,
  now = Date.now()
): ForumWriteResult {
  const thread = getForumThread(input.threadId);
  if (!thread || !canSeeForumThread(thread, who)) return { ok: false, error: "not_found" };
  if (thread.state !== "ok") return { ok: false, error: "not_open_yet" };
  if (thread.locked && !who.admin) return { ok: false, error: "locked" };
  return write({ title: null, body: input.body, category: thread.category, thread }, who, now);
}

function write(
  input: { title: string | null; body: string; category: ForumCategory; thread: ForumThreadRow | null },
  who: ForumWriter,
  now: number
): ForumWriteResult {
  const d = store();
  return d.transaction((): ForumWriteResult => {
    ensureForumUser(who.wallet, now);
    const key = forumTextKey(input.title ?? "", input.body);
    const history = postHistory(who.wallet, key, now);
    // The team skips limits and holds, but not the length rules.
    const verdict = who.admin
      ? checkForumContent(input, true)
      : checkForumPost(input, history, now);
    if (verdict.action === "reject") {
      return {
        ok: false,
        error: verdict.error,
        ...(verdict.retryAfterMs ? { retryAfterMs: Math.ceil(verdict.retryAfterMs) } : {}),
      };
    }
    const holdReason = verdict.action === "hold" && !who.admin ? verdict.reason : null;
    const threadId =
      input.thread?.id ??
      Number(
        d
          .prepare(
            `INSERT INTO threads (category, title, wallet, state, created_at, last_post_at, last_wallet)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(input.category, verdict.title, who.wallet, holdReason ? "held" : "ok", now, now, who.wallet)
          .lastInsertRowid
      );
    const postId = insertPost({
      threadId,
      wallet: who.wallet,
      body: verdict.body,
      key,
      holdReason,
      first: !input.thread,
      now,
    });
    const audience = holdReason
      ? { wallets: new Set<string>(), everyone: false }
      : announcePost(getForumPost(postId)!, who.resolveName, now);
    return { ok: true, threadId, postId, held: Boolean(holdReason), ...(holdReason ? { holdReason } : {}), audience };
  })();
}

export function editForumPost(
  input: { postId: number; body: string; title?: string },
  who: { wallet: string; admin: boolean },
  now = Date.now()
): ForumWriteResult {
  const post = getForumPost(input.postId);
  if (!post || post.state === "deleted" || post.state === "hidden") return { ok: false, error: "not_found" };
  if (post.wallet !== who.wallet) return { ok: false, error: "forbidden" };
  const thread = getForumThread(post.thread_id)!;
  if (thread.locked && !who.admin) return { ok: false, error: "locked" };
  const title = post.is_first ? (input.title ?? thread.title) : null;
  const trusted = who.admin || isForumTrusted(who.wallet, now);
  const verdict = checkForumContent({ title, body: input.body }, trusted);
  if (verdict.action === "reject") return { ok: false, error: verdict.error };
  // Editing spam into an accepted post sends it to review like a new one would.
  const holdReason = verdict.action === "hold" && !who.admin ? verdict.reason : null;
  const d = store();
  d.transaction(() => {
    d.prepare("UPDATE posts SET body = ?, text_key = ?, edited_at = ? WHERE id = ?").run(
      verdict.body,
      forumTextKey(verdict.title, verdict.body),
      now,
      post.id
    );
    if (post.is_first) d.prepare("UPDATE threads SET title = ? WHERE id = ?").run(verdict.title, thread.id);
    if (holdReason) setPostState(post, "held", holdReason);
  })();
  return {
    ok: true,
    threadId: thread.id,
    postId: post.id,
    held: Boolean(holdReason) || post.state === "held",
    ...(holdReason ? { holdReason } : {}),
    audience: { wallets: new Set(), everyone: false },
  };
}

function setPostState(post: ForumPostRow, state: ForumState, holdReason: string | null = null): void {
  const d = store();
  d.prepare("UPDATE posts SET state = ?, hold_reason = ? WHERE id = ?").run(state, holdReason, post.id);
  if (post.is_first) d.prepare("UPDATE threads SET state = ? WHERE id = ?").run(state, post.thread_id);
  recount(post.thread_id);
  if (state !== "ok") {
    // Nobody should be sent to a post that is no longer there.
    d.prepare("DELETE FROM notices WHERE post_id = ? AND read = 0 AND kind IN ('reply','mention') AND count = 1").run(post.id);
  }
}

export function deleteForumPost(postId: number, wallet: string): { ok: true; threadGone: boolean } | { ok: false; error: string } {
  const post = getForumPost(postId);
  if (!post || post.state === "deleted" || post.state === "hidden") return { ok: false, error: "not_found" };
  if (post.wallet !== wallet) return { ok: false, error: "forbidden" };
  const thread = getForumThread(post.thread_id)!;
  const keepThread = post.is_first === 1 && thread.replies > 0;
  store().transaction(() => {
    if (keepThread) {
      store().prepare("UPDATE posts SET state = 'deleted', body = '' WHERE id = ?").run(postId);
      // A held thread has no replies, so this one was public and stays so.
      recount(thread.id);
    } else {
      setPostState(post, "deleted");
      store().prepare("UPDATE posts SET body = '' WHERE id = ?").run(postId);
    }
  })();
  return { ok: true, threadGone: post.is_first === 1 && !keepThread };
}

export function setForumLike(
  postId: number,
  viewer: { wallet: string; admin: boolean },
  on: boolean,
  now = Date.now()
): { ok: true; likes: number; audience: ForumAudience } | { ok: false; error: string } {
  const post = getForumPost(postId);
  const thread = post && getForumThread(post.thread_id);
  if (!post || !thread || post.state !== "ok" || thread.state !== "ok") return { ok: false, error: "not_found" };
  if (post.wallet === viewer.wallet) return { ok: false, error: "own_post" };
  if (post.wallet === FORUM_SPACE_WALLET) return { ok: false, error: "forbidden" };
  const d = store();
  const audience: ForumAudience = { wallets: new Set(), everyone: false };
  d.transaction(() => {
    ensureForumUser(viewer.wallet, now);
    if (on) {
      const firstTime = d
        .prepare("INSERT OR IGNORE INTO likes (post_id, wallet, at) VALUES (?, ?, ?)")
        .run(postId, viewer.wallet, now).changes;
      if (!firstTime) d.prepare("UPDATE likes SET active = 1 WHERE post_id = ? AND wallet = ?").run(postId, viewer.wallet);
      if (firstTime) {
        pushNotice({ wallet: post.wallet, kind: "like", threadId: thread.id, postId, actor: viewer.wallet, at: now });
        audience.wallets.add(post.wallet);
      }
    } else {
      d.prepare("UPDATE likes SET active = 0 WHERE post_id = ? AND wallet = ?").run(postId, viewer.wallet);
    }
    if (post.is_first) recount(thread.id);
  })();
  return { ok: true, likes: getForumPost(postId)!.likes, audience };
}

export function setForumFollow(threadId: number, viewer: { wallet: string; admin: boolean }, on: boolean): boolean {
  const thread = getForumThread(threadId);
  if (!thread || !canSeeForumThread(thread, viewer)) return false;
  ensureForumUser(viewer.wallet);
  store()
    .prepare(
      `INSERT INTO follows (thread_id, wallet, following) VALUES (?, ?, ?)
       ON CONFLICT (thread_id, wallet) DO UPDATE SET following = excluded.following`
    )
    .run(threadId, viewer.wallet, on ? 1 : 0);
  return true;
}

// --- moderation ------------------------------------------------------------------------------

export function reportForumPost(
  postId: number,
  wallet: string,
  reason: string,
  opts: { authorIsAdmin: boolean },
  now = Date.now()
): { ok: true; firstReport: boolean; heldNow: boolean } | { ok: false; error: string } {
  const post = getForumPost(postId);
  if (!post || post.state !== "ok") return { ok: false, error: "not_found" };
  if (post.wallet === wallet) return { ok: false, error: "own_post" };
  const d = store();
  return d.transaction((): { ok: true; firstReport: boolean; heldNow: boolean } | { ok: false; error: string } => {
    const today = d.prepare("SELECT COUNT(*) AS n FROM reports WHERE wallet = ? AND at > ?").get(wallet, now - DAY_MS) as { n: number };
    if (today.n >= REPORTS_PER_DAY) return { ok: false, error: "daily_reports" };
    d.prepare("INSERT OR IGNORE INTO reports (post_id, wallet, reason, at) VALUES (?, ?, ?, ?)").run(postId, wallet, reason, now);
    const open = d.prepare("SELECT wallet FROM reports WHERE post_id = ? AND resolved = 0").all(postId) as Array<{ wallet: string }>;
    // Only wallets with standing can take a post down together; anyone can flag one for the team.
    const weight = open.filter((r) => isForumTrusted(r.wallet, now)).length;
    const heldNow = weight >= REPORTS_TO_HOLD && !opts.authorIsAdmin;
    if (heldNow) setPostState(post, "held", "reported");
    return { ok: true, firstReport: open.length === 1, heldNow };
  })();
}

export type ForumReviewRow = ForumPostRow & { title: string; reports: number; report_reasons: string | null };

/** Held posts plus public ones with open reports, oldest first. */
export function listForumReview(limit = 100): ForumReviewRow[] {
  return store()
    .prepare(
      `SELECT p.*, 0 AS likes, 0 AS liked, t.title,
              (SELECT COUNT(*) FROM reports r WHERE r.post_id = p.id AND r.resolved = 0) AS reports,
              (SELECT group_concat(DISTINCT r.reason) FROM reports r WHERE r.post_id = p.id AND r.resolved = 0) AS report_reasons
       FROM posts p JOIN threads t ON t.id = p.thread_id
       WHERE p.state = 'held'
          OR (p.state = 'ok' AND p.id IN (SELECT post_id FROM reports WHERE resolved = 0))
       ORDER BY p.id LIMIT ?`
    )
    .all(limit) as ForumReviewRow[];
}

export function countForumReview(): number {
  return (
    store()
      .prepare(
        `SELECT COUNT(*) AS n FROM posts p WHERE p.state = 'held'
           OR (p.state = 'ok' AND p.id IN (SELECT post_id FROM reports WHERE resolved = 0))`
      )
      .get() as { n: number }
  ).n;
}

export function moderateForumPost(
  postId: number,
  action: "approve" | "hide",
  resolveName: ResolveName,
  now = Date.now()
): { ok: true; audience: ForumAudience } | { ok: false; error: string } {
  const post = getForumPost(postId);
  // A thread stays up when its author blanks the first post, so it must still be possible to hide it.
  const blankedFirst = post?.state === "deleted" && post.is_first === 1 && getForumThread(post.thread_id)?.state === "ok";
  if (!post || (post.state === "deleted" && !(blankedFirst && action === "hide"))) {
    return { ok: false, error: "not_found" };
  }
  const d = store();
  return d.transaction((): { ok: true; audience: ForumAudience } => {
    d.prepare("UPDATE reports SET resolved = 1 WHERE post_id = ?").run(postId);
    let audience: ForumAudience = { wallets: new Set(), everyone: false };
    if (action === "hide") {
      setPostState(post, "hidden");
      return { ok: true, audience };
    }
    const firstTime = post.published_at === null;
    if (firstTime) {
      d.prepare("UPDATE posts SET published_at = ? WHERE id = ?").run(now, postId);
      // Date a thread from when people could first see it, or it would never show up as new.
      if (post.is_first) d.prepare("UPDATE threads SET created_at = ? WHERE id = ?").run(now, post.thread_id);
    }
    setPostState(post, "ok");
    if (firstTime) audience = announcePost(post, resolveName, now);
    audience.wallets.add(post.wallet);
    return { ok: true, audience };
  })();
}

export function updateForumThread(
  threadId: number,
  patch: { pinned?: boolean; locked?: boolean; category?: ForumCategory; status?: ForumStatus | null },
  actor: string,
  now = Date.now()
): { ok: true; audience: ForumAudience } | { ok: false; error: string } {
  const thread = getForumThread(threadId);
  if (!thread) return { ok: false, error: "not_found" };
  const d = store();
  const audience: ForumAudience = { wallets: new Set(), everyone: false };
  d.transaction(() => {
    const status = patch.status === undefined ? thread.status : patch.status;
    d.prepare("UPDATE threads SET pinned = ?, locked = ?, category = ?, status = ? WHERE id = ?").run(
      (patch.pinned ?? Boolean(thread.pinned)) ? 1 : 0,
      (patch.locked ?? Boolean(thread.locked)) ? 1 : 0,
      patch.category ?? thread.category,
      status,
      threadId
    );
    if (!status || status === thread.status || thread.state !== "ok") return;
    const followers = d
      .prepare("SELECT wallet FROM follows WHERE thread_id = ? AND following = 1 AND wallet != ?")
      .all(threadId, actor) as Array<{ wallet: string }>;
    for (const { wallet } of followers) {
      pushNotice({ wallet, kind: "status", threadId, postId: null, actor, at: now });
      audience.wallets.add(wallet);
    }
  })();
  return { ok: true, audience };
}
