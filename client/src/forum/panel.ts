/**
 * The forum inside the game: a button in the Bottom Bar, a short "what's new" nudge, and a
 * compact panel to read, reply and open a topic. Anything bigger opens `/forum` in a new tab, so
 * the game keeps running.
 *
 * Not modal: the player can keep walking and chatting with it open. It sits in the frame that all
 * windows share (`ui/window.css`), at the right edge on desktop.
 */
import { createAccountMemory } from "../auth/accountMemory.js";
import { windowClosed, windowOpened } from "../ui/oneWindow.js";
import { quietRefresh } from "../ui/quietRefresh.js";
import { paged } from "../ui/pages.js";
import { watchLayer, windowHead } from "../ui/window.js";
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
import { updateSummary, type GameUpdate, type UpdateCard } from "../updates/collect.js";
import { GAME_UPDATES } from "../updates/data.js";
import { isUpdateNew, markUpdateSeen, onUpdateSeen } from "../updates/seen.js";
import { updateDate } from "../updates/viewer.js";

/** Fallback for a missed socket nudge; live updates come through {@link ForumPanel.onActivity}. */
const POLL_MS = 180_000;
const NUDGE_MS = 8_000;
/** A new topic reaches every client at once; spread their refetches over this window. */
const SPREAD_MS = 8_000;
/** An answer this young, or still on its way, will do for a player who opens the panel. */
const FRESH_MS = 5_000;

const summaries = createAccountMemory((token) => createForumApi(() => token).summary());
/** The "Latest" tab. */
const latestThreads = createAccountMemory((token) => createForumApi(() => token).threads({ sort: "active" }));

type HomeTab = "you" | "latest" | "updates";
type View = { name: "home"; tab: HomeTab } | { name: "thread"; id: number; post?: number; about?: UpdateCard } | { name: "new" };

/** New likes on the player's own rooms, for For you. They come with the room list, not from the forum. */
export type ForumRoomLikes = {
  rows: () => { id: string; name: string; line: string; unread: boolean }[];
  /** Counts as seen as soon as `row` is on the screen. */
  watch: (row: HTMLElement, id: string) => void;
  unwatch: () => void;
  /** The panel closed: what was seen has no row next time. */
  closed: () => void;
  open: (id: string) => void;
};

export type ForumPanel = {
  button: HTMLButtonElement;
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  /** The player is about to open it. */
  soon: () => void;
  /** Signed-in session token, or "" for guests: the button hides and nothing is fetched. */
  setToken: (token: string) => void;
  /** Socket nudge that something here concerns this player. */
  onActivity: (a: { newThread: boolean }) => void;
  /** An unread reply to a private message to the team. */
  setPrivateUnread: (unread: boolean) => void;
  /** For the cards of a release shown outside the panel: react as this player, comment in the panel. */
  feedback: CardFeedback;
  setRoomLikes: (source: ForumRoomLikes) => void;
  /** Their rows may have changed. */
  onRoomLikes: () => void;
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
  /** What was known stays up, and a newer answer could not be had. */
  onRefreshFailed?: () => void;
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

  const head = windowHead({ id: "forum-window-title", onClose: () => close(), onBack: () => void goBack() });
  const heading = head.title;
  const privateBtn = h("button.fm-iconbtn", {
    onclick: () => {
      close();
      o.openPrivate();
    },
  }, icon("mail"));
  const fullLink = h("a.fm-iconbtn", { target: "_blank", rel: "noopener" }, icon("expand"));
  head.close.before(privateBtn, fullLink);
  const tabs = h("div.gw__tabs", { role: "tablist" });
  const main = h("div.gw__body.fm-panel__main");
  const foot = h("footer.gw__foot");
  /** What is beside the page buttons, or below them: made anew by every view. */
  const footView = h("div.fm-panel__foot");
  foot.append(footView);
  const panel = h("section.gw__panel.fm-panel.fm-scope", { role: "dialog", "aria-labelledby": head.title.id }, head.root, tabs, main, foot);
  const root = h("div.gw.gw--dock.fm-window", { hidden: true }, panel);
  const pages = paged(main, { slot: foot, keep: ".fm-post__acts, .fm-post__head, .cl__card", heading: ".fm-post__head, .fm-section, .fm-newline" });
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
  let roomLikes: ForumRoomLikes | null = null;
  /** For you while it is open, and what it says about rooms. */
  let forYou: { list: HTMLElement; likes: string } | null = null;

  const likeRows = (): ReturnType<ForumRoomLikes["rows"]> => (token && roomLikes ? roomLikes.rows() : []);
  const likesSaid = (): string => JSON.stringify(likeRows().map((r) => [r.id, r.name, r.line]));
  /** What is about this player: answers, and rooms with new likes. */
  const unreadAboutYou = (): number => (summary?.unread ?? 0) + likeRows().filter((r) => r.unread).length;

  const isOpen = (): boolean => !root.hidden;
  /** The newest release, while this player has not looked at it. */
  const newUpdate = (): GameUpdate | null => {
    const latest = GAME_UPDATES[0];
    return token && latest && isUpdateNew(latest.version) ? latest : null;
  };

  function syncBadge(): void {
    const count = unreadAboutYou() + (privateUnread ? 1 : 0);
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
    tabs.querySelector(".fm-tab--updates")?.toggleAttribute("data-unread", update !== null);
    const mail = t(privateUnread ? "forum.private.reply" : "forum.private.open");
    privateBtn.title = mail;
    privateBtn.setAttribute("aria-label", mail);
    privateBtn.toggleAttribute("data-unread", privateUnread);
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

  /** Without `maxAgeMs` something may have just changed: older answers do not count. */
  async function refresh(opts: { nudge: boolean; maxAgeMs?: number }): Promise<boolean> {
    if (!token) return false;
    const asked = token;
    if (!opts.maxAgeMs) summaries.changed();
    const next = await summaries.get(token, opts.maxAgeMs ?? 0).catch(() => null);
    if (!next || asked !== token) return false;
    summary = next;
    syncBadge();
    if (opts.nudge) maybeNudge();
    return true;
  }

  // --- navigation ----------------------------------------------------------------------------

  function openAt(v: View): void {
    windowOpened("forum", close);
    root.hidden = false;
    button.setAttribute("aria-expanded", "true");
    hideNudge();
    void show(v);
  }

  function firstTab(): HomeTab {
    const about = unreadAboutYou();
    const quiet = summary && !about && !summary.suggested.length;
    return newUpdate() && !about ? "updates" : quiet ? "latest" : "you";
  }

  function open(): void {
    openAt({ name: "home", tab: firstTab() });
  }

  function soon(): void {
    if (!token || isOpen()) return;
    const tab = firstTab();
    if (tab === "latest") void latestThreads.get(token, FRESH_MS).catch(() => {});
    else if (tab === "you") void refresh({ nudge: false, maxAgeMs: FRESH_MS });
  }

  function close(): void {
    if (!isOpen()) return;
    const hadFocus = root.contains(document.activeElement);
    root.hidden = true;
    windowClosed("forum");
    latestThreads.changed();
    seq++;
    openThread = null;
    leaveForYou();
    roomLikes?.closed();
    main.replaceChildren();
    footView.replaceChildren();
    button.setAttribute("aria-expanded", "false");
    if (hadFocus) button.focus({ preventScroll: true });
    void refresh({ nudge: false });
  }

  /** One step back; false at the first one. */
  function goBack(): boolean {
    if (view.name === "home") return false;
    void show(backTo);
    return true;
  }
  watchLayer(root, "forum", () => goBack() || close());

  async function show(next: View): Promise<void> {
    if (view.name === "home") backTo = view;
    view = next;
    // What they read or write there changes the list.
    if (next.name !== "home") latestThreads.changed();
    openThread = null;
    leaveForYou();
    const mine = ++seq;
    const stale = (): boolean => mine !== seq || !isOpen();
    head.back.hidden = next.name === "home";
    tabs.hidden = next.name !== "home";
    privateBtn.hidden = next.name !== "home";
    fullLink.title = t("forum.openFull");
    fullLink.setAttribute("aria-label", t("forum.openFull"));
    fullLink.href = next.name === "thread" ? forumThreadPath(next.id) : next.name === "new" ? "/forum/new" : next.tab === "updates" ? "/patchnotes" : "/forum";
    heading.textContent = next.name === "new" ? t("forum.newTopic") : next.name === "home" ? t("forum.title") : "";
    pages.first();
    try {
      if (next.name === "home") await showHome(next.tab, stale);
      else if (next.name === "thread") await showThread(next, stale);
      else showNew();
    } catch (err) {
      if (stale()) return;
      footView.replaceChildren();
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
      { "data-key": `topic-${th.id}`, onclick: () => void show({ name: "thread", id: th.id }), "data-unread": Boolean(th.unread || th.isNew) },
      h("span.fm-row__title", null, ...threadTitle(th), flag),
      h("span.fm-meta", null, ...threadMeta(th), statusTag(th.status), why ? h("span", null, why) : null)
    );
  }

  function noticeRow(n: ForumNotice): HTMLElement {
    return h(
      "button.fm-row.fm-row--notice",
      {
        "data-key": `notice-${n.id}-${n.postId}`,
        onclick: () => void show({ name: "thread", id: n.threadId, post: n.postId ?? undefined }),
        "data-unread": !n.read,
      },
      h("span.fm-row__title", null, h("span", null, noticeText(n))),
      h("span.fm-meta", null, h("span.fm-row__in", null, n.title), timeEl(n.at))
    );
  }

  function roomLikesRow(r: ReturnType<ForumRoomLikes["rows"]>[number]): HTMLElement {
    return h(
      "button.fm-row.fm-row--notice",
      {
        "data-key": `room-likes-${r.id}`,
        "data-room-likes": r.id,
        onclick: () => {
          close();
          roomLikes?.open(r.id);
        },
        // It keeps its mark until the next visit; the number on the button goes now.
        "data-unread": true,
      },
      h("span.fm-row__title", null, h("span", null, r.line)),
      h("span.fm-meta", null, h("span.fm-row__in", null, t("rooms.newLikes.room", { name: r.name })))
    );
  }

  /** For you is up in `list`: what it says about rooms counts as seen once it is on the screen. */
  function forYouDrawn(list: HTMLElement): void {
    if (!roomLikes) return;
    forYou = { list, likes: likesSaid() };
    roomLikes.unwatch();
    for (const row of list.querySelectorAll<HTMLElement>("[data-room-likes]")) roomLikes.watch(row, row.dataset.roomLikes!);
  }
  function leaveForYou(): void {
    if (forYou) roomLikes?.unwatch();
    forYou = null;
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
        `button.gw__tab.fm-tab--${id}`,
        {
          role: "tab",
          "aria-selected": String(id === tab),
          "data-unread": id === "updates" && newUpdate() !== null,
          onclick: () => void show({ name: "home", tab: id }),
        },
        label
      );
    tabs.replaceChildren(
      tabBtn("you", t("forum.tab.forYou")),
      tabBtn("latest", t("forum.tab.latest")),
      ...(GAME_UPDATES.length > 0 ? [tabBtn("updates", t("forum.tab.updates"))] : [])
    );
    const list = h("div.fm-list", null, skeleton(5));
    main.replaceChildren(list);
    footView.replaceChildren(
      h("button.fm-btn.fm-btn--primary", { onclick: () => void show({ name: "new" }) }, icon("plus", 16), t("forum.newTopic"))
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

    // What they saw last stays up while the answer is on its way.
    const known = tab === "latest" ? latestThreads.known(token)?.data : summary;
    const rows = (): HTMLElement[] => (tab === "latest" ? latestRows() : forYouRows(list));
    if (known) {
      list.replaceChildren(...rows());
      if (tab === "you") forYouDrawn(list);
    }
    const failed =
      tab === "latest"
        ? await latestThreads.get(token, FRESH_MS).then(() => null, (err: unknown) => err)
        : (await refresh({ nudge: false, maxAgeMs: FRESH_MS }))
          ? null
          : new Error("forum_summary");
    if (stale()) return;
    if (failed) {
      if (!known) throw failed;
      o.onRefreshFailed?.();
      return;
    }
    quietRefresh(list, rows(), {
      scroller: main,
      drawn: () => {
        if (tab === "you") forYouDrawn(list);
        // They have now seen what is new, so the dot has done its job.
        if (!summary?.newThreads.count) return;
        summary.newThreads = { count: 0, latest: null };
        syncBadge();
        void api.markSeen().catch(() => {});
      },
    });
  }

  function latestRows(): HTMLElement[] {
    const latest = latestThreads.known(token)?.data;
    if (!latest) return [];
    const rows: HTMLElement[] = latest.threads.map((th) => row(th));
    if (!rows.length) rows.push(emptyState(t("forum.empty.all")));
    if (latest.pages > 1) rows.push(h("a.fm-more", { href: "/forum", target: "_blank", rel: "noopener" }, t("forum.moreFull")));
    return rows;
  }

  function forYouRows(list: HTMLElement): HTMLElement[] {
    if (!summary) return [emptyState(t("forum.error.internal"))];
    const unread = summary.notices.filter((n) => !n.read);
    const notices = [...unread, ...summary.notices.filter((n) => n.read)].slice(0, Math.max(unread.length, 5));
    const likes = likeRows().map(roomLikesRow);
    const parts: HTMLElement[] = [];
    if (notices.length || likes.length) {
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
                  if (!list.isConnected) return;
                  list.replaceChildren(...forYouRows(list));
                  forYouDrawn(list);
                },
              },
              t("forum.markAllRead")
            )
        ),
        ...likes,
        ...notices.map(noticeRow)
      );
    }
    if (summary.suggested.length) {
      parts.push(
        h("div.fm-section", null, h("h3", null, t("forum.section.suggested"))),
        ...summary.suggested.map((th) => row(th, th.why === "popular" ? t("forum.why.popular") : undefined))
      );
    }
    return parts.length ? parts : [emptyState(t("forum.empty.forYou"))];
  }

  // --- thread --------------------------------------------------------------------------------

  async function showThread(
    v: { id: number; post?: number; about?: UpdateCard },
    stale: () => boolean
  ): Promise<void> {
    main.replaceChildren(skeleton(4));
    footView.replaceChildren();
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
    // The box to write in takes a third of a phone held sideways, so it is there on request.
    const replyBtn = h("button.fm-btn.fm-btn--primary", { onclick: () => showReply(true) }, icon("reply", 16), t(update ? "updates.comment" : "forum.reply"));
    const showReply = (on: boolean): void => {
      if (!composer) return;
      replyBtn.hidden = on;
      composer.root.hidden = !on;
      if (on) composer.focus();
    };
    const showPost = (id: number): void => {
      const post = document.getElementById(`fm-post-${id}`);
      if (post) pages.show(post);
    };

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
            composer && h("button.fm-act", {
              onclick: () => {
                showReply(true);
                composer!.insert(quoteForReply(p.author.name, p.body));
              },
            }, icon("reply", 16), t("forum.quote"))
          )
      );
    };
    const newLine = (): HTMLElement => h("div.fm-newline", null, h("span", null, t("forum.newFlag")));
    const nodesFor = (pg: ForumThreadPage, markNew: boolean): HTMLElement[] =>
      pg.posts
        .filter((p) => !drawn.has(p.id) && !(update && p.first))
        .flatMap((p) => (markNew && p.id === pg.firstUnread ? [newLine(), postNode(p)] : [postNode(p)]));

    const blocked = summary?.blocked ?? null;
    if (th.locked && !summary?.admin) footView.replaceChildren(h("p.fm-notice", null, t("forum.lockedNote")));
    else if (blocked) footView.replaceChildren(h("p.fm-notice", null, t(`forum.error.${blocked}`)));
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
          showReply(false);
          showPost(w.postId);
        },
      });
      footView.replaceChildren(replyBtn, composer.root);
      showReply(false);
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
      posts.prepend(...nodesFor(older, false));
      low = older.page;
      syncPager();
      const last = older.posts.at(-1);
      if (last) showPost(last.id);
    });
    later.addEventListener("click", async () => {
      const newer = await api.thread(th.id, { page: page.page + 1 }).catch(() => null);
      if (!newer || stale()) return;
      page = newer;
      posts.append(...nodesFor(newer, false));
      syncPager();
      if (newer.posts[0]) showPost(newer.posts[0].id);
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
    if (target) pages.show(target);
    markRead();
    const about = (card: UpdateCard): void => {
      if (!update || !composer) return;
      showReply(true);
      writeAbout(composer, update, card);
    };
    if (v.about) about(v.about);

    openThread = {
      writeAbout: about,
      refresh: async () => {
        // Only at the end of the thread; further up, "Later posts" is still there to press.
        if (page.page < page.pages) return;
        const latest = await api.thread(th.id, { page: page.page }).catch(() => null);
        if (!latest || stale()) return;
        const atEnd = pages.page() === pages.count() - 1;
        page = latest;
        posts.append(...nodesFor(latest, false));
        syncPager();
        if (atEnd && latest.posts.length) showPost(latest.posts.at(-1)!.id);
        markRead();
      },
    };
  }

  // --- new topic -----------------------------------------------------------------------------

  function showNew(): void {
    footView.replaceChildren();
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

  // --- input, lifetime ---------------------------------------------------------------

  button.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isOpen()) close();
    else open();
  });
  // Walking, building and shortcuts must not fire through the panel.
  for (const type of ["pointerdown", "pointerup", "click", "dblclick", "wheel", "keyup", "contextmenu"] as const) {
    root.addEventListener(type, (e) => e.stopPropagation());
  }
  root.addEventListener("keydown", (e) => e.stopPropagation());

  const poll = setInterval(() => {
    if (!document.hidden) void refresh({ nudge: true });
  }, POLL_MS);
  const onVisible = (): void => {
    if (!document.hidden) void refresh({ nudge: true });
  };
  document.addEventListener("visibilitychange", onVisible);
  const unsubscribe = getSharedTranslator().subscribe(() => {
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
    soon,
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
      latestThreads.changed();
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
    setRoomLikes(source) {
      roomLikes = source;
    },
    onRoomLikes() {
      syncBadge();
      if (!forYou) return;
      const { list, likes } = forYou;
      if (likes === likesSaid()) return;
      quietRefresh(list, forYouRows(list), { scroller: main, drawn: () => forYouDrawn(list) });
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
      root.remove();
      slot.remove();
    },
  };
}
