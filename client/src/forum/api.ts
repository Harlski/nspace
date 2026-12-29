/** Typed client for `/api/forum/*`, shared by the in-game panel and the `/forum` page. */
import { apiUrl } from "../net/apiBase.js";
import { answerLimit } from "../net/answerLimit.js";

export const FORUM_CATEGORIES = ["news", "general", "ideas", "bugs", "builds"] as const;
export type ForumCategory = (typeof FORUM_CATEGORIES)[number];
export type ForumStatus = "planned" | "done" | "declined";
export type ForumSort = "active" | "new" | "top";
export type ForumState = "ok" | "held" | "hidden" | "deleted";

export const FORUM_TITLE_MAX = 90;
export const FORUM_BODY_MAX = 2000;

export type ForumAuthor = { id: string; name: string; team?: true; me?: true };

export type ForumThread = {
  id: number;
  category: ForumCategory;
  title: string;
  excerpt: string;
  author: ForumAuthor;
  createdAt: number;
  lastPostAt: number;
  lastBy: string;
  replies: number;
  likes: number;
  status: ForumStatus | null;
  pinned: boolean;
  locked: boolean;
  state: ForumState;
  /** Set on the topic of a release: its version. */
  release: string | null;
  following: boolean;
  /** Posts since the viewer last read this thread; 0 when they never opened it. */
  unread: number;
  /** Opened by someone else since the viewer last looked at the forum. */
  isNew: boolean;
};

export type ForumPost = {
  id: number;
  threadId: number;
  first: boolean;
  author: ForumAuthor;
  body: string;
  createdAt: number;
  editedAt: number | null;
  likes: number;
  liked: boolean;
  state: ForumState;
  holdReason?: string;
  canEdit: boolean;
};

export type ForumNotice = {
  id: number;
  kind: "reply" | "mention" | "like" | "status";
  threadId: number;
  postId: number | null;
  title: string;
  status: ForumStatus | null;
  by: string;
  count: number;
  at: number;
  read: boolean;
};

export type ForumSummary = {
  me: ForumAuthor;
  admin: boolean;
  /** Why this wallet cannot post right now, or null. */
  blocked: "muted" | "username_required" | null;
  notifyNew: boolean;
  unread: number;
  notices: ForumNotice[];
  newThreads: { count: number; latest: { id: number; title: string; category: ForumCategory } | null };
  suggested: Array<ForumThread & { why: "category" | "popular" | "new" }>;
  review?: number;
};

export type CardReaction = "love" | "fun" | "unsure" | "no";
export type CardFeeling = { counts: Partial<Record<CardReaction, number>>; mine: CardReaction | null };
export type ReleaseTopic = {
  version: string;
  threadId: number;
  replies: number;
  /** No more comments. Reactions stay open. */
  locked: boolean;
  /** Only cards somebody reacted to. */
  cards: Record<string, CardFeeling>;
};
export type ReleaseCount = { version: string; threadId: number; replies: number; reactions: number };

export type ForumThreadPage = {
  thread: ForumThread;
  posts: ForumPost[];
  page: number;
  pages: number;
  firstUnread: number | null;
  release: ReleaseTopic | null;
};

export type ForumReviewPost = ForumPost & {
  title: string;
  reports: number;
  reportReasons: string[];
  adminPath: string;
};

export type ForumWritten = { threadId: number; postId: number; held: boolean };

export class ForumError extends Error {
  constructor(
    readonly code: string,
    readonly retryAfterMs = 0
  ) {
    super(code);
  }
}

export type ForumListQuery = {
  category?: ForumCategory;
  sort?: ForumSort;
  q?: string;
  only?: "following" | "mine";
  page?: number;
};

export type ForumApi = ReturnType<typeof createForumApi>;

export function forumAvatarUrl(author: ForumAuthor): string {
  return apiUrl(`/api/forum/avatar/${encodeURIComponent(author.id)}`);
}

export function createForumApi(getToken: () => string) {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = getToken();
    let res: Response;
    try {
      res = await fetch(apiUrl(`/api/forum${path}`), {
        method,
        cache: "no-store",
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        // Asking again is safe. Writing again could post twice.
        signal: method === "GET" ? answerLimit() : undefined,
      });
    } catch {
      throw new ForumError("offline");
    }
    const data = (await res.json().catch(() => null)) as
      | (T & { error?: string; retryAfterMs?: number })
      | null;
    if (!res.ok || !data) throw new ForumError(data?.error ?? "internal", data?.retryAfterMs ?? 0);
    return data;
  }

  return {
    signedIn: () => Boolean(getToken()),
    summary: () => call<ForumSummary>("GET", "/summary"),
    threads(q: ForumListQuery) {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(q)) if (v) p.set(k, String(v));
      return call<{ threads: ForumThread[]; total: number; page: number; pages: number }>("GET", `/threads?${p}`);
    },
    /** Without `page` or `post`, opens where the viewer left off. */
    thread(id: number, at?: { page?: number | "last"; post?: number }) {
      const p = new URLSearchParams();
      if (at?.post) p.set("post", String(at.post));
      else if (at?.page) p.set("page", String(at.page));
      return call<ForumThreadPage>("GET", `/threads/${id}?${p}`);
    },
    /** Wallet behind a post's author or an @mention. Signed-in players only. */
    player: (who: { id: string } | { name: string }) =>
      call<{ address: string; name: string }>("GET", `/player?${new URLSearchParams(who)}`),
    similar: (text: string) =>
      call<{ threads: Array<{ id: number; title: string; replies: number; status: ForumStatus | null }> }>(
        "GET",
        `/similar?q=${encodeURIComponent(text)}`
      ),
    createThread: (t: { category: ForumCategory; title: string; body: string }) =>
      call<ForumWritten>("POST", "/threads", t),
    reply: (threadId: number, body: string) =>
      call<ForumWritten>("POST", `/threads/${threadId}/posts`, { body }),
    edit: (postId: number, patch: { body: string; title?: string }) =>
      call<ForumWritten>("PATCH", `/posts/${postId}`, patch),
    remove: (postId: number) => call<{ threadGone: boolean }>("DELETE", `/posts/${postId}`),
    like: (postId: number, on: boolean) => call<{ likes: number }>("POST", `/posts/${postId}/like`, { on }),
    report: (postId: number, reason: "spam" | "abuse" | "other") =>
      call<object>("POST", `/posts/${postId}/report`, { reason }),
    follow: (threadId: number, on: boolean) => call<object>("POST", `/threads/${threadId}/follow`, { on }),
    markRead: (threadId: number, postId: number) =>
      call<{ unread: number }>("POST", `/threads/${threadId}/read`, { postId }),
    /** The viewer has looked at the topic list; `notices` also clears their updates. */
    markSeen: (notices = false) => call<{ unread: number }>("POST", "/seen", { notices }),
    setNotifyNew: (notifyNew: boolean) => call<object>("PUT", "/prefs", { notifyNew }),
    releases: () => call<{ releases: ReleaseCount[] }>("GET", "/releases"),
    release: (version: string) => call<ReleaseTopic>("GET", `/releases/${encodeURIComponent(version)}`),
    /** One reaction per card; null takes it back. */
    react: (version: string, card: string, reaction: CardReaction | null) =>
      call<CardFeeling>("PUT", `/releases/${encodeURIComponent(version)}/cards/${encodeURIComponent(card)}/reaction`, { reaction }),
    review: () => call<{ posts: ForumReviewPost[] }>("GET", "/review"),
    moderate: (postId: number, action: "approve" | "hide") =>
      call<object>("POST", `/posts/${postId}/moderate`, { action }),
    updateThread: (
      threadId: number,
      patch: { pinned?: boolean; locked?: boolean; category?: ForumCategory; status?: ForumStatus | null }
    ) => call<object>("PATCH", `/threads/${threadId}`, patch),
  };
}
