/**
 * The full forum at `/forum`. Same data, words and pieces as the in-game panel, plus everything
 * that needs room: search, filters, editing, reporting, and the team's tools.
 *
 *   /forum            all topics        /forum/c/<category>   one category
 *   /forum/t/<id>     a topic           /forum/new            start one
 *   /forum/updates    your updates      /forum/review         held and reported posts (team)
 *
 * `/forum/t/<id>?about=<card>` starts a comment on one card of a release.
 */
import "../mainSiteClient.css";
import "./forum.css";
import "./page.css";
import { getSharedTranslator, t } from "@nspace/i18n";
import "@nspace/i18n/all";
import { bootstrapClientI18n } from "../i18n/bootstrap.js";
import { mainSiteWalletLogin, renderMainSiteTopbar } from "../ui/analyticsTopbar.js";
import { readMainSiteSession } from "../ui/mainSiteAuthKeys.js";
import { GAME_UPDATES } from "../updates/data.js";
import { openUpdate } from "../updates/viewer.js";
import {
  createForumApi,
  FORUM_CATEGORIES,
  type ForumCategory,
  type ForumPost,
  type ForumSort,
  type ForumStatus,
  type ForumSummary,
  type ForumThread,
} from "./api.js";
import { releaseCards, writeAbout, type CardFeedback } from "./cards.js";
import { quoteForReply } from "./text.js";
import {
  avatar,
  bodyEl,
  categoryName,
  categoryTag,
  createComposer,
  createTopicForm,
  emptyState,
  errorText,
  forumThreadPath,
  h,
  icon,
  likeButton,
  noticeText,
  skeleton,
  statusTag,
  threadFlag,
  threadMeta,
  threadTitle,
  timeEl,
  type Composer,
} from "./view.js";

bootstrapClientI18n();
document.documentElement.lang = getSharedTranslator().getLocale();

const REFRESH_MS = 60_000;

const api = createForumApi(readMainSiteSession);

const root = document.getElementById("forum")!;
const side = h("aside.fm-side");
const content = h("div.fm-content");
root.append(side, content);

let summary: ForumSummary | null = null;
let seq = 0;
/** Quiet reload of the current view, or null while the player is in the middle of something. */
let refreshView: (() => Promise<void>) | null = null;

const signIn = (): void => {
  void mainSiteWalletLogin("forum").catch(() => {});
};

// --- routing ---------------------------------------------------------------------------------

function go(href: string, replace = false): void {
  history[replace ? "replaceState" : "pushState"](null, "", href);
  void render();
}

/** Plain links everywhere, so middle-click and "open in new tab" work; ordinary clicks stay here. */
root.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element).closest("a");
  if (!a || a.target || a.origin !== location.origin || !/^\/forum(\/|$)/.test(a.pathname)) return;
  e.preventDefault();
  go(a.pathname + a.search + a.hash);
});
window.addEventListener("popstate", () => void render());

type ListState = { category: ForumCategory | null; sort: ForumSort; q: string; only: "" | "following" | "mine"; page: number };

function listHref(s: Partial<ListState>): string {
  const p = new URLSearchParams();
  if (s.sort && s.sort !== "active") p.set("sort", s.sort);
  if (s.q) p.set("q", s.q);
  if (s.only) p.set("only", s.only);
  if (s.page && s.page > 1) p.set("page", String(s.page));
  const query = p.toString();
  return `/forum${s.category ? `/c/${s.category}` : ""}${query ? `?${query}` : ""}`;
}

async function render(): Promise<void> {
  const mine = ++seq;
  const stale = (): boolean => mine !== seq;
  refreshView = null;
  const [, , area = "", arg = ""] = location.pathname.split("/");
  const q = new URLSearchParams(location.search);
  document.title = `${t("forum.title")} · Nimiq Space`;
  try {
    if (area === "t" && Number(arg) > 0) {
      renderSide(null);
      await renderThread(Number(arg), q, stale);
    } else if (area === "new") {
      renderSide(null);
      renderNew(q.get("c"));
    } else if (area === "updates") {
      renderSide({ category: null, only: "", updates: true });
      renderUpdates();
    } else if (area === "review") {
      renderSide(null);
      await renderReview(stale);
    } else {
      const category = area === "c" ? (FORUM_CATEGORIES.find((c) => c === arg) ?? null) : null;
      const sort = q.get("sort");
      const only = q.get("only");
      const state: ListState = {
        category,
        sort: sort === "new" || sort === "top" ? sort : "active",
        q: q.get("q") ?? "",
        only: only === "following" || only === "mine" ? only : "",
        page: Number(q.get("page")) || 1,
      };
      renderSide(state);
      await renderList(state, stale);
    }
  } catch (err) {
    if (stale()) return;
    content.replaceChildren(
      emptyState(errorText(err), h("a.fm-btn", { href: "/forum" }, t("forum.backToTopics")))
    );
  }
}

async function loadSummary(): Promise<void> {
  if (!api.signedIn()) return;
  summary = await api.summary().catch(() => summary);
}

// --- sidebar ---------------------------------------------------------------------------------

function renderSide(at: { category: ForumCategory | null; only: string; updates?: boolean } | null): void {
  const link = (href: string, label: string, current: boolean, o: { cat?: string; count?: number } = {}): HTMLElement =>
    h(
      "a.fm-side__link",
      { href, "aria-current": current ? "page" : undefined, "data-cat": o.cat, "data-unread": Boolean(o.count) },
      o.cat ? h("span.fm-cat", null, label) : h("span", null, label),
      o.count ? h("span.fm-side__count", null, String(o.count)) : null
    );
  // On a phone the topic itself comes first; "All topics" leads back here.
  side.classList.toggle("fm-side--aside", !at);
  const all = Boolean(at && !at.category && !at.only && !at.updates);
  side.replaceChildren(
    h("a.fm-btn.fm-btn--primary.fm-side__new", { href: `/forum/new${at?.category ? `?c=${at.category}` : ""}` }, icon("plus", 16), t("forum.newTopic")),
    h(
      "nav.fm-side__nav",
      { "aria-label": t("forum.title") },
      link("/forum", t("forum.allTopics"), all),
      ...FORUM_CATEGORIES.map((c) => link(`/forum/c/${c}`, categoryName(c), at?.category === c, { cat: c })),
      ...(summary
        ? [
            h("hr"),
            link("/forum/updates", t("forum.section.updates"), Boolean(at?.updates), { count: summary.unread }),
            link(listHref({ only: "following" }), t("forum.following"), at?.only === "following"),
            link(listHref({ only: "mine" }), t("forum.myTopics"), at?.only === "mine"),
          ]
        : []),
      ...(summary?.admin ? [link("/forum/review", "Review", location.pathname === "/forum/review", { count: summary.review })] : [])
    )
  );
}

// --- topic list ------------------------------------------------------------------------------

function threadRow(th: ForumThread): HTMLElement {
  return h(
    "a.fm-topic",
    { href: forumThreadPath(th.id), "data-unread": Boolean(th.unread || th.isNew) },
    avatar(th.author, 36),
    h(
      "div.fm-topic__main",
      null,
      h("div.fm-row__title", null, ...threadTitle(th), statusTag(th.status), threadFlag(th)),
      th.excerpt ? h("p.fm-topic__excerpt", null, th.excerpt) : null,
      h("div.fm-meta", null, ...threadMeta(th), th.likes ? h("span.fm-num", null, icon("heart", 13), String(th.likes)) : null)
    )
  );
}

function pager(page: number, pages: number, href: (page: number) => string): HTMLElement | null {
  if (pages <= 1) return null;
  return h(
    "nav.fm-pager",
    { "aria-label": t("forum.pages") },
    page > 1 ? h("a.fm-btn", { href: href(page - 1) }, t("forum.previous")) : h("span"),
    h("span", null, `${page} / ${pages}`),
    page < pages ? h("a.fm-btn", { href: href(page + 1) }, t("forum.next")) : h("span")
  );
}

async function renderList(s: ListState, stale: () => boolean): Promise<void> {
  const search = h("input.fm-input", {
    type: "search",
    value: s.q,
    placeholder: t("forum.search"),
    "aria-label": t("forum.search"),
    enterKeyHint: "search",
  });
  const form = h(
    "form.fm-search",
    {
      role: "search",
      onsubmit: (e: Event) => {
        e.preventDefault();
        go(listHref({ ...s, q: search.value.trim(), page: 1 }));
      },
    },
    icon("search", 17),
    search
  );
  // The native clear button should bring the topics back without pressing Enter.
  search.addEventListener("search", () => {
    if (!search.value && s.q) go(listHref({ ...s, q: "", page: 1 }));
  });
  const sorts = h(
    "nav.fm-tabs",
    { "aria-label": t("forum.sort") },
    ...(["active", "new", "top"] as const).map((sort) =>
      h("a.fm-tab", { href: listHref({ ...s, sort, page: 1 }), "aria-current": sort === s.sort ? "true" : undefined }, t(`forum.sort.${sort}`))
    )
  );
  const heading = s.category
    ? categoryName(s.category)
    : t(s.only === "following" ? "forum.following" : s.only === "mine" ? "forum.myTopics" : "forum.title");
  const list = h("div.fm-topics", null, skeleton(6));
  content.replaceChildren(h("div.fm-bar", null, h("h1", null, heading), form), sorts, list);
  window.scrollTo(0, 0);

  const load = async (): Promise<void> => {
    const out = await api.threads({ category: s.category ?? undefined, sort: s.sort, q: s.q, only: s.only || undefined, page: s.page });
    if (stale()) return;
    const empty = s.q
      ? t("forum.empty.search")
      : s.only === "following"
        ? t("forum.empty.following")
        : t("forum.empty.all");
    const pages = pager(out.page, out.pages, (page) => listHref({ ...s, page }));
    list.replaceChildren(...(out.threads.length ? out.threads.map(threadRow) : [emptyState(empty)]), ...(pages ? [pages] : []));
  };
  await load();
  if (stale()) return;
  refreshView = load;
  // Rows keep their "New" flags for this visit; the in-game dot is what gets cleared.
  if (summary?.newThreads.count) {
    summary.newThreads = { count: 0, latest: null };
    void api.markSeen().catch(() => {});
  }
}

// --- updates ---------------------------------------------------------------------------------

function renderUpdates(): void {
  if (!summary) {
    content.replaceChildren(emptyState(t("forum.error.sign_in"), h("button.fm-btn.fm-btn--primary", { onclick: signIn }, t("forum.signIn"))));
    return;
  }
  const s = summary;
  const toggle = h("input", {
    type: "checkbox",
    checked: s.notifyNew,
    onchange: async () => {
      const on = toggle.checked;
      s.notifyNew = on;
      await api.setNotifyNew(on).catch(() => {
        s.notifyNew = toggle.checked = !on;
      });
    },
  });
  content.replaceChildren(
    h(
      "div.fm-bar",
      null,
      h("h1", null, t("forum.section.updates")),
      s.unread > 0 &&
        h(
          "button.fm-btn",
          {
            onclick: async () => {
              await api.markSeen(true).catch(() => {});
              await loadSummary();
              void render();
            },
          },
          t("forum.markAllRead")
        )
    ),
    h("label.fm-toggle", null, toggle, h("span", null, t("forum.notifyNew"))),
    h(
      "div.fm-topics",
      null,
      ...(s.notices.length
        ? s.notices.map((n) =>
            h(
              "a.fm-topic.fm-row--notice",
              { href: forumThreadPath(n.threadId, n.postId), "data-unread": !n.read },
              h(
                "div.fm-topic__main",
                null,
                h("div.fm-row__title", null, h("span", null, noticeText(n))),
                h("div.fm-meta", null, h("span.fm-row__in", null, n.title), timeEl(n.at))
              )
            )
          )
        : [emptyState(t("forum.empty.updates"))])
    )
  );
  refreshView = async () => renderUpdates();
}

// --- new topic -------------------------------------------------------------------------------

function renderNew(category: string | null): void {
  const back = h("a.fm-back", { href: "/forum" }, icon("back", 16), t("forum.backToTopics"));
  if (!summary) {
    content.replaceChildren(back, emptyState(t("forum.error.sign_in"), h("button.fm-btn.fm-btn--primary", { onclick: signIn }, t("forum.signIn"))));
    return;
  }
  if (summary.blocked) {
    content.replaceChildren(back, emptyState(t(`forum.error.${summary.blocked}`)));
    return;
  }
  content.replaceChildren(
    back,
    h("h1", null, t("forum.newTopic")),
    createTopicForm({
      api,
      admin: summary.admin,
      category: FORUM_CATEGORIES.find((c) => c === category) ?? null,
      onOpenThread: (id) => go(forumThreadPath(id)),
      onPosted: (w) => go(forumThreadPath(w.threadId), true),
    })
  );
}

// --- one topic -------------------------------------------------------------------------------

/** First press asks, second press does it. Backs out by itself. */
function confirmButton(label: string, ask: string, run: () => Promise<void>): HTMLElement {
  let armed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const btn = h("button.fm-act", null, label);
  const reset = (): void => {
    armed = false;
    btn.textContent = label;
    btn.classList.remove("fm-act--danger");
  };
  btn.addEventListener("click", async () => {
    clearTimeout(timer);
    if (!armed) {
      armed = true;
      btn.textContent = ask;
      btn.classList.add("fm-act--danger");
      timer = setTimeout(reset, 4000);
      return;
    }
    btn.disabled = true;
    try {
      await run();
    } catch (err) {
      reset();
      btn.textContent = errorText(err);
    }
    btn.disabled = false;
  });
  return btn;
}

function reportControl(postId: number): HTMLElement {
  const wrap = h("span.fm-report");
  const closed = (): void => wrap.replaceChildren(h("button.fm-act", { onclick: open }, t("forum.report")));
  const open = (): void =>
    wrap.replaceChildren(
      ...(["spam", "abuse", "other"] as const).map((reason) =>
        h(
          "button.fm-act",
          {
            onclick: async () => {
              const said = await api.report(postId, reason).then(() => t("forum.reported"), errorText);
              wrap.replaceChildren(h("span.fm-act", { role: "status" }, said));
            },
          },
          t(`forum.report.${reason}`)
        )
      ),
      h("button.fm-act", { onclick: closed }, t("common.cancel"))
    );
  closed();
  return wrap;
}

/** Team-only controls for a topic. English, like the rest of the admin tools. */
function teamTools(th: ForumThread, reload: () => Promise<void>): HTMLElement {
  const note = h("span.fm-error", { role: "status" });
  const set = async (patch: Parameters<typeof api.updateThread>[1]): Promise<void> => {
    try {
      await api.updateThread(th.id, patch);
      await reload();
    } catch (err) {
      note.textContent = errorText(err);
    }
  };
  const select = (label: string, value: string, options: Array<[string, string]>, pick: (v: string) => void): HTMLElement => {
    const el = h("select", { "aria-label": label }, ...options.map(([v, text]) => h("option", { value: v, selected: v === value }, text)));
    el.addEventListener("change", () => pick(el.value));
    return el;
  };
  return h(
    "div.fm-teamtools",
    null,
    h("button.fm-btn", { onclick: () => void set({ pinned: !th.pinned }) }, th.pinned ? "Unpin" : "Pin"),
    h("button.fm-btn", { onclick: () => void set({ locked: !th.locked }) }, th.locked ? "Unlock" : "Lock"),
    select(
      "Status",
      th.status ?? "",
      [
        ["", "No status"],
        ["planned", "Planned"],
        ["done", "Done"],
        ["declined", "Declined"],
      ],
      (v) => void set({ status: (v || null) as ForumStatus | null })
    ),
    select(
      "Category",
      th.category,
      FORUM_CATEGORIES.map((c) => [c, categoryName(c)]),
      (v) => void set({ category: v as ForumCategory })
    ),
    note
  );
}

async function renderThread(id: number, q: URLSearchParams, stale: () => boolean): Promise<void> {
  content.replaceChildren(skeleton(5));
  const linked = Number(/^#p(\d+)$/.exec(location.hash)?.[1]) || undefined;
  const wanted = Number(q.get("page")) || undefined;
  let data = await api.thread(id, linked ? { post: linked } : { page: wanted });
  if (stale()) return;

  // A release shows its cards instead of its first post. A page older than the release shows the post.
  const topic = data.release;
  const update = topic && GAME_UPDATES.find((u) => u.version === topic.version);

  let editing = false;
  let composer: Composer | null = null;
  const feedback: CardFeedback = {
    api,
    signIn,
    comment: (_topic, card) => {
      replyBox.scrollIntoView({ block: "center" });
      if (update && composer) writeAbout(composer, update, card);
    },
  };
  const cards =
    update && topic
      ? releaseCards({ update, topic, feedback, openCard: (start) => openUpdate(update, { parent: document.body, start, dim: true, feedback }) })
      : "";
  const empty = h("p.cl__empty", null, t("updates.firstComment"));
  const head = h("header.fm-topic-head");
  const posts = h("div.fm-posts");
  const pages = h("div");
  const replyBox = h("div.fm-replybox");

  const reload = async (at?: { post: number }): Promise<void> => {
    const next = await api.thread(id, at ?? { page: data.page });
    if (stale()) return;
    data = next;
    draw(false);
  };

  function actions(p: ForumPost, article: HTMLElement): HTMLElement {
    const admin = summary?.admin ?? false;
    const own = Boolean(p.author.me);
    const link = `${location.origin}${forumThreadPath(id, p.id)}`;
    const copy = h("button.fm-act", null, t("forum.copyLink"));
    copy.addEventListener("click", async () => {
      const ok = await navigator.clipboard.writeText(link).then(() => true, () => false);
      copy.textContent = ok ? t("forum.copied") : link;
    });
    return h(
      "div.fm-post__acts",
      null,
      p.state === "ok" &&
        likeButton({ likes: p.likes, liked: p.liked, own, signedIn: api.signedIn(), set: (on) => api.like(p.id, on) }),
      p.state === "ok" &&
        composer &&
        h("button.fm-act", { onclick: () => composer!.insert(quoteForReply(p.author.name, p.body)) }, icon("reply", 16), t("forum.quote")),
      p.state === "ok" && copy,
      p.canEdit && h("button.fm-act", { onclick: () => edit(p, article) }, t("forum.edit")),
      p.canEdit &&
        confirmButton(t("forum.delete"), t("forum.deleteConfirm"), async () => {
          const out = await api.remove(p.id);
          if (out.threadGone) go("/forum", true);
          else await reload();
        }),
      p.state === "ok" && api.signedIn() && !own && !admin && reportControl(p.id),
      admin &&
        (p.state === "held" || p.state === "hidden") &&
        h("button.fm-act", { onclick: () => void api.moderate(p.id, "approve").then(() => reload()).catch(() => {}) }, "Approve"),
      admin &&
        !own &&
        (p.state === "ok" || p.state === "held") &&
        confirmButton("Hide", p.first ? "Hide the whole topic?" : "Hide this post?", async () => {
          await api.moderate(p.id, "hide");
          await reload();
        })
    );
  }

  function edit(p: ForumPost, article: HTMLElement): void {
    editing = true;
    const done = (): void => {
      editing = false;
      draw(false);
    };
    const title = p.first
      ? h("input.fm-input", { type: "text", value: data.thread.title, "aria-label": t("forum.new.title"), maxLength: 90 })
      : null;
    const box = createComposer({
      draft: null,
      initial: p.body,
      placeholder: t("forum.new.body"),
      sendLabel: t("forum.save"),
      onCancel: done,
      send: async (body) => {
        await api.edit(p.id, { body, ...(title ? { title: title.value } : {}) });
        editing = false;
        await reload();
      },
    });
    article.querySelector(".fm-post__content")!.replaceChildren(...(title ? [title] : []), box.root);
    box.focus();
  }

  function postNode(p: ForumPost): HTMLElement {
    const article = h("article.fm-post", { id: `p${p.id}`, "data-state": p.state });
    article.append(
      avatar(p.author, 40),
      h(
        "div.fm-post__main",
        null,
        h(
          "header.fm-post__head",
          null,
          h("b", null, p.author.name),
          p.author.team && h("span.fm-team", null, t("forum.team")),
          h("a.fm-post__when", { href: forumThreadPath(id, p.id) }, timeEl(p.createdAt)),
          p.editedAt ? h("span.fm-post__when", null, t("forum.edited")) : null
        ),
        h(
          "div.fm-post__content",
          null,
          p.state === "deleted" ? h("p.fm-gone", null, t("forum.state.deleted")) : bodyEl(p.body),
          p.state === "held" && h("p.fm-held", null, t("forum.heldNote"), p.holdReason ? ` (${p.holdReason})` : ""),
          p.state === "hidden" && h("p.fm-held", null, t("forum.state.hidden")),
          p.state !== "deleted" && actions(p, article)
        )
      )
    );
    return article;
  }

  function draw(first: boolean): void {
    const th = data.thread;
    document.title = `${th.title} · ${t("forum.title")} · Nimiq Space`;
    const follow = h(
      "button.fm-act.fm-follow",
      {
        "aria-pressed": String(th.following),
        onclick: async () => {
          const on = !th.following;
          await api.follow(id, on).then(() => (th.following = on), () => {});
          if (!editing) draw(false);
        },
      },
      icon("bell", 16),
      t(th.following ? "forum.following" : "forum.follow")
    );
    head.replaceChildren(
      h("h1", null, ...threadTitle(th)),
      h(
        "div.fm-meta",
        null,
        h("a", { href: `/forum/c/${th.category}` }, categoryTag(th.category)),
        statusTag(th.status),
        h("span", null, t(update ? "updates.commentCount" : "forum.replyCount", { count: th.replies })),
        api.signedIn() && th.state === "ok" ? follow : null
      ),
      // Locking a release also changes the rows below its cards.
      ...(summary?.admin ? [teamTools(th, () => (update ? render() : reload()))] : [])
    );
    posts.replaceChildren(
      ...data.posts.filter((p) => !(update && p.first)).flatMap((p) =>
        p.id === data.firstUnread ? [h("div.fm-newline", null, h("span", null, t("forum.newFlag"))), postNode(p)] : [postNode(p)]
      )
    );
    empty.hidden = !update || data.thread.locked || posts.childElementCount > 0;
    const nav = pager(data.page, data.pages, (page) => `/forum/t/${id}?page=${page}`);
    pages.replaceChildren(...(nav ? [nav] : []));
    if (!first) return;
    const target = linked ? document.getElementById(`p${linked}`) : posts.querySelector(".fm-newline");
    if (target) target.scrollIntoView({ block: "center" });
    else window.scrollTo(0, 0);
    if (linked) target?.classList.add("fm-post--linked");
  }

  function drawReplyBox(): void {
    const th = data.thread;
    composer = null;
    if (th.locked && !summary?.admin) {
      replyBox.replaceChildren(h("p.fm-notice", null, t("forum.lockedNote")));
    } else if (!summary) {
      replyBox.replaceChildren(h("button.fm-btn.fm-btn--primary", { onclick: signIn }, t("forum.signInToReply")));
    } else if (summary.blocked) {
      replyBox.replaceChildren(h("p.fm-notice", null, t(`forum.error.${summary.blocked}`)));
    } else if (th.state !== "ok") {
      replyBox.replaceChildren();
    } else {
      composer = createComposer({
        draft: `reply-${id}`,
        placeholder: t(update ? "updates.ask" : "forum.replyPlaceholder"),
        sendLabel: t(update ? "updates.comment" : "forum.reply"),
        send: async (text) => {
          const w = await api.reply(id, text);
          await reload({ post: w.postId });
          document.getElementById(`p${w.postId}`)?.scrollIntoView({ block: "center" });
        },
      });
      replyBox.replaceChildren(composer.root);
    }
  }

  const markRead = (): void => {
    const last = data.posts[data.posts.length - 1];
    if (!last || !api.signedIn()) return;
    void api
      .markRead(id, last.id)
      .then(loadSummary)
      .then(() => {
        if (!stale()) renderSide(null);
      })
      .catch(() => {});
  };

  drawReplyBox();
  content.replaceChildren(h("a.fm-back", { href: "/forum" }, icon("back", 16), t("forum.backToTopics")), head, cards, posts, empty, pages, replyBox);
  draw(true);
  const about = update?.cards.find((c) => c.id === q.get("about"));
  if (topic && about) {
    // Once: a reload must not start another comment.
    history.replaceState(null, "", forumThreadPath(id));
    feedback.comment(topic, about);
  }
  markRead();
  refreshView = async () => {
    if (editing) return;
    const before = data.posts.length;
    const next = await api.thread(id, { page: data.page });
    if (stale() || editing) return;
    if (next.posts.length === before && next.pages === data.pages && next.thread.likes === data.thread.likes) return;
    data = { ...next, firstUnread: next.firstUnread ?? data.firstUnread };
    draw(false);
    markRead();
  };
}

// --- team review -----------------------------------------------------------------------------

async function renderReview(stale: () => boolean): Promise<void> {
  content.replaceChildren(skeleton(4));
  const { posts } = await api.review();
  if (stale()) return;
  const act = async (id: number, action: "approve" | "hide", row: HTMLElement): Promise<void> => {
    try {
      await api.moderate(id, action);
      row.remove();
      await loadSummary();
      renderSide(null);
    } catch (err) {
      row.append(h("p.fm-error", null, errorText(err)));
    }
  };
  content.replaceChildren(
    h("div.fm-bar", null, h("h1", null, "Review")),
    ...(posts.length
      ? posts.map((p) => {
          const row = h("article.fm-review");
          row.append(
            h(
              "div.fm-meta",
              null,
              h("a", { href: forumThreadPath(p.threadId, p.id) }, p.title),
              h("b", null, p.author.name),
              timeEl(p.createdAt),
              h("span", null, p.state),
              p.holdReason ? h("span.fm-flag", null, p.holdReason) : null,
              p.reports ? h("span.fm-flag", null, `${p.reports} ${p.reports === 1 ? "report" : "reports"}: ${p.reportReasons.join(", ")}`) : null
            ),
            bodyEl(p.body),
            h(
              "div.fm-review__acts",
              null,
              h("button.fm-btn.fm-btn--primary", { onclick: () => void act(p.id, "approve", row) }, p.state === "ok" ? "Keep" : "Approve"),
              h("button.fm-btn", { onclick: () => void act(p.id, "hide", row) }, "Hide"),
              h("a.fm-linkbtn", { href: p.adminPath, target: "_blank", rel: "noopener" }, "Player page (mute)")
            )
          );
          return row;
        })
      : [emptyState("Nothing to review.")])
  );
}

// --- start -----------------------------------------------------------------------------------

async function quietRefresh(): Promise<void> {
  if (document.hidden) return;
  await loadSummary();
  const run = refreshView;
  await run?.().catch(() => {});
}
setInterval(() => void quietRefresh(), REFRESH_MS);
document.addEventListener("visibilitychange", () => void quietRefresh());

void renderMainSiteTopbar("forum", { onLoginClick: signIn });
void loadSummary().then(render);
