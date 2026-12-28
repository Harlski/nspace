/**
 * The forum inside the game: a button in the Bottom Bar, a short "what's new" nudge, and a
 * compact panel to read, reply and open a topic. Anything bigger opens `/forum` in a new tab, so
 * the game keeps running.
 *
 * Non-modal on desktop: the player can keep walking and chatting with it open. On phones it is a
 * bottom sheet that rides above the keyboard (CSS in `forum.css`).
 */
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import "./forum.css";
import { getSharedTranslator, t } from "@nspace/i18n";
import {
  createForumApi,
  type ReleaseCount,
  type ForumNotice,
  type ForumPost,
  type ForumSummary,
  type ForumThread,
  type ForumThreadPage,
} from "./api.js";
import { releaseCards, writeAbout, type CardFeedback } from "./cards.js";
import {
  avatar,
  bodyEl,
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
import { quoteForReply } from "./text.js";
import type { OverlayBackStack } from "../ui/overlayBackStack.js";
import { updateSummary, type GameUpdate, type UpdateCard } from "../updates/collect.js";
import { GAME_UPDATES } from "../updates/data.js";
import { isUpdateNew, markUpdateSeen, onUpdateSeen } from "../updates/seen.js";
import { updateDate } from "../updates/viewer.js";

/** Fallback for a missed socket nudge; live updates come through {@link ForumPanel.onActivity}. */
const POLL_MS = 180_000;
const NUDGE_MS = 8_000;
/** A new topic reaches every client at once; spread their refetches over this window. */
const SPREAD_MS = 8_000;

type HomeTab = "you" | "latest" | "updates";
type View = { name: "home"; tab: HomeTab } | { name: "thread"; id: number; post?: number; about?: UpdateCard } | { name: "new" };

export type ForumPanel = {
  button: HTMLButtonElement;
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  /** Signed-in session token, or "" for guests: the button hides and nothing is fetched. */
  setToken: (token: string) => void;
  /** Socket nudge that something here concerns this player. */
  onActivity: (a: { newThread: boolean }) => void;
  /** An unread reply to a private message to the team. */
  setPrivateUnread: (unread: boolean) => void;
  /** For the cards of a release shown outside the panel: react as this player, comment in the panel. */
  feedback: CardFeedback;
  /** Total worth showing outside the panel, e.g. on the Player Menu row. */
  onUnreadChange: (fn: (unread: boolean) => void) => void;
  destroy: () => void;
};

export function createForumPanel(o: {
  parent: HTMLElement;
  /** Where the button and nudge go: the Forum place in the Bottom Bar. */
  buttonSlot: HTMLElement;
  openPrivate: () => void;
  /** Shows the cards of a release on top of the panel, from the card at `start`. */
  openUpdate: (update: GameUpdate, start?: number) => void;
  /** Shows a player's profile card on top of the panel. */
  openProfile: (address: string, name: string) => void;
  /** Lets the phone back button step back and close instead of leaving the game. */
  overlayBack?: OverlayBackStack;
}): ForumPanel {
  let token = "";
  const api = createForumApi(() => token);

  // --- button and nudge ----------------------------------------------------------------------

  const badge = h("span.fm-badge", { hidden: true });
  const buttonLabel = h("span.hud-bar-btn__label", null, t("forum.title"));
  const button = h("button.fm-hud-btn.hud-bar-btn", { hidden: true, "aria-haspopup": "dialog", "aria-expanded": "false" }, h("span.fm-hud-btn__icon", null, icon("forum", 20), badge), buttonLabel);
  const nudge = h("button.fm-nudge", { hidden: true });
  const slot = h("div.fm-hud", null, nudge, button);
  o.buttonSlot.append(slot);

  const root = h("section.fm-panel.fm-scope", { hidden: true, role: "dialog", "aria-label": t("forum.title") });
  const backBtn = h("button.fm-iconbtn", { onclick: () => goBack() }, icon("back"));
  const heading = h("h2.fm-panel__title");
  const fullLink = h("a.fm-iconbtn", { target: "_blank", rel: "noopener" }, icon("expand"));
  const closeBtn = h("button.fm-iconbtn", { onclick: () => close() }, icon("close"));
  const header = h("header.fm-panel__head", null, backBtn, heading, fullLink, closeBtn);
  const main = h("div.fm-panel__main");
  const foot = h("footer.fm-panel__foot");
  root.append(header, main, foot);
  o.parent.append(root);

  let summary: ForumSummary | null = null;
  let privateUnread = false;
  let view: View = { name: "home", tab: "you" };
  let backTo: View = view;
  /** Bumped on every navigation so a slow response cannot draw over a newer view. */
  let seq = 0;
  let unreadChanged: (unread: boolean) => void = () => {};
  /** What the player was last nudged about, so a refetch does not repeat itself. */
  let nudgedNotice = 0;
  let nudgedThread = 0;
  let nudgeTimer: ReturnType<typeof setTimeout> | undefined;
  let spreadTimer: ReturnType<typeof setTimeout> | undefined;
  let openThread: { refresh: () => Promise<void>; writeAbout?: (card: UpdateCard) => void } | null = null;
  const feedback: CardFeedback = {
    api,
    comment: ({ threadId }, card) => {
      if (isOpen() && view.name === "thread" && view.id === threadId && openThread?.writeAbout) {
        openThread.writeAbout(card);
        return;
      }
      // Back leads to the other releases.
      if (!isOpen()) view = { name: "home", tab: "updates" };
      openAt({ name: "thread", id: threadId, about: card });
    },
  };

  const isOpen = (): boolean => !root.hidden;
  /** The newest release, while this player has not looked at it. */
  const newUpdate = (): GameUpdate | null => {
    const latest = GAME_UPDATES[0];
    return token && latest && isUpdateNew(latest.version) ? latest : null;
  };

  function syncBadge(): void {
    const count = (summary?.unread ?? 0) + (privateUnread ? 1 : 0);
    const fresh = summary?.newThreads.count ?? 0;
    const update = newUpdate();
    badge.hidden = !count && !fresh && !update;
    // A number is about you. A plain dot only says there is something new to read.
    badge.textContent = count ? (count > 9 ? "9+" : String(count)) : "";
    badge.classList.toggle("fm-badge--dot", !count);
    const label = count
      ? t("forum.button.unread", { count })
      : update
        ? t("updates.whatsNew", { version: update.version })
        : fresh
          ? t("forum.button.new", { count: fresh })
          : t("forum.title");
    button.setAttribute("aria-label", label);
    button.title = label;
    buttonLabel.textContent = t("forum.title");
    unreadChanged(count > 0 || fresh > 0 || update !== null);
    root.querySelector(".fm-tab--updates")?.toggleAttribute("data-unread", update !== null);
  }

  function showNudge(text: string, topic: string | null, go: () => void): void {
    clearTimeout(nudgeTimer);
    nudge.replaceChildren(h("span", null, text), ...(topic ? [h("small", null, topic)] : []));
    nudge.onclick = () => {
      hideNudge();
      go();
    };
    nudge.hidden = false;
    nudgeTimer = setTimeout(hideNudge, NUDGE_MS);
  }
  function hideNudge(): void {
    clearTimeout(nudgeTimer);
    nudge.hidden = true;
  }

  function maybeNudge(): void {
    if (!summary || isOpen()) return;
    const n = summary.notices.find((x) => !x.read);
    const latest = summary.newThreads.latest;
    if (n && n.at > nudgedNotice) {
      nudgedNotice = n.at;
      if (latest) nudgedThread = Math.max(nudgedThread, latest.id);
      if (summary.unread > 1) showNudge(t("forum.button.unread", { count: summary.unread }), null, () => open());
      else showNudge(noticeText(n), n.title, () => openAt({ name: "thread", id: n.threadId, post: n.postId ?? undefined }));
    } else if (latest && latest.id > nudgedThread) {
      nudgedThread = latest.id;
      const { count } = summary.newThreads;
      if (count > 1) showNudge(t("forum.button.new", { count }), null, () => open());
      else showNudge(t("forum.nudge.topic", { title: latest.title }), null, () => openAt({ name: "thread", id: latest.id }));
    }
  }

  async function refresh(opts: { nudge: boolean }): Promise<void> {
    if (!token) return;
    const asked = token;
    const next = await api.summary().catch(() => null);
    if (!next || asked !== token) return;
    summary = next;
    syncBadge();
    if (opts.nudge) maybeNudge();
  }

  // --- navigation ----------------------------------------------------------------------------

  function openAt(v: View): void {
    windowOpened("forum", close);
    root.hidden = false;
    o.overlayBack?.push("forum", () => {
      if (view.name === "home") {
        close(true);
        return false;
      }
      goBack();
      return true;
    });
    button.setAttribute("aria-expanded", "true");
    hideNudge();
    syncKeyboard();
    void show(v);
  }

  function open(): void {
    const quiet = summary && !summary.unread && !summary.suggested.length;
    openAt({ name: "home", tab: newUpdate() && !summary?.unread ? "updates" : quiet ? "latest" : "you" });
  }

  function close(fromHistory = false): void {
    if (!isOpen()) return;
    if (!fromHistory) o.overlayBack?.dismiss("forum");
    const hadFocus = root.contains(document.activeElement);
    root.hidden = true;
    windowClosed("forum");
    seq++;
    openThread = null;
    main.replaceChildren();
    foot.replaceChildren();
    button.setAttribute("aria-expanded", "false");
    if (hadFocus) button.focus({ preventScroll: true });
    void refresh({ nudge: false });
  }

  function goBack(): void {
    void show(view.name === "home" ? { name: "home", tab: "latest" } : backTo);
  }

  async function show(next: View): Promise<void> {
    if (view.name === "home") backTo = view;
    view = next;
    openThread = null;
    const mine = ++seq;
    const stale = (): boolean => mine !== seq || !isOpen();
    backBtn.hidden = next.name === "home";
    backBtn.setAttribute("aria-label", t("forum.back"));
    closeBtn.setAttribute("aria-label", t("common.close"));
    fullLink.title = t("forum.openFull");
    fullLink.setAttribute("aria-label", t("forum.openFull"));
    fullLink.href = next.name === "thread" ? forumThreadPath(next.id) : next.name === "new" ? "/forum/new" : next.tab === "updates" ? "/patchnotes" : "/forum";
    heading.textContent = next.name === "new" ? t("forum.newTopic") : next.name === "home" ? t("forum.title") : "";
    main.scrollTop = 0;
    try {
      if (next.name === "home") await showHome(next.tab, stale);
      else if (next.name === "thread") await showThread(next, stale);
      else showNew();
    } catch (err) {
      if (stale()) return;
      foot.replaceChildren();
      main.replaceChildren(
        emptyState(errorText(err), h("button.fm-btn", { onclick: () => void show(next) }, t("forum.retry")))
      );
    }
  }

  // --- home ----------------------------------------------------------------------------------

  function row(th: ForumThread, why?: string): HTMLElement {
    const flag = threadFlag(th);
    return h(
      "button.fm-row",
      { onclick: () => void show({ name: "thread", id: th.id }), "data-unread": Boolean(th.unread || th.isNew) },
      h("span.fm-row__title", null, ...threadTitle(th), flag),
      h("span.fm-meta", null, ...threadMeta(th), statusTag(th.status), why ? h("span", null, why) : null)
    );
  }

  function noticeRow(n: ForumNotice): HTMLElement {
    return h(
      "button.fm-row.fm-row--notice",
      { onclick: () => void show({ name: "thread", id: n.threadId, post: n.postId ?? undefined }), "data-unread": !n.read },
      h("span.fm-row__title", null, h("span", null, noticeText(n))),
      h("span.fm-meta", null, h("span.fm-row__in", null, n.title), timeEl(n.at))
    );
  }

  /** A release of the game: opens its topic, or only its cards when the server cannot be asked. */
  function updateRow(u: GameUpdate, topics: Promise<Map<string, ReleaseCount>>, stale: () => boolean): HTMLElement {
    const meta = h("span.fm-meta", null, updateDate(u));
    void topics.then((all) => {
      const { replies = 0, reactions = 0 } = all.get(u.version) ?? {};
      if (replies) meta.append(h("span", null, t("updates.commentCount", { count: replies })));
      if (reactions) meta.append(h("span", null, t("updates.reactionCount", { count: reactions })));
    });
    const openRelease = async (): Promise<void> => {
      const topic = (await topics).get(u.version);
      if (stale()) return;
      if (topic) void show({ name: "thread", id: topic.threadId });
      else o.openUpdate(u);
    };
    return h(
      "button.fm-row.fm-update",
      { onclick: () => void openRelease(), "data-unread": isUpdateNew(u.version) },
      h("img.fm-update__pic", { src: u.cards[0]!.src, alt: "", width: 96, height: 54, loading: "lazy", decoding: "async" }),
      h(
        "span.fm-update__text",
        null,
        h("span.fm-row__title", null, h("span", null, u.version)),
        h("span.fm-update__about", null, updateSummary(u)),
        meta
      )
    );
  }

  async function showHome(tab: HomeTab, stale: () => boolean): Promise<void> {
    const tabBtn = (id: HomeTab, label: string): HTMLElement =>
      h(
        `button.fm-tab.fm-tab--${id}`,
        {
          role: "tab",
          "aria-selected": String(id === tab),
          "data-unread": id === "updates" && newUpdate() !== null,
          onclick: () => void show({ name: "home", tab: id }),
        },
        label
      );
    const tabs = h(
      "div.fm-tabs",
      { role: "tablist" },
      tabBtn("you", t("forum.tab.forYou")),
      tabBtn("latest", t("forum.tab.latest")),
      GAME_UPDATES.length > 0 && tabBtn("updates", t("forum.tab.updates"))
    );
    const list = h("div.fm-list", null, skeleton(5));
    main.replaceChildren(tabs, list);

    const privateBtn = h(
      "button.fm-linkbtn",
      {
        onclick: () => {
          close();
          o.openPrivate();
        },
        "data-unread": privateUnread,
      },
      icon("mail", 16),
      t(privateUnread ? "forum.private.reply" : "forum.private.open")
    );
    foot.replaceChildren(
      h(
        "div.fm-panel__actions",
        null,
        privateBtn,
        h("button.fm-btn.fm-btn--primary", { onclick: () => void show({ name: "new" }) }, icon("plus", 16), t("forum.newTopic"))
      )
    );

    if (tab === "updates") {
      const topics = api.releases().then(
        ({ releases }) => new Map(releases.map((r) => [r.version, r])),
        () => new Map<string, ReleaseCount>()
      );
      list.replaceChildren(...GAME_UPDATES.map((u) => updateRow(u, topics, stale)));
      // The rows keep their mark until the next visit; the dots go now.
      markUpdateSeen(GAME_UPDATES[0]!.version);
      return;
    }

    const latest = tab === "latest" ? await api.threads({ sort: "active" }) : null;
    if (!latest) await refresh({ nudge: false });
    if (stale()) return;
    if (latest) {
      list.replaceChildren(...latest.threads.map((th) => row(th)));
      if (!latest.threads.length) list.append(emptyState(t("forum.empty.all")));
      if (latest.pages > 1) list.append(h("a.fm-more", { href: "/forum", target: "_blank", rel: "noopener" }, t("forum.moreFull")));
    } else {
      renderForYou(list);
    }
    // They have now seen what is new, so the dot has done its job.
    if (summary?.newThreads.count) {
      summary.newThreads = { count: 0, latest: null };
      syncBadge();
      void api.markSeen().catch(() => {});
    }
  }

  function renderForYou(list: HTMLElement): void {
    if (!summary) {
      list.replaceChildren(emptyState(t("forum.error.internal")));
      return;
    }
    const unread = summary.notices.filter((n) => !n.read);
    const notices = [...unread, ...summary.notices.filter((n) => n.read)].slice(0, Math.max(unread.length, 5));
    const parts: HTMLElement[] = [];
    if (notices.length) {
      parts.push(
        h(
          "div.fm-section",
          null,
          h("h3", null, t("forum.section.updates")),
          unread.length > 1 &&
            h(
              "button.fm-linkbtn",
              {
                onclick: async () => {
                  await api.markSeen(true).catch(() => {});
                  await refresh({ nudge: false });
                  if (list.isConnected) renderForYou(list);
                },
              },
              t("forum.markAllRead")
            )
        ),
        ...notices.map(noticeRow)
      );
    }
    if (summary.suggested.length) {
      parts.push(
        h("div.fm-section", null, h("h3", null, t("forum.section.suggested"))),
        ...summary.suggested.map((th) => row(th, th.why === "popular" ? t("forum.why.popular") : undefined))
      );
    }
    list.replaceChildren(...(parts.length ? parts : [emptyState(t("forum.empty.forYou"))]));
  }

  // --- thread --------------------------------------------------------------------------------

  async function showThread(
    v: { id: number; post?: number; about?: UpdateCard },
    stale: () => boolean
  ): Promise<void> {
    main.replaceChildren(skeleton(4));
    foot.replaceChildren();
    const first = await api.thread(v.id, v.post ? { post: v.post } : undefined);
    if (stale()) return;

    let page = first;
    const th = first.thread;
    heading.replaceChildren(...threadTitle(th));
    // A release shows its cards instead of its first post. A client older than the release shows the post.
    const topic = first.release;
    const update = topic && GAME_UPDATES.find((u) => u.version === topic.version);
    if (update) markUpdateSeen(update.version);
    const drawn = new Set<number>();
    const posts = h("div.fm-posts");
    let composer: Composer | null = null;

    const postNode = (p: ForumPost): HTMLElement => {
      drawn.add(p.id);
      const note = h("p.fm-error", { role: "alert", hidden: true });
      const openProfile = async (who: { id: string } | { name: string }): Promise<void> => {
        note.hidden = true;
        try {
          const found = await api.player(who);
          if (!stale()) o.openProfile(found.address, found.name);
        } catch (err) {
          note.textContent = errorText(err);
          note.hidden = false;
        }
      };
      return h(
        "article.fm-post",
        { id: `fm-post-${p.id}`, "data-state": p.state },
        h(
          "header.fm-post__head",
          null,
          h(
            "button.fm-who",
            { title: t("forum.viewProfile"), onclick: () => void openProfile({ id: p.author.id }) },
            avatar(p.author, 24),
            h("b", null, p.author.name)
          ),
          p.author.team && h("span.fm-team", null, t("forum.team")),
          timeEl(p.createdAt)
        ),
        p.state === "deleted" ? h("p.fm-gone", null, t("forum.state.deleted")) : bodyEl(p.body, (name) => void openProfile({ name })),
        note,
        p.state === "held" && h("p.fm-held", null, t("forum.heldNote")),
        p.state === "ok" &&
          h(
            "div.fm-post__acts",
            null,
            likeButton({
              likes: p.likes,
              liked: p.liked,
              own: Boolean(p.author.me),
              signedIn: api.signedIn(),
              set: (on) => api.like(p.id, on),
            }),
            composer && h("button.fm-act", { onclick: () => composer!.insert(quoteForReply(p.author.name, p.body)) }, icon("reply", 16), t("forum.quote"))
          )
      );
    };
    const newLine = (): HTMLElement => h("div.fm-newline", null, h("span", null, t("forum.newFlag")));
    const nodesFor = (pg: ForumThreadPage, markNew: boolean): HTMLElement[] =>
      pg.posts
        .filter((p) => !drawn.has(p.id) && !(update && p.first))
        .flatMap((p) => (markNew && p.id === pg.firstUnread ? [newLine(), postNode(p)] : [postNode(p)]));

    const blocked = summary?.blocked ?? null;
    if (th.locked && !summary?.admin) foot.replaceChildren(h("p.fm-notice", null, t("forum.lockedNote")));
    else if (blocked) foot.replaceChildren(h("p.fm-notice", null, t(`forum.error.${blocked}`)));
    else if (th.state === "ok") {
      composer = createComposer({
        draft: `reply-${th.id}`,
        placeholder: t(update ? "updates.ask" : "forum.replyPlaceholder"),
        sendLabel: t(update ? "updates.comment" : "forum.reply"),
        send: async (text) => {
          const w = await api.reply(th.id, text);
          const latest = await api.thread(th.id, { post: w.postId });
          if (stale()) return;
          // Sent from an earlier page: jump to where the reply landed instead of leaving a gap.
          if (latest.page > page.page) {
            drawn.clear();
            posts.replaceChildren();
            low = latest.page;
          }
          page = latest;
          posts.append(...nodesFor(latest, false));
          syncPager();
          setFollowing(true);
          document.getElementById(`fm-post-${w.postId}`)?.scrollIntoView({ block: "end" });
        },
      });
      foot.replaceChildren(composer.root);
    }

    // Loaded range is [low, page.page]; older pages load upwards, newer ones downwards.
    let low = first.page;
    const earlier = h("button.fm-more", null, t("forum.earlier"));
    const later = h("button.fm-more", null, t("forum.later"));
    const empty = h("p.cl__empty", null, t("updates.firstComment"));
    const syncPager = (): void => {
      earlier.hidden = low <= 1;
      later.hidden = page.page >= page.pages;
      empty.hidden = !update || th.locked || drawn.size > 0;
    };
    earlier.addEventListener("click", async () => {
      const older = await api.thread(th.id, { page: low - 1 }).catch(() => null);
      if (!older || stale()) return;
      const fromBottom = main.scrollHeight - main.scrollTop;
      posts.prepend(...nodesFor(older, false));
      low = older.page;
      syncPager();
      main.scrollTop = main.scrollHeight - fromBottom;
    });
    later.addEventListener("click", async () => {
      const newer = await api.thread(th.id, { page: page.page + 1 }).catch(() => null);
      if (!newer || stale()) return;
      page = newer;
      posts.append(...nodesFor(newer, false));
      syncPager();
      markRead();
    });

    const follow = h("button.fm-act.fm-follow", null, icon("bell", 16), h("span"));
    let following = th.following;
    const setFollowing = (on: boolean): void => {
      following = on;
      follow.setAttribute("aria-pressed", String(on));
      follow.lastElementChild!.textContent = t(on ? "forum.following" : "forum.follow");
    };
    follow.addEventListener("click", async () => {
      const on = !following;
      setFollowing(on);
      await api.follow(th.id, on).catch(() => setFollowing(!on));
    });
    setFollowing(following);

    // English, like the rest of the team's tools. The others are on the full page.
    const lockError = h("p.fm-error", { role: "alert", hidden: true });
    const lock = h("button.fm-act", null, icon("lock", 16), th.locked ? "Unlock" : "Lock");
    lock.addEventListener("click", async () => {
      lock.disabled = true;
      lockError.hidden = true;
      try {
        await api.updateThread(th.id, { locked: !th.locked });
        if (!stale()) await show({ name: "thread", id: th.id });
      } catch (err) {
        lockError.textContent = errorText(err);
        lockError.hidden = false;
        lock.disabled = false;
      }
    });

    function markRead(): void {
      const last = page.posts[page.posts.length - 1];
      if (!last) return;
      void api
        .markRead(th.id, last.id)
        .then(() => refresh({ nudge: false }))
        .catch(() => {});
    }

    posts.append(...nodesFor(first, true));
    main.replaceChildren(
      h("div.fm-thread-head.fm-meta", null, categoryTag(th.category), statusTag(th.status), th.state === "ok" ? follow : null, summary?.admin ? lock : null),
      lockError,
      update && topic
        ? releaseCards({ update, topic, feedback, openCard: (i) => o.openUpdate(update, i) })
        : "",
      earlier,
      posts,
      empty,
      later
    );
    syncPager();
    const target = v.post ? document.getElementById(`fm-post-${v.post}`) : posts.querySelector(".fm-newline");
    if (target) target.scrollIntoView({ block: "start" });
    markRead();
    const about = (card: UpdateCard): void => {
      if (update && composer) writeAbout(composer, update, card);
    };
    if (v.about) about(v.about);

    openThread = {
      writeAbout: about,
      refresh: async () => {
        // Only at the end of the thread; further up, "Later posts" is still there to press.
        if (page.page < page.pages) return;
        const latest = await api.thread(th.id, { page: page.page }).catch(() => null);
        if (!latest || stale()) return;
        const atEnd = main.scrollHeight - main.scrollTop - main.clientHeight < 60;
        page = latest;
        posts.append(...nodesFor(latest, false));
        syncPager();
        if (atEnd) main.scrollTop = main.scrollHeight;
        markRead();
      },
    };
  }

  // --- new topic -----------------------------------------------------------------------------

  function showNew(): void {
    foot.replaceChildren();
    if (summary?.blocked) {
      main.replaceChildren(emptyState(t(`forum.error.${summary.blocked}`)));
      return;
    }
    main.replaceChildren(
      createTopicForm({
        api,
        admin: summary?.admin ?? false,
        category: null,
        onOpenThread: (id) => void show({ name: "thread", id }),
        onPosted: (w) => void show({ name: "thread", id: w.threadId }),
      })
    );
  }

  // --- input, keyboard, lifetime ---------------------------------------------------------------

  button.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isOpen()) close();
    else open();
  });
  // Walking, building and shortcuts must not fire through the panel.
  for (const type of ["pointerdown", "pointerup", "click", "dblclick", "wheel", "keyup", "contextmenu"] as const) {
    root.addEventListener(type, (e) => e.stopPropagation());
  }
  root.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key !== "Escape") return;
    e.preventDefault();
    if (view.name === "home") close();
    else goBack();
  });

  /** How much of the game frame the on-screen keyboard covers, so the sheet can sit above it. */
  function syncKeyboard(): void {
    const vv = window.visualViewport;
    if (!vv || !isOpen()) return;
    const covered = Math.max(0, o.parent.getBoundingClientRect().bottom - (vv.offsetTop + vv.height));
    root.style.setProperty("--fm-keyboard", `${Math.round(covered)}px`);
    root.classList.toggle("fm-panel--typing", covered > 80);
  }
  window.visualViewport?.addEventListener("resize", syncKeyboard);
  window.visualViewport?.addEventListener("scroll", syncKeyboard);

  const poll = setInterval(() => {
    if (!document.hidden) void refresh({ nudge: true });
  }, POLL_MS);
  const onVisible = (): void => {
    if (!document.hidden) void refresh({ nudge: true });
  };
  document.addEventListener("visibilitychange", onVisible);
  const unsubscribe = getSharedTranslator().subscribe(() => {
    root.setAttribute("aria-label", t("forum.title"));
    syncBadge();
    if (isOpen()) void show(view);
  });
  const stopSeen = onUpdateSeen(syncBadge);
  syncBadge();

  return {
    button,
    open,
    close: () => close(),
    isOpen,
    feedback,
    setToken(next) {
      if (next === token) return;
      token = next;
      summary = null;
      button.hidden = !token;
      if (!token) {
        close();
        hideNudge();
      }
      syncBadge();
      void refresh({ nudge: true });
    },
    onActivity({ newThread }) {
      if (!token) return;
      if (!newThread) {
        void refresh({ nudge: true });
        void openThread?.refresh();
        return;
      }
      clearTimeout(spreadTimer);
      spreadTimer = setTimeout(() => void refresh({ nudge: true }), Math.random() * SPREAD_MS);
    },
    setPrivateUnread(unread) {
      if (privateUnread === unread) return;
      privateUnread = unread;
      syncBadge();
    },
    onUnreadChange(fn) {
      unreadChanged = fn;
      syncBadge();
    },
    destroy() {
      clearInterval(poll);
      clearTimeout(spreadTimer);
      clearTimeout(nudgeTimer);
      unsubscribe();
      stopSeen();
      document.removeEventListener("visibilitychange", onVisible);
      window.visualViewport?.removeEventListener("resize", syncKeyboard);
      window.visualViewport?.removeEventListener("scroll", syncKeyboard);
      root.remove();
      slot.remove();
    },
  };
}
